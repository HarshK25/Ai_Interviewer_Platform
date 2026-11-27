import { useMemo } from 'react';

export function ConfettiBurst() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        left: `${(i * 29 + 7) % 100}%`,
        delay: `${(i % 7) * 0.11}s`,
        dur: `${2.2 + (i % 5) * 0.34}s`,
        color: ['#3b82f6', '#06b6d4', '#10b981', '#f59e0b', '#f1f5f9'][i % 5],
        size: 7 + (i % 4) * 2,
      })),
    []
  );

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[150] overflow-hidden">
      {pieces.map((p, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            top: -16,
            left: p.left,
            width: p.size,
            height: p.size * 1.4,
            borderRadius: 2,
            background: p.color,
            animation: `confettiDrop ${p.dur} ${p.delay} ease-in forwards`,
          }}
        />
      ))}
    </div>
  );
}
