import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Keyboard,
  Maximize2,
  Mic,
  Minimize2,
  Send,
  Square,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api, EvaluationResponse, InterviewQuestion, SessionStartResponse } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { formatTimer } from '@/lib/utils';
import { Badge, Button, Card, PageMotion } from '@/components/ui/Primitives';
import { LiveWaveform } from '@/components/interview/LiveWaveform';
import { ConfettiBurst } from '@/components/interview/ConfettiBurst';
import { TasteEffect } from '@/components/taste/TasteEffect';

type StudioState = 'idle' | 'speaking' | 'listening' | 'transcribing' | 'evaluating' | 'scored';

export function LiveInterviewPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { activeSession, setActiveSession } = useAuth();
  const { autoTts } = useTheme();
  const { notify } = useToast();

  const [session, setSession] = useState<SessionStartResponse | null>(activeSession);
  const [qIdx, setQIdx] = useState(0);
  const [followUpText, setFollowUpText] = useState<string | null>(null);
  const [studioState, setStudioState] = useState<StudioState>('idle');

  const [elapsedSec, setElapsedSec] = useState(0);
  const [recSec, setRecSec] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [audioStream, setAudioStream] = useState<MediaStream | null>(null);

  const [transcript, setTranscript] = useState('');
  const [showTextInput, setShowTextInput] = useState(false);
  const [evaluation, setEvaluation] = useState<EvaluationResponse | null>(null);
  const [completing, setCompleting] = useState(false);
  const [finished, setFinished] = useState(false);

  const [camActive, setCamActive] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement),
  );

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    // Attempt browser fullscreen when entering live interview studio
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  const exitStudio = () => {
    stopCamera();
    window.speechSynthesis?.cancel();
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    navigate('/dashboard');
  };

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (session && session.session_id === sessionId) return;
    if (!sessionId) return;
    api
      .startInterview(sessionId)
      .then((s) => {
        setSession(s);
        setActiveSession(s);
      })
      .catch((err) => {
        notify(err instanceof Error ? err.message : 'Unable to start interview session.', 'error');
        navigate('/dashboard');
      });
  }, [sessionId, session, setActiveSession, notify, navigate]);

  useEffect(() => {
    if (finished) return;
    const t = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [finished]);

  useEffect(() => {
    if (!isRecording) return;
    const t = window.setInterval(() => setRecSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [isRecording]);

  const stopCamera = useCallback(() => {
    camStreamRef.current?.getTracks().forEach((t) => t.stop());
    camStreamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCamActive(false);
  }, []);

  const toggleCamera = async () => {
    if (camActive) {
      stopCamera();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      camStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => { });
      }
      setCamActive(true);
    } catch {
      notify('Camera permission denied or unavailable.', 'error');
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
      window.speechSynthesis?.cancel();
    };
  }, [stopCamera]);

  const currentQuestion: InterviewQuestion | undefined = session?.questions[qIdx];
  const activePromptText = followUpText || currentQuestion?.question_text || '';

  const speakPrompt = useCallback((text: string) => {
    if (!window.speechSynthesis || !text) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.98;
    u.onstart = () => {
      setIsSpeaking(true);
      setStudioState((prev) => (prev === 'idle' ? 'speaking' : prev));
    };
    u.onend = () => {
      setIsSpeaking(false);
      setStudioState((prev) => (prev === 'speaking' ? 'idle' : prev));
    };
    u.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(u);
  }, []);

  useEffect(() => {
    if (autoTts && activePromptText && !finished) {
      speakPrompt(activePromptText);
    }
  }, [autoTts, activePromptText, finished, speakPrompt]);

  const evaluateAnswer = async (text: string, duration = recSec) => {
    if (!session || !currentQuestion) return;
    if (!text.trim()) {
      notify('Speak or type an answer before submitting.', 'error');
      return;
    }
    setStudioState('evaluating');
    try {
      const res = await api.evaluateAnswer({
        session_id: session.session_id,
        question_id: currentQuestion.id,
        transcript: text.trim(),
        audio_duration_seconds: duration,
        interview_mode: session.interview_mode || 'technical',
      });
      setEvaluation(res);
      setStudioState('scored');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Evaluation failed.', 'error');
      setStudioState('idle');
    }
  };

  const startRecording = async () => {
    try {
      window.speechSynthesis?.cancel();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setAudioStream(stream);
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setAudioStream(null);
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        if (blob.size < 400) {
          setStudioState('idle');
          return;
        }
        setStudioState('transcribing');
        try {
          const res = await api.transcribeAudio(blob);
          setTranscript(res.text);
          await evaluateAnswer(res.text, res.duration_seconds || recSec);
        } catch (err) {
          notify(err instanceof Error ? err.message : 'Voice transcription failed.', 'error');
          setStudioState('idle');
        }
      };
      mr.start();
      mediaRecRef.current = mr;
      setRecSec(0);
      setIsRecording(true);
      setStudioState('listening');
    } catch {
      notify('Microphone access is required for voice answers. You can type instead.', 'error');
      setShowTextInput(true);
    }
  };

  const stopRecording = () => {
    setIsRecording(false);
    mediaRecRef.current?.stop();
  };

  const goNext = async () => {
    if (!session) return;
    if (evaluation?.follow_up_triggered && evaluation.follow_up_question && !followUpText) {
      setFollowUpText(evaluation.follow_up_question);
      setEvaluation(null);
      setTranscript('');
      setStudioState('idle');
      return;
    }

    setFollowUpText(null);
    setEvaluation(null);
    setTranscript('');
    setStudioState('idle');

    if (qIdx + 1 < session.questions.length) {
      setQIdx((i) => i + 1);
      return;
    }

    setCompleting(true);
    try {
      await api.completeInterview(session.session_id);
      stopCamera();
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      setFinished(true);
      notify('Interview complete. Generating your scorecard.', 'success');
      window.setTimeout(() => navigate(`/scorecard/${session.session_id}`), 2100);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to complete interview.', 'error');
    } finally {
      setCompleting(false);
    }
  };

  const wordCount = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;
  const wpm = recSec > 4 ? Math.round((wordCount / recSec) * 60) : 0;

  if (!session) {
    return (
      <div className="py-24 text-center text-[15px] text-[var(--p-muted)]">
        Preparing interview studio…
      </div>
    );
  }

  if (finished) {
    return (
      <PageMotion className="py-20 text-center max-w-lg mx-auto">
        <ConfettiBurst />
        <Card className="p-10 space-y-5">
          <div className="mx-auto h-12 w-12 rounded-full bg-[color-mix(in_oklab,var(--p-ok)_15%,transparent)] text-[var(--p-ok)] grid place-items-center">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h1 className="t-h2 text-[32px]">Session complete</h1>
          <p className="text-[16px] text-[var(--p-muted)]">
            Every spoken answer has been scored across all four rubric dimensions. Opening your scorecard now.
          </p>
          <Button onClick={() => navigate(`/scorecard/${session.session_id}`)} arrow>
            Open scorecard
          </Button>
        </Card>
      </PageMotion>
    );
  }

  const orbSpeed =
    studioState === 'listening' ? 0.55 : studioState === 'speaking' ? 0.42 : studioState === 'evaluating' ? 0.65 : 0.18;
  const orbAccent =
    studioState === 'listening' ? '#58c996' : studioState === 'evaluating' ? '#e0a958' : '#5ab9fc';

  const statusText =
    studioState === 'listening'
      ? 'Listening to your answer'
      : studioState === 'transcribing'
        ? 'Transcribing speech with Whisper'
        : studioState === 'evaluating'
          ? 'Scoring across four dimensions'
          : studioState === 'speaking'
            ? 'Reading question aloud'
            : studioState === 'scored'
              ? 'Evaluation ready'
              : 'Ready when you are';

  const progressPct = ((qIdx + (evaluation ? 1 : 0)) / session.questions.length) * 100;

  return (
    <PageMotion className="space-y-6">
      {/* Full-Screen Studio Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-[var(--p-line)]">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <span className="ts-mark mt-1 sm:mt-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="t-h3 text-[20px] sm:text-[24px] truncate">
                {session.interview_mode === 'hr' ? 'HR interview studio' : 'Technical interview studio'}
              </h1>
              <Badge variant="neutral">
                {session.interview_mode === 'hr' ? 'HR mode' : 'Technical mode'}
              </Badge>
              {(session.difficulty_level || currentQuestion?.difficulty) && (
                <Badge variant="neutral">
                  {`${(session.difficulty_level || currentQuestion?.difficulty || 'medium').charAt(0).toUpperCase()}${(session.difficulty_level || currentQuestion?.difficulty || 'medium').slice(1)} level`}
                </Badge>
              )}
              <Badge variant="accent">
                Question {qIdx + 1} of {session.questions.length}
              </Badge>
              {followUpText && <Badge variant="warn">Adaptive follow-up</Badge>}
            </div>
            <p className="text-[13px] font-mono text-[var(--p-muted)] mt-1">
              Elapsed {formatTimer(elapsedSec)} · {statusText}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              isSpeaking ? window.speechSynthesis.cancel() : speakPrompt(activePromptText)
            }
          >
            {isSpeaking ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            <span>{isSpeaking ? 'Mute' : 'Read aloud'}</span>
          </Button>
          <Button size="sm" variant="secondary" onClick={toggleCamera}>
            {camActive ? <VideoOff className="h-4 w-4" /> : <Video className="h-4 w-4" />}
            <span>{camActive ? 'Camera off' : 'Camera on'}</span>
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Exit full' : 'Fullscreen'}</span>
          </Button>
          <Button size="sm" variant="ghost" onClick={exitStudio}>
            Exit
          </Button>
        </div>
      </div>

      {/* Slim 2px progress line */}
      <div className="h-[2px] w-full rounded-full bg-[var(--p-line)] overflow-hidden">
        <motion.div
          className="h-full bg-[var(--p-accent)]"
          animate={{ width: `${progressPct}%` }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main stage */}
        <div className="lg:col-span-8 space-y-5">
          {/* AI Interviewer Question Card with REAL taste-skill WebGL orb-sphere */}
          <Card className="p-7 sm:p-8 space-y-6">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 rounded-full overflow-hidden border border-[var(--p-line-strong)] shrink-0 bg-[#0a0d14]">
                  <TasteEffect
                    effect="orb-sphere"
                    seed={11}
                    palette={{
                      bg: '#0a0d14',
                      surface: '#131824',
                      ink: '#e9edf3',
                      muted: '#8891a1',
                      accent: orbAccent,
                    }}
                    params={{
                      speed: orbSpeed,
                      size: 0.44,
                      orbX: 0.5,
                      orbY: 0.5,
                      calm: 0,
                      glow: 0.42,
                      rim: 0.95,
                      stars: 72,
                    }}
                    fallbackClass="bg-[#0a0d14]"
                    className="h-full w-full"
                  />
                </div>
                <div>
                  <div className="text-[16px] font-medium text-[var(--p-ink)]">AI Interviewer</div>
                  <div className="text-[14px] text-[var(--p-muted)]">{statusText}</div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {currentQuestion?.question_type && (
                  <Badge variant="neutral">{currentQuestion.question_type}</Badge>
                )}
                {currentQuestion?.difficulty && (
                  <Badge variant="neutral">{currentQuestion.difficulty}</Badge>
                )}
              </div>
            </div>

            <motion.h2
              key={activePromptText}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="font-display text-[22px] sm:text-[26px] font-medium leading-[1.32] tracking-[-0.02em] text-[var(--p-ink)]"
            >
              {activePromptText}
            </motion.h2>
          </Card>

          {/* Voice Capture & Transcript Control */}
          <Card className="p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <Button
                variant={isRecording ? 'danger' : 'primary'}
                onClick={isRecording ? stopRecording : startRecording}
                disabled={studioState === 'transcribing' || studioState === 'evaluating'}
                className="shrink-0"
              >
                {isRecording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {isRecording ? 'Stop recording' : 'Start speaking'}
              </Button>

              <div className="flex-1 min-w-0">
                <LiveWaveform stream={audioStream} active={isRecording} />
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                <span className="font-mono text-[14px] tabular text-[var(--p-muted)]">
                  {formatTimer(recSec)}
                  {wpm > 0 ? ` · ${wpm} WPM` : ''}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowTextInput((v) => !v)}
                  title="Type answer instead"
                >
                  <Keyboard className="h-4 w-4" />
                  Type
                </Button>
              </div>
            </div>

            {showTextInput && (
              <div className="space-y-3 pt-3 border-t border-[var(--p-line)]">
                <label htmlFor="typed-answer" className="block text-[14px] font-medium text-[var(--p-ink)]">
                  Written answer
                </label>
                <textarea
                  id="typed-answer"
                  rows={4}
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  placeholder="Write your response if you are not using a microphone…"
                  className="ts-textarea"
                />
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    onClick={() => evaluateAnswer(transcript, 30)}
                    loading={studioState === 'evaluating'}
                  >
                    <Send className="h-3.5 w-3.5" />
                    Submit answer
                  </Button>
                </div>
              </div>
            )}

            {transcript && !showTextInput && (
              <div className="pt-3 border-t border-[var(--p-line)]">
                <div className="text-[13px] font-medium text-[var(--p-muted)] mb-1">
                  Captured transcript
                </div>
                <p className="text-[15px] leading-relaxed text-[var(--p-ink-84)]">{transcript}</p>
              </div>
            )}
          </Card>

          {/* Real-time 4D Evaluation Ledger */}
          {evaluation && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <Card className="p-7 space-y-6">
                <div className="flex items-center justify-between border-b border-[var(--p-line)] pb-4">
                  <div>
                    <h3 className="t-card-title">Answer evaluation</h3>
                    <p className="text-[14px] text-[var(--p-muted)] mt-0.5">
                      Scored across four rubric dimensions
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="t-stat text-[var(--p-accent)]">
                      {evaluation.overall_score.toFixed(1)}
                      <span className="text-[16px] text-[var(--p-muted)] font-normal"> / 10</span>
                    </div>
                  </div>
                </div>

                {/* Hairline-divided 4D metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--p-line)] border border-[var(--p-line)] rounded-[12px]">
                  {[
                    { k: 'Accuracy', v: evaluation.accuracy_score },
                    { k: 'Clarity', v: evaluation.clarity_score },
                    { k: 'Depth', v: evaluation.depth_score },
                    { k: 'Relevance', v: evaluation.relevance_score },
                  ].map((m) => (
                    <div key={m.k} className="p-4 text-center">
                      <div className="font-mono text-[22px] font-medium tabular text-[var(--p-ink)]">
                        {m.v.toFixed(1)}
                      </div>
                      <div className="text-[13px] text-[var(--p-muted)] mt-0.5">{m.k}</div>
                    </div>
                  ))}
                </div>

                <p className="text-[15px] leading-[1.6] text-[var(--p-ink-84)]">
                  {evaluation.feedback}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-1 text-[14px]">
                  <div>
                    <div className="font-medium text-[var(--p-ok)] mb-2">Strengths</div>
                    <ul className="space-y-1.5 text-[var(--p-ink-84)] list-disc pl-4">
                      {(evaluation.strengths || []).map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="font-medium text-[var(--p-warn)] mb-2">To improve</div>
                    <ul className="space-y-1.5 text-[var(--p-ink-84)] list-disc pl-4">
                      {(evaluation.improvements || []).map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {evaluation.follow_up_triggered && evaluation.follow_up_question && !followUpText && (
                  <div className="rounded-[12px] border border-[color-mix(in_oklab,var(--p-warn)_35%,transparent)] bg-[color-mix(in_oklab,var(--p-warn)_8%,transparent)] p-4 text-[14px]">
                    <div className="font-medium text-[var(--p-warn)]">
                      Adaptive follow-up queued (rating under 6.0)
                    </div>
                    <p className="mt-1 text-[var(--p-ink-84)]">{evaluation.follow_up_question}</p>
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <Button onClick={goNext} loading={completing} arrow>
                    {evaluation.follow_up_triggered && !followUpText
                      ? 'Answer follow-up'
                      : qIdx + 1 < session.questions.length
                        ? 'Next question'
                        : 'Finish and view scorecard'}
                  </Button>
                </div>
              </Card>
            </motion.div>
          )}
        </div>

        {/* Right rail: Always-in-DOM local webcam + session question list */}
        <div className="lg:col-span-4 space-y-5">
          <Card padded={false} className="overflow-hidden">
            <div className="relative aspect-[4/3] bg-[var(--p-bg)] flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`h-full w-full object-cover scale-x-[-1] ${camActive ? 'block' : 'hidden'}`}
              />
              {!camActive && (
                <div className="text-center p-6 space-y-3">
                  <VideoOff className="h-6 w-6 mx-auto text-[var(--p-muted)]" />
                  <p className="text-[14px] text-[var(--p-muted)]">
                    Camera preview stays local and is never recorded
                  </p>
                  <Button size="sm" variant="secondary" onClick={toggleCamera}>
                    Enable preview
                  </Button>
                </div>
              )}
              {camActive && (
                <span className="absolute left-3 top-3 rounded-full bg-black/70 px-2.5 py-1 text-[12px] font-medium text-white">
                  Local preview
                </span>
              )}
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="text-[15px] font-medium text-[var(--p-ink)] mb-3">Session questions</h3>
            <div className="ts-rows">
              {session.questions.map((q, idx) => (
                <div
                  key={q.id}
                  className={`flex items-start gap-3 py-3 text-[14px] ${idx === qIdx ? 'text-[var(--p-ink)] font-medium' : 'text-[var(--p-muted)]'
                    }`}
                >
                  <span
                    className={`font-mono text-[12px] mt-0.5 shrink-0 ${idx === qIdx
                      ? 'text-[var(--p-accent)]'
                      : idx < qIdx
                        ? 'text-[var(--p-ok)]'
                        : 'text-[var(--p-muted)]'
                      }`}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="line-clamp-2">{q.question_text}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </PageMotion>
  );
}
