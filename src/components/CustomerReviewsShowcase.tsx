'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Star } from 'lucide-react';
import { listBookingReviews } from '@/lib/client-store';
import type { BookingReview } from '@/types/booking';
import { STAGGER_CONTAINER, STAGGER_ITEM } from './MotionPrimitives';

export function CustomerReviewsShowcase() {
  const [reviews, setReviews] = useState<BookingReview[]>([]);

  useEffect(() => {
    let active = true;
    void listBookingReviews()
      .then((list) => {
        if (active) setReviews(list.slice(0, 6));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (reviews.length === 0) return null;

  const avg = (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1);

  return (
    <section className="mx-auto max-w-5xl px-4 pb-12">
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
              Customer Reviews
            </p>
            <h2 className="text-lg font-bold text-[#0F172A] sm:text-xl">
              รีวิวจริงจากลูกค้าที่ใช้บริการ
            </h2>
          </div>
          <div className="inline-flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2">
            <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
            <span className="text-base font-bold text-amber-900 tabular-nums">{avg}</span>
            <span className="text-xs text-amber-700">({reviews.length} รีวิว)</span>
          </div>
        </div>

        <motion.div
          variants={STAGGER_CONTAINER}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.15 }}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {reviews.map((rev) => (
            <motion.article
              key={rev.id}
              variants={STAGGER_ITEM}
              whileHover={{ y: -4, scale: 1.015 }}
              transition={{ type: 'spring', stiffness: 420, damping: 22 }}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 shadow-xs hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#0F172A]">{rev.customer_name}</p>
                  <span className="text-xs font-semibold text-amber-500">
                    {'★'.repeat(rev.rating)}
                    {'☆'.repeat(5 - rev.rating)}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {rev.service_name}
                  {rev.car_model ? ` • ${rev.car_model}` : ''}
                </p>
                {rev.comment && (
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">“{rev.comment}”</p>
                )}
              </div>
            </motion.article>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
