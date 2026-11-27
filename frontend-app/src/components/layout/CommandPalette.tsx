import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  BarChart3,
  FileUp,
  History,
  LayoutDashboard,
  Mic,
  Moon,
  Search,
  Settings,
  Sun,
  User,
} from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';

interface CommandPaletteProps {
  open: boolean;
  setOpen: (v: boolean) => void;
}

export function CommandPalette({ open, setOpen }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const { resolved, setMode } = useTheme();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  const actions = useMemo(
    () => [
      { id: 'dash', label: 'Open dashboard', hint: 'Overview', icon: LayoutDashboard, run: () => navigate('/dashboard') },
      { id: 'setup', label: 'Start mock interview', hint: 'Configure', icon: Mic, run: () => navigate('/setup') },
      { id: 'upload', label: 'Upload resume', hint: 'PDF or DOCX', icon: FileUp, run: () => navigate('/upload') },
      { id: 'scorecards', label: 'Open scorecards', hint: 'Reports & PDF', icon: Award, run: () => navigate('/scorecards') },
      { id: 'analytics', label: 'Open analytics', hint: 'Trends', icon: BarChart3, run: () => navigate('/analytics') },
      { id: 'history', label: 'Browse interview history', hint: 'Scorecards', icon: History, run: () => navigate('/history') },
      { id: 'profile', label: 'View profile', hint: 'Stats', icon: User, run: () => navigate('/profile') },
      { id: 'settings', label: 'Open settings', hint: 'Voice & theme', icon: Settings, run: () => navigate('/settings') },
      {
        id: 'theme',
        label: resolved === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
        hint: 'Appearance',
        icon: resolved === 'dark' ? Sun : Moon,
        run: () => setMode(resolved === 'dark' ? 'light' : 'dark'),
      },
    ],
    [navigate, resolved, setMode],
  );

  const filtered = actions.filter(
    (a) =>
      a.label.toLowerCase().includes(query.toLowerCase()) ||
      a.hint.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-[14vh] px-4"
        >
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.985 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[16px] border border-[var(--p-line-strong)] bg-[var(--p-surface)] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--p-line)]">
              <Search className="h-4 w-4 text-[var(--p-muted)]" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type a page or action…"
                className="w-full bg-transparent text-[15px] text-[var(--p-ink)] placeholder:text-[var(--p-muted)] focus:outline-none"
              />
              <kbd className="rounded border border-[var(--p-line)] px-1.5 py-0.5 text-[11px] font-mono text-[var(--p-muted)]">
                Esc
              </kbd>
            </div>
            <div className="max-h-72 overflow-y-auto p-1.5">
              {filtered.length === 0 ? (
                <div className="py-8 text-center text-[14px] text-[var(--p-muted)]">
                  No matching action
                </div>
              ) : (
                filtered.map((a) => {
                  const Icon = a.icon;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        a.run();
                        setOpen(false);
                        setQuery('');
                      }}
                      className="flex w-full items-center justify-between rounded-[10px] px-3 py-2.5 text-left text-[15px] hover:bg-[var(--p-hover-fill)] transition-colors"
                    >
                      <span className="flex items-center gap-3 text-[var(--p-ink)] font-medium">
                        <Icon className="h-4 w-4 text-[var(--p-accent)]" />
                        {a.label}
                      </span>
                      <span className="text-[13px] text-[var(--p-muted)]">{a.hint}</span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
