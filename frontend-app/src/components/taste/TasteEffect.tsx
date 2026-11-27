import React, { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

export type TasteEffectId =
  | 'painterly-landscape'
  | 'gradient-mesh'
  | 'grain-gradient'
  | 'silk-folds'
  | 'orb-sphere'
  | 'edge-glow';

interface TasteEffectProps {
  effect: TasteEffectId;
  seed?: number;
  palette?: Record<string, string>;
  params?: Record<string, number | string | boolean>;
  fallbackClass?: string;
  className?: string;
  children?: React.ReactNode;
}

type FxModule = {
  config: { base: string | null; maxLive: number; maxDpr: number };
  mount: (
    el: HTMLElement,
    id: string,
    opts: {
      palette?: Record<string, string>;
      params?: Record<string, unknown>;
      seed?: number;
    },
  ) => Promise<{ destroy: () => void; set?: (next: Record<string, unknown>) => void }>;
};

let fxPromise: Promise<FxModule | null> | null = null;

function loadFxRuntime(): Promise<FxModule | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (!fxPromise) {
    const base = `${import.meta.env.BASE_URL}assets/effects/`;
    const url = new URL(`${base}fx.js`, window.location.origin).href;
    fxPromise = import(/* @vite-ignore */ url)
      .then((mod) => {
        const fx = (mod.default || mod) as FxModule;
        fx.config.base = new URL(base, window.location.origin).href;
        fx.config.maxLive = 4;
        fx.config.maxDpr = 1.5;
        return fx;
      })
      .catch(() => null);
  }
  return fxPromise;
}

/**
 * React bridge to Leonxlnx/taste-skill's WebGL shader runtime (assets/effects/fx.js).
 * Always paints a matching CSS studio ground immediately underneath so there is never an empty frame.
 */
export function TasteEffect({
  effect,
  seed = 7,
  palette,
  params,
  fallbackClass = 'ts-ground-painting',
  className,
  children,
}: TasteEffectProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const paletteKey = JSON.stringify(palette || {});
  const paramsKey = JSON.stringify(params || {});

  useEffect(() => {
    let active = true;
    let ctrl: { destroy: () => void } | null = null;
    const el = hostRef.current;
    if (!el) return;

    loadFxRuntime().then((fx) => {
      if (!active || !fx || !hostRef.current) return;
      const parsedPalette = paletteKey !== '{}' ? JSON.parse(paletteKey) : undefined;
      const parsedParams = paramsKey !== '{}' ? JSON.parse(paramsKey) : undefined;
      fx.mount(hostRef.current, effect, {
        palette: parsedPalette,
        params: parsedParams,
        seed,
      })
        .then((c) => {
          if (!active) c.destroy();
          else ctrl = c;
        })
        .catch(() => {
          // CSS studio fallback remains visible
        });
    });

    return () => {
      active = false;
      try {
        ctrl?.destroy();
      } catch {
        // ignore cleanup race
      }
    };
  }, [effect, seed, paletteKey, paramsKey]);

  return (
    <div ref={hostRef} className={cn('relative overflow-hidden isolate', fallbackClass, className)}>
      {children}
    </div>
  );
}
