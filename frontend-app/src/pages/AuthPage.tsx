import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Mail } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { Button, PageMotion } from '@/components/ui/Primitives';
import { TasteEffect } from '@/components/taste/TasteEffect';

const SILK_PALETTE = {
  bg: '#c6d3df',
  surface: '#d6e0e9',
  ink: '#25303a',
  muted: '#5d6873',
  accent: '#7f9fbd',
};

export function AuthPage({ mode }: { mode: 'login' | 'register' | 'forgot' }) {
  const { login, register } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Forgot-password 3-step email verification state
  const [forgotStep, setForgotStep] = useState<'email' | 'code' | 'reset'>('email');
  const [otpCode, setOtpCode] = useState('');
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);

  const isLogin = mode === 'login';
  const isForgot = mode === 'forgot';

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.includes('@')) {
      setError('Write an email address with an @.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      if (isLogin) {
        await login(email.trim(), password);
        notify('Signed in to workspace.', 'success');
      } else {
        await register(fullName.trim() || 'Candidate', email.trim(), password);
        notify('Account created.', 'success');
      }
      navigate('/dashboard');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      setError(msg);
      notify(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setInfoMsg(null);
    if (!email.includes('@')) {
      setError('Write the email address registered on your account.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.forgotPassword(email.trim());
      setInfoMsg(res.message);
      setDevCode(res.dev_code || null);
      setForgotStep('code');
      notify('Verification code sent.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send verification code.';
      setError(msg);
      notify(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (otpCode.trim().length < 6) {
      setError('Enter the 6-digit verification code from your email.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.verifyResetCode(email.trim(), otpCode.trim());
      setInfoMsg(res.message);
      setForgotStep('reset');
      notify('Email verified. Choose a new password.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid verification code.';
      setError(msg);
      notify(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await api.resetPassword(email.trim(), otpCode.trim(), password);
      notify('Password updated. Sign in with your new password.', 'success');
      setPassword('');
      setConfirmPassword('');
      setOtpCode('');
      setDevCode(null);
      setForgotStep('email');
      navigate('/login');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Password reset failed.';
      setError(msg);
      notify(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageMotion className="min-h-[calc(100svh-var(--nav-h))] flex items-center py-10">
      <div className="ts-wrap">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left lit studio panel */}
          <div className="hidden lg:block lg:col-span-6">
            <TasteEffect
              effect="silk-folds"
              seed={19}
              palette={SILK_PALETTE}
              params={{ speed: 0, tone: 1 }}
              fallbackClass="ts-ground-sky"
              className="ts-panel h-full min-h-[520px] rounded-[20px] p-9 flex flex-col justify-between"
            >
              <div className="relative z-10 flex items-center gap-2.5 text-[#141821]">
                <span className="ts-mark" aria-hidden="true" />
                <span className="font-display text-[17px] font-medium">AI Interviewer</span>
              </div>

              <div className="ts-frag-win relative z-10 p-6 space-y-4">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-medium text-[#e9edf3]">Recent session summary</span>
                  <span className="font-mono text-[#5ab9fc]">8.2 / 10</span>
                </div>
                <p className="text-[15px] leading-relaxed text-[#c6cedb]">
                  Structured explanation of async SQLAlchemy pools with clear trade-offs. One follow-up answered on connection timeout handling.
                </p>
                <div className="grid grid-cols-4 gap-2 pt-1 text-center font-mono text-[12px]">
                  {[
                    ['Accuracy', '8.6'],
                    ['Clarity', '8.1'],
                    ['Depth', '7.8'],
                    ['Relevance', '8.4'],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-[8px] bg-white/[0.05] py-2">
                      <div className="text-[#e9edf3] text-[14px] font-medium">{v}</div>
                      <div className="text-[#8891a1] mt-0.5">{k}</div>
                    </div>
                  ))}
                </div>
              </div>
            </TasteEffect>
          </div>

          {/* Right clean form card */}
          <div className="lg:col-span-6 flex items-center">
            <div className="ts-card w-full p-6 sm:p-10">
              {isForgot ? (
                <>
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-1.5 text-[14px] text-[var(--p-muted)] hover:text-[var(--p-ink)] mb-4 no-underline"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back to sign in
                  </Link>

                  <h1 className="t-h2 text-[28px] sm:text-[34px]">Reset your password</h1>
                  <p className="mt-2 text-[15px] sm:text-[16px] text-[var(--p-muted)]">
                    {forgotStep === 'email' && 'Enter your account email and we will send a 6-digit verification code.'}
                    {forgotStep === 'code' && `Enter the 6-digit verification code sent to ${email}.`}
                    {forgotStep === 'reset' && 'Email verified. Choose a new password for your workspace.'}
                  </p>

                  {/* Step indicator */}
                  <div className="mt-6 grid grid-cols-3 gap-2 text-[12px] font-mono">
                    {[
                      { id: 'email', label: '01 Email' },
                      { id: 'code', label: '02 Verify' },
                      { id: 'reset', label: '03 Password' },
                    ].map((s, idx) => {
                      const stepOrder = ['email', 'code', 'reset'];
                      const curIdx = stepOrder.indexOf(forgotStep);
                      const active = idx === curIdx;
                      const done = idx < curIdx;
                      return (
                        <div
                          key={s.id}
                          className={`rounded-[8px] border px-2.5 py-2 text-center ${
                            done
                              ? 'border-[color-mix(in_oklab,var(--p-ok)_35%,transparent)] text-[var(--p-ok)]'
                              : active
                                ? 'border-[var(--p-accent)] text-[var(--p-ink)]'
                                : 'border-[var(--p-line)] text-[var(--p-muted)]'
                          }`}
                        >
                          {s.label}
                        </div>
                      );
                    })}
                  </div>

                  {infoMsg && (
                    <div className="mt-5 rounded-[10px] border border-[color-mix(in_oklab,var(--p-accent)_35%,transparent)] bg-[color-mix(in_oklab,var(--p-accent)_8%,transparent)] p-3.5 text-[14px] text-[var(--p-ink)] flex items-start gap-2.5">
                      {forgotStep === 'reset' ? (
                        <CheckCircle2 className="h-4 w-4 text-[var(--p-ok)] mt-0.5 shrink-0" />
                      ) : (
                        <Mail className="h-4 w-4 text-[var(--p-accent)] mt-0.5 shrink-0" />
                      )}
                      <div className="space-y-1">
                        <p>{infoMsg}</p>
                        {devCode && forgotStep === 'code' && (
                          <p className="font-mono text-[13px] text-[var(--p-accent)]">
                            Local dev verification code: <strong>{devCode}</strong>
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {forgotStep === 'email' && (
                    <form onSubmit={handleSendResetCode} noValidate className="mt-6 space-y-5">
                      <div>
                        <label htmlFor="forgot-email" className="block text-[14px] font-medium text-[var(--p-ink)] mb-1.5">
                          Registered email address
                        </label>
                        <input
                          id="forgot-email"
                          type="email"
                          autoComplete="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@domain.com"
                          className="ts-input"
                        />
                      </div>

                      {error && (
                        <p role="status" className="text-[14px] text-[var(--p-bad)]">
                          {error}
                        </p>
                      )}

                      <Button type="submit" loading={loading} arrow className="w-full">
                        Send verification code
                      </Button>
                    </form>
                  )}

                  {forgotStep === 'code' && (
                    <form onSubmit={handleVerifyCode} noValidate className="mt-6 space-y-5">
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label htmlFor="forgot-code" className="block text-[14px] font-medium text-[var(--p-ink)]">
                            6-digit verification code
                          </label>
                          <button
                            type="button"
                            onClick={() => handleSendResetCode()}
                            disabled={loading}
                            className="text-[13px] font-medium text-[var(--p-accent)] hover:underline"
                          >
                            Resend code
                          </button>
                        </div>
                        <input
                          id="forgot-code"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="000000"
                          className="ts-input font-mono text-center text-[20px] tracking-[0.35em]"
                        />
                      </div>

                      {error && (
                        <p role="status" className="text-[14px] text-[var(--p-bad)]">
                          {error}
                        </p>
                      )}

                      <Button type="submit" loading={loading} arrow className="w-full">
                        Verify email code
                      </Button>
                    </form>
                  )}

                  {forgotStep === 'reset' && (
                    <form onSubmit={handleResetPassword} noValidate className="mt-6 space-y-5">
                      <div>
                        <label htmlFor="reset-pw" className="block text-[14px] font-medium text-[var(--p-ink)] mb-1.5">
                          New password
                        </label>
                        <div className="relative">
                          <input
                            id="reset-pw"
                            type={showPw ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            minLength={6}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Minimum 6 characters"
                            className="ts-input pr-11"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPw((s) => !s)}
                            aria-label={showPw ? 'Hide password' : 'Show password'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--p-muted)] hover:text-[var(--p-ink)]"
                          >
                            {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label htmlFor="reset-pw-confirm" className="block text-[14px] font-medium text-[var(--p-ink)] mb-1.5">
                          Confirm new password
                        </label>
                        <input
                          id="reset-pw-confirm"
                          type={showPw ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter new password"
                          className="ts-input"
                        />
                      </div>

                      {error && (
                        <p role="status" className="text-[14px] text-[var(--p-bad)]">
                          {error}
                        </p>
                      )}

                      <Button type="submit" loading={loading} arrow className="w-full">
                        Update password
                      </Button>
                    </form>
                  )}
                </>
              ) : (
                <>
                  <h1 className="t-h2 text-[28px] sm:text-[34px]">
                    {isLogin ? 'Sign in to workspace' : 'Create your account'}
                  </h1>
                  <p className="mt-2 text-[15px] sm:text-[16px] text-[var(--p-muted)]">
                    {isLogin
                      ? 'Continue practicing from your indexed resumes and scorecards.'
                      : 'Upload your resume and start voice mock interviews right away.'}
                  </p>

                  <form onSubmit={handleAuthSubmit} noValidate className="mt-8 space-y-5">
                    {!isLogin && (
                      <div>
                        <label htmlFor="auth-name" className="block text-[14px] font-medium text-[var(--p-ink)] mb-1.5">
                          Full name
                        </label>
                        <input
                          id="auth-name"
                          type="text"
                          autoComplete="name"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Harsh Kala"
                          className="ts-input"
                        />
                      </div>
                    )}

                    <div>
                      <label htmlFor="auth-email" className="block text-[14px] font-medium text-[var(--p-ink)] mb-1.5">
                        Email address
                      </label>
                      <input
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@domain.com"
                        className="ts-input"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="auth-password" className="block text-[14px] font-medium text-[var(--p-ink)]">
                          Password
                        </label>
                        {isLogin && (
                          <Link
                            to="/forgot-password"
                            className="text-[13px] font-medium text-[var(--p-accent)] hover:underline no-underline"
                          >
                            Forgot password?
                          </Link>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          id="auth-password"
                          type={showPw ? 'text' : 'password'}
                          autoComplete={isLogin ? 'current-password' : 'new-password'}
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Minimum 6 characters"
                          className="ts-input pr-11"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPw((s) => !s)}
                          aria-label={showPw ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--p-muted)] hover:text-[var(--p-ink)]"
                        >
                          {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    {error && (
                      <p role="status" className="text-[14px] text-[var(--p-bad)]">
                        {error}
                      </p>
                    )}

                    <Button type="submit" loading={loading} arrow className="w-full">
                      {isLogin ? 'Sign in' : 'Create account'}
                    </Button>
                  </form>

                  <p className="mt-6 text-[15px] text-[var(--p-muted)]">
                    {isLogin ? 'New here? ' : 'Already have an account? '}
                    <Link to={isLogin ? '/register' : '/login'} className="ts-link text-[var(--p-ink)]">
                      {isLogin ? 'Create an account' : 'Sign in'}
                    </Link>
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </PageMotion>
  );
}
