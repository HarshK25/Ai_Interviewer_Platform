/**
 * Cloudflare Worker: Auto-Wake Proxy for InstaBox VM + API Gateway
 *
 * When the InstaBox free-tier VM pauses after 30 min idle, the outbound
 * Cloudflare Tunnel disconnects and requests to api-interview.harshkala.me
 * return 502 / 503 / 530 / 52x.
 *
 * This Worker intercepts those offline responses, automatically wakes the VM
 * via the InstaBox REST API (using your encrypted Worker secrets), waits for
 * the tunnel to come back online, and retries the original request.
 *
 * Required Worker secrets (set with `npx wrangler secret put <NAME>`):
 *   INSTABOX_API_KEY     — your ibk_... key (scope: machines:write)
 *   INSTABOX_MACHINE_ID  — your InstaBox machine ID (e.g. m_xxxxx)
 *
 * Optional Worker secret:
 *   VM_API_KEY           — forwarded as X-API-Key to your VM backend
 */

const OFFLINE_STATUSES = new Set([502, 503, 504, 521, 522, 523, 524, 530]);
const WAKE_POLL_ATTEMPTS = 8;
const WAKE_POLL_DELAY_MS = 2500;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pickAllowedOrigin(request, env) {
  const origin = request.headers.get("Origin") || "";
  const configured = (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (!configured.length || configured.includes("*")) {
    return origin || "*";
  }
  if (configured.includes(origin)) {
    return origin;
  }
  return configured[0];
}

function corsHeaders(request, env) {
  return {
    "Access-Control-Allow-Origin": pickAllowedOrigin(request, env),
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
    "Access-Control-Allow-Credentials": "true",
    "Vary": "Origin",
  };
}

function buildTargetUrl(requestUrl, baseUrl) {
  const incoming = new URL(requestUrl);
  const cleanBase = String(baseUrl || "").replace(/\/+$/, "");
  return `${cleanBase}${incoming.pathname}${incoming.search}`;
}

async function callInstaBoxAction(env, action) {
  const apiBase = String(env.INSTABOX_API_BASE || "https://api.instabox.sh").replace(/\/+$/, "");
  const url = `${apiBase}/v1/machines/${encodeURIComponent(env.INSTABOX_MACHINE_ID)}/${action}`;
  return fetch(url, {
    method: "POST",
    headers: {
      "X-API-Key": env.INSTABOX_API_KEY,
      "Idempotency-Key": crypto.randomUUID(),
      "Content-Type": "application/json",
    },
  });
}

async function wakeInstaBoxVm(env) {
  if (!env.INSTABOX_API_KEY || !env.INSTABOX_MACHINE_ID) {
    return { attempted: false, reason: "INSTABOX_API_KEY or INSTABOX_MACHINE_ID not set" };
  }

  try {
    // 1. Try resuming a paused VM first (keeps memory snapshot intact)
    let res = await callInstaBoxAction(env, "resume");
    let action = "resume";

    // 2. If the VM was fully stopped rather than paused, call start instead
    if (res.status === 400 || res.status === 409 || res.status === 422) {
      res = await callInstaBoxAction(env, "start");
      action = "start";
    }

    console.log(`[wake] InstaBox ${action} -> HTTP ${res.status}`);
    return { attempted: true, action, status: res.status, ok: res.ok || res.status === 202 };
  } catch (err) {
    console.error("[wake] InstaBox API call failed:", err);
    return { attempted: true, ok: false, error: String(err) };
  }
}

async function waitForVmHealth(env) {
  const healthUrl = `${String(env.VM_BASE_URL || "").replace(/\/+$/, "")}/health`;
  const headers = { "X-Forwarded-By": "cloudflare-worker-wake" };
  if (env.VM_API_KEY) headers["X-API-Key"] = env.VM_API_KEY;

  for (let i = 0; i < WAKE_POLL_ATTEMPTS; i++) {
    await sleep(WAKE_POLL_DELAY_MS);
    try {
      const check = await fetch(healthUrl, { headers });
      if (check.ok) {
        console.log(`[wake] VM health online on attempt ${i + 1}`);
        return true;
      }
    } catch {
      // still waking up
    }
  }
  return false;
}

function buildUpstreamHeaders(request, env) {
  const headers = new Headers(request.headers);
  headers.delete("Host");
  if (env.VM_API_KEY) headers.set("X-API-Key", env.VM_API_KEY);
  headers.set("X-Forwarded-By", "cloudflare-worker");
  return headers;
}

function attachCors(response, request, env) {
  const responseHeaders = new Headers(response.headers);
  for (const [k, v] of Object.entries(corsHeaders(request, env))) {
    responseHeaders.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders,
  });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    if (!env.VM_BASE_URL) {
      return new Response(JSON.stringify({ detail: "VM_BASE_URL is not configured" }), {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders(request, env) },
      });
    }

    const targetUrl = buildTargetUrl(request.url, env.VM_BASE_URL);
    const headers = buildUpstreamHeaders(request, env);
    const hasBody = !["GET", "HEAD"].includes(request.method);

    // Clone body buffer only for small/non-streaming requests so we can retry after waking the VM
    const isWebSocket = (request.headers.get("Upgrade") || "").toLowerCase() === "websocket";
    const bodyBytes = hasBody && !isWebSocket ? await request.arrayBuffer() : undefined;

    const sendOnce = () =>
      fetch(targetUrl, {
        method: request.method,
        headers,
        body: isWebSocket ? undefined : bodyBytes,
        redirect: "manual",
      });

    let upstream;
    let needsWake = false;
    try {
      upstream = await sendOnce();
      if (upstream.status === 101) {
        return upstream;
      }
      needsWake = OFFLINE_STATUSES.has(upstream.status);
    } catch {
      needsWake = true;
    }

    if (needsWake) {
      const wakeResult = await wakeInstaBoxVm(env);
      const isHealthCall = new URL(request.url).pathname === "/health";

      if (wakeResult.attempted && wakeResult.ok) {
        const online = await waitForVmHealth(env);
        if (online && !isWebSocket) {
          try {
            const retried = await sendOnce();
            return attachCors(retried, request, env);
          } catch {
            // fall through to waking response
          }
        }
        return new Response(
          JSON.stringify({
            status: online ? "healthy" : "waking",
            wake: wakeResult,
            detail: isHealthCall
              ? "InstaBox VM wake signal sent."
              : "VM is waking up from pause. Please retry in a few seconds.",
          }),
          {
            status: online ? 200 : 503,
            headers: {
              "Content-Type": "application/json",
              "Retry-After": "10",
              ...corsHeaders(request, env),
            },
          },
        );
      }
    }

    if (upstream) {
      return attachCors(upstream, request, env);
    }

    return new Response(
      JSON.stringify({
        detail: "VM backend is unreachable and auto-wake could not complete.",
      }),
      {
        status: 502,
        headers: { "Content-Type": "application/json", ...corsHeaders(request, env) },
      },
    );
  },

  // Optional Cron Trigger: pings /health and auto-wakes the VM via InstaBox API if paused
  async scheduled(_controller, env) {
    if (!env.VM_BASE_URL) return;
    const healthUrl = `${String(env.VM_BASE_URL).replace(/\/+$/, "")}/health`;
    const headers = { "X-Forwarded-By": "cloudflare-worker-cron" };
    if (env.VM_API_KEY) headers["X-API-Key"] = env.VM_API_KEY;

    try {
      const res = await fetch(healthUrl, { headers });
      if (res.ok) {
        console.log(`[cron] VM healthy (${res.status})`);
        return;
      }
      console.log(`[cron] VM returned ${res.status} — sending wake signal`);
    } catch (err) {
      console.log(`[cron] VM unreachable (${err}) — sending wake signal`);
    }

    await wakeInstaBoxVm(env);
  },
};
