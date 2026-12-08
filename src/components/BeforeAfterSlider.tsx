'use client';

import { useCallback, useRef, useState } from 'react';
import { ChevronsLeftRight } from 'lucide-react';
import { triggerHaptic } from './MotionPrimitives';

const BEFORE_AFTER_PREFIX = 'ba_v1::';
const BEFORE_AFTER_SEP = '||after||';

export function encodeGalleryImages(afterUrl: string, beforeUrl?: string): string {
  const cleanAfter = afterUrl.trim();
  const cleanBefore = (beforeUrl ?? '').trim();
  if (!cleanBefore) return cleanAfter;
  return `${BEFORE_AFTER_PREFIX}${cleanBefore}${BEFORE_AFTER_SEP}${cleanAfter}`;
}

export function parseGalleryImages(raw: string): { afterUrl: string; beforeUrl?: string } {
  const value = (raw ?? '').trim();
  if (value.startsWith(BEFORE_AFTER_PREFIX)) {
    const body = value.slice(BEFORE_AFTER_PREFIX.length);
    const sepIdx = body.indexOf(BEFORE_AFTER_SEP);
    if (sepIdx !== -1) {
      const beforeUrl = body.slice(0, sepIdx).trim();
      const afterUrl = body.slice(sepIdx + BEFORE_AFTER_SEP.length).trim();
      if (beforeUrl && afterUrl) return { beforeUrl, afterUrl };
    }
  }
  return { afterUrl: value };
}

interface BeforeAfterSliderProps {
  beforeUrl: string;
  afterUrl: string;
  alt?: string;
  beforeLabel?: string;
  afterLabel?: string;
  className?: string;
}

/**
 * 120fps touch & mouse interactive Before / After image comparison slider.
 * Uses GPU-accelerated clip-path & translate3d with pointer capture for butter-smooth dragging.
 */
export function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  alt = 'ภาพเปรียบเทียบก่อนและหลังล้างรถ',
  beforeLabel = 'ก่อนล้าง',
  afterLabel = 'หลังล้าง ✨',
  className = 'aspect-[16/10]',
}: BeforeAfterSliderProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [percent, setPercent] = useState(50);
  const [dragging, setDragging] = useState(false);

  const updateFromClientX = useCallback((clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const next = ((clientX - rect.left) / rect.width) * 100;
    setPercent(Math.max(4, Math.min(96, next)));
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    triggerHaptic('light');
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      role="slider"
      aria-label="เลื่อนเทียบภาพก่อนล้างและหลังล้าง"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') setPercent((p) => Math.max(4, p - 5));
        if (e.key === 'ArrowRight') setPercent((p) => Math.min(96, p + 5));
      }}
      className={`group relative w-full select-none overflow-hidden rounded-2xl bg-slate-900 touch-none cursor-ew-resize ${className}`}
    >
      {/* After Image (Full Background) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={afterUrl}
        alt={`${alt} - หลังล้าง`}
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />

      {/* Before Image (Clipped to left side up to percent%) */}
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={beforeUrl}
          alt={`${alt} - ก่อนล้าง`}
          draggable={false}
          className="h-full w-full object-cover"
        />
      </div>

      {/* Labels */}
      <span className="pointer-events-none absolute left-3 top-3 z-10 rounded-full bg-slate-950/75 px-2.5 py-1 text-[11px] font-bold text-amber-300 backdrop-blur-xs">
        {beforeLabel}
      </span>
      <span className="pointer-events-none absolute right-3 top-3 z-10 rounded-full bg-emerald-600/90 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
        {afterLabel}
      </span>

      {/* Swipe Hint */}
      {!dragging && (
        <span className="pointer-events-none absolute bottom-2.5 left-1/2 z-10 -translate-x-1/2 rounded-full bg-slate-950/65 px-2.5 py-0.5 text-[10px] font-semibold text-white/90 backdrop-blur-xs">
          ลากซ้าย-ขวาเพื่อเทียบ
        </span>
      )}

      {/* Vertical Divider Line + Handle */}
      <div
        className="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.45)]"
        style={{ left: `${percent}%` }}
      >
        <div
          className={`absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#1D4ED8] text-white shadow-lg transition-transform duration-150 ${
            dragging ? 'scale-110' : 'group-hover:scale-105'
          }`}
        >
          <ChevronsLeftRight className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}
