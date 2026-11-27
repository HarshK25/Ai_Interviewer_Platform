import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Button, PageMotion } from '@/components/ui/Primitives';
import { TasteEffect } from '@/components/taste/TasteEffect';

const SILK_PALETTE = {
  bg: '#c6d3df',
  surface: '#d6e0e9',
  ink: '#25303a',
  muted: '#5d6873',
  accent: '#7f9fbd',
};

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { login, register } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isLogin = mode === 'login';

  const handleSubmit = async (e: React.FormEvent) => {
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
            <div className="ts-card w-full p-7 sm:p-10">
              <h1 className="t-h2 text-[30px] sm:text-[34px]">
                {isLogin ? 'Sign in to workspace' : 'Create your account'}
              </h1>
              <p className="mt-2 text-[16px] text-[var(--p-muted)]">
                {isLogin
                  ? 'Continue practicing from your indexed resumes and scorecards.'
                  : 'Upload your resume and start voice mock interviews right away.'}
              </p>

              <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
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
                      placeholder="Harsh Kalra"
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
                  <label htmlFor="auth-password" className="block text-[14px] font-medium text-[var(--p-ink)] mb-1.5">
                    Password
                  </label>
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
            </div>
          </div>
        </div>
      </div>
    </PageMotion>
  );
}
