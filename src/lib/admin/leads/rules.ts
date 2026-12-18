import {
  LeadStatus,
  VerificationStatus,
  Lead,
  Interaction,
  InteractionChannel,
  EmailEventType,
  TransitionValidationResult,
  OperationalWindowStatus,
  FollowUpDueResult,
} from './types';
import {
  FOLLOW_UP_DAYS,
  DEFAULT_MAX_DAILY_SENDS,
  DEFAULT_WA_ACCOUNTS,
  OPERATIONAL_HOURS,
} from './constants';
import { sanitizePhoneNumber } from '@/lib/whatsapp';

const FREE_WEBMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.id',
  'ymail.com',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'icloud.com',
  'me.com',
  'proton.me',
  'protonmail.com',
]);

/**
 * Normalizes phone number for unique constraints and deduplication.
 * Converts to international format 628... with digits only.
 */
export function normalizeLeadPhone(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return sanitizePhoneNumber(raw.trim());
}

/**
 * Normalizes email address for dedup and lookups.
 */
export function normalizeLeadEmail(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

/**
 * Extracts normalized root hostname (without protocol or leading www.) from website URL or corporate email.
 * Skips free webmail domains (gmail.com, yahoo.com, etc.) when falling back to email.
 */
export function extractDomain(website?: string | null, email?: string | null): string | null {
  if (website && typeof website === 'string') {
    const trimmed = website.trim();
    if (trimmed) {
      const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      try {
        const parsed = new URL(candidate);
        const host = parsed.hostname.toLowerCase().replace(/^www\./, '').trim();
        if (host && host.includes('.')) {
          return host;
        }
      } catch {
        const fallbackHost = trimmed
          .toLowerCase()
          .replace(/^https?:\/\//, '')
          .replace(/^www\./, '')
          .split('/')[0]
          .split('?')[0]
          .trim();
        if (fallbackHost && fallbackHost.includes('.')) {
          return fallbackHost;
        }
      }
    }
  }

  const normalizedEmail = normalizeLeadEmail(email);
  if (normalizedEmail) {
    const emailDomain = normalizedEmail.split('@')[1];
    if (emailDomain && !FREE_WEBMAIL_DOMAINS.has(emailDomain)) {
      return emailDomain;
    }
  }

  return null;
}

/**
 * Normalizes interaction channel inputs (accepts legacy 'wa_business' alias).
 */
export function normalizeInteractionChannel(
  raw?: string | null,
  fallback: InteractionChannel = 'whatsapp'
): InteractionChannel {
  if (!raw || typeof raw !== 'string') return fallback;
  const norm = raw.trim().toLowerCase();
  if (norm === 'email') return 'email';
  if (norm === 'whatsapp' || norm === 'wa_business' || norm === 'wa') return 'whatsapp';
  return fallback;
}

/**
 * Derives CRM tier (1..3) from B2B email score (0..100).
 */
export function deriveTierFromScore(skor?: number | null): 1 | 2 | 3 {
  if (typeof skor !== 'number' || Number.isNaN(skor)) return 2;
  if (skor >= 90) return 1;
  if (skor >= 80) return 2;
  return 3;
}

/**
 * Maps Brevo webhook/CSV event names to canonical EmailEventType values.
 */
export function mapBrevoEventName(raw?: string | null): EmailEventType | null {
  if (!raw || typeof raw !== 'string') return null;
  const norm = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');

  switch (norm) {
    case 'sent':
    case 'request':
      return 'sent';
    case 'delivered':
      return 'delivered';
    case 'opened':
    case 'first_opening':
    case 'unique_opened':
    case 'proxy_open':
      return 'opened';
    case 'click':
    case 'clicked':
      return 'clicked';
    case 'soft_bounce':
      return 'soft_bounce';
    case 'hard_bounce':
      return 'hard_bounce';
    case 'blocked':
      return 'blocked';
    case 'deferred':
      return 'deferred';
    case 'invalid':
    case 'invalid_email':
      return 'invalid';
    case 'spam':
    case 'complaint':
      return 'spam';
    case 'unsubscribed':
      return 'unsubscribed';
    case 'error':
      return 'error';
    default:
      return null;
  }
}

/**
 * Parses Brevo CSV timestamps ("DD-MM-YYYY HH:mm:ss" in WIB) or ISO/epoch timestamps into UTC ISO string.
 */
export function parseBrevoTimestampWib(raw: string | number): string {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const ms = raw < 1e12 ? raw * 1000 : raw;
    return new Date(ms).toISOString();
  }

  const trimmed = String(raw || '').trim();
  const dmyMatch = trimmed.match(/^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/);
  if (dmyMatch) {
    const [, dd, mm, yyyy, hh, min, ss] = dmyMatch;
    return new Date(`${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}+07:00`).toISOString();
  }

  if (/^\d+$/.test(trimmed)) {
    const num = Number(trimmed);
    const ms = num < 1e12 ? num * 1000 : num;
    return new Date(ms).toISOString();
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid Brevo timestamp: "${trimmed}"`);
  }
  return parsed.toISOString();
}

/**
 * Validates whether a lead status transition is permitted according to business rules.
 */
export function canTransition(
  from: LeadStatus,
  to: LeadStatus,
  lead: {
    tier: number;
    verification_status: VerificationStatus;
    catatan?: string | null;
  }
): TransitionValidationResult {
  if (from === to) {
    return { allowed: true };
  }

  // Rule 3: do_not_contact = total block. Cannot transition out to active statuses.
  if (from === 'do_not_contact') {
    return {
      allowed: false,
      reason: 'Prospek berstatus Do Not Contact diblokir dari semua perubahan status.',
    };
  }

  // Any active status can be moved to do_not_contact or closed
  if (to === 'do_not_contact' || to === 'closed') {
    return { allowed: true };
  }

  // Rule 2: Tier 4 = benchmark-only. Cannot move to siap_kirim / terkirim / followup_*
  if (lead.tier === 4) {
    if (['siap_kirim', 'terkirim', 'followup_1', 'followup_2'].includes(to)) {
      return {
        allowed: false,
        reason: 'Prospek Tier 4 adalah benchmark-only dan tidak boleh dipindahkan ke antrean penawaran atau follow-up.',
      };
    }
    if (to === 'benchmark_only' || to === 'tidak_layak' || to === 'hold' || to === 'riset') {
      return { allowed: true };
    }
  }

  if (to === 'benchmark_only' && lead.tier !== 4) {
    return {
      allowed: false,
      reason: 'Status benchmark_only hanya untuk prospek Tier 4.',
    };
  }

  // Rule 4: Contact not verified cannot move to siap_kirim
  if (to === 'siap_kirim') {
    if (lead.verification_status === 'belum' || lead.verification_status === 'tidak_layak') {
      return {
        allowed: false,
        reason: 'Kontak belum terverifikasi tidak bisa dipindahkan ke Siap Kirim.',
      };
    }

    if (lead.verification_status === 'hold') {
      return {
        allowed: false,
        reason: 'Kontak dalam status hold verifikasi manual. Verifikasi terlebih dahulu.',
      };
    }

    if (lead.verification_status === 'parsial') {
      return {
        allowed: true,
        warning: 'Kontak terverifikasi parsial: pastikan catatan verifikasi sudah dicek sebelum kirim.',
      };
    }

    if (lead.verification_status === 'terverifikasi') {
      return { allowed: true };
    }
  }

  // Rule 1: Follow-up maximum 2x
  if (from === 'followup_2') {
    if (to === 'pause' || to === 'replied') {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: 'Follow-up maksimal 2x — prospek di-pause sesuai aturan.',
    };
  }

  if (to === 'followup_1') {
    if (from !== 'terkirim') {
      return {
        allowed: false,
        reason: 'Follow-up 1 hanya dapat dicatat setelah status Terkirim.',
      };
    }
    return { allowed: true };
  }

  if (to === 'followup_2') {
    if (from !== 'followup_1') {
      return {
        allowed: false,
        reason: 'Follow-up 2 hanya dapat dicatat setelah Follow-up 1.',
      };
    }
    return { allowed: true };
  }

  if (from === 'pause' && ['followup_1', 'followup_2', 'terkirim'].includes(to)) {
    return {
      allowed: false,
      reason: 'Prospek yang di-pause tidak dapat langsung dilanjutkan ke follow-up tanpa balasan atau riset ulang.',
    };
  }

  if (from === 'riset') {
    if (['terverifikasi', 'hold', 'tidak_layak', 'siap_kirim', 'benchmark_only'].includes(to)) {
      return { allowed: true };
    }
  }

  if (from === 'terverifikasi' || from === 'hold') {
    if (to === 'siap_kirim' || to === 'hold' || to === 'tidak_layak' || to === 'terverifikasi') {
      return { allowed: true };
    }
  }

  if (from === 'siap_kirim') {
    if (to === 'terkirim' || to === 'hold' || to === 'tidak_layak') {
      return { allowed: true };
    }
  }

  if (from === 'terkirim') {
    if (to === 'pause' || to === 'replied') {
      return { allowed: true };
    }
  }

  if (from === 'followup_1') {
    if (to === 'pause' || to === 'replied') {
      return { allowed: true };
    }
  }

  if (from === 'replied') {
    if (to === 'pause') {
      return { allowed: true };
    }
  }

  return { allowed: true };
}

/**
 * Checks current operational window in WIB (Asia/Jakarta).
 * Max sends/day (defaults to 5) and waAccounts (defaults to 2), Monday to Friday, 09:00 - 15:00 WIB.
 */
export function getOperationalWindowStatus(
  now: Date = new Date(),
  slotsUsedToday: number = 0,
  maxDailySlots: number = DEFAULT_MAX_DAILY_SENDS,
  waAccounts: number = DEFAULT_WA_ACCOUNTS
): OperationalWindowStatus {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: OPERATIONAL_HOURS.timezone,
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const partMap: Record<string, string> = {};
  parts.forEach((p) => {
    partMap[p.type] = p.value;
  });

  const weekday = partMap['weekday'];
  const hour = parseInt(partMap['hour'] || '0', 10);
  const minute = parseInt(partMap['minute'] || '0', 10);

  const isMonToFri = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(weekday);
  const isOperationalHour =
    hour >= OPERATIONAL_HOURS.startHour && hour < OPERATIONAL_HOURS.endHour;

  const isInOperationalWindow = isMonToFri && isOperationalHour;
  const slotsRemaining = Math.max(0, maxDailySlots - slotsUsedToday);

  const formattedTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} WIB (${weekday})`;

  return {
    isOperationalDay: isMonToFri,
    isOperationalHour,
    isInOperationalWindow,
    slotsUsedToday,
    maxDailySlots,
    slotsRemaining,
    currentTimeWIB: formattedTime,
    waAccounts,
  };
}

/**
 * Calculates whether a lead is due for follow-up.
 * Follow-up due = 7 calendar days after the latest outreach interaction
 * (penawaran / followup_1) without a subsequent balasan_masuk, and status is active.
 * Optionally filters interactions by channel ('whatsapp' | 'email').
 */
export function isFollowUpDue(
  lead: Pick<Lead, 'status'> & Partial<Pick<Lead, 'followup_email_berikutnya_pada' | 'balasan_terakhir_pada'>>,
  interactions: Interaction[],
  referenceDate: Date = new Date(),
  channel?: InteractionChannel
): FollowUpDueResult {
  if (!['terkirim', 'followup_1'].includes(lead.status)) {
    return {
      isDue: false,
      daysOverdue: 0,
      lastInteractionDate: null,
      lastInteractionType: null,
    };
  }

  const relevantInteractions = channel
    ? interactions.filter(
        (i) => normalizeInteractionChannel(i.channel) === channel || i.jenis === 'balasan_masuk'
      )
    : interactions;

  const sorted = [...relevantInteractions].sort(
    (a, b) =>
      new Date(b.terjadi_pada).getTime() - new Date(a.terjadi_pada).getTime()
  );

  const lastOutreach = sorted.find((i) =>
    ['penawaran', 'followup_1'].includes(i.jenis)
  );

  if (!lastOutreach) {
    if (channel === 'email' && lead.followup_email_berikutnya_pada) {
      const dueTime = new Date(lead.followup_email_berikutnya_pada).getTime();
      const refTime = referenceDate.getTime();
      if (refTime >= dueTime) {
        const daysOverdue = Math.floor((refTime - dueTime) / (1000 * 60 * 60 * 24));
        return {
          isDue: true,
          daysOverdue,
          lastInteractionDate: null,
          lastInteractionType: null,
        };
      }
    }
    return {
      isDue: false,
      daysOverdue: 0,
      lastInteractionDate: null,
      lastInteractionType: null,
    };
  }

  const outreachTime = new Date(lastOutreach.terjadi_pada).getTime();
  const subsequentReply = sorted.find(
    (i) =>
      i.jenis === 'balasan_masuk' &&
      new Date(i.terjadi_pada).getTime() >= outreachTime
  );

  if (subsequentReply) {
    return {
      isDue: false,
      daysOverdue: 0,
      lastInteractionDate: lastOutreach.terjadi_pada,
      lastInteractionType: lastOutreach.jenis,
    };
  }

  const refTime = referenceDate.getTime();
  const diffDays = Math.floor(
    (refTime - outreachTime) / (1000 * 60 * 60 * 24)
  );

  const isDue = diffDays >= FOLLOW_UP_DAYS;
  const daysOverdue = isDue ? diffDays - FOLLOW_UP_DAYS : 0;

  return {
    isDue,
    daysOverdue,
    lastInteractionDate: lastOutreach.terjadi_pada,
    lastInteractionType: lastOutreach.jenis,
  };
}

/**
 * Generates an official WhatsApp click-to-chat link for a lead.
 */
export function buildLeadWhatsAppUrl(
  phoneNumber: string | null | undefined,
  message?: string
): string {
  const normalized = normalizeLeadPhone(phoneNumber);
  if (!normalized) return '';
  if (message && message.trim()) {
    return `https://wa.me/${normalized}?text=${encodeURIComponent(message.trim())}`;
  }
  return `https://wa.me/${normalized}`;
}

/**
 * Generates a mailto link for an email lead, optionally prefilling subject & body.
 */
export function buildLeadMailtoUrl(
  email: string | null | undefined,
  subject?: string | null,
  body?: string | null
): string {
  const normalized = normalizeLeadEmail(email);
  if (!normalized) return '';
  const params = new URLSearchParams();
  if (subject && subject.trim()) params.set('subject', subject.trim());
  if (body && body.trim()) params.set('body', body.trim());
  const qs = params.toString();
  return qs ? `mailto:${normalized}?${qs}` : `mailto:${normalized}`;
}
