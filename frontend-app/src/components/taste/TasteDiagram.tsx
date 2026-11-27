import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

type DiagramModule = {
  mount: (el: HTMLElement, spec: Record<string, unknown>) => { destroy?: () => void } | void;
};

let dgPromise: Promise<DiagramModule | null> | null = null;

function loadDiagramRuntime(): Promise<DiagramModule | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (!dgPromise) {
    const url = new URL(`${import.meta.env.BASE_URL}assets/diagrams/diagram.js`, window.location.origin).href;
    dgPromise = import(/* @vite-ignore */ url)
      .then((mod) => (mod.default || mod) as DiagramModule)
      .catch(() => null);
  }
  return dgPromise;
}

interface TasteDiagramProps {
  spec: Record<string, unknown>;
  className?: string;
}

/**
 * React bridge to Leonxlnx/taste-skill's pulsing node-and-line diagram engine (assets/diagrams/diagram.js).
 */
export function TasteDiagram({ spec, className }: TasteDiagramProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const specKey = JSON.stringify(spec);

  useEffect(() => {
    let active = true;
    let instance: { destroy?: () => void } | void;
    const el = hostRef.current;
    if (!el) return;

    loadDiagramRuntime().then((dg) => {
      if (!active || !dg || !hostRef.current) return;
      hostRef.current.innerHTML = '';
      try {
        instance = dg.mount(hostRef.current, JSON.parse(specKey));
      } catch {
        // leave container clean
      }
    });

    return () => {
      active = false;
      try {
        instance?.destroy?.();
      } catch {
        // ignore
      }
    };
  }, [specKey]);

  return <div ref={hostRef} className={cn('dg', className)} />;
}
