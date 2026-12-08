'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { BadgeCheck, CarFront, ExternalLink, MapPin, Quote, Sparkles, Star } from 'lucide-react';
import { listBookingReviews } from '@/lib/client-store';
import { formatThaiDate } from '@/lib/date-utils';
import type { BookingReview } from '@/types/booking';
import {
  AnimatedCounter,
  SNAPPY_SPRING,
  SpecularSheen,
  STAGGER_CONTAINER,
  STAGGER_ITEM,
} from './MotionPrimitives';
import { useShop } from './ShopProvider';

const AVATAR_GRADIENTS = [
  'from-blue-600 to-indigo-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-violet-600 to-purple-600',
  'from-sky-500 to-blue-600',
];

function getAvatarGradient(name: string): string {
  let sum = 0;
  for (let i = 0; i < name.length; i += 1) sum += name.charCodeAt(i);
  return AVATAR_GRADIENTS[sum % AVATAR_GRADIENTS.length];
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
      <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm">
        {/* Studio-Grade Dark Header with Rating Summary & Breakdown Bars */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#13203B] to-[#1E3A8A] p-5 text-white sm:p-6">
          <SpecularSheen />
          <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            {/* Left: Big Score + Glowing Stars */}
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold text-blue-200 backdrop-blur-xs">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                รีวิวจริงจากลูกค้าที่ใช้บริการ
              </span>

              <div className="mt-3 flex items-end gap-3">
                <span className="text-5xl font-bold leading-none tracking-tight tabular-nums">
                  <AnimatedCounter value={stats.avg} decimals={1} />
                </span>
                <div className="pb-1">
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s, idx) => (
                      <motion.span
                        key={s}
                        initial={{ scale: 0.4, opacity: 0, rotate: -18 }}
                        whileInView={{ scale: 1, opacity: 1, rotate: 0 }}
                        viewport={{ once: true }}
                        transition={{ ...SNAPPY_SPRING, delay: 0.05 * idx }}
                      >
                        <Star
                          className={`h-4 w-4 ${
                            s <= Math.round(stats.avg)
                              ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.6)]'
                              : 'text-slate-600'
                          }`}
                        />
                      </motion.span>
                    ))}
                  </div>
                  <p className="mt-1 text-xs font-semibold text-blue-100">
                    จากทั้งหมด {stats.total} รีวิวที่ยืนยันแล้ว
                  </p>
                </div>
              </div>
            </div>

            {/* Right: 5-Star Breakdown Bars */}
            <div className="w-full space-y-1.5 sm:w-52">
              {stats.counts.map((row) => (
                <div key={row.star} className="flex items-center gap-2 text-[11px]">
                  <span className="w-5 text-right font-bold text-white tabular-nums">
                    {row.star}★
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      whileInView={{ scaleX: row.pct / 100 }}
                      viewport={{ once: true }}
                      transition={{ type: 'spring', stiffness: 320, damping: 28, mass: 0.65 }}
                      style={{ transformOrigin: 'left center' }}
                      className="h-full w-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-300"
                    />
                  </div>
                  <span className="w-7 text-right font-semibold text-blue-100 tabular-nums">
                    {row.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Review Cards: Full-width when 1 review, snap carousel / balanced grid when multiple */}
        <div className="p-4 sm:p-5">
          <motion.div
            variants={STAGGER_CONTAINER}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, amount: 0.1 }}
            className={
              displayed.length === 1
                ? 'grid grid-cols-1 gap-3.5'
                : displayed.length >= 3 && !showAll
                  ? 'flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0'
                  : 'grid grid-cols-1 gap-3.5 sm:grid-cols-2'
            }
          >
            {displayed.map((rev, idx) => {
              const isOddLastCard =
                displayed.length > 1 &&
                displayed.length % 2 === 1 &&
                idx === displayed.length - 1;
              return (
                <motion.article
                  key={rev.id}
                  variants={STAGGER_ITEM}
                  whileHover={{ y: -4, scale: 1.01 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                  className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-gradient-to-b from-white to-[#F8FAFC] p-4 shadow-xs transition-shadow hover:border-blue-200 hover:shadow-md ${
                    displayed.length >= 3 && !showAll
                      ? 'w-[86%] shrink-0 snap-center sm:w-auto'
                      : 'w-full'
                  } ${isOddLastCard ? 'sm:col-span-2' : ''}`}
                >
                <Quote className="pointer-events-none absolute right-3.5 top-3.5 h-8 w-8 text-blue-100/80 transition-colors group-hover:text-blue-200/80" />

                <div>
                  {/* Reviewer Profile Row */}
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-sm font-bold text-white shadow-xs ${getAvatarGradient(rev.customer_name)}`}
                    >
                      {getInitial(rev.customer_name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <p className="truncate text-sm font-bold text-[#0F172A]">
                          {rev.customer_name}
                        </p>
                        <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-500" />
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`h-3.5 w-3.5 ${
                                s <= rev.rating
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-200'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-[11px] font-semibold text-slate-600">
                          • {formatReviewTime(rev.created_at)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Comment */}
                  {rev.comment ? (
                    <p className="mt-3 text-sm leading-relaxed text-slate-700">
                      “{rev.comment}”
                    </p>
                  ) : (
                    <p className="mt-3 text-sm font-medium text-slate-600">
                      ให้คะแนนความพึงพอใจ {rev.rating} ดาว
                    </p>
                  )}
                </div>

                {/* Service & Car Tag Footer */}
                <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-bold text-[#1D4ED8]">
                    <Sparkles className="h-3 w-3" />
                    <span className="max-w-[180px] truncate">{rev.service_name}</span>
                  </span>
                  {rev.car_model && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600">
                      <CarFront className="h-3 w-3 text-slate-400" />
                      <span className="max-w-[120px] truncate">{rev.car_model}</span>
                    </span>
                  )}
                </div>
              </motion.article>
              );
            })}
          </motion.div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {reviews.length > 4 && (
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-xs font-bold text-[#0F172A] hover:bg-slate-100"
              >
                {showAll ? 'ย่อรายการรีวิว' : `ดูรีวิวทั้งหมด (${reviews.length} รีวิว)`}
              </button>
            )}
            {shop.google_maps_url && (
              <a
                href={shop.google_maps_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-[#EFF6FF] px-4 text-xs font-bold text-[#1D4ED8] hover:bg-blue-100"
              >
                <MapPin className="h-3.5 w-3.5 text-rose-500" />
                <span>ให้ 5 ดาว / ดูรีวิวบน Google Maps</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
