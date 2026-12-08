'use client';

import {
  LazyMotion,
  MotionConfig,
  domAnimation,
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform,
} from 'framer-motion';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, type MouseEvent, type ReactNode } from 'react';

/**
 * 120Hz ProMotion-tuned spring presets.
 * Higher stiffness + balanced damping avoids sluggish tail settle on 120fps displays.
 */
export const SILK_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.62,
};

export const BOUNCY_SPRING = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 24,
  mass: 0.68,
};

export const SNAPPY_SPRING = {
  type: 'spring' as const,
  stiffness: 560,
  damping: 30,
  mass: 0.54,
};

/**
 * Subtle native haptic feedback on supported mobile devices (Android Chrome/PWA).
 * Silently no-ops on desktop or browsers without Vibration API.
 */
export function triggerHaptic(style: 'light' | 'medium' | 'success' = 'light') {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    if (style === 'light') navigator.vibrate(8);
    else if (style === 'medium') navigator.vibrate(14);
    else navigator.vibrate([12, 36, 22]);
  } catch {
    // Ignore blocked vibration calls
  }
}

export function AppMotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="user" transition={SILK_SPRING}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}

export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <motion.div
      key={pathname}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.6 }}
      className="flex-1"
    >
      {children}
    </motion.div>
  );
}

export function FadeInUp({
  children,
  delay = 0,
  className = '',
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28, mass: 0.68, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Smooth 120Hz spring-animated counter (supports integers and decimals via custom format).
 */
export function AnimatedCounter({
  value,
  format,
  decimals = 0,
  className = '',
}: {
  value: number;
  format?: (n: number) => string;
  decimals?: number;
  className?: string;
}) {
  const spring = useSpring(value, { stiffness: 320, damping: 26, mass: 0.62 });
  const display = useTransform(spring, (latest) => {
    if (decimals > 0) {
      const fixed = Number(latest.toFixed(decimals));
      return format ? format(fixed) : fixed.toFixed(decimals);
    }
    const rounded = Math.round(latest);
    return format ? format(rounded) : String(rounded);
  });

  useEffect(() => {
    spring.set(value);
  }, [spring, value]);

  return <motion.span className={`tabular-nums ${className}`}>{display}</motion.span>;
}

/**
 * Subtle GPU-accelerated specular light sweep across dark/premium cards.
 */
export function SpecularSheen({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      <div className="animate-sheen-sweep absolute -inset-y-12 -left-1/2 w-1/2 rotate-12 bg-gradient-to-r from-transparent via-white/[0.11] to-transparent" />
    </div>
  );
}

/**
 * Interactive Apple-Wallet-style 3D tilt + specular glare card.
 * Uses MotionValues (zero React re-renders per frame -> locked 120fps).
 */
export function TiltShineCard({
  children,
  className = '',
  glareColor = 'rgba(255,255,255,0.18)',
  maxTilt = 4.5,
}: {
  children: ReactNode;
  className?: string;
  glareColor?: string;
  maxTilt?: number;
}) {
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);

  const rotateX = useSpring(useTransform(my, [0, 1], [maxTilt, -maxTilt]), {
    stiffness: 340,
    damping: 28,
    mass: 0.5,
  });
  const rotateY = useSpring(useTransform(mx, [0, 1], [-maxTilt, maxTilt]), {
    stiffness: 340,
    damping: 28,
    mass: 0.5,
  });

  const glareX = useTransform(mx, [0, 1], ['0%', '100%']);
  const glareY = useTransform(my, [0, 1], ['0%', '100%']);
  const glareBg = useMotionTemplate`radial-gradient(circle 260px at ${glareX} ${glareY}, ${glareColor}, transparent 70%)`;

  const handleMouseMove = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      mx.set((e.clientX - rect.left) / rect.width);
      my.set((e.clientY - rect.top) / rect.height);
    },
    [mx, my]
  );

  const handleMouseLeave = useCallback(() => {
    mx.set(0.5);
    my.set(0.5);
  }, [mx, my]);

  return (
    <div style={{ perspective: 950 }} className="w-full">
      <motion.div
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        className={`relative gpu-layer ${className}`}
      >
        {children}
        <motion.div
          aria-hidden
          style={{ background: glareBg }}
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 hover:opacity-100"
        />
      </motion.div>
    </div>
  );
}

/**
 * Pure GPU-composited celebration burst (16 radial sparkles + expanding shockwave ring)
 * for booking confirmation "wow" moments.
 */
const BURST_PARTICLES = [
  { angle: 0, dist: 56, size: 7, color: '#3B82F6', delay: 0.02 },
  { angle: 24, dist: 68, size: 5, color: '#10B981', delay: 0.04 },
  { angle: 48, dist: 52, size: 8, color: '#F59E0B', delay: 0.01 },
  { angle: 72, dist: 64, size: 6, color: '#38BDF8', delay: 0.05 },
  { angle: 96, dist: 58, size: 7, color: '#34D399', delay: 0.02 },
  { angle: 120, dist: 70, size: 5, color: '#60A5FA', delay: 0.03 },
  { angle: 144, dist: 54, size: 8, color: '#FBBF24', delay: 0.06 },
  { angle: 168, dist: 66, size: 6, color: '#2563EB', delay: 0.02 },
  { angle: 192, dist: 56, size: 7, color: '#10B981', delay: 0.04 },
  { angle: 216, dist: 68, size: 5, color: '#38BDF8', delay: 0.01 },
  { angle: 240, dist: 54, size: 7, color: '#F59E0B', delay: 0.05 },
  { angle: 264, dist: 64, size: 6, color: '#3B82F6', delay: 0.03 },
  { angle: 288, dist: 58, size: 8, color: '#34D399', delay: 0.02 },
  { angle: 312, dist: 68, size: 5, color: '#60A5FA', delay: 0.04 },
  { angle: 336, dist: 52, size: 7, color: '#FBBF24', delay: 0.01 },
];

export function CelebrationBurst({ children }: { children: ReactNode }) {
  return (
    <div className="relative inline-flex items-center justify-center">
      {/* Expanding shockwave ring */}
      <motion.span
        aria-hidden
        initial={{ scale: 0.6, opacity: 0.85 }}
        animate={{ scale: 2.2, opacity: 0 }}
        transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none absolute h-16 w-16 rounded-full border-2 border-emerald-400"
      />
      <motion.span
        aria-hidden
        initial={{ scale: 0.5, opacity: 0.65 }}
        animate={{ scale: 1.75, opacity: 0 }}
        transition={{ duration: 0.58, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none absolute h-16 w-16 rounded-full border-2 border-blue-400"
      />

      {/* GPU radial sparkle particles */}
      {BURST_PARTICLES.map((p, idx) => {
        const rad = (p.angle * Math.PI) / 180;
        const tx = Math.cos(rad) * p.dist;
        const ty = Math.sin(rad) * p.dist;
        return (
          <motion.span
            key={idx}
            aria-hidden
            initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
            animate={{
              x: tx,
              y: ty,
              scale: [0, 1.25, 0],
              opacity: [1, 1, 0],
            }}
            transition={{
              duration: 0.75,
              delay: p.delay,
              ease: [0.16, 1, 0.3, 1],
            }}
            style={{
              width: p.size,
              height: p.size,
              backgroundColor: p.color,
            }}
            className="pointer-events-none absolute rounded-full"
          />
        );
      })}

      {/* Center badge pop */}
      <motion.div
        initial={{ scale: 0.4, rotate: -14, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 460, damping: 18, mass: 0.7 }}
        className="relative z-10"
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Smooth SVG stroke-draw checkmark at 120fps.
 */
export function AnimatedCheckmark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <motion.path
        d="M5 12.5l4.5 4.5L19 7.5"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.42, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
      />
    </svg>
  );
}

/**
 * Liquid GPU-composited (scaleX only) multi-step progress bar.
 */
export function SmoothStepBar({ step, total = 4 }: { step: number; total?: number }) {
  return (
    <div className="mt-3 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}>
      {Array.from({ length: total }, (_, idx) => {
        const num = idx + 1;
        const filled = num <= step;
        const active = num === step;
        return (
          <div
            key={num}
            className="relative h-1.5 overflow-hidden rounded-full bg-slate-100"
          >
            <motion.div
              initial={false}
              animate={{ scaleX: filled ? 1 : 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28, mass: 0.65 }}
              style={{ transformOrigin: 'left center' }}
              className={`h-full w-full rounded-full ${
                active
                  ? 'animate-water-flow bg-gradient-to-r from-[#1D4ED8] via-[#3B82F6] to-[#1D4ED8]'
                  : 'bg-[#1D4ED8]'
              }`}
            />
          </div>
        );
      })}
    </div>
  );
}

/**
 * Pulsing radar dot for live / real-time status pills.
 */
export function LiveRadarDot({ colorClass = 'bg-emerald-500' }: { colorClass?: string }) {
  return (
    <span className="relative flex h-2 w-2 shrink-0">
      <span
        className={`animate-radar-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${colorClass}`}
      />
      <span className={`relative inline-flex h-2 w-2 rounded-full ${colorClass}`} />
    </span>
  );
}

export const STAGGER_CONTAINER = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.042,
      delayChildren: 0.02,
    },
  },
};

export const STAGGER_ITEM = {
  hidden: { opacity: 0, y: 14, scale: 0.96 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring' as const,
      stiffness: 440,
      damping: 26,
      mass: 0.65,
    },
  },
};
