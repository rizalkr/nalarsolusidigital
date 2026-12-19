import {
  ChannelComparisonRow,
  ChannelUtama,
  DailyTrendPoint,
  DashboardChannelFilter,
  DashboardEmailEventSnapshot,
  DashboardInteractionSnapshot,
  DashboardLeadSnapshot,
  DashboardTrendDays,
  DimensionBreakdownRow,
  LeadStatus,
} from './types';
import {
  ALL_LEAD_STATUSES,
  BOUNCE_EMAIL_EVENTS,
  CHANNEL_UTAMA_LABELS,
  CONTACTED_LEAD_STATUSES,
  OPERATIONAL_HOURS,
} from './constants';
import { normalizeInteractionChannel } from './rules';

const CONTACTED_STATUS_SET = new Set<LeadStatus>(CONTACTED_LEAD_STATUSES);
const BOUNCE_EVENT_SET = new Set<string>(BOUNCE_EMAIL_EVENTS);

/**
 * Computes percentage rounded to 1 decimal place; returns null when denominator <= 0.
 */
export function computeRate(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return Math.round((numerator / denominator) * 1000) / 10;
}

/**
 * Formats a nullable percentage rate for display.
 */
export function formatPercent(rate: number | null): string {
  if (rate === null) return '—';
  return `${rate.toFixed(1)}%`;
}

/**
 * Filters leads by exact-match channel filter ('all' keeps every lead).
 */
export function filterLeadsByChannelExact<T extends { channel_utama?: ChannelUtama | null }>(
  leads: T[],
  channelFilter: DashboardChannelFilter
): T[] {
  if (channelFilter === 'all') return leads;
  return leads.filter((lead) => (lead.channel_utama || 'whatsapp') === channelFilter);
}

/**
 * Computes status counts, tier distribution, channel distribution, and conversion rates.
 */
export function computeLeadFunnelMetrics(
  leads: Array<Pick<DashboardLeadSnapshot, 'status' | 'tier' | 'channel_utama'>>
) {
  const statusCounts: Record<string, number> = {};
  for (const status of ALL_LEAD_STATUSES) {
    statusCounts[status] = 0;
  }

  const tierCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const channelCounts: Record<ChannelUtama, number> = {
    whatsapp: 0,
    email: 0,
    keduanya: 0,
  };

  let contactedCount = 0;

  for (const lead of leads) {
    statusCounts[lead.status] = (statusCounts[lead.status] || 0) + 1;
    tierCounts[lead.tier] = (tierCounts[lead.tier] || 0) + 1;

    const ch = (lead.channel_utama || 'whatsapp') as ChannelUtama;
    channelCounts[ch] = (channelCounts[ch] || 0) + 1;

    if (CONTACTED_STATUS_SET.has(lead.status)) {
      contactedCount++;
    }
  }

  const repliedAndClosedCount = (statusCounts.replied || 0) + (statusCounts.closed || 0);
  const closedCount = statusCounts.closed || 0;

  return {
    totalLeads: leads.length,
    statusCounts,
    tierCounts,
    channelCounts,
    contactedCount,
    repliedAndClosedCount,
    closedCount,
    replyRate: computeRate(repliedAndClosedCount, contactedCount),
    closeRate: computeRate(closedCount, contactedCount),
  };
}

/**
 * Compares outreach funnel performance across exact-match channels.
 */
export function computeChannelComparison(
  leads: Array<Pick<DashboardLeadSnapshot, 'status' | 'channel_utama'>>
): ChannelComparisonRow[] {
  const channels: ChannelUtama[] = ['whatsapp', 'email', 'keduanya'];

  return channels.map((channel) => {
    const channelLeads = leads.filter((l) => (l.channel_utama || 'whatsapp') === channel);
    let siapKirim = 0;
    let contacted = 0;
    let repliedAndClosed = 0;
    let closed = 0;

    for (const lead of channelLeads) {
      if (lead.status === 'siap_kirim') siapKirim++;
      if (CONTACTED_STATUS_SET.has(lead.status)) contacted++;
      if (lead.status === 'replied' || lead.status === 'closed') repliedAndClosed++;
      if (lead.status === 'closed') closed++;
    }

    return {
      channel,
      label: CHANNEL_UTAMA_LABELS[channel],
      totalLeads: channelLeads.length,
      siapKirim,
      contacted,
      repliedAndClosed,
      closed,
      replyRate: computeRate(repliedAndClosed, contacted),
      closeRate: computeRate(closed, contacted),
    };
  });
}

/**
 * Aggregates funnel counts and reply rate grouped by batch_riset, wilayah, or sektor.
 */
export function computeDimensionBreakdown(
  leads: Array<Pick<DashboardLeadSnapshot, 'status' | 'batch_riset' | 'wilayah' | 'sektor'>>,
  dimension: 'batch_riset' | 'wilayah' | 'sektor'
): DimensionBreakdownRow[] {
  const emptyLabel = dimension === 'batch_riset' ? 'Tanpa Batch' : 'Lainnya';
  const buckets = new Map<string, DimensionBreakdownRow>();

  for (const lead of leads) {
    const raw = lead[dimension];
    const key = typeof raw === 'string' && raw.trim() ? raw.trim() : '';
    const label = key || emptyLabel;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        key,
        label,
        totalLeads: 0,
        siapKirim: 0,
        contacted: 0,
        repliedAndClosed: 0,
        closed: 0,
        replyRate: null,
      };
      buckets.set(key, bucket);
    }

    bucket.totalLeads++;
    if (lead.status === 'siap_kirim') bucket.siapKirim++;
    if (CONTACTED_STATUS_SET.has(lead.status)) bucket.contacted++;
    if (lead.status === 'replied' || lead.status === 'closed') bucket.repliedAndClosed++;
    if (lead.status === 'closed') bucket.closed++;
  }

  const rows = Array.from(buckets.values()).map((row) => ({
    ...row,
    replyRate: computeRate(row.repliedAndClosed, row.contacted),
  }));

  if (dimension === 'batch_riset') {
    rows.sort((a, b) => {
      if (!a.key && b.key) return 1;
      if (a.key && !b.key) return -1;
      return b.key.localeCompare(a.key);
    });
  } else {
    rows.sort((a, b) => {
      if (b.totalLeads !== a.totalLeads) return b.totalLeads - a.totalLeads;
      return a.label.localeCompare(b.label);
    });
  }

  return rows;
}

/**
 * Returns email-capable leads that opened or clicked an email but have not replied/closed/DNC.
 */
export function computeHotEmailLeads<
  T extends Pick<
    DashboardLeadSnapshot,
    | 'status'
    | 'channel_utama'
    | 'jumlah_opened'
    | 'jumlah_klik'
    | 'email_terakhir_dibuka_pada'
    | 'updated_at'
  >,
>(leads: T[], limit: number = 10): T[] {
  return leads
    .filter((lead) => {
      const ch = lead.channel_utama || 'whatsapp';
      if (ch !== 'email' && ch !== 'keduanya') return false;
      if (lead.status === 'replied' || lead.status === 'closed' || lead.status === 'do_not_contact') {
        return false;
      }
      return (lead.jumlah_opened || 0) > 0 || (lead.jumlah_klik || 0) > 0;
    })
    .sort((a, b) => {
      const timeB = new Date(b.email_terakhir_dibuka_pada || b.updated_at).getTime();
      const timeA = new Date(a.email_terakhir_dibuka_pada || a.updated_at).getTime();
      return timeB - timeA;
    })
    .slice(0, limit);
}

/**
 * Formats an ISO string or Date to YYYY-MM-DD in Asia/Jakarta (WIB).
 */
export function toWibDateKey(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: OPERATIONAL_HOURS.timezone,
  }).format(date);
}

function formatWibShortDate(wibDateKey: string): string {
  const date = new Date(`${wibDateKey}T12:00:00+07:00`);
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: OPERATIONAL_HOURS.timezone,
    day: '2-digit',
    month: 'short',
  }).format(date);
}

/**
 * Builds daily WIB outreach and email engagement series for the requested trailing days window.
 */
export function buildDailyTrendSeries(options: {
  interactions: DashboardInteractionSnapshot[];
  emailEvents: DashboardEmailEventSnapshot[];
  leadChannelMap: Map<string, ChannelUtama>;
  referenceDate: Date | string;
  days: DashboardTrendDays;
  channelFilter: DashboardChannelFilter;
}): DailyTrendPoint[] {
  const { interactions, emailEvents, leadChannelMap, referenceDate, days, channelFilter } = options;

  const endWibKey = toWibDateKey(referenceDate);
  const endNoonUtcMs = new Date(`${endWibKey}T12:00:00+07:00`).getTime();
  const oneDayMs = 24 * 60 * 60 * 1000;

  const points: DailyTrendPoint[] = [];
  const bucketByDate = new Map<string, DailyTrendPoint>();

  for (let offset = days - 1; offset >= 0; offset--) {
    const dayDate = new Date(endNoonUtcMs - offset * oneDayMs);
    const dateKey = toWibDateKey(dayDate);
    const point: DailyTrendPoint = {
      date: dateKey,
      label: formatWibShortDate(dateKey),
      waPenawaran: 0,
      emailPenawaran: 0,
      followup: 0,
      balasan: 0,
      emailDelivered: 0,
      emailOpened: 0,
      emailClicked: 0,
      emailBounce: 0,
    };
    points.push(point);
    bucketByDate.set(dateKey, point);
  }

  const matchesChannel = (leadId: string): boolean => {
    if (channelFilter === 'all') return true;
    const leadChannel = leadChannelMap.get(leadId) || 'whatsapp';
    return leadChannel === channelFilter;
  };

  for (const interaction of interactions) {
    if (!matchesChannel(interaction.lead_id)) continue;
    const dateKey = toWibDateKey(interaction.terjadi_pada);
    const bucket = bucketByDate.get(dateKey);
    if (!bucket) continue;

    if (interaction.jenis === 'penawaran') {
      const ch = normalizeInteractionChannel(interaction.channel);
      if (ch === 'email') {
        bucket.emailPenawaran++;
      } else {
        bucket.waPenawaran++;
      }
    } else if (interaction.jenis === 'followup_1' || interaction.jenis === 'followup_2') {
      bucket.followup++;
    } else if (interaction.jenis === 'balasan_masuk') {
      bucket.balasan++;
    }
  }

  for (const ev of emailEvents) {
    if (!matchesChannel(ev.lead_id)) continue;
    const dateKey = toWibDateKey(ev.terjadi_pada);
    const bucket = bucketByDate.get(dateKey);
    if (!bucket) continue;

    if (ev.event === 'delivered') {
      bucket.emailDelivered++;
    } else if (ev.event === 'opened') {
      bucket.emailOpened++;
    } else if (ev.event === 'clicked') {
      bucket.emailClicked++;
    } else if (BOUNCE_EVENT_SET.has(ev.event)) {
      bucket.emailBounce++;
    }
  }

  return points;
}
