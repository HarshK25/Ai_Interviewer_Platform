import { useNavigate } from 'react-router-dom';
import { LogOut, Monitor, Moon, Sun } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { ThemeMode, useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { Button, Card, PageMotion, Switch } from '@/components/ui/Primitives';

export function SettingsPage() {
  const { logout } = useAuth();
  const { mode, setMode, autoTts, setAutoTts, notifications, setNotifications } = useTheme();
  const { notify } = useToast();
  const navigate = useNavigate();

  const themes: { id: ThemeMode; label: string; icon: typeof Moon }[] = [
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <PageMotion className="space-y-8 max-w-3xl">
      <div>
        <h1 className="t-h2">Settings</h1>
        <p className="mt-1.5 text-[16px] text-[var(--p-muted)]">
          Manage theme appearance, voice read-aloud, and workspace preferences.
        </p>
      </div>

      <Card className="space-y-4">
        <h2 className="t-card-title text-[18px]">Appearance</h2>
        <div className="grid grid-cols-3 gap-3">
          {themes.map((t) => {
            const Icon = t.icon;
            const active = mode === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setMode(t.id);
                  notify(`Theme set to ${t.label}.`, 'info');
                }}
                className={`flex items-center justify-center gap-2 h-12 rounded-[10px] border text-[15px] font-medium transition-colors ${active
                  ? 'border-[var(--p-accent)] bg-[color-mix(in_oklab,var(--p-accent)_12%,transparent)] text-[var(--p-ink)]'
                  : 'border-[var(--p-line-strong)] text-[var(--p-muted)] hover:text-[var(--p-ink)]'
                  }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>
      </Card>

      <Card>
        <h2 className="t-card-title text-[18px] mb-2">Studio preferences</h2>
        <div className="ts-rows">
          <div className="py-4 flex items-center justify-between gap-4">
            <div>
              <div className="text-[16px] font-medium text-[var(--p-ink)]">Auto read-aloud questions</div>
              <p className="text-[14px] text-[var(--p-muted)]">
                Speak each new interview question automatically using browser TTS
              </p>
            </div>
            <Switch checked={autoTts} onChange={setAutoTts} label="Toggle auto read-aloud" />
          </div>

          <div className="py-4 flex items-center justify-between gap-4">
            <div>
              <div className="text-[16px] font-medium text-[var(--p-ink)]">Workspace notifications</div>
              <p className="text-[14px] text-[var(--p-muted)]">
                Show confirmation banners for resume indexing and PDF exports
              </p>
            </div>
            <Switch
              checked={notifications}
              onChange={setNotifications}
              label="Toggle workspace notifications"
            />
          </div>
        </div>
      </Card>

      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="t-card-title text-[18px]">Session</h2>
          <p className="text-[14px] text-[var(--p-muted)] mt-0.5">
            Sign out of this browser and clear your local JWT token
          </p>
        </div>
        <Button
          variant="danger"
          onClick={() => {
            logout();
            navigate('/');
          }}
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </Button>
      </Card>
    </PageMotion>
  );
}
