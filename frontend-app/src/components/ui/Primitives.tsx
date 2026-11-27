import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export function DrawnArrow({ className }: { className?: string }) {
  return (
    <svg className={cn('m-arrow', className)} viewBox="0 0 12 12" aria-hidden="true">
      <path
        d="M1.5 6h8.5M6.5 2.5 10 6l-3.5 3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'xl';
  loading?: boolean;
  arrow?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  arrow = false,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        'ts-btn',
        variant === 'primary' && 'ts-btn--primary',
        variant === 'secondary' && 'ts-btn--secondary',
        variant === 'accent' && 'ts-btn--accent',
        variant === 'ghost' && 'ts-btn--ghost',
        variant === 'danger' && 'ts-btn--danger',
        size === 'sm' && 'ts-btn--sm',
        size === 'xl' && 'ts-btn--xl',
        className,
      )}
      {...props}
    >
      {loading && (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
      {arrow && !loading && <DrawnArrow />}
    </button>
  );
}

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  padded?: boolean;
}

export function Card({ interactive = false, padded = true, className, children, ...props }: CardProps) {
  return (
    <div
      className={cn('ts-card', interactive && 'ts-card--link cursor-pointer', padded && 'p-6 sm:p-8', className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function Badge({
  variant = 'neutral',
  className,
  children,
}: {
  variant?: 'neutral' | 'accent' | 'ok' | 'warn' | 'bad';
  className?: string;
  children: React.ReactNode;
}) {
  const styles: Record<string, string> = {
    neutral: 'bg-[var(--p-hover-fill)] text-[var(--p-ink-84)] border-[var(--p-line)]',
    accent: 'bg-[color-mix(in_oklab,var(--p-accent)_14%,transparent)] text-[var(--p-accent)] border-[color-mix(in_oklab,var(--p-accent)_28%,transparent)]',
    ok: 'bg-[color-mix(in_oklab,var(--p-ok)_12%,transparent)] text-[var(--p-ok)] border-[color-mix(in_oklab,var(--p-ok)_28%,transparent)]',
    warn: 'bg-[color-mix(in_oklab,var(--p-warn)_12%,transparent)] text-[var(--p-warn)] border-[color-mix(in_oklab,var(--p-warn)_28%,transparent)]',
    bad: 'bg-[color-mix(in_oklab,var(--p-bad)_12%,transparent)] text-[var(--p-bad)] border-[color-mix(in_oklab,var(--p-bad)_28%,transparent)]',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[13px] font-medium leading-tight',
        styles[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150',
        checked
          ? 'border-[var(--p-accent)] bg-[var(--p-accent)]'
          : 'border-[var(--p-line-strong)] bg-[var(--p-bg)]',
      )}
    >
      <span
        className={cn(
          'inline-block h-4 w-4 rounded-full transition-transform duration-150',
          checked
            ? 'translate-x-[22px] bg-[var(--p-accent-ink)]'
            : 'translate-x-[3px] bg-[var(--p-muted)]',
        )}
      />
    </button>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-[var(--p-hover-fill)]', className)} />;
}

export function AnimatedCounter({
  value,
  decimals = 0,
  suffix = '',
  className,
}: {
  value: number;
  decimals?: number;
  suffix?: string;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplay(value);
      return;
    }
    const start = performance.now();
    const duration = 680;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(value * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
      else setDisplay(value);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <span className={cn('tabular', className)}>
      {decimals > 0 ? display.toFixed(decimals) : Math.round(display)}
      {suffix}
    </span>
  );
}

export function ScoreRing({
  score,
  size = 124,
  inverted = false,
}: {
  score: number;
  size?: number;
  inverted?: boolean;
}) {
  const r = (size - 12) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(10, score)) / 10;
  const strokeColor = score >= 7.5 ? 'var(--p-ok)' : score >= 6 ? 'var(--p-accent)' : 'var(--p-bad)';

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={inverted ? 'rgba(233, 237, 243, 0.14)' : 'var(--p-line)'}
          strokeWidth="6"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: circ * (1 - pct) }}
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className={cn(
            'font-display text-3xl font-medium tabular tracking-[-0.03em]',
            inverted ? 'text-[#e9edf3]' : 'text-[var(--p-ink)]',
          )}
        >
          {score.toFixed(1)}
        </span>
        <span className={cn('text-[13px]', inverted ? 'text-[#8891a1]' : 'text-[var(--p-muted)]')}>
          of 10
        </span>
      </div>
    </div>
  );
}

export function PageMotion({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  meta?: string;
}

export function ThemeSelect({
  id,
  value,
  options,
  onChange,
  placeholder = 'Select an option',
  className,
}: {
  id?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'ts-input flex items-center justify-between gap-3 text-left cursor-pointer',
          open && 'border-[var(--p-accent)] shadow-[0_0_0_3px_color-mix(in_oklab,var(--p-accent)_18%,transparent)]',
        )}
      >
        <span className={cn('truncate', !selected && 'text-[var(--p-muted)]')}>
          {selected ? selected.label : placeholder}
        </span>
        <span className="flex items-center gap-2 shrink-0">
          {selected?.meta && (
            <span className="hidden sm:inline font-mono text-[12px] text-[var(--p-muted)]">
              {selected.meta}
            </span>
          )}
          <ChevronDown
            className={cn(
              'h-4 w-4 text-[var(--p-muted)] transition-transform duration-150',
              open && 'rotate-180 text-[var(--p-accent)]',
            )}
          />
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            initial={{ opacity: 0, y: -4, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.99 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 max-h-64 overflow-y-auto rounded-[12px] border border-[var(--p-line-strong)] bg-[var(--p-surface)] p-1.5 shadow-2xl"
          >
            {options.map((opt) => {
              const active = opt.value === value;
              return (
                <li key={opt.value} role="option" aria-selected={active}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={cn(
                      'w-full flex items-center justify-between gap-3 rounded-[8px] px-3 py-2.5 text-left text-[15px] transition-colors',
                      active
                        ? 'bg-[color-mix(in_oklab,var(--p-accent)_12%,transparent)] text-[var(--p-ink)] font-medium'
                        : 'text-[var(--p-ink-84)] hover:bg-[var(--p-hover-fill)] hover:text-[var(--p-ink)]',
                    )}
                  >
                    <span className="truncate">{opt.label}</span>
                    <span className="flex items-center gap-2 shrink-0">
                      {opt.meta && (
                        <span className="font-mono text-[12px] text-[var(--p-muted)]">{opt.meta}</span>
                      )}
                      {active && <Check className="h-4 w-4 text-[var(--p-accent)]" />}
                    </span>
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
