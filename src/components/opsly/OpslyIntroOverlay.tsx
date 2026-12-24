import React, { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { OPSLY_LOGO_PATHS } from './OpslyLogo';

interface OpslyIntroOverlayProps {
  visible: boolean;
  onComplete: () => void;
}

const WORDMARK_LETTERS = ['O', 'p', 's', 'l', 'y'] as const;

const TICKER_MESSAGES = [
  'Initializing Opsly…',
  'Ready.'
] as const;

export const OpslyIntroOverlay: React.FC<OpslyIntroOverlayProps> = ({
  visible,
  onComplete
}) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `opsly-intro-bg-${uid}`;
  const borderId = `opsly-intro-border-${uid}`;
  const outerId = `opsly-intro-outer-${uid}`;
  const innerId = `opsly-intro-inner-${uid}`;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stepIndex, setStepIndex] = useState<number>(0);

  // Subtle ambient particle + perspective grid backdrop
  useEffect(() => {
    if (!visible || typeof window === 'undefined') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      onComplete();
      return;
    }

    let rafId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const particles = Array.from({ length: 38 }, (_, i) => ({
      x: (((i * 197.3) % 100) / 100) * width,
      y: (((i * 313.7) % 100) / 100) * height,
      r: 0.9 + (i % 3) * 0.55,
      vx: ((i % 5) - 2) * 0.07,
      vy: -0.12 - (i % 4) * 0.05,
      alpha: 0.12 + (i % 5) * 0.045
    }));

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.04)';
      ctx.lineWidth = 1;
      const gridStep = 64;
      for (let x = 0; x < width; x += gridStep) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += gridStep) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -10) p.y = height + 10;
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(56, 189, 248, ${p.alpha})`;
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(draw);
    };

    draw();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, [visible, onComplete]);

  // Ticker progression + smooth auto-dismiss (~2.7s)
  useEffect(() => {
    if (!visible || typeof window === 'undefined') return;
    setStepIndex(0);

    const tReady = window.setTimeout(() => setStepIndex(1), 1800);
    const tEnd = window.setTimeout(() => onComplete(), 2700);

    return () => {
      window.clearTimeout(tReady);
      window.clearTimeout(tEnd);
    };
  }, [visible, onComplete]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="opsly-intro-overlay"
          initial={{ opacity: 1, scale: 1 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0B0F17] text-white overflow-hidden select-none"
          role="dialog"
          aria-modal="true"
          aria-label="Opsly launch animation"
        >
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-90"
          />

          {/* Soft cyan-to-indigo glow pulse */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0.2, scale: 0.85 }}
            animate={{ opacity: [0.22, 0.42, 0.26], scale: [0.9, 1.08, 1] }}
            transition={{ duration: 2.6, ease: 'easeInOut' }}
            className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[340px] rounded-full bg-gradient-to-br from-sky-500/20 via-blue-500/12 to-indigo-500/22 blur-[110px]"
          />

          <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-md w-full">
            {/* Animated stroke-draw geometric Opsly emblem */}
            <motion.div
              initial={{ opacity: 0, scale: 0.82 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              className="relative mb-7"
            >
              <motion.div
                aria-hidden="true"
                initial={{ opacity: 0, scale: 0.75 }}
                animate={{ opacity: [0, 0.7, 0.38], scale: [0.8, 1.12, 1] }}
                transition={{ duration: 1.8, ease: [0.16, 1, 0.3, 1] }}
                className="absolute -inset-5 rounded-[30px] bg-gradient-to-br from-sky-400/30 via-blue-500/15 to-indigo-500/30 blur-2xl"
              />

              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 64 64"
                width={84}
                height={84}
                fill="none"
                aria-hidden="true"
                className="relative drop-shadow-[0_0_28px_rgba(56,189,248,0.28)]"
              >
                <defs>
                  <linearGradient id={bgId} x1="6" y1="2" x2="58" y2="62" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#141E33" />
                    <stop offset="55%" stopColor="#0B0F17" />
                    <stop offset="100%" stopColor="#070A10" />
                  </linearGradient>
                  <linearGradient id={borderId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.55" />
                    <stop offset="50%" stopColor="#64748B" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#6366F1" stopOpacity="0.55" />
                  </linearGradient>
                  <linearGradient id={outerId} x1="12" y1="12" x2="52" y2="52" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#38BDF8" />
                    <stop offset="100%" stopColor="#6366F1" />
                  </linearGradient>
                  <linearGradient id={innerId} x1="50" y1="14" x2="14" y2="50" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#BAE6FD" />
                    <stop offset="48%" stopColor="#38BDF8" />
                    <stop offset="100%" stopColor="#818CF8" />
                  </linearGradient>
                </defs>

                {/* Squircle housing */}
                <motion.rect
                  x="2"
                  y="2"
                  width="60"
                  height="60"
                  rx="16"
                  fill={`url(#${bgId})`}
                  stroke={`url(#${borderId})`}
                  strokeWidth="1.5"
                  initial={{ pathLength: 0, fillOpacity: 0 }}
                  animate={{ pathLength: 1, fillOpacity: 1 }}
                  transition={{
                    pathLength: { duration: 0.75, ease: [0.16, 1, 0.3, 1] },
                    fillOpacity: { duration: 0.55, delay: 0.15, ease: 'easeOut' }
                  }}
                />

                {/* Outer modular O ring arcs */}
                <motion.path
                  d={OPSLY_LOGO_PATHS.outerTop}
                  stroke={`url(#${outerId})`}
                  strokeWidth="4.6"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{
                    pathLength: { duration: 0.7, delay: 0.25, ease: [0.16, 1, 0.3, 1] },
                    opacity: { duration: 0.2, delay: 0.25 }
                  }}
                />
                <motion.path
                  d={OPSLY_LOGO_PATHS.outerBottom}
                  stroke={`url(#${outerId})`}
                  strokeWidth="4.6"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{
                    pathLength: { duration: 0.7, delay: 0.38, ease: [0.16, 1, 0.3, 1] },
                    opacity: { duration: 0.2, delay: 0.38 }
                  }}
                />

                {/* Inner interlocking arcs */}
                <motion.path
                  d={OPSLY_LOGO_PATHS.innerRight}
                  stroke={`url(#${innerId})`}
                  strokeWidth="3.8"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{
                    pathLength: { duration: 0.58, delay: 0.62, ease: [0.16, 1, 0.3, 1] },
                    opacity: { duration: 0.18, delay: 0.62 }
                  }}
                />
                <motion.path
                  d={OPSLY_LOGO_PATHS.innerLeft}
                  stroke={`url(#${innerId})`}
                  strokeWidth="3.8"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{
                    pathLength: { duration: 0.58, delay: 0.74, ease: [0.16, 1, 0.3, 1] },
                    opacity: { duration: 0.18, delay: 0.74 }
                  }}
                />
              </svg>
            </motion.div>

            {/* Letter-by-letter Opsly reveal */}
            <h2
              aria-label="Opsly"
              className="font-display text-4xl sm:text-5xl font-bold tracking-[-0.035em] text-white flex items-center justify-center"
            >
              {WORDMARK_LETTERS.map((letter, idx) => (
                <motion.span
                  key={letter + idx}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.42,
                    delay: 0.85 + idx * 0.06,
                    ease: [0.16, 1, 0.3, 1]
                  }}
                  className="inline-block"
                >
                  {letter}
                </motion.span>
              ))}
            </h2>

            {/* Subtle status ticker */}
            <div className="h-6 mt-3 flex items-center justify-center overflow-hidden">
              <AnimatePresence mode="wait" initial={false}>
                <motion.p
                  key={stepIndex}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className={`text-xs sm:text-sm font-mono tracking-tight ${
                    stepIndex === 1 ? 'text-sky-300' : 'text-slate-400'
                  }`}
                >
                  {TICKER_MESSAGES[stepIndex]}
                </motion.p>
              </AnimatePresence>
            </div>

            {/* Minimal progress beam */}
            <div className="w-56 sm:w-64 h-[2px] rounded-full bg-white/[0.08] overflow-hidden mt-7">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 2.45, ease: [0.22, 1, 0.36, 1] }}
                className="h-full w-full origin-left bg-gradient-to-r from-[#38BDF8] via-[#60A5FA] to-[#6366F1]"
              />
            </div>

            <button
              type="button"
              onClick={onComplete}
              className="mt-8 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer px-3 py-1.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
            >
              <span>Skip Intro</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
