import {
  LeadStatus,
  VerificationStatus,
  InteractionType,
  ChannelUtama,
  EmailEventType,
} from './types';

export const FOLLOW_UP_DAYS = 7;
export const DEFAULT_MAX_DAILY_SENDS = 5;
export const MAX_DAILY_SENDS = DEFAULT_MAX_DAILY_SENDS;
export const DEFAULT_WA_ACCOUNTS = 2;

export const DEFAULT_MAX_DAILY_EMAIL_SENDS = 25;
export const DEFAULT_EMAIL_ACCOUNTS = 1;
export const DEFAULT_EMAIL_SENDER = 'info@nalarsolusidigital.my.id';

export const SETTINGS_LIMITS = {
  maxDailySlots: { min: 1, max: 50 },
  waAccounts: { min: 1, max: 10 },
  maxDailyEmailSlots: { min: 1, max: 300 },
  emailAccounts: { min: 1, max: 20 },
} as const;

export const OPERATIONAL_HOURS = {
  startHour: 9,
  endHour: 15,
  timezone: 'Asia/Jakarta',
} as const;

export const BOUNCE_EMAIL_EVENTS: readonly EmailEventType[] = [
  'soft_bounce',
  'hard_bounce',
  'blocked',
  'deferred',
  'invalid',
  'error',
] as const;

export const ALL_LEAD_STATUSES: readonly LeadStatus[] = [
  'riset',
  'terverifikasi',
  'hold',
  'siap_kirim',
  'terkirim',
  'followup_1',
  'followup_2',
  'pause',
  'replied',
  'closed',
  'tidak_layak',
  'do_not_contact',
  'benchmark_only',
] as const;

export const CONTACTED_LEAD_STATUSES: readonly LeadStatus[] = [
  'terkirim',
  'followup_1',
  'followup_2',
  'pause',
  'replied',
  'closed',
] as const;

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  riset: 'Riset',
  terverifikasi: 'Terverifikasi',
  hold: 'Hold',
  tidak_layak: 'Tidak Layak',
  siap_kirim: 'Siap Kirim',
  terkirim: 'Terkirim',
  followup_1: 'Follow-up 1',
  followup_2: 'Follow-up 2',
  pause: 'Pause',
  replied: 'Replied',
  closed: 'Closed',
  do_not_contact: 'Do Not Contact',
  benchmark_only: 'Benchmark Only',
};

export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  belum: 'Belum Verifikasi',
  terverifikasi: 'Terverifikasi',
  parsial: 'Parsial',
  hold: 'Hold',
  tidak_layak: 'Tidak Layak',
};

export const INTERACTION_TYPE_LABELS: Record<InteractionType, string> = {
  penawaran: 'Penawaran Pertama',
  followup_1: 'Follow-up 1',
  followup_2: 'Follow-up 2',
  balasan_masuk: 'Balasan Masuk',
  catatan: 'Catatan',
};

export const CHANNEL_UTAMA_LABELS: Record<ChannelUtama, string> = {
  whatsapp: 'WhatsApp',
  email: 'Email',
  keduanya: 'WA + Email',
};

export const CHANNEL_UTAMA_BADGES: Record<
  ChannelUtama,
  { bg: string; text: string; border: string }
> = {
  whatsapp: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  email: { bg: 'bg-sky-50', text: 'text-sky-700', border: 'border-sky-200' },
  keduanya: { bg: 'bg-violet-50', text: 'text-violet-700', border: 'border-violet-200' },
};

export const EMAIL_EVENT_LABELS: Record<EmailEventType, string> = {
  sent: 'Sent',
  delivered: 'Delivered',
  opened: 'Opened',
  clicked: 'Clicked',
  soft_bounce: 'Soft Bounce',
  hard_bounce: 'Hard Bounce',
  blocked: 'Blocked',
  deferred: 'Deferred',
  invalid: 'Invalid',
  spam: 'Spam',
  unsubscribed: 'Unsubscribed',
  error: 'Error',
};

export const EMAIL_EVENT_BADGES: Record<
  EmailEventType,
  { bg: string; text: string; border: string }
> = {
  sent: { bg: 'bg-slate-50', text: 'text-slate-700', border: 'border-slate-200' },
  delivered: { bg: 'bg-sky-50', text: 'text-sky-700', border: 'border-sky-200' },
  opened: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  clicked: { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200' },
  soft_bounce: { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200' },
  hard_bounce: { bg: 'bg-rose-50', text: 'text-rose-800', border: 'border-rose-200' },
  blocked: { bg: 'bg-rose-50', text: 'text-rose-800', border: 'border-rose-200' },
  deferred: { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200' },
  invalid: { bg: 'bg-rose-100', text: 'text-rose-800', border: 'border-rose-300' },
  spam: { bg: 'bg-rose-100', text: 'text-rose-900', border: 'border-rose-300' },
  unsubscribed: { bg: 'bg-orange-50', text: 'text-orange-800', border: 'border-orange-200' },
  error: { bg: 'bg-rose-50', text: 'text-rose-800', border: 'border-rose-200' },
};

export const LEAD_STATUS_BADGES: Record<
  LeadStatus,
  { bg: string; text: string; border: string }
> = {
  riset: { bg: 'bg-slate-50', text: 'text-slate-700', border: 'border-slate-200' },
  terverifikasi: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  hold: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  tidak_layak: { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' },
  siap_kirim: { bg: 'bg-teal-50', text: 'text-teal-700', border: 'border-teal-200' },
  terkirim: { bg: 'bg-sky-50', text: 'text-sky-700', border: 'border-sky-200' },
  followup_1: { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200' },
  followup_2: { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },
  pause: { bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200' },
  replied: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  closed: { bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-300' },
  do_not_contact: { bg: 'bg-rose-100', text: 'text-rose-800', border: 'border-rose-300' },
  benchmark_only: { bg: 'bg-gray-100', text: 'text-gray-700', border: 'border-gray-300' },
};
