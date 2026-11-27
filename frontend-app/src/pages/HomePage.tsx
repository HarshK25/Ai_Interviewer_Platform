import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Check, FileText, Mic, Video } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Primitives';
import { TasteEffect } from '@/components/taste/TasteEffect';
import { TasteDiagram } from '@/components/taste/TasteDiagram';

const PIPELINE_DIAGRAM = {
  layout: 'lanes',
  alt: 'Resume PDF or DOCX enters ChromaDB RAG, Whisper speech transcription, and Groq evaluation to produce four-dimension scores, adaptive follow-ups, and PDF scorecards.',
  ground: 'dots glow',
  motion: { cycle: 3.4, pulse: 'comet' },
  input: { label: 'Resume PDF / DOCX', icon: 'ui:file-text', sub: 'ChromaDB RAG' },
  core: { label: 'AI Interviewer', icon: 'ui:bot', sub: 'Whisper · Groq' },
  lanes: [
    { label: '4D Rubric Score', icon: 'ui:sliders', done: true, sub: '0–10 per answer' },
    { label: 'Adaptive Follow-Up', icon: 'ui:message-square', done: true, sub: 'Triggers under 5.0' },
    { label: 'PDF Scorecard', icon: 'ui:file-text', done: true, sub: 'Download or email' },
  ],
};

const FAQS = [
  {
    q: 'Does the camera preview record or upload video?',
    a: 'No. The webcam feed renders strictly inside your local browser via MediaDevices and is never uploaded or stored on the server.',
  },
  {
    q: 'How are questions matched to my resume?',
    a: 'Uploaded PDF and DOCX resumes are parsed for skills, experience, and education, then indexed in ChromaDB so every question references projects you actually listed.',
  },
  {
    q: 'When does an adaptive follow-up question trigger?',
    a: 'Each answer is scored across Accuracy, Clarity, Depth, and Relevance. Whenever technical depth drops below 5.0 out of 10, the interviewer generates one focused follow-up.',
  },
  {
    q: 'What changes when Fresher Mode is enabled?',
    a: 'Questions stay grounded in academic projects, internships, and core fundamentals rather than senior distributed-systems architecture.',
  },
];

const PAINTING_PALETTE = { bg: '#a3b0b6', accent: '#c49a6c' };
const PAINTING_PARAMS = {
  blur: 1,
  brush: 0.35,
  slope: 0,
  hillY: 0.3,
  horizon: 0.62,
  calm: 0.2,
  calmX: 0.5,
  calmY: 0.85,
  drift: 0,
  side: 1,
};

const SAND_PALETTE = { bg: '#d9ccb7', surface: '#e9e0d2', ink: '#2a2622', muted: '#6f675c', accent: '#a8794a' };
const SKY_PALETTE = { bg: '#c6d3df', surface: '#d6e0e9', ink: '#25303a', muted: '#5d6873', accent: '#3f6a92' };
const SAGE_PALETTE = { bg: '#cdd6c6', surface: '#dce3d6', ink: '#262d24', muted: '#5f6a5a', accent: '#6c8e63' };

const STILL_MESH = { speed: 0, calm: 0.2, calmX: 0.5, calmY: 0.92, tint: 0.6, relief: 0.35 };
const STILL_GRAIN = { speed: 0, grainMotion: 0, calm: 0.2, calmX: 0.35, calmY: 0.9, tint: 0.6, contrast: 0.55 };

export function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const primaryAction = () => navigate(user ? '/dashboard' : '/register');

  return (
    <div className="bg-[var(--p-bg)] text-[var(--p-ink)]">
      {/* Screen 1: Dealt "centred" hero (x.ai layout: quiet pill, centered H1, two buttons, lit painterly frame with real product UI) */}
      <section
        aria-labelledby="hero-h"
        className="min-h-[calc(100svh-var(--nav-h))] flex flex-col justify-between pt-12 sm:pt-14 pb-0"
      >
        <div className="ts-wrap flex flex-col flex-1 justify-between">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto max-w-[780px] text-center flex flex-col items-center"
          >
            <a
              href="#capabilities"
              className="inline-flex items-center gap-2.5 h-8 px-3.5 rounded-full border border-[var(--p-line-strong)] bg-[var(--p-surface)] text-[13px] font-medium text-[var(--p-ink)] no-underline hover:border-[var(--p-accent)] transition-colors"
            >
              <span>Resume RAG + Whisper STT</span>
              <span className="text-[var(--p-muted)]">4D rubric scoring</span>
            </a>

            <h1 id="hero-h" className="t-hero mt-5 max-w-[17ch]">
              <span className="ts-mark align-middle mr-2.5 -mt-1.5" aria-hidden="true" />
              Mock interviews built from your resume
            </h1>

            <p className="mt-4 max-w-[54ch] text-[18px] sm:text-[20px] leading-[1.5] text-[var(--p-muted)]">
              Upload a PDF or DOCX resume, speak through technical and behavioral questions in a live voice studio, and review four-dimension scoring with adaptive follow-ups.
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Button onClick={primaryAction} arrow>
                {user ? 'Open dashboard' : 'Start mock interview'}
              </Button>
              <Button variant="secondary" onClick={() => navigate(user ? '/setup' : '/login')}>
                {user ? 'Configure session' : 'Sign in to workspace'}
              </Button>
            </div>
          </motion.div>

          {/* Hero visual frame: luminous painterly-landscape WebGL studio ground holding real dark interview UI, fading smoothly over bottom 18% */}
          <motion.div
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.85, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="mt-9 ts-fade-bottom"
          >
            <TasteEffect
              effect="painterly-landscape"
              seed={7}
              palette={PAINTING_PALETTE}
              params={PAINTING_PARAMS}
              fallbackClass="ts-ground-painting"
              className="ts-panel rounded-t-[20px] rounded-b-none px-4 sm:px-10 pt-7 sm:pt-9 pb-0 min-h-[340px] sm:min-h-[380px] flex justify-center items-start"
            >
              <div
                role="img"
                aria-label="Live AI Interviewer session window showing resume-grounded question, transcript, and four-dimension scores"
                className="ts-frag-win relative z-10 w-full max-w-[920px] overflow-hidden"
              >
                {/* Window bar */}
                <div className="flex items-center justify-between px-4 h-11 border-b border-white/[0.08] text-[13px]">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1.5" aria-hidden="true">
                      <i className="h-2.5 w-2.5 rounded-full bg-white/20 block" />
                      <i className="h-2.5 w-2.5 rounded-full bg-white/20 block" />
                      <i className="h-2.5 w-2.5 rounded-full bg-white/20 block" />
                    </span>
                    <span className="text-[#e9edf3] font-medium">Backend Python Engineer</span>
                    <span className="text-[#8891a1]">Question 2 of 5</span>
                  </div>
                  <span className="hidden sm:inline font-mono text-[12px] text-[#8891a1]">
                    ChromaDB · Whisper · Groq
                  </span>
                </div>

                {/* Window split body */}
                <div className="grid grid-cols-1 md:grid-cols-[248px_1fr]">
                  {/* Left rounds list */}
                  <div className="hidden md:block border-r border-white/[0.07] p-3 space-y-1.5 text-[13px]">
                    <div className="px-2.5 py-1.5 text-[12px] font-medium text-[#8891a1]">
                      Session rounds
                    </div>
                    {[
                      { title: 'Async FastAPI & DB pools', tag: 'Scored 8.4', active: false },
                      { title: 'Background task retries', tag: 'Active · Q2', active: true },
                      { title: 'ChromaDB retrieval tuning', tag: 'Queued', active: false },
                      { title: 'Incident post-mortem', tag: 'Behavioral', active: false },
                    ].map((row) => (
                      <div
                        key={row.title}
                        className={`rounded-[9px] px-2.5 py-2 ${
                          row.active ? 'bg-white/[0.08] text-[#e9edf3]' : 'text-[#9aa3b2]'
                        }`}
                      >
                        <div className="font-medium truncate">{row.title}</div>
                        <div className="text-[12px] text-[#8891a1] mt-0.5 font-mono">{row.tag}</div>
                      </div>
                    ))}
                  </div>

                  {/* Right live exchange */}
                  <div className="p-5 sm:p-6 space-y-4 text-left">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-mono text-[#8891a1]">
                      <span className="text-[#5ab9fc]">Matched resume skill · FastAPI, SQLAlchemy 2.0</span>
                      <span>Elapsed 01:42 · 134 WPM</span>
                    </div>

                    <p className="text-[16px] sm:text-[17px] leading-[1.45] font-medium text-[#e9edf3]">
                      In your FastAPI service, how did you isolate async database sessions from background worker retries?
                    </p>

                    <div className="rounded-[10px] bg-white/[0.04] border border-white/[0.07] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#c6cedb]">
                      “Each request uses an async session scoped through dependency injection, while background jobs open their own engine pool and write idempotency keys before committing…”
                    </div>

                    {/* 4D rubric strip */}
                    <div className="grid grid-cols-4 gap-2.5 pt-1">
                      {[
                        { label: 'Accuracy', value: '8.4', tone: '#58c996' },
                        { label: 'Clarity', value: '7.9', tone: '#5ab9fc' },
                        { label: 'Depth', value: '4.6', tone: '#e0a958' },
                        { label: 'Relevance', value: '8.1', tone: '#e9edf3' },
                      ].map((m) => (
                        <div
                          key={m.label}
                          className="rounded-[9px] bg-white/[0.04] border border-white/[0.07] px-3 py-2"
                        >
                          <div className="font-mono text-[16px] font-medium tabular" style={{ color: m.tone }}>
                            {m.value}
                          </div>
                          <div className="text-[12px] text-[#8891a1] mt-0.5">{m.label}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </TasteEffect>
          </motion.div>
        </div>
      </section>

      {/* Screen 2: 2x2 Lit-Panel Feature Grid (references/cards.md: card > lit studio panel > cropped real dark UI) */}
      <section id="capabilities" className="py-24 sm:py-28">
        <div className="ts-wrap">
          <div className="max-w-[740px] mb-12">
            <h2 className="t-h2">
              Every round reads your work.{' '}
              <span className="text-[var(--p-muted)]">
                Built for spoken technical and behavioral practice.
              </span>
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Card 1 — Sand grain-gradient panel + Resume RAG parser UI */}
            <article className="ts-card p-7 sm:p-8 flex flex-col justify-between overflow-hidden">
              <div className="mb-7">
                <h3 className="t-card-title">Reads your resume before asking</h3>
                <p className="t-card-body mt-2 max-w-[44ch]">
                  Parses PDF and DOCX resumes into skills, roles, and project chunks inside ChromaDB so questions stay specific to your background.
                </p>
              </div>
              <TasteEffect
                effect="grain-gradient"
                seed={31}
                palette={SAND_PALETTE}
                params={STILL_GRAIN}
                fallbackClass="ts-ground-sand"
                className="ts-panel h-[268px] -mb-8 rounded-b-none pt-7 px-6"
              >
                <div className="ts-frag-win relative z-10 p-4 space-y-3 text-[13px]">
                  <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
                    <span className="flex items-center gap-2 font-medium text-[#e9edf3]">
                      <FileText className="h-4 w-4 text-[#5ab9fc]" />
                      Candidate_Resume.pdf
                    </span>
                    <span className="font-mono text-[12px] text-[#58c996]">Indexed</span>
                  </div>
                  {[
                    { name: 'Skills extracted', meta: 'Python · FastAPI · PostgreSQL · React' },
                    { name: 'ChromaDB embeddings', meta: '14 project chunks stored' },
                    { name: 'Question grounding', meta: '5 tailored rounds ready' },
                  ].map((item) => (
                    <div key={item.name} className="flex items-center justify-between py-1">
                      <div>
                        <div className="text-[#e9edf3] font-medium">{item.name}</div>
                        <div className="text-[#8891a1] text-[12px]">{item.meta}</div>
                      </div>
                      <span className="h-5 w-5 rounded-full bg-[#58c996]/15 text-[#58c996] grid place-items-center">
                        <Check className="h-3 w-3" />
                      </span>
                    </div>
                  ))}
                </div>
              </TasteEffect>
            </article>

            {/* Card 2 — Painting panel + 4-Dimension Rubric UI */}
            <article className="ts-card p-7 sm:p-8 flex flex-col justify-between overflow-hidden">
              <div className="mb-7">
                <h3 className="t-card-title">Scores every answer on four dimensions</h3>
                <p className="t-card-body mt-2 max-w-[44ch]">
                  Evaluates accuracy, clarity, technical depth, and relevance after each spoken answer with concrete strengths and gaps.
                </p>
              </div>
              <TasteEffect
                effect="painterly-landscape"
                seed={12}
                palette={PAINTING_PALETTE}
                params={PAINTING_PARAMS}
                fallbackClass="ts-ground-painting"
                className="ts-panel h-[268px] -mb-8 rounded-b-none pt-7 px-6"
              >
                <div className="ts-frag-win relative z-10 p-4 space-y-3 text-[13px]">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#e9edf3]">Answer evaluation</span>
                    <span className="font-mono text-[14px] text-[#5ab9fc] tabular">7.8 / 10</span>
                  </div>
                  {[
                    { dim: 'Accuracy', score: 8.6, w: '86%' },
                    { dim: 'Clarity', score: 8.1, w: '81%' },
                    { dim: 'Depth', score: 6.4, w: '64%' },
                    { dim: 'Relevance', score: 8.2, w: '82%' },
                  ].map((d) => (
                    <div key={d.dim} className="space-y-1">
                      <div className="flex justify-between text-[12px]">
                        <span className="text-[#c6cedb]">{d.dim}</span>
                        <span className="font-mono text-[#e9edf3] tabular">{d.score.toFixed(1)}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                        <div className="h-full rounded-full bg-[#5ab9fc]" style={{ width: d.w }} />
                      </div>
                    </div>
                  ))}
                </div>
              </TasteEffect>
            </article>

            {/* Card 3 — Sky gradient-mesh panel + Adaptive Follow-Up UI */}
            <article className="ts-card p-7 sm:p-8 flex flex-col justify-between overflow-hidden">
              <div className="mb-7">
                <h3 className="t-card-title">Probes shallow answers automatically</h3>
                <p className="t-card-body mt-2 max-w-[44ch]">
                  Whenever technical depth scores under 5.0, the interviewer asks one targeted follow-up to test real understanding before moving on.
                </p>
              </div>
              <TasteEffect
                effect="gradient-mesh"
                seed={14}
                palette={SKY_PALETTE}
                params={STILL_MESH}
                fallbackClass="ts-ground-sky"
                className="ts-panel h-[268px] -mb-8 rounded-b-none pt-7 px-6"
              >
                <div className="ts-frag-win relative z-10 p-4 space-y-3 text-[13px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#e0a958] font-medium">Adaptive follow-up triggered</span>
                    <span className="font-mono text-[12px] text-[#8891a1]">Depth 4.6 &lt; 5.0</span>
                  </div>
                  <div className="rounded-[9px] bg-white/[0.04] border border-white/[0.07] p-3 text-[#e9edf3] leading-relaxed">
                    You mentioned adding Redis caching. How did you handle cache invalidation when database writes failed mid-transaction?
                  </div>
                  <div className="flex items-center gap-2 text-[12px] text-[#8891a1]">
                    <Mic className="h-3.5 w-3.5 text-[#5ab9fc]" />
                    <span>Listening for follow-up response…</span>
                  </div>
                </div>
              </TasteEffect>
            </article>

            {/* Card 4 — Sage gradient-mesh panel + Live Voice & Local Camera Studio UI */}
            <article className="ts-card p-7 sm:p-8 flex flex-col justify-between overflow-hidden">
              <div className="mb-7">
                <h3 className="t-card-title">Keeps webcam preview strictly on device</h3>
                <p className="t-card-body mt-2 max-w-[44ch]">
                  Speak naturally with Whisper transcription, read-aloud TTS, speaking pace metrics, and a local-only camera preview that never uploads video.
                </p>
              </div>
              <TasteEffect
                effect="gradient-mesh"
                seed={21}
                palette={SAGE_PALETTE}
                params={STILL_MESH}
                fallbackClass="ts-ground-sage"
                className="ts-panel h-[268px] -mb-8 rounded-b-none pt-7 px-6"
              >
                <div className="ts-frag-win relative z-10 p-4 space-y-3.5 text-[13px]">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-medium text-[#e9edf3]">
                      <Video className="h-4 w-4 text-[#5ab9fc]" />
                      Local studio controls
                    </span>
                    <span className="font-mono text-[12px] text-[#8891a1]">01:42 · 134 WPM</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-[9px] bg-white/[0.04] border border-white/[0.07] p-3">
                      <div className="text-[#8891a1] text-[12px]">Voice capture</div>
                      <div className="text-[#e9edf3] font-medium mt-1">Whisper STT active</div>
                    </div>
                    <div className="rounded-[9px] bg-white/[0.04] border border-white/[0.07] p-3">
                      <div className="text-[#8891a1] text-[12px]">Camera privacy</div>
                      <div className="text-[#58c996] font-medium mt-1">Local only · no upload</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 h-7 px-2" aria-hidden="true">
                    {[18, 34, 52, 74, 46, 86, 62, 42, 78, 92, 54, 38, 66, 48, 30, 58, 44, 26].map(
                      (h, idx) => (
                        <span
                          key={idx}
                          className="flex-1 rounded-full bg-[#5ab9fc]/75"
                          style={{ height: `${h}%` }}
                        />
                      ),
                    )}
                  </div>
                </div>
              </TasteEffect>
            </article>
          </div>
        </div>
      </section>

      {/* Screen 3: Real Pulsing TasteDiagram Architecture Section */}
      <section id="pipeline" className="py-24 border-t border-[var(--p-line)]">
        <div className="ts-wrap">
          <div className="max-w-[720px] mb-10">
            <h2 className="t-h2">
              How an interview runs from resume to scorecard
            </h2>
          </div>

          <div className="ts-card p-4 sm:p-6 overflow-hidden">
            <div className="relative min-h-[300px] sm:min-h-[330px] rounded-[12px] bg-[var(--p-bg)] border border-[var(--p-line)] overflow-hidden">
              <TasteDiagram spec={PIPELINE_DIAGRAM} className="h-[310px] sm:h-[330px]" />
            </div>
          </div>
        </div>
      </section>

      {/* Screen 4: Open FAQ (references/system.md: FAQs open in full, no accordions) */}
      <section id="questions" className="py-24 border-t border-[var(--p-line)]">
        <div className="ts-wrap">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-5">
              <h2 className="t-h2">Common questions</h2>
              <p className="mt-3 text-[16px] text-[var(--p-muted)] max-w-[36ch]">
                How resume indexing, local camera preview, and scoring behave during a live session.
              </p>
            </div>
            <div className="lg:col-span-7 ts-rows">
              {FAQS.map((item) => (
                <div key={item.q} className="py-6 first:pt-0">
                  <h3 className="text-[18px] font-medium text-[var(--p-ink)]">{item.q}</h3>
                  <p className="mt-2 text-[16px] leading-[1.6] text-[var(--p-ink-84)]">{item.a}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Closing CTA + Footer (references/layout-v4.md: close and footer in one section) */}
      <footer className="border-t border-[var(--p-line)] bg-[var(--p-surface)] py-20">
        <div className="ts-wrap space-y-16">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <h2 className="t-h2">Practice with your own resume</h2>
              <p className="mt-2 text-[16px] text-[var(--p-muted)]">
                Upload a PDF or DOCX and run a full voice mock interview in minutes.
              </p>
            </div>
            <Button size="xl" onClick={primaryAction} arrow>
              {user ? 'Open dashboard' : 'Start mock interview'}
            </Button>
          </div>

          <div className="pt-8 border-t border-[var(--p-line)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[14px] text-[var(--p-muted)]">
            <div className="flex items-center gap-2.5 text-[var(--p-ink)]">
              <span className="ts-mark" aria-hidden="true" />
              <span className="font-display font-medium">AI Interviewer</span>
            </div>
            <div className="flex items-center gap-6">
              <span>FastAPI · ChromaDB · Whisper · Groq</span>
              <span>© {new Date().getFullYear()} AI Interviewer</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
