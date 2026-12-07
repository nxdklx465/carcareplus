'use client';

import {
  LazyMotion,
  MotionConfig,
  domAnimation,
  motion,
  useSpring,
  useTransform,
} from 'framer-motion';
import { usePathname } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

export const BOUNCY_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 22,
  mass: 0.75,
};

export const SNAPPY_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 25,
  mass: 0.65,
};

export function AppMotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="user" transition={BOUNCY_SPRING}>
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
      initial={{ opacity: 0, y: 14, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 360, damping: 24, mass: 0.75 }}
      className="flex-1 will-change-transform"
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
      initial={{ opacity: 0, y: 18, scale: 0.97 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ type: 'spring', stiffness: 340, damping: 22, mass: 0.8, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Smooth bouncy spring-animated integer counter (great for live bays, counts, and prices).
 */
export function AnimatedCounter({
  value,
  format,
  className = '',
}: {
  value: number;
  format?: (n: number) => string;
  className?: string;
}) {
  const spring = useSpring(value, { stiffness: 260, damping: 20, mass: 0.7 });
  const display = useTransform(spring, (latest) => {
    const rounded = Math.round(latest);
    return format ? format(rounded) : String(rounded);
  });

  useEffect(() => {
    spring.set(value);
  }, [spring, value]);

  return <motion.span className={`tabular-nums ${className}`}>{display}</motion.span>;
}

/**
 * Subtle GPU-accelerated specular light sweep across dark charcoal surfaces.
 */
export function SpecularSheen({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      <div className="animate-sheen-sweep absolute -inset-y-10 -left-1/2 w-1/2 rotate-12 bg-gradient-to-r from-transparent via-white/[0.08] to-transparent" />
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
      staggerChildren: 0.055,
      delayChildren: 0.03,
    },
  },
};

export const STAGGER_ITEM = {
  hidden: { opacity: 0, y: 18, scale: 0.95 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring' as const,
      stiffness: 380,
      damping: 22,
      mass: 0.75,
    },
  },
};
