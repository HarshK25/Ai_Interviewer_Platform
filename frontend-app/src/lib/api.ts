// 100% compatible with existing FastAPI backend endpoints (zero backend changes)

const ENV_API_BASE =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
    ? String(import.meta.env.VITE_API_BASE_URL).replace(/\/+$/, '')
    : '';

export const API_BASE =
  ENV_API_BASE ||
  (typeof window !== 'undefined' && window.location.protocol === 'file:'
    ? 'http://localhost:8001'
    : '');

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role?: string;
  is_active?: boolean;
  created_at?: string;
}

export interface DashboardStats {
  total_completed_sessions: number;
  completed_sessions: number;
  average_overall_score: number | null;
  average_score: number | null;
  best_score: number | null;
  hire_recommendations: number;
  dimension_averages?: {
    accuracy: number;
    clarity: number;
    depth: number;
    relevance: number;
  };
}

export interface InterviewSessionSummary {
  id: string;
  job_role: string;
  target_role: string;
  status: 'pending' | 'active' | 'completed' | 'aborted' | string;
  total_questions: number;
  num_questions: number;
  overall_score?: number | null;
  duration_seconds?: number | null;
  started_at?: string | null;
  completed_at?: string | null;
  created_at: string;
}

export interface ResumeSummary {
  id: string;
  filename: string;
  summary?: string;
  skills: string[];
  experience: Array<string | { role?: string; title?: string; company?: string; duration?: string }>;
  education: Array<string | { degree?: string; institution?: string; year?: string }>;
  uploaded_at?: string | null;
}

export interface InterviewQuestion {
  id: string;
  question_text: string;
  question_type?: string;
  difficulty?: string;
  sequence_num?: number;
}

export type InterviewMode = 'technical' | 'hr';
export type DifficultyLevel = 'easy' | 'medium' | 'hard' | 'mixed';

export interface SessionStartResponse {
  session_id: string;
  status: string;
  interview_mode?: InterviewMode;
  difficulty_level?: DifficultyLevel;
  questions: InterviewQuestion[];
}

export interface EvaluationResponse {
  accuracy_score: number;
  clarity_score: number;
  depth_score: number;
  relevance_score: number;
  overall_score: number;
  feedback: string;
  strengths: string[];
  improvements: string[];
  follow_up_triggered?: boolean;
  follow_up_question?: string | null;
}

export interface ScorecardQuestionItem {
  question_text: string;
  question_type?: string;
  difficulty?: string;
  transcript?: string;
  accuracy_score?: number;
  clarity_score?: number;
  depth_score?: number;
  relevance_score?: number;
  overall_score?: number;
  feedback?: string;
}

export interface ScorecardResponse {
  id?: string;
  session_id: string;
  target_role?: string;
  created_at?: string;
  completed_at?: string;
  overall_score: number;
  recommendation: string;
  executive_summary: string;
  pdf_available: boolean;
  is_synthesized?: boolean;
  dimension_averages: {
    accuracy: number;
    clarity: number;
    depth: number;
    relevance: number;
  };
  key_strengths: string[];
  areas_for_improvement: string[];
  question_breakdown: ScorecardQuestionItem[];
}

function getToken(explicit?: string): string {
  if (explicit) return explicit;
  if (typeof window === 'undefined') return '';
  return localStorage.getItem('ai_token') || localStorage.getItem('ai_iv_token') || '';
}

function getRefreshToken(): string {
  if (typeof window === 'undefined') return '';
  return localStorage.getItem('ai_refresh_token') || '';
}

let activeRefresh: Promise<string | null> | null = null;

async function tryRefreshAccessToken(): Promise<string | null> {
  if (activeRefresh) return activeRefresh;
  const rt = getRefreshToken();
  if (!rt) return null;

  activeRefresh = (async () => {
    try {
      const res = await fetch(API_BASE + '/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: rt }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.access_token) {
        localStorage.setItem('ai_token', data.access_token);
        if (data.refresh_token) localStorage.setItem('ai_refresh_token', data.refresh_token);
        window.dispatchEvent(new CustomEvent('ai-auth-updated', { detail: data.access_token }));
        return data.access_token as string;
      }
      return null;
    } catch {
      return null;
    } finally {
      activeRefresh = null;
    }
  })();

  return activeRefresh;
}

function notifyAuthExpired() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('ai_token');
  localStorage.removeItem('ai_refresh_token');
  localStorage.removeItem('ai_user');
  localStorage.removeItem('ai_iv_token');
  localStorage.removeItem('ai_iv_user');
  window.dispatchEvent(new CustomEvent('ai-auth-expired'));
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  token?: string,
  retried = false,
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const t = getToken(token);
  if (t) headers['Authorization'] = `Bearer ${t}`;
  const res = await fetch(API_BASE + path, {
    method,
    headers,
    body: body !== undefined && body !== null ? JSON.stringify(body) : undefined,
  });

  // Automatically refresh expired access token on 401 (except on auth login/register/refresh itself)
  const isAuthEndpoint =
    path.startsWith('/auth/login') ||
    path.startsWith('/auth/register') ||
    path.startsWith('/auth/refresh') ||
    path.startsWith('/auth/forgot-password') ||
    path.startsWith('/auth/verify-reset-code') ||
    path.startsWith('/auth/reset-password');

  if (res.status === 401 && !retried && !isAuthEndpoint) {
    const newToken = await tryRefreshAccessToken();
    if (newToken) {
      return request<T>(method, path, body, newToken, true);
    }
    notifyAuthExpired();
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`);
  }
  return data as T;
}

async function upload<T>(path: string, formData: FormData, token?: string, retried = false): Promise<T> {
  const headers: Record<string, string> = {};
  const t = getToken(token);
  if (t) headers['Authorization'] = `Bearer ${t}`;
  const res = await fetch(API_BASE + path, { method: 'POST', headers, body: formData });
  if (res.status === 401 && !retried) {
    const newToken = await tryRefreshAccessToken();
    if (newToken) return upload<T>(path, formData, newToken, true);
    notifyAuthExpired();
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Upload failed (${res.status})`);
  }
  return data as T;
}

async function downloadBlob(path: string, token?: string, retried = false): Promise<Blob> {
  const headers: Record<string, string> = {};
  const t = getToken(token);
  if (t) headers['Authorization'] = `Bearer ${t}`;
  const res = await fetch(API_BASE + path, { headers });
  if (res.status === 401 && !retried) {
    const newToken = await tryRefreshAccessToken();
    if (newToken) return downloadBlob(path, newToken, true);
    notifyAuthExpired();
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || `Download failed (${res.status})`);
  }
  return res.blob();
}

const KNOWN_SKILLS = [
  'Python', 'FastAPI', 'Django', 'Flask', 'LangChain', 'ChromaDB', 'RAG', 'Generative AI',
  'LLMs', 'Prompt Engineering', 'OpenAI', 'Groq', 'Whisper', 'Hugging Face', 'PyTorch',
  'TensorFlow', 'Scikit-learn', 'Pandas', 'NumPy', 'SQLAlchemy', 'PostgreSQL', 'MySQL',
  'MongoDB', 'Redis', 'SQL', 'React', 'Next.js', 'TypeScript', 'JavaScript', 'HTML', 'CSS',
  'Tailwind CSS', 'Node.js', 'Express', 'REST API', 'GraphQL', 'WebSockets', 'Docker',
  'Kubernetes', 'AWS', 'GCP', 'Azure', 'Linux', 'Git', 'GitHub', 'CI/CD', 'Celery',
  'Java', 'C++', 'C', 'Go', 'Rust', 'DSA', 'Machine Learning', 'Deep Learning', 'NLP',
];

function extractSkillsFromText(text: string): string[] {
  if (!text) return [];
  const found: string[] = [];
  for (const skill of KNOWN_SKILLS) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^a-zA-Z0-9+#])${escaped}($|[^a-zA-Z0-9+#])`, 'i');
    if (re.test(text)) found.push(skill);
  }
  return found;
}

function flattenSkills(input: unknown): string[] {
  if (!input) return [];
  if (Array.isArray(input)) {
    return input
      .flatMap((item) => (typeof item === 'string' ? item.split(/[,|•]+/) : flattenSkills(item)))
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (typeof input === 'string') {
    return input
      .split(/[,|•\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (typeof input === 'object') {
    return Object.values(input as Record<string, unknown>).flatMap(flattenSkills);
  }
  return [];
}

function normalizeResume(raw: any): ResumeSummary {
  const parsed =
    typeof raw.parsed_data === 'string'
      ? (() => {
          try {
            return JSON.parse(raw.parsed_data);
          } catch {
            return {};
          }
        })()
      : raw.parsed_data || {};

  const summary =
    typeof parsed.summary === 'string'
      ? parsed.summary
      : typeof parsed.raw_text_preview === 'string'
        ? parsed.raw_text_preview
        : '';

  const experience = Array.isArray(raw.experience)
    ? raw.experience
    : Array.isArray(parsed.experience)
      ? parsed.experience
      : [];

  const education = Array.isArray(raw.education)
    ? raw.education
    : Array.isArray(parsed.education)
      ? parsed.education
      : [];

  let skills = flattenSkills(raw.skills?.length ? raw.skills : parsed.skills || parsed.technical_skills);
  if (skills.length === 0) {
    const fallbackCorpus = [
      summary,
      typeof parsed.raw_text_preview === 'string' ? parsed.raw_text_preview : '',
      JSON.stringify(experience),
      JSON.stringify(parsed.projects || ''),
    ].join('\n');
    skills = extractSkillsFromText(fallbackCorpus);
  }

  return {
    id: String(raw.id || raw.resume_id || ''),
    filename: raw.filename || 'Resume.pdf',
    summary: summary || undefined,
    skills: Array.from(new Set(skills)),
    experience,
    education,
    uploaded_at: raw.uploaded_at || raw.created_at || null,
  };
}

function normalizeSession(raw: any): InterviewSessionSummary {
  const role = raw.job_role || raw.target_role || 'Technical mock interview';
  let durationSec: number | null = raw.duration_seconds ?? null;
  if (durationSec == null && raw.started_at && raw.completed_at) {
    const diff = (new Date(raw.completed_at).getTime() - new Date(raw.started_at).getTime()) / 1000;
    if (diff > 0) durationSec = Math.round(diff);
  }
  return {
    id: String(raw.id || raw.session_id || ''),
    job_role: role,
    target_role: role,
    status: raw.status || 'pending',
    total_questions: raw.total_questions ?? raw.num_questions ?? 5,
    num_questions: raw.num_questions ?? raw.total_questions ?? 5,
    overall_score: raw.overall_score ?? null,
    duration_seconds: durationSec,
    started_at: raw.started_at ?? null,
    completed_at: raw.completed_at ?? null,
    created_at: raw.created_at || new Date().toISOString(),
  };
}

export const api = {
  get: <T,>(path: string, token?: string) => request<T>('GET', path, undefined, token),
  post: <T,>(path: string, body: unknown, token?: string) => request<T>('POST', path, body, token),
  patch: <T,>(path: string, body: unknown, token?: string) => request<T>('PATCH', path, body, token),
  upload,
  downloadBlob,

  login: (email: string, password: string) =>
    request<{ access_token: string; refresh_token: string; token_type: string }>('POST', '/auth/login', {
      email,
      password,
    }),

  register: (full_name: string, email: string, password: string) =>
    request<UserProfile>('POST', '/auth/register', { full_name, email, password }),

  forgotPassword: (email: string) =>
    request<{ message: string; email_sent: boolean; expires_in_minutes: number; dev_code?: string }>(
      'POST',
      '/auth/forgot-password',
      { email },
    ),

  verifyResetCode: (email: string, code: string) =>
    request<{ verified: boolean; message: string }>('POST', '/auth/verify-reset-code', {
      email,
      code,
    }),

  resetPassword: (email: string, code: string, new_password: string) =>
    request<{ message: string }>('POST', '/auth/reset-password', {
      email,
      code,
      new_password,
    }),

  me: (token?: string) => request<UserProfile>('GET', '/auth/me', undefined, token),

  async dashboardStats(): Promise<DashboardStats> {
    const raw = await request<any>('GET', '/dashboard/stats');
    const completed = raw.total_completed_sessions ?? raw.completed_sessions ?? 0;
    const avg = raw.average_overall_score ?? raw.average_score ?? null;
    return {
      total_completed_sessions: completed,
      completed_sessions: completed,
      average_overall_score: avg,
      average_score: avg,
      best_score: raw.best_score ?? null,
      hire_recommendations: raw.hire_recommendations ?? 0,
      dimension_averages: raw.dimension_averages,
    };
  },

  async listSessions(): Promise<InterviewSessionSummary[]> {
    const raw = await request<any[]>('GET', '/dashboard/sessions?limit=50');
    const list = (raw || []).map(normalizeSession);
    // Hydrate overall_score for completed sessions if backend list omits it
    const enriched = await Promise.all(
      list.map(async (s) => {
        if (s.status === 'completed' && s.overall_score == null) {
          try {
            const sum = await request<any>('GET', `/scoring/session/${s.id}/summary`);
            if (sum && typeof sum.avg_overall === 'number' && sum.avg_overall > 0) {
              return { ...s, overall_score: sum.avg_overall };
            }
          } catch {
            // ignore missing summary
          }
        }
        return s;
      }),
    );
    return enriched;
  },

  async listResumes(): Promise<ResumeSummary[]> {
    const raw = await request<any[]>('GET', '/resume/');
    return (raw || []).map(normalizeResume);
  },

  async uploadResume(file: File): Promise<ResumeSummary> {
    const fd = new FormData();
    fd.append('file', file);
    const raw = await upload<any>('/resume/upload', fd);
    return normalizeResume(raw);
  },

  deleteResume: (resumeId: string) => request<any>('DELETE', `/resume/${resumeId}`),

  async createInterview(payload: {
    resume_id?: string;
    target_role: string;
    job_description?: string;
    num_questions: number;
    fresher_mode?: boolean;
    interview_mode?: InterviewMode;
    difficulty_level?: DifficultyLevel;
  }): Promise<{ id: string; interview_mode: InterviewMode; difficulty_level: DifficultyLevel }> {
    const mode: InterviewMode = payload.interview_mode === 'hr' ? 'hr' : 'technical';
    const validDiffs: DifficultyLevel[] = ['easy', 'medium', 'hard', 'mixed'];
    const diff: DifficultyLevel =
      payload.difficulty_level && validDiffs.includes(payload.difficulty_level)
        ? payload.difficulty_level
        : 'medium';
    const jdParts: string[] = [];
    if (payload.fresher_mode) {
      jdParts.push('Fresher / entry-level candidate mode: emphasize fundamentals and academic projects.');
    }
    if (payload.job_description) jdParts.push(payload.job_description);
    const raw = await request<any>('POST', '/interview/sessions', {
      resume_id: payload.resume_id || null,
      job_role: payload.target_role,
      job_description: jdParts.join('\n\n'),
      total_questions: payload.num_questions,
      interview_mode: mode,
      difficulty_level: diff,
    });
    const id = String(raw.session_id || raw.id);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(`ai_iv_mode_${id}`, mode);
      sessionStorage.setItem(`ai_iv_diff_${id}`, diff);
    }
    return { id, interview_mode: mode, difficulty_level: diff };
  },

  async startInterview(sessionId: string): Promise<SessionStartResponse> {
    try {
      await request<any>('POST', `/interview/sessions/${sessionId}/start`, {});
    } catch {
      // Session may already be active; proceed to fetch its questions
    }
    const questions = await request<InterviewQuestion[]>('GET', `/interview/sessions/${sessionId}/questions`);
    const storedMode =
      typeof window !== 'undefined' ? (sessionStorage.getItem(`ai_iv_mode_${sessionId}`) as InterviewMode | null) : null;
    const storedDiff =
      typeof window !== 'undefined' ? (sessionStorage.getItem(`ai_iv_diff_${sessionId}`) as DifficultyLevel | null) : null;
    const inferredMode: InterviewMode =
      storedMode ||
      ((questions || []).length > 0 &&
      (questions || []).every((q) => ['hr', 'behavioral', 'situational'].includes((q.question_type || '').toLowerCase()))
        ? 'hr'
        : 'technical');
    return {
      session_id: sessionId,
      status: 'active',
      interview_mode: inferredMode,
      difficulty_level: storedDiff || undefined,
      questions: questions || [],
    };
  },

  async transcribeAudio(blob: Blob): Promise<{ text: string; duration_seconds?: number }> {
    const fd = new FormData();
    fd.append('file', blob, 'answer.webm');
    const raw = await upload<any>('/voice/transcribe', fd);
    return {
      text: raw.text || raw.transcript || '',
      duration_seconds: raw.duration_seconds,
    };
  },

  async evaluateAnswer(payload: {
    session_id: string;
    question_id: string;
    transcript: string;
    audio_duration_seconds?: number;
    interview_mode?: InterviewMode;
  }): Promise<EvaluationResponse> {
    const raw = await request<any>('POST', '/scoring/score-answer', {
      session_id: payload.session_id,
      question_id: payload.question_id,
      transcript: payload.transcript,
    });

    const accuracy = Number(raw.accuracy_score ?? 0);
    const clarity = Number(raw.clarity_score ?? 0);
    const depth = Number(raw.depth_score ?? 0);
    const relevance = Number(raw.relevance_score ?? 0);
    const overall = Number(raw.overall_score ?? (accuracy + clarity + depth + relevance) / 4);

    let followUpQuestion: string | null =
      raw.followup_text ?? raw.follow_up_question ?? raw.suggested_followup ?? null;
    let followUpTriggered = Boolean(raw.follow_up_triggered || (overall < 6.0 && followUpQuestion));

    if (overall < 6.0 && !followUpQuestion) {
      try {
        const fu = await request<any>('POST', `/interview/sessions/${payload.session_id}/followup`, {
          question_id: payload.question_id,
          overall_score: overall,
          accuracy_score: accuracy,
          clarity_score: clarity,
          depth_score: depth,
          relevance_score: relevance,
          candidate_answer: payload.transcript,
          interview_mode: payload.interview_mode || 'technical',
        });
        const generatedText = fu?.followup_text || fu?.follow_up_question || fu?.followup_question || fu?.question_text;
        if (generatedText) {
          followUpQuestion = generatedText;
          followUpTriggered = true;
        }
      } catch {
        // follow-up optional if backend unavailable
      }
    }

    if (overall >= 6.0) {
      followUpTriggered = false;
      followUpQuestion = null;
    }

    return {
      accuracy_score: accuracy,
      clarity_score: clarity,
      depth_score: depth,
      relevance_score: relevance,
      overall_score: overall,
      feedback: raw.feedback || raw.llm_feedback || 'Answer evaluated.',
      strengths: Array.isArray(raw.strengths) ? raw.strengths : [],
      improvements: Array.isArray(raw.improvements) ? raw.improvements : [],
      follow_up_triggered: followUpTriggered,
      follow_up_question: followUpQuestion,
    };
  },

  completeInterview: (sessionId: string) =>
    request<any>('POST', `/interview/sessions/${sessionId}/complete`, {}),

  abortInterview: (sessionId: string) =>
    request<any>('PATCH', `/interview/sessions/${sessionId}/abort`, {}),

  async getScorecard(sessionId: string): Promise<ScorecardResponse> {
    const [card, scores, summary, sessionInfo, questions] = await Promise.all([
      request<any>('GET', `/scorecard/${sessionId}`).catch(() => null),
      request<any[]>('GET', `/scoring/session/${sessionId}`).catch(() => []),
      request<any>('GET', `/scoring/session/${sessionId}/summary`).catch(() => null),
      request<any>('GET', `/interview/sessions/${sessionId}`).catch(() => null),
      request<any[]>('GET', `/interview/sessions/${sessionId}/questions`).catch(() => []),
    ]);

    if (!card && (!scores || scores.length === 0) && !sessionInfo) {
      throw new Error('Scorecard is not available for this session yet.');
    }

    const qMap = new Map<string, any>();
    for (const q of questions || []) {
      qMap.set(String(q.id), q);
    }

    const avgAcc = Number(card?.avg_accuracy ?? summary?.avg_accuracy ?? 0);
    const avgCla = Number(card?.avg_clarity ?? summary?.avg_clarity ?? 0);
    const avgDep = Number(card?.avg_depth ?? summary?.avg_depth ?? 0);
    const avgRel = Number(card?.avg_relevance ?? summary?.avg_relevance ?? 0);
    const overall = Number(
      card?.overall_score ??
        summary?.avg_overall ??
        ((scores || []).length
          ? (scores || []).reduce((acc, s) => acc + Number(s.overall_score ?? 0), 0) / scores.length
          : 0),
    );

    const deriveRecommendation = (score: number) => {
      if (score >= 8.2) return 'Strong Hire';
      if (score >= 6.8) return 'Hire';
      if (score >= 5.0) return 'Borderline';
      return 'Needs Practice';
    };

    const collectedStrengths: string[] = [];
    const collectedImprovements: string[] = [];
    for (const s of scores || []) {
      if (Array.isArray(s.strengths)) collectedStrengths.push(...s.strengths);
      if (Array.isArray(s.improvements)) collectedImprovements.push(...s.improvements);
    }

    const strengths =
      Array.isArray(card?.strengths) && card.strengths.length > 0
        ? card.strengths
        : Array.from(new Set(collectedStrengths)).slice(0, 5);

    const improvements =
      Array.isArray(card?.improvements) && card.improvements.length > 0
        ? card.improvements
        : Array.from(new Set(collectedImprovements)).slice(0, 5);

    const roleName = sessionInfo?.job_role || card?.target_role || 'Technical mock interview';
    const synthesizedSummary =
      overall > 0
        ? `Evaluated ${(scores || []).length} answered ${(scores || []).length === 1 ? 'question' : 'questions'} for ${roleName} with an overall score of ${overall.toFixed(1)} out of 10 across Accuracy (${avgAcc.toFixed(1)}), Clarity (${avgCla.toFixed(1)}), Depth (${avgDep.toFixed(1)}), and Relevance (${avgRel.toFixed(1)}).`
        : `Session for ${roleName} is recorded. Complete and submit answers to populate four-dimension scores.`;

    const breakdown: ScorecardQuestionItem[] =
      (scores || []).length > 0
        ? (scores || []).map((s: any, i: number) => {
            const matchedQ = qMap.get(String(s.question_id)) || (questions || [])[i];
            return {
              question_text: s.question_text || matchedQ?.question_text || `Question ${i + 1}`,
              question_type: matchedQ?.question_type,
              difficulty: matchedQ?.difficulty,
              transcript: s.transcript,
              accuracy_score: s.accuracy_score != null ? Number(s.accuracy_score) : undefined,
              clarity_score: s.clarity_score != null ? Number(s.clarity_score) : undefined,
              depth_score: s.depth_score != null ? Number(s.depth_score) : undefined,
              relevance_score: s.relevance_score != null ? Number(s.relevance_score) : undefined,
              overall_score: Number(s.overall_score ?? 0),
              feedback: s.llm_feedback || s.feedback,
            };
          })
        : (questions || []).map((q: any, i: number) => ({
            question_text: q.question_text || `Question ${i + 1}`,
            question_type: q.question_type,
            difficulty: q.difficulty,
            overall_score: undefined,
            feedback: 'Not answered yet.',
          }));

    return {
      id: card?.id,
      session_id: sessionId,
      target_role: roleName,
      created_at: sessionInfo?.created_at,
      completed_at: sessionInfo?.completed_at,
      overall_score: Number(overall.toFixed(2)),
      recommendation: card?.recommendation || deriveRecommendation(overall),
      executive_summary: card?.session_summary || card?.executive_summary || synthesizedSummary,
      pdf_available: Boolean(card?.pdf_s3_key),
      is_synthesized: !card,
      dimension_averages: {
        accuracy: Number(avgAcc.toFixed(2)),
        clarity: Number(avgCla.toFixed(2)),
        depth: Number(avgDep.toFixed(2)),
        relevance: Number(avgRel.toFixed(2)),
      },
      key_strengths:
        strengths.length > 0
          ? strengths
          : ['Answers aligned with the target role and resume context.'],
      areas_for_improvement:
        improvements.length > 0
          ? improvements
          : ['Add concrete trade-offs, failure modes, and measurable impact on technical follow-ups.'],
      question_breakdown: breakdown,
    };
  },

  async downloadPdf(sessionId: string): Promise<void> {
    const blob = await downloadBlob(`/scorecard/${sessionId}/pdf`);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ai-interviewer-scorecard-${sessionId.slice(0, 8)}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
