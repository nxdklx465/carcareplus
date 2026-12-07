'use client';

import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import type { AuditLogCategory, AuditLogEntry } from '@/types/booking';

const LOCAL_AUDIT_KEY = 'lek_carcare_audit_logs_v1';
const MAX_LOCAL_LOGS = 500;

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function readLocalLogs(): AuditLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_AUDIT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AuditLogEntry[]) : [];
  } catch {
    return [];
  }
}

function appendLocalLog(entry: AuditLogEntry): void {
  if (typeof window === 'undefined') return;
  try {
    const next = [entry, ...readLocalLogs()].slice(0, MAX_LOCAL_LOGS);
    window.localStorage.setItem(LOCAL_AUDIT_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
}

export interface LogAuditInput {
  category: AuditLogCategory;
  action: string;
  actor: string;
  targetRef?: string;
  summary: string;
  amount?: number | null;
  details?: Record<string, unknown>;
}

/**
 * Records an immutable anti-fraud audit event to Supabase (with automatic local backup).
 * Never throws so business actions are never disrupted if audit_logs hasn't been migrated yet.
 */
export async function recordAuditLog(input: LogAuditInput): Promise<void> {
  const entry: AuditLogEntry = {
    id: makeId(),
    category: input.category,
    action: input.action,
    actor: input.actor || 'system',
    target_ref: input.targetRef ?? '',
    summary: input.summary,
    amount: input.amount ?? null,
    details: input.details ?? {},
    created_at: new Date().toISOString(),
  };

  appendLocalLog(entry);

  if (!isSupabaseConfigured()) return;
  try {
    const sb = getSupabaseClient();
    await sb.from('audit_logs').insert({
      category: entry.category,
      action: entry.action,
      actor: entry.actor,
      target_ref: entry.target_ref,
      summary: entry.summary,
      amount: entry.amount,
      details: entry.details,
    });
  } catch {
    // Silent fallback — local log already captured
  }
}

export async function listAuditLogs(limit = 200): Promise<AuditLogEntry[]> {
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseClient();
      const { data, error } = await sb
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (!error && Array.isArray(data)) {
        return data.map((row) => ({
          id: String(row.id),
          category: (row.category as AuditLogCategory) ?? 'booking',
          action: String(row.action ?? ''),
          actor: String(row.actor ?? 'system'),
          target_ref: String(row.target_ref ?? ''),
          summary: String(row.summary ?? ''),
          amount: row.amount !== null && row.amount !== undefined ? Number(row.amount) : null,
          details:
            row.details && typeof row.details === 'object'
              ? (row.details as Record<string, unknown>)
              : {},
          created_at: String(row.created_at ?? new Date().toISOString()),
        }));
      }
    } catch {
      // Fallback to local logs
    }
  }

  return readLocalLogs().slice(0, limit);
}
