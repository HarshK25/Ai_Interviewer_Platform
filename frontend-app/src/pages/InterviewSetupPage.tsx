import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Code2, Gauge, Mic, Users, Video, Wifi } from 'lucide-react';
import { api, DifficultyLevel, InterviewMode, ResumeSummary } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Badge, Button, Card, PageMotion, Switch, ThemeSelect } from '@/components/ui/Primitives';

const PRESET_ROLES = [
  'Backend Python Engineer',
  'Full-Stack React & FastAPI Developer',
  'Machine Learning Engineer',
  'Software Engineer (Fresher)',
  'Frontend React Engineer',
  'Data Engineer',
];

const DIFFICULTY_OPTIONS: { value: DifficultyLevel; label: string; meta: string }[] = [
  { value: 'easy', label: 'Easy', meta: 'Fundamentals & fresher' },
  { value: 'medium', label: 'Medium', meta: 'Practical & project depth' },
  { value: 'hard', label: 'Hard', meta: 'Advanced & edge cases' },
  { value: 'mixed', label: 'Mixed', meta: 'Easy to hard ramp' },
];

const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  mixed: 'Mixed',
};

const INTERVIEW_MODES: {
  id: InterviewMode;
  title: string;
  subtitle: string;
  icon: typeof Code2;
}[] = [
  {
    id: 'technical',
    title: 'Technical interview',
    subtitle: 'Resume projects, coding concepts, APIs, databases, and debugging.',
    icon: Code2,
  },
  {
    id: 'hr',
    title: 'HR interview',
    subtitle: 'Introduction, strengths, teamwork, conflict handling, deadlines, and career goals.',
    icon: Users,
  },
];

export function InterviewSetupPage() {
  const navigate = useNavigate();
  const { setActiveSession } = useAuth();
  const { notify } = useToast();

  const [interviewMode, setInterviewMode] = useState<InterviewMode>('technical');
  const [difficultyLevel, setDifficultyLevel] = useState<DifficultyLevel>('medium');
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [resumeId, setResumeId] = useState('');
  const [role, setRole] = useState('Backend Python Engineer');
  const [jd, setJd] = useState('');
  const [numQ, setNumQ] = useState(5);
  const [fresherMode, setFresherMode] = useState(false);
  const [starting, setStarting] = useState(false);

  const handleDifficultyChange = (value: string) => {
    const next = value as DifficultyLevel;
    setDifficultyLevel(next);
    if (next === 'hard' && fresherMode) {
      setFresherMode(false);
    }
  };

  const handleFresherToggle = (checked: boolean) => {
    setFresherMode(checked);
    if (checked) {
      setDifficultyLevel('easy');
    }
  };

  const [micState, setMicState] = useState<'idle' | 'ok' | 'err'>('idle');
  const [camState, setCamState] = useState<'idle' | 'ok' | 'err'>('idle');

  useEffect(() => {
    api
      .listResumes()
      .then((list) => {
        setResumes(list);
        if (list.length > 0) setResumeId(list[0].id);
      })
      .catch(() => {});
  }, []);

  const checkDevice = async (kind: 'mic' | 'cam') => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(
        kind === 'mic' ? { audio: true } : { video: true },
      );
      stream.getTracks().forEach((t) => t.stop());
      if (kind === 'mic') setMicState('ok');
      else setCamState('ok');
      notify(`${kind === 'mic' ? 'Microphone' : 'Camera'} ready.`, 'success');
    } catch {
      if (kind === 'mic') setMicState('err');
      else setCamState('err');
      notify(`Could not access ${kind === 'mic' ? 'microphone' : 'camera'}.`, 'error');
    }
  };

  const launch = async () => {
    setStarting(true);
    // Request browser fullscreen directly inside user click gesture
    document.documentElement.requestFullscreen?.().catch(() => {});
    try {
      const created = await api.createInterview({
        resume_id: resumeId || undefined,
        target_role: role.trim() || 'Software Engineer',
        job_description: jd.trim() || undefined,
        num_questions: numQ,
        fresher_mode: fresherMode,
        interview_mode: interviewMode,
        difficulty_level: difficultyLevel,
      });
      const started = await api.startInterview(created.id);
      setActiveSession({ ...started, interview_mode: interviewMode, difficulty_level: difficultyLevel });
      navigate(`/interview/${created.id}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to start interview.', 'error');
    } finally {
      setStarting(false);
    }
  };

  return (
    <PageMotion className="space-y-8">
      <div>
        <h1 className="t-h2">Configure interview</h1>
        <p className="mt-1.5 text-[16px] text-[var(--p-muted)]">
          Choose Technical or HR mode, select your indexed resume, and enter the full-screen voice studio.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-8 space-y-6">
          {/* Two Interview Modes: Technical vs HR */}
          <div>
            <div className="text-[14px] font-medium text-[var(--p-ink)] mb-2.5">Interview mode</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Interview mode">
              {INTERVIEW_MODES.map((m) => {
                const Icon = m.icon;
                const active = interviewMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setInterviewMode(m.id)}
                    className={`rounded-[14px] border p-4 text-left transition-colors ${
                      active
                        ? 'border-[var(--p-accent)] bg-[color-mix(in_oklab,var(--p-accent)_10%,transparent)]'
                        : 'border-[var(--p-line-strong)] bg-[var(--p-bg)] hover:bg-[var(--p-hover-fill)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2.5 text-[15px] font-medium text-[var(--p-ink)]">
                        <Icon
                          className={`h-4 w-4 ${active ? 'text-[var(--p-accent)]' : 'text-[var(--p-muted)]'}`}
                        />
                        {m.title}
                      </span>
                      {active && (
                        <span className="h-5 w-5 rounded-full bg-[var(--p-accent)] text-[var(--p-accent-ink)] grid place-items-center shrink-0">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-[13px] leading-[1.45] text-[var(--p-muted)]">{m.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="setup-resume" className="block text-[14px] font-medium text-[var(--p-ink)] mb-1.5">
                Indexed resume
              </label>
              {resumes.length > 0 ? (
                <ThemeSelect
                  id="setup-resume"
                  value={resumeId}
                  onChange={setResumeId}
                  options={resumes.map((r) => ({
                    value: r.id,
                    label: r.filename,
                    meta: `${(r.skills || []).length} skills`,
                  }))}
                />
              ) : (
                <div className="flex items-center justify-between rounded-[10px] border border-[var(--p-line-strong)] px-4 py-3 text-[15px]">
                  <span className="text-[var(--p-muted)]">No resume uploaded yet.</span>
                  <Button size="sm" variant="secondary" onClick={() => navigate('/upload')}>
                    Upload resume
                  </Button>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="setup-difficulty" className="block text-[14px] font-medium text-[var(--p-ink)] mb-1.5">
                Question level
              </label>
              <ThemeSelect
                id="setup-difficulty"
                value={difficultyLevel}
                onChange={handleDifficultyChange}
                options={DIFFICULTY_OPTIONS}
              />
            </div>
          </div>

          <div>
            <label htmlFor="setup-role" className="block text-[14px] font-medium text-[var(--p-ink)] mb-1.5">
              Target role
            </label>
            <input
              id="setup-role"
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Backend Python Engineer"
              className="ts-input"
            />
            <div className="flex flex-wrap gap-2 mt-3">
              {PRESET_ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  className={`rounded-full border px-3 py-1 text-[13px] font-medium transition-colors ${
                    role === r
                      ? 'border-[var(--p-accent)] text-[var(--p-accent)] bg-[color-mix(in_oklab,var(--p-accent)_10%,transparent)]'
                      : 'border-[var(--p-line)] text-[var(--p-muted)] hover:text-[var(--p-ink)] hover:border-[var(--p-line-strong)]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="setup-jd" className="block text-[14px] font-medium text-[var(--p-ink)] mb-1.5">
              Job description or focus notes (optional)
            </label>
            <textarea
              id="setup-jd"
              rows={3}
              value={jd}
              onChange={(e) => setJd(e.target.value)}
              placeholder={
                interviewMode === 'hr'
                  ? 'Add company values, role level, or HR topics you want to practice…'
                  : 'Paste requirements or tech stack details to focus technical questions…'
              }
              className="ts-textarea"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2 border-t border-[var(--p-line)]">
            <div>
              <div className="text-[14px] font-medium text-[var(--p-ink)] mb-2">Question count</div>
              <div className="flex items-center gap-2">
                {[3, 5, 8, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setNumQ(n)}
                    className={`h-10 w-12 rounded-[10px] border font-mono text-[14px] font-medium transition-colors ${
                      numQ === n
                        ? 'border-[var(--p-accent)] bg-[var(--p-accent)] text-[var(--p-accent-ink)]'
                        : 'border-[var(--p-line-strong)] text-[var(--p-ink)] hover:bg-[var(--p-hover-fill)]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-[14px] font-medium text-[var(--p-ink)]">Fresher Mode</div>
                <p className="text-[13px] text-[var(--p-muted)] mt-0.5">
                  {interviewMode === 'hr'
                    ? 'Focuses on campus projects, internships, and entry-level HR rounds'
                    : 'Focuses on fundamentals and academic projects'}
                </p>
              </div>
              <Switch checked={fresherMode} onChange={handleFresherToggle} label="Toggle Fresher Mode" />
            </div>
          </div>
        </Card>

        {/* Right Readiness Column */}
        <div className="lg:col-span-4 space-y-6">
          <Card className="space-y-5">
            <div>
              <h2 className="t-card-title text-[18px]">Studio readiness</h2>
              <p className="text-[14px] text-[var(--p-muted)] mt-1">
                Verify microphone and local camera before starting
              </p>
            </div>

            <div className="ts-rows">
              <div className="py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-[15px]">
                  {interviewMode === 'hr' ? (
                    <Users className="h-4 w-4 text-[var(--p-accent)]" />
                  ) : (
                    <Code2 className="h-4 w-4 text-[var(--p-accent)]" />
                  )}
                  <span>Mode</span>
                </div>
                <Badge variant="accent">
                  {interviewMode === 'hr' ? 'HR interview' : 'Technical interview'}
                </Badge>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-[15px]">
                  <Gauge className="h-4 w-4 text-[var(--p-accent)]" />
                  <span>Level</span>
                </div>
                <Badge variant={difficultyLevel === 'hard' ? 'warn' : difficultyLevel === 'easy' ? 'ok' : 'neutral'}>
                  {DIFFICULTY_LABELS[difficultyLevel]}
                </Badge>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-[15px]">
                  <Mic className="h-4 w-4 text-[var(--p-accent)]" />
                  <span>Microphone</span>
                </div>
                {micState === 'ok' ? (
                  <Badge variant="ok">
                    <Check className="h-3 w-3" /> Ready
                  </Badge>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => checkDevice('mic')}>
                    Test mic
                  </Button>
                )}
              </div>

              <div className="py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-[15px]">
                  <Video className="h-4 w-4 text-[var(--p-accent)]" />
                  <span>Local camera</span>
                </div>
                {camState === 'ok' ? (
                  <Badge variant="ok">
                    <Check className="h-3 w-3" /> Ready
                  </Badge>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => checkDevice('cam')}>
                    Test cam
                  </Button>
                )}
              </div>

              <div className="py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-[15px]">
                  <Wifi className="h-4 w-4 text-[var(--p-ok)]" />
                  <span>API connection</span>
                </div>
                <Badge variant="ok">Online</Badge>
              </div>
            </div>

            <Button onClick={launch} loading={starting} arrow className="w-full">
              Start {interviewMode === 'hr' ? 'HR' : 'technical'} interview
            </Button>
          </Card>
        </div>
      </div>
    </PageMotion>
  );
}
