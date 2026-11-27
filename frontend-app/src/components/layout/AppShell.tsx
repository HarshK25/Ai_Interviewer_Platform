import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  FileUp,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { cn, initialsOf } from '@/lib/utils';
import { Button } from '@/components/ui/Primitives';
import { CommandPalette } from '@/components/layout/CommandPalette';

const NAV_GROUPS = [
  {
    label: 'Practice',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/upload', label: 'Resume', icon: FileUp },
      { to: '/setup', label: 'New interview', icon: Mic },
    ],
  },
  {
    label: 'Review',
    items: [
      { to: '/scorecards', label: 'Scorecards', icon: Award },
      { to: '/analytics', label: 'Analytics', icon: BarChart3 },
      { to: '/history', label: 'History', icon: History },
    ],
  },
  {
    label: 'Account',
    items: [
      { to: '/profile', label: 'Profile', icon: User },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { resolved, setMode } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);

  const isPublic =
    location.pathname === '/' || location.pathname === '/login' || location.pathname === '/register';

  const toggleTheme = () => setMode(resolved === 'dark' ? 'light' : 'dark');

  if (isPublic || !user) {
    return (
      <div className="min-h-screen flex flex-col bg-[var(--p-bg)] text-[var(--p-ink)]">
        {/* Opaque fixed-height nav bar with 1px bottom hairline (references/system.md Nav) */}
        <header className="sticky top-0 z-30 h-[var(--nav-h)] bg-[var(--p-bg)] border-b border-[var(--p-line)]">
          <div className="ts-wrap h-full flex items-center justify-between gap-6">
            <Link to="/" className="flex items-center gap-2.5 text-[var(--p-ink)] no-underline">
              <span className="ts-mark" aria-hidden="true" />
              <span className="font-display text-[19px] font-medium tracking-[-0.025em]">
                AI Interviewer
              </span>
            </Link>

            {location.pathname === '/' && (
              <nav aria-label="Main" className="hidden md:flex items-center gap-7 text-[15px] font-medium">
                <a href="#capabilities" className="ts-link text-[var(--p-ink-84)] hover:text-[var(--p-ink)]">
                  Capabilities
                </a>
                <a href="#pipeline" className="ts-link text-[var(--p-ink-84)] hover:text-[var(--p-ink)]">
                  Pipeline
                </a>
                <a href="#questions" className="ts-link text-[var(--p-ink-84)] hover:text-[var(--p-ink)]">
                  Questions
                </a>
              </nav>
            )}

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="h-9 w-9 rounded-full border border-[var(--p-line)] grid place-items-center text-[var(--p-muted)] hover:text-[var(--p-ink)] hover:border-[var(--p-line-strong)] transition-colors"
              >
                {resolved === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              {user ? (
                <Button size="sm" onClick={() => navigate('/dashboard')} arrow>
                  Open dashboard
                </Button>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="ts-link text-[15px] text-[var(--p-ink-84)] hover:text-[var(--p-ink)] px-2"
                  >
                    Sign in
                  </Link>
                  <Button size="sm" onClick={() => navigate('/register')}>
                    Start mock interview
                  </Button>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1">{children}</main>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-4 border-b border-[var(--p-line)]">
        <Link
          to="/dashboard"
          className="flex items-center gap-2.5 overflow-hidden text-[var(--p-ink)] no-underline"
        >
          <span className="ts-mark" aria-hidden="true" />
          {!collapsed && (
            <span className="font-display text-[17px] font-medium tracking-[-0.02em] truncate">
              AI Interviewer
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:grid h-7 w-7 place-items-center rounded-full border border-[var(--p-line)] text-[var(--p-muted)] hover:text-[var(--p-ink)] hover:border-[var(--p-line-strong)] transition-colors"
        >
          {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Workspace">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <p className="px-3 mb-1.5 text-[13px] font-medium text-[var(--p-muted)]">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  location.pathname === item.to ||
                  (item.to === '/setup' && location.pathname.startsWith('/interview')) ||
                  (item.to === '/scorecards' && location.pathname.startsWith('/scorecard'));
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      'relative flex items-center gap-3 rounded-[10px] px-3 py-2 text-[15px] font-medium transition-colors duration-150 no-underline',
                      active
                        ? 'bg-[var(--p-surface)] text-[var(--p-ink)] shadow-[inset_0_0_0_1px_var(--p-line)]'
                        : 'text-[var(--p-muted)] hover:text-[var(--p-ink)] hover:bg-[var(--p-hover-fill)]',
                    )}
                  >
                    {active && (
                      <span
                        className="absolute left-0 top-2 bottom-2 w-[2px] rounded-r bg-[var(--p-accent)]"
                        aria-hidden="true"
                      />
                    )}
                    <Icon
                      className={cn(
                        'h-[17px] w-[17px] shrink-0',
                        active ? 'text-[var(--p-accent)]' : 'text-[var(--p-muted)]',
                      )}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-[var(--p-line)]">
        <button
          type="button"
          onClick={() => {
            logout();
            navigate('/');
          }}
          className={cn(
            'flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-[14px] font-medium text-[var(--p-muted)] hover:text-[var(--p-bad)] hover:bg-[var(--p-hover-fill)] transition-colors',
            collapsed && 'justify-center px-0',
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Sign out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--p-bg)] text-[var(--p-ink)]">
      <aside
        className={cn(
          'hidden lg:block sticky top-0 h-screen shrink-0 border-r border-[var(--p-line)] bg-[var(--p-bg)] transition-[width] duration-200',
          collapsed ? 'w-[70px]' : 'w-[244px]',
        )}
      >
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/45" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-[264px] max-w-[85vw] bg-[var(--p-bg)] border-r border-[var(--p-line)]">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-4 h-9 w-9 grid place-items-center rounded-full border border-[var(--p-line)] text-[var(--p-muted)]"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 border-b border-[var(--p-line)] bg-[var(--p-bg)]">
          <div className="h-full px-4 sm:px-7 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
                className="lg:hidden h-10 w-10 grid place-items-center rounded-full border border-[var(--p-line)] text-[var(--p-ink)]"
              >
                <Menu className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                className="hidden sm:flex items-center gap-2.5 h-9 px-3.5 rounded-full border border-[var(--p-line)] bg-[var(--p-surface)] text-[14px] text-[var(--p-muted)] hover:border-[var(--p-line-strong)] hover:text-[var(--p-ink)] transition-colors"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Jump to page…</span>
                <kbd className="ml-3 rounded px-1.5 py-0.5 text-[11px] font-mono border border-[var(--p-line)] text-[var(--p-muted)]">
                  Ctrl K
                </kbd>
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="h-9 w-9 rounded-full border border-[var(--p-line)] grid place-items-center text-[var(--p-muted)] hover:text-[var(--p-ink)] hover:border-[var(--p-line-strong)] transition-colors"
              >
                {resolved === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              <Button size="sm" onClick={() => navigate('/setup')}>
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">New interview</span>
              </Button>

              <Link
                to="/profile"
                title={user.full_name}
                className="h-9 w-9 rounded-full border border-[var(--p-line-strong)] bg-[var(--p-surface)] grid place-items-center text-[13px] font-medium text-[var(--p-ink)] hover:border-[var(--p-accent)] transition-colors no-underline"
              >
                {initialsOf(user.full_name)}
              </Link>
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-7 py-8">
          {children}
        </main>
      </div>

      <CommandPalette open={cmdOpen} setOpen={setCmdOpen} />
    </div>
  );
}
