'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { BadgeCheck, CarFront, Droplets, ExternalLink, MapPin, Quote, Star } from 'lucide-react';
import { listBookingReviews } from '@/lib/client-store';
import { formatThaiDate } from '@/lib/date-utils';
import type { BookingReview } from '@/types/booking';
import { AnimatedCounter } from './MotionPrimitives';
import { useShop } from './ShopProvider';

const AVATAR_TONES = [
  'bg-[#111111]',
  'bg-neutral-700',
  'bg-[#EA580C]',
  'bg-neutral-800',
  'bg-amber-700',
];

function getAvatarTone(name: string): string {
  let sum = 0;
  for (let i = 0; i < name.length; i += 1) sum += name.charCodeAt(i);
  return AVATAR_TONES[sum % AVATAR_TONES.length];
}

function getInitial(name: string): string {
  const cleaned = name.replace(/^คุณ\s*/i, '').trim();
  return (cleaned || name || 'ล').charAt(0).toUpperCase();
}

function formatReviewTime(iso: string): string {
  const diffDays = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (diffDays <= 0) return 'วันนี้';
  if (diffDays === 1) return 'เมื่อวาน';
  if (diffDays < 7) return `${diffDays} วันที่แล้ว`;
  return formatThaiDate(iso.slice(0, 10), 'short');
}

export function CustomerReviewsShowcase() {
  const { shop } = useShop();
  const [reviews, setReviews] = useState<BookingReview[]>([]);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let active = true;
    void listBookingReviews()
      .then((list) => {
        if (active) setReviews(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => {
    if (reviews.length === 0) return null;
    const total = reviews.length;
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    const avg = sum / total;
    const counts = [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: reviews.filter((r) => r.rating === star).length,
      pct: Math.round((reviews.filter((r) => r.rating === star).length / total) * 100),
    }));
    return { total, avg, counts };
  }, [reviews]);

  if (!stats || reviews.length === 0) return null;

  const displayed = showAll ? reviews : reviews.slice(0, 4);

  return (
    <section className="mx-auto max-w-2xl px-4 pb-12">
      <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xs">
        {/* Matte Carbon Header with Rating Summary */}
        <div className="bg-[#111111] p-5 text-white sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-bold tracking-wide text-[#F97316]">
                รีวิวจริงจากลูกค้าที่ใช้บริการ
              </p>

              <div className="mt-2.5 flex items-end gap-3">
                <span className="text-4xl font-bold leading-none tracking-tight tabular-nums sm:text-5xl">
                  <AnimatedCounter value={stats.avg} decimals={1} />
                </span>
                <div className="pb-1">
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`h-4 w-4 ${
                          s <= Math.round(stats.avg)
                            ? 'fill-[#F97316] text-[#F97316]'
                            : 'text-neutral-700'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-1 text-xs font-medium text-neutral-400">
                    จากทั้งหมด {stats.total} รีวิวที่ยืนยันแล้ว
                  </p>
                </div>
              </div>
            </div>

            {/* 5-Star Breakdown Bars */}
            <div className="w-full space-y-1.5 sm:w-52">
              {stats.counts.map((row) => (
                <div key={row.star} className="flex items-center gap-2 text-[11px]">
                  <span className="w-5 text-right font-bold text-neutral-200 tabular-nums">
                    {row.star}★
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      whileInView={{ scaleX: row.pct / 100 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.4, ease: 'easeOut' }}
                      style={{ transformOrigin: 'left center' }}
                      className="h-full w-full rounded-full bg-[#F97316]"
                    />
                  </div>
                  <span className="w-7 text-right font-medium text-neutral-400 tabular-nums">
                    {row.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Review Cards */}
        <div className="p-4 sm:p-5">
          <div
            className={
              displayed.length === 1
                ? 'grid grid-cols-1 gap-3'
                : displayed.length >= 3 && !showAll
                  ? 'flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0'
                  : 'grid grid-cols-1 gap-3 sm:grid-cols-2'
            }
          >
            {displayed.map((rev, idx) => {
              const isOddLastCard =
                displayed.length > 1 &&
                displayed.length % 2 === 1 &&
                idx === displayed.length - 1;
              return (
                <article
                  key={rev.id}
                  className={`relative flex flex-col justify-between rounded-2xl border border-neutral-200 bg-[#FAFAF9] p-4 ${
                    displayed.length >= 3 && !showAll
                      ? 'w-[86%] shrink-0 snap-center sm:w-auto'
                      : 'w-full'
                  } ${isOddLastCard ? 'sm:col-span-2' : ''}`}
                >
                  <Quote className="pointer-events-none absolute right-3.5 top-3.5 h-7 w-7 text-neutral-200" />

                  <div>
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white ${getAvatarTone(rev.customer_name)}`}
                      >
                        {getInitial(rev.customer_name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <p className="truncate text-sm font-bold text-[#111111]">
                            {rev.customer_name}
                          </p>
                          <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`h-3.5 w-3.5 ${
                                  s <= rev.rating
                                    ? 'fill-[#EA580C] text-[#EA580C]'
                                    : 'text-neutral-200'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-[11px] font-medium text-neutral-500">
                            • {formatReviewTime(rev.created_at)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {rev.comment ? (
                      <p className="mt-3 text-sm leading-relaxed text-neutral-700">
                        “{rev.comment}”
                      </p>
                    ) : (
                      <p className="mt-3 text-sm text-neutral-600">
                        ให้คะแนนความพึงพอใจ {rev.rating} ดาว
                      </p>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-neutral-200/70 pt-2.5">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#FFF7ED] px-2 py-0.5 text-[11px] font-bold text-[#C2410C]">
                      <Droplets className="h-3 w-3" />
                      <span className="max-w-[180px] truncate">{rev.service_name}</span>
                    </span>
                    {rev.car_model && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
                        <CarFront className="h-3 w-3 text-neutral-400" />
                        <span className="max-w-[120px] truncate">{rev.car_model}</span>
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {reviews.length > 4 && (
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-neutral-300 bg-white px-4 text-xs font-bold text-[#111111] hover:bg-neutral-50"
              >
                {showAll ? 'ย่อรายการรีวิว' : `ดูรีวิวทั้งหมด (${reviews.length} รีวิว)`}
              </button>
            )}
            {shop.google_maps_url && (
              <a
                href={shop.google_maps_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-neutral-100 px-4 text-xs font-bold text-[#111111] hover:bg-neutral-200"
              >
                <MapPin className="h-3.5 w-3.5 text-[#EA580C]" />
                <span>ดูรีวิวบน Google Maps</span>
                <ExternalLink className="h-3 w-3 text-neutral-500" />
              </a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
