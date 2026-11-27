import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function scoreColor(score: number | null | undefined): string {
  if (score === null || score === undefined) return 'var(--ink-muted)';
  if (score >= 8) return 'var(--emerald)';
  if (score >= 6) return 'var(--amber)';
  return 'var(--rose)';
}

export function scoreVariant(score: number | null | undefined): 'emerald' | 'amber' | 'rose' | 'neutral' {
  if (score === null || score === undefined) return 'neutral';
  if (score >= 8) return 'emerald';
  if (score >= 6) return 'amber';
  return 'rose';
}

export function formatTimer(seconds: number): string {
  const m = String(Math.floor(seconds / 60)).padStart(2, '0');
  const s = String(seconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function greetingForHour(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export function initialsOf(name?: string): string {
  return (name || 'U')
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}
