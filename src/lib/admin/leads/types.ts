export type LeadStatus =
  | 'riset'
  | 'terverifikasi'
  | 'hold'
  | 'tidak_layak'
  | 'siap_kirim'
  | 'terkirim'
  | 'followup_1'
  | 'followup_2'
  | 'pause'
  | 'replied'
  | 'closed'
  | 'do_not_contact'
  | 'benchmark_only';

export type VerificationStatus =
  | 'belum'
  | 'terverifikasi'
  | 'parsial'
  | 'hold'
  | 'tidak_layak';

export type InteractionType =
  | 'penawaran'
  | 'followup_1'
  | 'followup_2'
  | 'balasan_masuk'
  | 'catatan';

export type ChannelUtama = 'whatsapp' | 'email' | 'keduanya';

export type InteractionChannel = 'whatsapp' | 'email';

export type EmailEventType =
  | 'sent'
  | 'delivered'
  | 'opened'
  | 'clicked'
  | 'soft_bounce'
  | 'hard_bounce'
  | 'blocked'
  | 'deferred'
  | 'invalid'
  | 'spam'
  | 'unsubscribed'
  | 'error';

export interface Lead {
  id: string;
  tier: 1 | 2 | 3 | 4;
  sub_kelompok: string | null;
  sektor: string;
  kota: string;
  wilayah: string;
  nama_bisnis: string;
  nama_bisnis_normalized?: string | null;
  tipe_usaha: string | null;
  verified_gbp: boolean | null;
  jumlah_ulasan: number | null;
  rating: number | null;
  jumlah_foto: number | null;
  nomor_telepon: string | null;
  nomor_telepon_normalized: string | null;
  tipe_kontak: string | null;
  link_wa: string | null;
  website: string | null;
  domain: string | null;
  email: string | null;
  email_normalized: string | null;
  channel_utama: ChannelUtama;
  layanan_pintu_masuk: string | null;
  celah_terlihat: string | null;
  bukti_url: string | null;
  skor: number | null;
  sumber_lead: string | null;
  email_draft_subject: string | null;
  email_draft_body: string | null;
  status_web: string | null;
  url_medsos: string | null;
  strategi_pitch: string | null;
  alamat: string | null;
  link_maps: string | null;
  status: LeadStatus;
  verification_status: VerificationStatus;
  verification_source: string | null;
  batch_riset: string | null;
  catatan: string | null;
  email_terakhir_dikirim_pada: string | null;
  email_terakhir_delivered_pada: string | null;
  email_pertama_dibuka_pada: string | null;
  email_terakhir_dibuka_pada: string | null;
  jumlah_opened: number;
  jumlah_klik: number;
  status_email_terakhir: EmailEventType | string | null;
  followup_email_berikutnya_pada: string | null;
  balasan_terakhir_pada: string | null;
  created_at: string;
  updated_at: string;
}

export interface Interaction {
  id: string;
  lead_id: string;
  jenis: InteractionType;
  isi: string | null;
  subjek_email: string | null;
  email_tujuan: string | null;
  email_pengirim: string | null;
  provider: string | null;
  provider_message_id: string | null;
  batch_kirim: string | null;
  terjadi_pada: string;
  channel: InteractionChannel | string;
  created_at: string;
}

export interface EmailEvent {
  id: string;
  lead_id: string;
  interaction_id: string | null;
  provider: string;
  provider_message_id: string;
  event: EmailEventType;
  email_tujuan: string;
  tag: string | null;
  link_diklik: string | null;
  alasan: string | null;
  terjadi_pada: string;
  raw_payload: Record<string, unknown> | null;
  created_at: string;
}

export interface AuditLog {
  id: string;
  lead_id: string | null;
  aksi: string;
  detail: string | null;
  created_at: string;
}

export interface OperationalWindowStatus {
  isOperationalDay: boolean; // Mon-Fri
  isOperationalHour: boolean; // 09:00 - 15:00 WIB
  isInOperationalWindow: boolean;
  slotsUsedToday: number;
  maxDailySlots: number;
  slotsRemaining: number;
  currentTimeWIB: string;
  waAccounts: number;
}

export interface EmailOperationalStatus {
  slotsUsedToday: number;
  maxDailySlots: number;
  slotsRemaining: number;
  emailAccounts: number;
  emailSenderAddress: string;
  totalEmailLeads: number;
  sentLeadsCount: number;
  deliveredCount: number;
  openedLeadsCount: number;
  clickedLeadsCount: number;
  bounceCount: number;
  repliedCount: number;
}

export type DashboardChannelFilter = 'all' | ChannelUtama;

export type DashboardTrendDays = 7 | 14 | 30;

export type DashboardLeadSnapshot = Pick<
  Lead,
  | 'id'
  | 'tier'
  | 'status'
  | 'verification_status'
  | 'nama_bisnis'
  | 'kota'
  | 'wilayah'
  | 'sektor'
  | 'batch_riset'
  | 'nomor_telepon'
  | 'email'
  | 'domain'
  | 'channel_utama'
  | 'skor'
  | 'strategi_pitch'
  | 'status_email_terakhir'
  | 'jumlah_opened'
  | 'jumlah_klik'
  | 'email_terakhir_dikirim_pada'
  | 'email_terakhir_delivered_pada'
  | 'email_terakhir_dibuka_pada'
  | 'followup_email_berikutnya_pada'
  | 'balasan_terakhir_pada'
  | 'updated_at'
>;

export interface DashboardInteractionSnapshot {
  lead_id: string;
  jenis: InteractionType;
  channel: InteractionChannel | string;
  terjadi_pada: string;
}

export interface DashboardEmailEventSnapshot {
  lead_id: string;
  event: EmailEventType;
  terjadi_pada: string;
}

export interface RecentEmailEventItem {
  id: string;
  lead_id: string;
  lead_name: string;
  event: EmailEventType;
  email_tujuan: string;
  link_diklik: string | null;
  alasan: string | null;
  terjadi_pada: string;
}

export interface ChannelComparisonRow {
  channel: ChannelUtama;
  label: string;
  totalLeads: number;
  siapKirim: number;
  contacted: number;
  repliedAndClosed: number;
  closed: number;
  replyRate: number | null;
  closeRate: number | null;
}

export interface DimensionBreakdownRow {
  key: string;
  label: string;
  totalLeads: number;
  siapKirim: number;
  contacted: number;
  repliedAndClosed: number;
  closed: number;
  replyRate: number | null;
}

export interface DailyTrendPoint {
  date: string;
  label: string;
  waPenawaran: number;
  emailPenawaran: number;
  followup: number;
  balasan: number;
  emailDelivered: number;
  emailOpened: number;
  emailClicked: number;
  emailBounce: number;
}

export interface DashboardDueLeadItem {
  lead: Lead;
  daysOverdue: number;
  lastInteractionDate: string | null;
}

export interface DashboardSummary {
  totalLeads: number;
  statusCounts: Record<string, number>;
  tierCounts: Record<number, number>;
  channelCounts: Record<ChannelUtama, number>;
  operationalStatus: OperationalWindowStatus;
  emailOperationalStatus: EmailOperationalStatus;
  dueLeads: DashboardDueLeadItem[];
  newestSiapKirim: Lead[];
  referenceDateIso: string;
  dashboardLeads: DashboardLeadSnapshot[];
  recentInteractions30d: DashboardInteractionSnapshot[];
  recentEmailEvents30d: DashboardEmailEventSnapshot[];
  latestEmailEvents: RecentEmailEventItem[];
  operationalSettings: OperationalSettings;
}

export interface OperationalSettings {
  maxDailySlots: number;
  waAccounts: number;
  maxDailyEmailSlots: number;
  emailAccounts: number;
  emailSenderAddress: string;
}

export interface FollowUpDueResult {
  isDue: boolean;
  daysOverdue: number;
  lastInteractionDate: string | null;
  lastInteractionType: InteractionType | null;
}

export interface TransitionValidationResult {
  allowed: boolean;
  reason?: string;
  warning?: string;
}
