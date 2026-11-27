import { useEffect, useRef } from 'react';

interface LiveWaveformProps {
  stream: MediaStream | null;
  active: boolean;
}

export function LiveWaveform({ stream, active }: LiveWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let audioCtx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let dataArr: Uint8Array<ArrayBuffer> | null = null;

    if (active && stream) {
      try {
        audioCtx = new AudioContext();
        const src = audioCtx.createMediaStreamSource(stream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        dataArr = new Uint8Array(analyser.frequencyBinCount);
      } catch {
        analyser = null;
      }
    }

    const draw = (t: number) => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const bars = 38;
      const gap = w / bars;
      const barW = Math.max(2.5, gap * 0.45);

      if (analyser && dataArr) {
        analyser.getByteFrequencyData(dataArr);
      }

      for (let i = 0; i < bars; i++) {
        let amp = 0.14;
        if (active && analyser && dataArr) {
          const val = dataArr[i % dataArr.length] / 255;
          amp = Math.max(0.16, val);
        } else if (active) {
          amp = 0.25 + 0.5 * Math.abs(Math.sin(t * 0.006 + i * 0.4));
        } else {
          amp = 0.1 + 0.05 * Math.sin(t * 0.0018 + i * 0.35);
        }

        const bh = Math.max(4, amp * (h - 8));
        const x = i * gap + (gap - barW) / 2;
        const y = (h - bh) / 2;

        ctx.fillStyle = active ? '#5ab9fc' : 'rgba(136, 145, 161, 0.32)';
        ctx.beginPath();
        ctx.roundRect(x, y, barW, bh, 999);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      audioCtx?.close().catch(() => {});
    };
  }, [stream, active]);

  return <canvas ref={canvasRef} className="h-11 w-full block" />;
}
