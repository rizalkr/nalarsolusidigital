import 'server-only';

import { unstable_cache, revalidateTag } from 'next/cache';
import { createClient, createServiceRoleClient } from '@/lib/admin/supabase/server';
import {
  Lead,
  Interaction,
  EmailEvent,
  AuditLog,
  LeadStatus,
  VerificationStatus,
  InteractionType,
  ChannelUtama,
  InteractionChannel,
  EmailEventType,
  OperationalSettings,
  EmailOperationalStatus,
  DashboardLeadSnapshot,
  DashboardInteractionSnapshot,
  DashboardEmailEventSnapshot,
  RecentEmailEventItem,
  DashboardSummary,
} from './types';
import {
  DEFAULT_MAX_DAILY_SENDS,
  DEFAULT_WA_ACCOUNTS,
  DEFAULT_MAX_DAILY_EMAIL_SENDS,
  DEFAULT_EMAIL_ACCOUNTS,
  DEFAULT_EMAIL_SENDER,
  BOUNCE_EMAIL_EVENTS,
  CONTACTED_LEAD_STATUSES,
} from './constants';
import { computeLeadFunnelMetrics } from './dashboard-metrics';
import {
  canTransition,
  getOperationalWindowStatus,
  isFollowUpDue,
  normalizeInteractionChannel,
  normalizeLeadEmail,
  mapBrevoEventName,
  parseBrevoTimestampWib,
} from './rules';
import {
  processImportRows,
  makeCompositeDedupKey,
  makeDomainNameDedupKey,
  normalizeBusinessName,
} from './csv-mapper';

export const CRM_LEADS_CACHE_TAG = 'crm-leads';
const CACHE_TTL_SECONDS = 60;

function canUseCache(): boolean {
  return (
    process.env.NODE_ENV !== 'test' &&
    Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
        (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)
    )
  );
}

export function invalidateLeadsCache(): void {
  try {
    revalidateTag(CRM_LEADS_CACHE_TAG);
  } catch {
    // Ignored when called outside Next.js request context (e.g. unit tests)
  }
}

async function getSupabase(useServiceRole: boolean = false) {
  if (useServiceRole || canUseCache()) {
    try {
      return createServiceRoleClient();
    } catch {
      return await createClient();
    }
  }
  try {
    return await createClient();
  } catch {
    return createServiceRoleClient();
  }
}

export interface ListLeadsParams {
  search?: string;
  tier?: number;
  status?: LeadStatus;
  wilayah?: string;
  sektor?: string;
  verification_status?: VerificationStatus;
  channel_utama?: ChannelUtama;
  batch_riset?: string;
  status_email_terakhir?: string;
  opened?: 'yes' | 'no';
  bounce?: 'yes' | 'no';
  balasan?: 'yes' | 'no';
  sortBy?: 'updated_at' | 'nama_bisnis';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface ListLeadsResult {
  leads: Lead[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

function sanitizeSearchTerm(raw: string): string {
  return raw.trim().replace(/[,()]/g, ' ');
}

async function fetchLeadsUncached(
  params: ListLeadsParams = {},
  useServiceRole: boolean = false
): Promise<ListLeadsResult> {
  const supabase = await getSupabase(useServiceRole);
  const page = Math.max(1, params.page || 1);
  const limit = Math.max(1, Math.min(100, params.limit || 25));
  const offset = (page - 1) * limit;

  let query = supabase.from('leads').select('*', { count: 'exact' });

  if (params.search && params.search.trim()) {
    const s = sanitizeSearchTerm(params.search);
    if (s) {
      query = query.or(
        `nama_bisnis.ilike.%${s}%,kota.ilike.%${s}%,sektor.ilike.%${s}%,nomor_telepon.ilike.%${s}%,email.ilike.%${s}%,domain.ilike.%${s}%`
      );
    }
  }

  if (params.tier) {
    query = query.eq('tier', params.tier);
  }

  if (params.status) {
    query = query.eq('status', params.status);
  }

  if (params.wilayah) {
    query = query.eq('wilayah', params.wilayah);
  }

  if (params.sektor) {
    query = query.eq('sektor', params.sektor);
  }

  if (params.verification_status) {
    query = query.eq('verification_status', params.verification_status);
  }

  if (params.channel_utama) {
    query = query.eq('channel_utama', params.channel_utama);
  }

  if (params.batch_riset) {
    query = query.eq('batch_riset', params.batch_riset);
  }

  if (params.status_email_terakhir) {
    query = query.eq('status_email_terakhir', params.status_email_terakhir);
  }

  if (params.opened === 'yes') {
    query = query.gt('jumlah_opened', 0);
  } else if (params.opened === 'no') {
    query = query.eq('jumlah_opened', 0);
  }

  if (params.bounce === 'yes') {
    query = query.in('status_email_terakhir', [...BOUNCE_EMAIL_EVENTS]);
  } else if (params.bounce === 'no') {
    query = query.or(
      `status_email_terakhir.is.null,status_email_terakhir.not.in.(${BOUNCE_EMAIL_EVENTS.join(',')})`
    );
  }

  if (params.balasan === 'yes') {
    query = query.or('status.eq.replied,balasan_terakhir_pada.not.is.null');
  } else if (params.balasan === 'no') {
    query = query.neq('status', 'replied').is('balasan_terakhir_pada', null);
  }

  const sortBy = params.sortBy || 'updated_at';
  const sortOrder = params.sortOrder || 'desc';
  query = query.order(sortBy, { ascending: sortOrder === 'asc' });

  query = query.range(offset, offset + limit - 1);

  const { data, count, error } = await query;
  if (error) {
    throw new Error(`Failed to list leads: ${error.message}`);
  }

  const total = count || 0;
  return {
    leads: (data as Lead[]) || [],
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

const getCachedLeadsList = unstable_cache(
  async (serializedParams: string) => {
    const parsed = JSON.parse(serializedParams) as ListLeadsParams;
    return fetchLeadsUncached(parsed, true);
  },
  ['crm-leads-list'],
  { tags: [CRM_LEADS_CACHE_TAG], revalidate: CACHE_TTL_SECONDS }
);

export async function listLeads(
  params: ListLeadsParams = {},
  useServiceRole: boolean = false
): Promise<ListLeadsResult> {
  if (canUseCache()) {
    try {
      return await getCachedLeadsList(JSON.stringify(params));
    } catch {
      return fetchLeadsUncached(params, useServiceRole);
    }
  }
  return fetchLeadsUncached(params, useServiceRole);
}

async function fetchDistinctBatchesUncached(useServiceRole: boolean = false): Promise<string[]> {
  const supabase = await getSupabase(useServiceRole);
  const { data, error } = await supabase
    .from('leads')
    .select('batch_riset')
    .not('batch_riset', 'is', null);

  if (error || !Array.isArray(data)) {
    return [];
  }

  const unique = new Set<string>();
  data.forEach((row: { batch_riset?: string | null }) => {
    if (row.batch_riset && row.batch_riset.trim()) {
      unique.add(row.batch_riset.trim());
    }
  });
  return Array.from(unique).sort((a, b) => b.localeCompare(a));
}

const getCachedDistinctBatches = unstable_cache(
  async () => fetchDistinctBatchesUncached(true),
  ['crm-leads-batches'],
  { tags: [CRM_LEADS_CACHE_TAG], revalidate: CACHE_TTL_SECONDS }
);

export async function listDistinctBatches(useServiceRole: boolean = false): Promise<string[]> {
  if (canUseCache()) {
    try {
      return await getCachedDistinctBatches();
    } catch {
      return fetchDistinctBatchesUncached(useServiceRole);
    }
  }
  return fetchDistinctBatchesUncached(useServiceRole);
}

async function fetchLeadDetailUncached(
  id: string,
  useServiceRole: boolean = false
): Promise<{
  lead: Lead;
  interactions: Interaction[];
  auditLogs: AuditLog[];
  emailEvents: EmailEvent[];
} | null> {
  const supabase = await getSupabase(useServiceRole);

  const [leadRes, interactionsRes, auditLogsRes, emailEventsRes] = await Promise.all([
    supabase.from('leads').select('*').eq('id', id).single(),
    supabase
      .from('interactions')
      .select('*')
      .eq('lead_id', id)
      .order('terjadi_pada', { ascending: false }),
    supabase
      .from('audit_logs')
      .select('*')
      .eq('lead_id', id)
      .order('created_at', { ascending: false }),
    supabase
      .from('email_events')
      .select('*')
      .eq('lead_id', id)
      .order('terjadi_pada', { ascending: false }),
  ]);

  if (leadRes.error || !leadRes.data) {
    return null;
  }

  return {
    lead: leadRes.data as Lead,
    interactions: (interactionsRes.data as Interaction[]) || [],
    auditLogs: (auditLogsRes.data as AuditLog[]) || [],
    emailEvents: (emailEventsRes.data as EmailEvent[]) || [],
  };
}

const getCachedLeadDetail = unstable_cache(
  async (id: string) => fetchLeadDetailUncached(id, true),
  ['crm-lead-detail'],
  { tags: [CRM_LEADS_CACHE_TAG], revalidate: CACHE_TTL_SECONDS }
);

export async function getLeadDetail(
  id: string,
  useServiceRole: boolean = false
): Promise<{
  lead: Lead;
  interactions: Interaction[];
  auditLogs: AuditLog[];
  emailEvents: EmailEvent[];
} | null> {
  if (canUseCache()) {
    try {
      return await getCachedLeadDetail(id);
    } catch {
      return fetchLeadDetailUncached(id, useServiceRole);
    }
  }
  return fetchLeadDetailUncached(id, useServiceRole);
}

/**
 * Lightweight query for today's used outreach slots in WIB, isolated by channel.
 */
async function fetchTodaySlotsUsedUncached(
  wibTodayString: string,
  channel: InteractionChannel = 'whatsapp',
  useServiceRole: boolean = false
): Promise<number> {
  const supabase = await getSupabase(useServiceRole);
  const startOfWibDay = new Date(`${wibTodayString}T00:00:00+07:00`).toISOString();
  const endOfWibDay = new Date(`${wibTodayString}T23:59:59+07:00`).toISOString();

  let query = supabase
    .from('interactions')
    .select('id', { count: 'exact', head: true })
    .eq('jenis', 'penawaran')
    .gte('terjadi_pada', startOfWibDay)
    .lte('terjadi_pada', endOfWibDay);

  if (channel === 'whatsapp') {
    query = query.in('channel', ['whatsapp', 'wa_business']);
  } else {
    query = query.eq('channel', 'email');
  }

  const { count } = await query;
  return count || 0;
}

const getCachedTodaySlotsUsed = unstable_cache(
  async (wibTodayString: string, channel: InteractionChannel) =>
    fetchTodaySlotsUsedUncached(wibTodayString, channel, true),
  ['crm-today-slots-used'],
  { tags: [CRM_LEADS_CACHE_TAG], revalidate: CACHE_TTL_SECONDS }
);

export async function getTodaySlotsUsed(
  referenceDate: Date = new Date(),
  useServiceRole: boolean = false,
  channel: InteractionChannel = 'whatsapp'
): Promise<number> {
  const wibTodayString = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
  }).format(referenceDate);

  if (canUseCache()) {
    try {
      return await getCachedTodaySlotsUsed(wibTodayString, channel);
    } catch {
      return fetchTodaySlotsUsedUncached(wibTodayString, channel, useServiceRole);
    }
  }
  return fetchTodaySlotsUsedUncached(wibTodayString, channel, useServiceRole);
}

export interface TransitionLeadOptions {
  leadId: string;
  toStatus: LeadStatus;
  verificationStatus?: VerificationStatus;
  verificationSource?: string | null;
  catatan?: string | null;
  interaction?: {
    jenis: InteractionType;
    isi?: string | null;
    terjadi_pada?: string;
    channel?: string;
    subjek_email?: string | null;
    email_tujuan?: string | null;
    email_pengirim?: string | null;
    provider?: string | null;
    provider_message_id?: string | null;
    batch_kirim?: string | null;
  };
  actorPrefix?: string;
}

export async function transitionLeadWithAudit(
  options: TransitionLeadOptions,
  useServiceRole: boolean = false
): Promise<{ lead: Lead; interaction?: Interaction }> {
  const supabase = await getSupabase(useServiceRole);

  const { data: currentLead, error: fetchErr } = await supabase
    .from('leads')
    .select('*')
    .eq('id', options.leadId)
    .single();

  if (fetchErr || !currentLead) {
    throw new Error('Prospek tidak ditemukan.');
  }

  const current = currentLead as Lead;
  const newVerificationStatus =
    options.verificationStatus || current.verification_status;

  const validation = canTransition(current.status, options.toStatus, {
    tier: current.tier,
    verification_status: newVerificationStatus,
    catatan: options.catatan || current.catatan,
  });

  if (!validation.allowed) {
    throw new Error(
      validation.reason || 'Transisi status tidak diizinkan oleh aturan bisnis.'
    );
  }

  const updatePayload: Partial<Lead> = {
    status: options.toStatus,
    updated_at: new Date().toISOString(),
  };

  if (options.verificationStatus) {
    updatePayload.verification_status = options.verificationStatus;
  }
  if (options.verificationSource !== undefined) {
    updatePayload.verification_source = options.verificationSource;
  }
  if (options.catatan !== undefined) {
    updatePayload.catatan = options.catatan;
  }

  const { data: updatedLead, error: updateErr } = await supabase
    .from('leads')
    .update(updatePayload)
    .eq('id', options.leadId)
    .select()
    .single();

  if (updateErr || !updatedLead) {
    throw new Error(`Gagal memperbarui prospek: ${updateErr?.message}`);
  }

  const prefix = options.actorPrefix || '';
  const auditAksi = `${prefix}status: ${current.status} → ${options.toStatus}`;
  const detailParts: string[] = [];

  if (options.interaction) {
    detailParts.push(`Interaksi: ${options.interaction.jenis}`);
    if (options.interaction.isi) {
      detailParts.push(`Catatan: ${options.interaction.isi}`);
    }
  } else if (options.catatan) {
    detailParts.push(`Catatan: ${options.catatan}`);
  }

  const occurredAt = options.interaction?.terjadi_pada
    ? new Date(options.interaction.terjadi_pada).toISOString()
    : new Date().toISOString();

  const resolvedChannel = options.interaction
    ? normalizeInteractionChannel(
        options.interaction.channel,
        current.channel_utama === 'email' ? 'email' : 'whatsapp'
      )
    : undefined;

  const [interactionResult] = await Promise.all([
    options.interaction
      ? supabase
          .from('interactions')
          .insert({
            lead_id: options.leadId,
            jenis: options.interaction.jenis,
            isi: options.interaction.isi || null,
            terjadi_pada: occurredAt,
            channel: resolvedChannel || 'whatsapp',
            subjek_email: options.interaction.subjek_email || null,
            email_tujuan:
              options.interaction.email_tujuan ||
              (resolvedChannel === 'email' ? current.email : null),
            email_pengirim: options.interaction.email_pengirim || null,
            provider: options.interaction.provider || null,
            provider_message_id: options.interaction.provider_message_id || null,
            batch_kirim: options.interaction.batch_kirim || null,
          })
          .select()
          .single()
      : Promise.resolve({ data: undefined, error: null }),
    supabase.from('audit_logs').insert({
      lead_id: options.leadId,
      aksi: auditAksi,
      detail: detailParts.length > 0 ? detailParts.join(' | ') : null,
    }),
  ]);

  const savedInteraction =
    interactionResult && !interactionResult.error && interactionResult.data
      ? (interactionResult.data as Interaction)
      : undefined;

  invalidateLeadsCache();

  return {
    lead: updatedLead as Lead,
    interaction: savedInteraction,
  };
}

function parseOperationalSettingsMap(
  rows?: Array<{ key: string; value: unknown }> | null
): OperationalSettings {
  const settingsMap: Record<string, unknown> = {};
  if (Array.isArray(rows)) {
    rows.forEach((row) => {
      settingsMap[row.key] = row.value;
    });
  }

  return {
    maxDailySlots:
      typeof settingsMap.maxDailySlots === 'number'
        ? settingsMap.maxDailySlots
        : DEFAULT_MAX_DAILY_SENDS,
    waAccounts:
      typeof settingsMap.waAccounts === 'number'
        ? settingsMap.waAccounts
        : DEFAULT_WA_ACCOUNTS,
    maxDailyEmailSlots:
      typeof settingsMap.maxDailyEmailSlots === 'number'
        ? settingsMap.maxDailyEmailSlots
        : DEFAULT_MAX_DAILY_EMAIL_SENDS,
    emailAccounts:
      typeof settingsMap.emailAccounts === 'number'
        ? settingsMap.emailAccounts
        : DEFAULT_EMAIL_ACCOUNTS,
    emailSenderAddress:
      typeof settingsMap.emailSenderAddress === 'string' && settingsMap.emailSenderAddress.trim()
        ? settingsMap.emailSenderAddress.trim()
        : DEFAULT_EMAIL_SENDER,
  };
}

export async function getOperationalSettings(
  useServiceRole: boolean = false
): Promise<OperationalSettings> {
  try {
    const supabase = await getSupabase(useServiceRole);
    const { data, error } = await supabase.from('settings').select('key, value');

    if (error || !Array.isArray(data)) {
      return parseOperationalSettingsMap(null);
    }

    return parseOperationalSettingsMap(data as Array<{ key: string; value: unknown }>);
  } catch {
    return parseOperationalSettingsMap(null);
  }
}

export async function updateOperationalSettings(
  updates: Partial<OperationalSettings>,
  performedByApi: boolean = false
): Promise<OperationalSettings> {
  const supabase = createServiceRoleClient();
  const now = new Date().toISOString();

  const entriesToUpsert: Array<{ key: string; value: unknown; updated_at: string }> = [];
  const detailParts: string[] = [];

  if (typeof updates.maxDailySlots === 'number') {
    entriesToUpsert.push({
      key: 'maxDailySlots',
      value: updates.maxDailySlots,
      updated_at: now,
    });
    detailParts.push(`maxDailySlots: ${updates.maxDailySlots}`);
  }

  if (typeof updates.waAccounts === 'number') {
    entriesToUpsert.push({
      key: 'waAccounts',
      value: updates.waAccounts,
      updated_at: now,
    });
    detailParts.push(`waAccounts: ${updates.waAccounts}`);
  }

  if (typeof updates.maxDailyEmailSlots === 'number') {
    entriesToUpsert.push({
      key: 'maxDailyEmailSlots',
      value: updates.maxDailyEmailSlots,
      updated_at: now,
    });
    detailParts.push(`maxDailyEmailSlots: ${updates.maxDailyEmailSlots}`);
  }

  if (typeof updates.emailAccounts === 'number') {
    entriesToUpsert.push({
      key: 'emailAccounts',
      value: updates.emailAccounts,
      updated_at: now,
    });
    detailParts.push(`emailAccounts: ${updates.emailAccounts}`);
  }

  if (typeof updates.emailSenderAddress === 'string' && updates.emailSenderAddress.trim()) {
    const cleanedSender = updates.emailSenderAddress.trim().toLowerCase();
    entriesToUpsert.push({
      key: 'emailSenderAddress',
      value: cleanedSender,
      updated_at: now,
    });
    detailParts.push(`emailSenderAddress: ${cleanedSender}`);
  }

  if (entriesToUpsert.length > 0) {
    const { error: upsertError } = await supabase
      .from('settings')
      .upsert(entriesToUpsert, { onConflict: 'key' });

    if (upsertError) {
      throw new Error(`Failed to update settings: ${upsertError.message}`);
    }

    const auditAksi = performedByApi ? 'api: update_settings' : 'update_settings';
    await supabase.from('audit_logs').insert({
      lead_id: null,
      aksi: auditAksi,
      detail: detailParts.join(' | ') || null,
      created_at: now,
    });

    invalidateLeadsCache();
  }

  return getOperationalSettings(true);
}

async function fetchAllPaginated<T>(
  fetchPage: (
    from: number,
    to: number
  ) => Promise<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const pageSize = 1000;
  const maxPages = 50;
  const rows: T[] = [];

  for (let page = 0; page < maxPages; page++) {
    const from = page * pageSize;
    const to = from + pageSize - 1;
    const { data, error } = await fetchPage(from, to);

    if (error) {
      throw new Error(error.message);
    }

    if (!data || data.length === 0) {
      break;
    }

    rows.push(...data);
    if (data.length < pageSize) {
      break;
    }
  }

  return rows;
}

function getStartOfWibWindowIso(wibTodayString: string, trailingDays: number): string {
  const endNoonUtcMs = new Date(`${wibTodayString}T12:00:00+07:00`).getTime();
  const startDate = new Date(endNoonUtcMs - (trailingDays - 1) * 24 * 60 * 60 * 1000);
  const startWibDateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
  }).format(startDate);
  return new Date(`${startWibDateStr}T00:00:00+07:00`).toISOString();
}

async function fetchDashboardRawDataUncached(
  wibTodayString: string,
  useServiceRole: boolean = false
): Promise<{
  allLeads: DashboardLeadSnapshot[];
  waSlotsUsed: number;
  emailSlotsUsed: number;
  allInteractions: Interaction[];
  recentEmailEvents30d: DashboardEmailEventSnapshot[];
  latestEmailEventRows: Array<{
    id: string;
    lead_id: string;
    event: EmailEventType;
    email_tujuan: string;
    link_diklik: string | null;
    alasan: string | null;
    terjadi_pada: string;
  }>;
  operationalSettings: OperationalSettings;
}> {
  const supabase = await getSupabase(useServiceRole);
  const startOfWibDay = new Date(`${wibTodayString}T00:00:00+07:00`).toISOString();
  const endOfWibDay = new Date(`${wibTodayString}T23:59:59+07:00`).toISOString();
  const startOf30dWindow = getStartOfWibWindowIso(wibTodayString, 30);

  const [
    allLeads,
    waSentTodayRes,
    emailSentTodayRes,
    allInteractions,
    recentEmailEvents30d,
    latestEmailEventsRes,
    settingsRes,
  ] = await Promise.all([
    fetchAllPaginated<DashboardLeadSnapshot>(async (from, to) => {
      const res = await supabase
        .from('leads')
        .select(
          'id, tier, status, verification_status, nama_bisnis, kota, wilayah, sektor, batch_riset, nomor_telepon, email, domain, channel_utama, skor, strategi_pitch, status_email_terakhir, jumlah_opened, jumlah_klik, email_terakhir_dikirim_pada, email_terakhir_delivered_pada, email_terakhir_dibuka_pada, followup_email_berikutnya_pada, balasan_terakhir_pada, updated_at'
        )
        .order('id', { ascending: true })
        .range(from, to);
      return {
        data: (res.data as DashboardLeadSnapshot[] | null) ?? null,
        error: res.error,
      };
    }),
    supabase
      .from('interactions')
      .select('id', { count: 'exact', head: true })
      .eq('jenis', 'penawaran')
      .in('channel', ['whatsapp', 'wa_business'])
      .gte('terjadi_pada', startOfWibDay)
      .lte('terjadi_pada', endOfWibDay),
    supabase
      .from('interactions')
      .select('id', { count: 'exact', head: true })
      .eq('jenis', 'penawaran')
      .eq('channel', 'email')
      .gte('terjadi_pada', startOfWibDay)
      .lte('terjadi_pada', endOfWibDay),
    fetchAllPaginated<Interaction>(async (from, to) => {
      const res = await supabase
        .from('interactions')
        .select('id, lead_id, jenis, channel, terjadi_pada')
        .order('terjadi_pada', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to);
      return {
        data: (res.data as Interaction[] | null) ?? null,
        error: res.error,
      };
    }),
    fetchAllPaginated<DashboardEmailEventSnapshot>(async (from, to) => {
      const res = await supabase
        .from('email_events')
        .select('lead_id, event, terjadi_pada')
        .gte('terjadi_pada', startOf30dWindow)
        .order('terjadi_pada', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to);
      return {
        data: (res.data as DashboardEmailEventSnapshot[] | null) ?? null,
        error: res.error,
      };
    }),
    supabase
      .from('email_events')
      .select('id, lead_id, event, email_tujuan, link_diklik, alasan, terjadi_pada')
      .order('terjadi_pada', { ascending: false })
      .limit(10),
    supabase.from('settings').select('key, value'),
  ]);

  const operationalSettings = parseOperationalSettingsMap(
    settingsRes && !settingsRes.error
      ? (settingsRes.data as Array<{ key: string; value: unknown }>)
      : null
  );

  return {
    allLeads,
    waSlotsUsed: waSentTodayRes.count || 0,
    emailSlotsUsed: emailSentTodayRes.count || 0,
    allInteractions,
    recentEmailEvents30d,
    latestEmailEventRows:
      latestEmailEventsRes && !latestEmailEventsRes.error && Array.isArray(latestEmailEventsRes.data)
        ? (latestEmailEventsRes.data as Array<{
            id: string;
            lead_id: string;
            event: EmailEventType;
            email_tujuan: string;
            link_diklik: string | null;
            alasan: string | null;
            terjadi_pada: string;
          }>)
        : [],
    operationalSettings,
  };
}

const getCachedDashboardRawData = unstable_cache(
  async (wibTodayString: string) => fetchDashboardRawDataUncached(wibTodayString, true),
  ['crm-dashboard-raw'],
  { tags: [CRM_LEADS_CACHE_TAG], revalidate: CACHE_TTL_SECONDS }
);

export async function getDashboardSummary(
  referenceDate: Date = new Date(),
  useServiceRole: boolean = false
): Promise<DashboardSummary> {
  const wibTodayString = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
  }).format(referenceDate);

  let rawData: Awaited<ReturnType<typeof fetchDashboardRawDataUncached>>;

  if (canUseCache()) {
    try {
      rawData = await getCachedDashboardRawData(wibTodayString);
    } catch {
      rawData = await fetchDashboardRawDataUncached(wibTodayString, useServiceRole);
    }
  } else {
    rawData = await fetchDashboardRawDataUncached(wibTodayString, useServiceRole);
  }

  const {
    allLeads,
    waSlotsUsed,
    emailSlotsUsed,
    allInteractions,
    recentEmailEvents30d,
    latestEmailEventRows,
    operationalSettings,
  } = rawData;

  const { statusCounts, tierCounts, channelCounts } = computeLeadFunnelMetrics(allLeads);

  let emailSentLeadsCount = 0;
  let emailDeliveredCount = 0;
  let emailOpenedLeadsCount = 0;
  let emailClickedLeadsCount = 0;
  let emailBounceCount = 0;
  let emailRepliedCount = 0;

  const leadNameMap = new Map<string, string>();
  const contactedSet = new Set<LeadStatus>(CONTACTED_LEAD_STATUSES);

  allLeads.forEach((l) => {
    leadNameMap.set(l.id, l.nama_bisnis);
    const ch = (l.channel_utama || 'whatsapp') as ChannelUtama;

    if (ch === 'email' || ch === 'keduanya') {
      if (l.email_terakhir_dikirim_pada || contactedSet.has(l.status)) {
        emailSentLeadsCount++;
      }
      if (l.email_terakhir_delivered_pada) emailDeliveredCount++;
      if ((l.jumlah_opened || 0) > 0) emailOpenedLeadsCount++;
      if ((l.jumlah_klik || 0) > 0) emailClickedLeadsCount++;
      if (
        l.status_email_terakhir &&
        BOUNCE_EMAIL_EVENTS.includes(l.status_email_terakhir as EmailEventType)
      ) {
        emailBounceCount++;
      }
      if (l.status === 'replied' || l.balasan_terakhir_pada) {
        emailRepliedCount++;
      }
    }
  });

  const operationalStatus = getOperationalWindowStatus(
    referenceDate,
    waSlotsUsed,
    operationalSettings.maxDailySlots,
    operationalSettings.waAccounts
  );

  const emailOperationalStatus: EmailOperationalStatus = {
    slotsUsedToday: emailSlotsUsed,
    maxDailySlots: operationalSettings.maxDailyEmailSlots,
    slotsRemaining: Math.max(0, operationalSettings.maxDailyEmailSlots - emailSlotsUsed),
    emailAccounts: operationalSettings.emailAccounts,
    emailSenderAddress: operationalSettings.emailSenderAddress,
    totalEmailLeads: channelCounts.email + channelCounts.keduanya,
    sentLeadsCount: emailSentLeadsCount,
    deliveredCount: emailDeliveredCount,
    openedLeadsCount: emailOpenedLeadsCount,
    clickedLeadsCount: emailClickedLeadsCount,
    bounceCount: emailBounceCount,
    repliedCount: emailRepliedCount,
  };

  const candidateLeads = allLeads.filter((l) =>
    ['terkirim', 'followup_1'].includes(l.status)
  );

  const dueLeads: Array<{
    lead: Lead;
    daysOverdue: number;
    lastInteractionDate: string | null;
  }> = [];

  if (candidateLeads.length > 0) {
    const interactionMap = new Map<string, Interaction[]>();
    allInteractions.forEach((item) => {
      const arr = interactionMap.get(item.lead_id) || [];
      arr.push(item);
      interactionMap.set(item.lead_id, arr);
    });

    candidateLeads.forEach((lead) => {
      const ints = interactionMap.get(lead.id) || [];
      const dueCheck = isFollowUpDue(lead, ints, referenceDate);
      if (dueCheck.isDue) {
        dueLeads.push({
          lead: lead as Lead,
          daysOverdue: dueCheck.daysOverdue,
          lastInteractionDate: dueCheck.lastInteractionDate,
        });
      }
    });

    dueLeads.sort((a, b) => b.daysOverdue - a.daysOverdue);
  }

  const newestSiapKirim = allLeads
    .filter((l) => l.status === 'siap_kirim')
    .sort(
      (a, b) =>
        new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    )
    .slice(0, 5) as Lead[];

  const startOf30dWindowMs = new Date(getStartOfWibWindowIso(wibTodayString, 30)).getTime();
  const recentInteractions30d: DashboardInteractionSnapshot[] = allInteractions
    .filter((i) => new Date(i.terjadi_pada).getTime() >= startOf30dWindowMs)
    .map((i) => ({
      lead_id: i.lead_id,
      jenis: i.jenis,
      channel: i.channel,
      terjadi_pada: i.terjadi_pada,
    }));

  const latestEmailEvents: RecentEmailEventItem[] = latestEmailEventRows.map((ev) => ({
    id: ev.id,
    lead_id: ev.lead_id,
    lead_name: leadNameMap.get(ev.lead_id) || 'Lead Tidak Ditemukan',
    event: ev.event,
    email_tujuan: ev.email_tujuan,
    link_diklik: ev.link_diklik,
    alasan: ev.alasan,
    terjadi_pada: ev.terjadi_pada,
  }));

  return {
    totalLeads: allLeads.length,
    statusCounts,
    tierCounts,
    channelCounts,
    operationalStatus,
    emailOperationalStatus,
    dueLeads,
    newestSiapKirim,
    referenceDateIso: referenceDate.toISOString(),
    dashboardLeads: allLeads,
    recentInteractions30d,
    recentEmailEvents30d,
    latestEmailEvents,
    operationalSettings,
  };
}

async function fetchQueueRawDataUncached(
  useServiceRole: boolean = false
): Promise<{
  allQueueLeads: Lead[];
  allInteractions: Interaction[];
}> {
  const supabase = await getSupabase(useServiceRole);

  const [leadsRes, interactionsRes] = await Promise.all([
    supabase
      .from('leads')
      .select('*')
      .in('status', ['siap_kirim', 'terkirim', 'followup_1', 'hold'])
      .order('updated_at', { ascending: true }),
    supabase
      .from('interactions')
      .select('*')
      .order('terjadi_pada', { ascending: false }),
  ]);

  return {
    allQueueLeads: (leadsRes.data as Lead[]) || [],
    allInteractions: (interactionsRes.data as Interaction[]) || [],
  };
}

const getCachedQueueRawData = unstable_cache(
  async () => fetchQueueRawDataUncached(true),
  ['crm-queue-raw'],
  { tags: [CRM_LEADS_CACHE_TAG], revalidate: CACHE_TTL_SECONDS }
);

/**
 * Checks whether a lead belongs in the given channel queue.
 * Enforces strict isolation: channel_utama = 'email' NEVER enters the WhatsApp queue.
 */
export function isLeadEligibleForQueue(
  lead: Pick<Lead, 'channel_utama' | 'nomor_telepon_normalized' | 'email_normalized'>,
  channel: InteractionChannel
): boolean {
  const ch = lead.channel_utama || 'whatsapp';
  if (channel === 'whatsapp') {
    return (
      (ch === 'whatsapp' || ch === 'keduanya') &&
      Boolean(lead.nomor_telepon_normalized && lead.nomor_telepon_normalized.trim())
    );
  }
  return (
    (ch === 'email' || ch === 'keduanya') &&
    Boolean(lead.email_normalized && lead.email_normalized.trim())
  );
}

export async function getQueueData(
  referenceDate: Date = new Date(),
  useServiceRole: boolean = false,
  channel: InteractionChannel = 'whatsapp'
) {
  let rawData: {
    allQueueLeads: Lead[];
    allInteractions: Interaction[];
  };

  if (canUseCache()) {
    try {
      rawData = await getCachedQueueRawData();
    } catch {
      rawData = await fetchQueueRawDataUncached(useServiceRole);
    }
  } else {
    rawData = await fetchQueueRawDataUncached(useServiceRole);
  }

  const { allQueueLeads, allInteractions } = rawData;

  const channelLeads = allQueueLeads.filter((l) => isLeadEligibleForQueue(l, channel));

  const siapKirim = channelLeads
    .filter((l) => l.status === 'siap_kirim')
    .sort((a, b) => {
      if (channel === 'email') {
        const skorA = typeof a.skor === 'number' ? a.skor : -1;
        const skorB = typeof b.skor === 'number' ? b.skor : -1;
        if (skorA !== skorB) return skorB - skorA;
      }
      if (a.tier !== b.tier) return a.tier - b.tier;
      return new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime();
    });

  const candidateLeads = channelLeads.filter((l) =>
    ['terkirim', 'followup_1'].includes(l.status)
  );

  const followupDue: Array<{
    lead: Lead;
    daysOverdue: number;
    lastInteractionDate: string | null;
  }> = [];

  if (candidateLeads.length > 0) {
    const interactionMap = new Map<string, Interaction[]>();
    allInteractions.forEach((item) => {
      const arr = interactionMap.get(item.lead_id) || [];
      arr.push(item);
      interactionMap.set(item.lead_id, arr);
    });

    candidateLeads.forEach((lead) => {
      const ints = interactionMap.get(lead.id) || [];
      const dueCheck = isFollowUpDue(lead, ints, referenceDate, channel);
      if (dueCheck.isDue) {
        followupDue.push({
          lead,
          daysOverdue: dueCheck.daysOverdue,
          lastInteractionDate: dueCheck.lastInteractionDate,
        });
      }
    });

    followupDue.sort((a, b) => b.daysOverdue - a.daysOverdue);
  }

  const holdList = channelLeads.filter(
    (l) => l.status === 'hold' || l.verification_status === 'hold'
  );

  return {
    siapKirim,
    followupDue,
    holdList,
  };
}

export interface ImportLeadsOptions {
  defaultBatchRiset?: string | null;
  actorPrefix?: string;
  strictValidation?: boolean;
}

export async function importLeads(
  rows: Array<Record<string, unknown>>,
  options: ImportLeadsOptions = {},
  useServiceRole: boolean = false
) {
  const supabase = await getSupabase(useServiceRole);

  const { data: existingLeadsData } = await supabase
    .from('leads')
    .select('nomor_telepon_normalized, nama_bisnis, email_normalized, domain');

  const existingLeadKeySet = new Set<string>();
  const existingEmailSet = new Set<string>();
  const existingDomainNameSet = new Set<string>();

  if (existingLeadsData) {
    existingLeadsData.forEach(
      (row: {
        nomor_telepon_normalized?: string | null;
        nama_bisnis?: string | null;
        email_normalized?: string | null;
        domain?: string | null;
      }) => {
        if (row.nomor_telepon_normalized && row.nama_bisnis) {
          existingLeadKeySet.add(
            makeCompositeDedupKey(row.nomor_telepon_normalized, row.nama_bisnis)
          );
        }
        if (row.email_normalized) {
          existingEmailSet.add(row.email_normalized.toLowerCase());
        }
        if (row.domain && row.nama_bisnis) {
          existingDomainNameSet.add(makeDomainNameDedupKey(row.domain, row.nama_bisnis));
        }
      }
    );
  }

  const summary = processImportRows(rows, {
    defaultBatchRiset: options.defaultBatchRiset,
    existingLeadKeySet,
    existingEmailSet,
    existingDomainNameSet,
    strictValidation: options.strictValidation,
  });

  if (summary.leads.length === 0) {
    return {
      masuk: 0,
      dilewati_duplikat: summary.dilewati_duplikat,
      gagal: summary.gagal,
      errors: summary.errors,
      rows: summary.rows,
    };
  }

  // Note: NEVER include generated columns (email_normalized, nama_bisnis_normalized)
  const insertPayloads = summary.leads.map((item) => ({
    tier: item.tier,
    sub_kelompok: item.sub_kelompok,
    sektor: item.sektor,
    kota: item.kota,
    wilayah: item.wilayah,
    nama_bisnis: item.nama_bisnis,
    tipe_usaha: item.tipe_usaha,
    verified_gbp: item.verified_gbp,
    jumlah_ulasan: item.jumlah_ulasan,
    rating: item.rating,
    jumlah_foto: item.jumlah_foto,
    nomor_telepon: item.nomor_telepon,
    nomor_telepon_normalized: item.nomor_telepon_normalized,
    tipe_kontak: item.tipe_kontak,
    link_wa: item.link_wa,
    website: item.website,
    domain: item.domain,
    email: item.email,
    channel_utama: item.channel_utama,
    layanan_pintu_masuk: item.layanan_pintu_masuk,
    celah_terlihat: item.celah_terlihat,
    bukti_url: item.bukti_url,
    skor: item.skor,
    sumber_lead: item.sumber_lead,
    email_draft_subject: item.email_draft_subject,
    email_draft_body: item.email_draft_body,
    status_web: item.status_web,
    url_medsos: item.url_medsos,
    strategi_pitch: item.strategi_pitch,
    alamat: item.alamat,
    link_maps: item.link_maps,
    status: item.status,
    verification_status: item.verification_status,
    verification_source: item.verification_source,
    batch_riset: item.batch_riset,
    catatan: item.catatan,
  }));

  const { data: insertedLeads, error: insertError } = await supabase
    .from('leads')
    .insert(insertPayloads)
    .select();

  if (insertError) {
    throw new Error(`Gagal menyimpan leads ke database: ${insertError.message}`);
  }

  const inserted = (insertedLeads as Lead[]) || [];

  const initialInteractions: Array<{
    lead_id: string;
    jenis: InteractionType;
    isi: string | null;
    terjadi_pada: string;
    channel: InteractionChannel;
    subjek_email?: string | null;
    email_tujuan?: string | null;
  }> = [];

  const auditLogsPayload: Array<{
    lead_id: string;
    aksi: string;
    detail: string | null;
  }> = [];

  const prefix = options.actorPrefix || '';

  inserted.forEach((lead) => {
    const originalItem = summary.leads.find((s) => {
      if (s.email_normalized && lead.email_normalized) {
        return s.email_normalized === lead.email_normalized;
      }
      return (
        s.nomor_telepon_normalized === lead.nomor_telepon_normalized &&
        normalizeBusinessName(s.nama_bisnis) === normalizeBusinessName(lead.nama_bisnis)
      );
    });

    if (
      originalItem?.initial_interaction_date &&
      ['terkirim', 'followup_1', 'followup_2'].includes(lead.status)
    ) {
      const ch: InteractionChannel =
        lead.channel_utama === 'email' ? 'email' : 'whatsapp';
      initialInteractions.push({
        lead_id: lead.id,
        jenis: 'penawaran',
        isi: originalItem.initial_interaction_note || 'Penawaran awal bawaan master sheet',
        terjadi_pada: new Date(originalItem.initial_interaction_date).toISOString(),
        channel: ch,
        subjek_email: ch === 'email' ? lead.email_draft_subject : null,
        email_tujuan: ch === 'email' ? lead.email : null,
      });
    }

    auditLogsPayload.push({
      lead_id: lead.id,
      aksi: `${prefix}import: baru (${lead.status})`,
      detail: lead.batch_riset ? `Batch: ${lead.batch_riset}` : 'Import master awal',
    });
  });

  await Promise.all([
    initialInteractions.length > 0
      ? supabase.from('interactions').insert(initialInteractions)
      : Promise.resolve(),
    auditLogsPayload.length > 0
      ? supabase.from('audit_logs').insert(auditLogsPayload)
      : Promise.resolve(),
  ]);

  invalidateLeadsCache();

  return {
    masuk: inserted.length,
    dilewati_duplikat: summary.dilewati_duplikat,
    gagal: summary.gagal,
    errors: summary.errors,
    rows: summary.rows,
  };
}

export interface BrevoRawEventInput {
  event?: string;
  st_text?: string;
  'message-id'?: string;
  messageId?: string;
  mid?: string;
  email?: string;
  tag?: string;
  tags?: string[];
  link?: string;
  reason?: string;
  alasan?: string;
  ts?: string | number;
  ts_event?: string | number;
  ts_epoch?: string | number;
  date?: string;
  terjadi_pada?: string;
  provider?: string;
  [key: string]: unknown;
}

export interface IngestBrevoEventsResult {
  total_received: number;
  inserted: number;
  skipped_duplicates: number;
  skipped_test: number;
  unmatched: number;
  invalid_events: number;
}

/**
 * Normalizes and ingests Brevo webhook/CSV events into public.email_events.
 * Excludes test tag "nalar-email-test" and relies on uq_email_events_dedup for idempotency.
 */
export async function ingestBrevoEvents(
  rawEvents: BrevoRawEventInput[],
  options: { source?: string; useServiceRole?: boolean } = {}
): Promise<IngestBrevoEventsResult> {
  const supabase = await getSupabase(options.useServiceRole ?? true);
  let skippedTest = 0;
  let invalidEvents = 0;

  interface NormalizedEventCandidate {
    provider: string;
    provider_message_id: string;
    event: EmailEventType;
    email_tujuan: string;
    tag: string | null;
    link_diklik: string | null;
    alasan: string | null;
    terjadi_pada: string;
    raw_payload: Record<string, unknown>;
  }

  const candidates: NormalizedEventCandidate[] = [];

  for (const raw of rawEvents) {
    if (!raw || typeof raw !== 'object') {
      invalidEvents++;
      continue;
    }

    const rawTag =
      typeof raw.tag === 'string'
        ? raw.tag.trim()
        : Array.isArray(raw.tags) && typeof raw.tags[0] === 'string'
        ? raw.tags[0].trim()
        : null;

    if (rawTag === 'nalar-email-test') {
      skippedTest++;
      continue;
    }

    const mappedEvent = mapBrevoEventName(raw.event || raw.st_text);
    const messageId = String(raw['message-id'] || raw.messageId || raw.mid || '').trim();
    const email = normalizeLeadEmail(raw.email);
    const rawTs = raw.terjadi_pada ?? raw.ts ?? raw.ts_event ?? raw.ts_epoch ?? raw.date;

    if (!mappedEvent || !messageId || !email || rawTs === undefined || rawTs === null || rawTs === '') {
      invalidEvents++;
      continue;
    }

    let terjadiPada: string;
    try {
      terjadiPada = parseBrevoTimestampWib(rawTs as string | number);
    } catch {
      invalidEvents++;
      continue;
    }

    candidates.push({
      provider: (typeof raw.provider === 'string' && raw.provider.trim()) || 'brevo',
      provider_message_id: messageId,
      event: mappedEvent,
      email_tujuan: email,
      tag: rawTag,
      link_diklik: typeof raw.link === 'string' && raw.link.trim() ? raw.link.trim() : null,
      alasan:
        typeof raw.reason === 'string' && raw.reason.trim()
          ? raw.reason.trim()
          : typeof raw.alasan === 'string' && raw.alasan.trim()
          ? raw.alasan.trim()
          : null,
      terjadi_pada: terjadiPada,
      raw_payload: { ...raw, _ingest_source: options.source || 'api' },
    });
  }

  if (candidates.length === 0) {
    return {
      total_received: rawEvents.length,
      inserted: 0,
      skipped_duplicates: 0,
      skipped_test: skippedTest,
      unmatched: 0,
      invalid_events: invalidEvents,
    };
  }

  // Lookup matching interactions by provider_message_id and fallback leads by email_normalized
  const mids = Array.from(new Set(candidates.map((c) => c.provider_message_id)));
  const emails = Array.from(new Set(candidates.map((c) => c.email_tujuan)));

  const [interactionsRes, leadsRes] = await Promise.all([
    supabase
      .from('interactions')
      .select('id, lead_id, provider_message_id')
      .in('provider_message_id', mids),
    supabase
      .from('leads')
      .select('id, email_normalized')
      .in('email_normalized', emails),
  ]);

  const interactionByMid = new Map<string, { id: string; lead_id: string }>();
  if (Array.isArray(interactionsRes.data)) {
    interactionsRes.data.forEach(
      (row: { id: string; lead_id: string; provider_message_id?: string | null }) => {
        if (row.provider_message_id) {
          interactionByMid.set(row.provider_message_id, {
            id: row.id,
            lead_id: row.lead_id,
          });
        }
      }
    );
  }

  const leadByEmail = new Map<string, string>();
  if (Array.isArray(leadsRes.data)) {
    leadsRes.data.forEach((row: { id: string; email_normalized?: string | null }) => {
      if (row.email_normalized) {
        leadByEmail.set(row.email_normalized.toLowerCase(), row.id);
      }
    });
  }

  let unmatched = 0;
  const rowsToInsert: Array<{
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
    raw_payload: Record<string, unknown>;
  }> = [];

  // Deduplicate in-batch too
  const seenDedup = new Set<string>();

  for (const c of candidates) {
    const matchedInteraction = interactionByMid.get(c.provider_message_id);
    const resolvedLeadId = matchedInteraction?.lead_id || leadByEmail.get(c.email_tujuan);

    if (!resolvedLeadId) {
      unmatched++;
      continue;
    }

    const dedupKey = `${c.provider}::${c.provider_message_id}::${c.event}::${c.terjadi_pada}`;
    if (seenDedup.has(dedupKey)) {
      continue;
    }
    seenDedup.add(dedupKey);

    rowsToInsert.push({
      lead_id: resolvedLeadId,
      interaction_id: matchedInteraction?.id || null,
      provider: c.provider,
      provider_message_id: c.provider_message_id,
      event: c.event,
      email_tujuan: c.email_tujuan,
      tag: c.tag,
      link_diklik: c.link_diklik,
      alasan: c.alasan,
      terjadi_pada: c.terjadi_pada,
      raw_payload: c.raw_payload,
    });
  }

  let inserted = 0;
  if (rowsToInsert.length > 0) {
    const { data: upsertedData, error: upsertError } = await supabase
      .from('email_events')
      .upsert(rowsToInsert, {
        onConflict: 'provider,provider_message_id,event,terjadi_pada',
        ignoreDuplicates: true,
      })
      .select('id');

    if (upsertError) {
      throw new Error(`Failed to ingest email events: ${upsertError.message}`);
    }

    inserted = Array.isArray(upsertedData) ? upsertedData.length : 0;
    invalidateLeadsCache();
  }

  const skippedDuplicates = Math.max(0, rowsToInsert.length - inserted);

  return {
    total_received: rawEvents.length,
    inserted,
    skipped_duplicates: skippedDuplicates,
    skipped_test: skippedTest,
    unmatched,
    invalid_events: invalidEvents,
  };
}
