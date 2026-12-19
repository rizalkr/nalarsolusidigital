'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChannelUtama,
  DashboardChannelFilter,
  DashboardSummary,
  DashboardTrendDays,
  Lead,
} from '@/lib/admin/leads/types';
import { buildLeadWhatsAppUrl, buildLeadMailtoUrl } from '@/lib/admin/leads/rules';
import {
  ALL_LEAD_STATUSES,
  CHANNEL_UTAMA_BADGES,
  CHANNEL_UTAMA_LABELS,
  LEAD_STATUS_BADGES,
  LEAD_STATUS_LABELS,
  OPERATIONAL_HOURS,
} from '@/lib/admin/leads/constants';
import {
  computeHotEmailLeads,
  computeLeadFunnelMetrics,
  computeRate,
  filterLeadsByChannelExact,
  formatPercent,
} from '@/lib/admin/leads/dashboard-metrics';
import { LeadActionModal, ActionModalConfig } from './LeadActionModal';
import { QuotaSettingsModal } from './QuotaSettingsModal';
import { DashboardAnalyticsTab } from './DashboardAnalyticsTab';
import {
  Send,
  Clock,
  AlertCircle,
  ExternalLink,
  ChevronRight,
  Mail,
  Settings,
  Flame,
  BarChart3,
  LayoutDashboard,
} from 'lucide-react';

interface DashboardViewProps {
  summary: DashboardSummary;
  initialTab?: 'operasional' | 'analitik';
}

function formatWibShortDateTime(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: OPERATIONAL_HOURS.timezone,
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function DashboardView({
  summary,
  initialTab = 'operasional',
}: DashboardViewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'operasional' | 'analitik'>(initialTab);
  const [channelFilter, setChannelFilter] = useState<DashboardChannelFilter>('all');
  const [trendDays, setTrendDays] = useState<DashboardTrendDays>(14);
  const [modalConfig, setModalConfig] = useState<ActionModalConfig | null>(null);
  const [isQuotaModalOpen, setIsQuotaModalOpen] = useState(false);

  const {
    operationalStatus,
    emailOperationalStatus,
    dueLeads,
    dashboardLeads,
    recentInteractions30d,
    recentEmailEvents30d,
    latestEmailEvents,
    referenceDateIso,
    operationalSettings,
  } = summary;

  const handleTabChange = (tab: 'operasional' | 'analitik') => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (tab === 'operasional') {
        url.searchParams.delete('tab');
      } else {
        url.searchParams.set('tab', tab);
      }
      window.history.replaceState(null, '', url.toString());
    }
  };

  const allFunnel = useMemo(
    () => computeLeadFunnelMetrics(dashboardLeads),
    [dashboardLeads]
  );

  const filteredLeads = useMemo(
    () => filterLeadsByChannelExact(dashboardLeads, channelFilter),
    [dashboardLeads, channelFilter]
  );

  const filteredFunnel = useMemo(
    () => computeLeadFunnelMetrics(filteredLeads),
    [filteredLeads]
  );

  const filteredDueLeads = useMemo(() => {
    if (channelFilter === 'all') return dueLeads;
    return dueLeads.filter(
      ({ lead }) => (lead.channel_utama || 'whatsapp') === channelFilter
    );
  }, [dueLeads, channelFilter]);

  const filteredNewestSiapKirim = useMemo(() => {
    return filteredLeads
      .filter((l) => l.status === 'siap_kirim')
      .sort(
        (a, b) =>
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      )
      .slice(0, 5);
  }, [filteredLeads]);

  const hotEmailLeads = useMemo(
    () => computeHotEmailLeads(filteredLeads, 8),
    [filteredLeads]
  );

  const buildLeadsHref = (extra: Record<string, string | undefined>) => {
    const query: Record<string, string> = {};
    if (channelFilter !== 'all' && !('channel_utama' in extra)) {
      query.channel_utama = channelFilter;
    }
    for (const [k, v] of Object.entries(extra)) {
      if (v) query[k] = v;
    }
    return { pathname: '/admin/leads', query };
  };

  const { statusCounts, tierCounts, totalLeads, replyRate, closeRate, contactedCount } =
    filteredFunnel;
  const followupRunning = (statusCounts.followup_1 || 0) + (statusCounts.followup_2 || 0);

  const emailDeliveryRate = computeRate(
    emailOperationalStatus.deliveredCount,
    emailOperationalStatus.sentLeadsCount
  );
  const emailOpenRate = computeRate(
    emailOperationalStatus.openedLeadsCount,
    emailOperationalStatus.deliveredCount
  );
  const emailClickRate = computeRate(
    emailOperationalStatus.clickedLeadsCount,
    emailOperationalStatus.deliveredCount
  );
  const emailBounceRate = computeRate(
    emailOperationalStatus.bounceCount,
    emailOperationalStatus.sentLeadsCount
  );

  const channelOptions: Array<{
    value: DashboardChannelFilter;
    label: string;
    count: number;
  }> = [
    { value: 'all', label: 'Semua', count: allFunnel.totalLeads },
    { value: 'whatsapp', label: 'WhatsApp', count: allFunnel.channelCounts.whatsapp },
    { value: 'email', label: 'Email', count: allFunnel.channelCounts.email },
    { value: 'keduanya', label: 'WA+Email', count: allFunnel.channelCounts.keduanya },
  ];

  return (
    <div className="space-y-6">
      {/* Top Control Bar: Sub-tabs + Global Channel Filter + Quota Button */}
      <div className="bg-white border border-border rounded-2xl p-3.5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Tampilan dashboard"
          className="inline-flex items-center bg-surface border border-border rounded-xl p-1 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'operasional'}
            onClick={() => handleTabChange('operasional')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'operasional'
                ? 'bg-brand-primary text-white shadow-xs'
                : 'text-text-secondary hover:text-brand-primary'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Ringkasan &amp; Operasional</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'analitik'}
            onClick={() => handleTabChange('analitik')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'analitik'
                ? 'bg-brand-primary text-white shadow-xs'
                : 'text-text-secondary hover:text-brand-primary'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Analitik &amp; Breakdown</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2.5">
          <div
            role="group"
            aria-label="Filter channel dashboard"
            className="inline-flex flex-wrap items-center gap-1 bg-surface border border-border rounded-xl p-1"
          >
            {channelOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setChannelFilter(opt.value)}
                aria-pressed={channelFilter === opt.value}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  channelFilter === opt.value
                    ? 'bg-accent-surface text-brand-accent-strong border border-brand-accent/30'
                    : 'text-text-secondary hover:text-brand-primary'
                }`}
              >
                {opt.label} ({opt.count})
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsQuotaModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-border text-brand-primary text-xs font-semibold rounded-xl hover:bg-surface transition-colors cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Atur Kuota</span>
          </button>
        </div>
      </div>

      {activeTab === 'analitik' ? (
        <DashboardAnalyticsTab
          allLeads={dashboardLeads}
          filteredLeads={filteredLeads}
          recentInteractions30d={recentInteractions30d}
          recentEmailEvents30d={recentEmailEvents30d}
          latestEmailEvents={latestEmailEvents}
          channelFilter={channelFilter}
          referenceDateIso={referenceDateIso}
          trendDays={trendDays}
          onTrendDaysChange={setTrendDays}
        />
      ) : (
        <div className="space-y-6">
          {/* Top Banner: Slot Kirim WhatsApp */}
          <div className="bg-white border border-border rounded-2xl p-5 shadow-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3.5">
                <div
                  className={`p-3 rounded-xl flex-shrink-0 ${
                    operationalStatus.isInOperationalWindow
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  <Clock className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-bold text-brand-primary">
                      Slot Kirim WhatsApp Hari Ini
                    </h2>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        operationalStatus.isInOperationalWindow
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {operationalStatus.isInOperationalWindow
                        ? 'Dalam Jam Kirim'
                        : 'Di Luar Jam Operasional'}
                    </span>
                  </div>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Aturan operasional: Senin–Jumat 09:00–15:00 WIB · Waktu sekarang:{' '}
                    {operationalStatus.currentTimeWIB}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 border-t md:border-t-0 pt-3 md:pt-0 border-border">
                <div className="text-right sm:border-r sm:border-border sm:pr-4">
                  <span className="text-xs font-medium text-text-secondary block">
                    Jumlah akun WA
                  </span>
                  <span className="text-sm font-bold text-brand-primary">
                    {operationalStatus.waAccounts || 2} akun aktif
                  </span>
                </div>

                <div className="text-right">
                  <span className="text-2xl font-black text-brand-primary">
                    {operationalStatus.slotsUsedToday} / {operationalStatus.maxDailySlots}
                  </span>
                  <p className="text-xs text-text-secondary">
                    {operationalStatus.slotsRemaining > 0
                      ? `Tersisa ${operationalStatus.slotsRemaining} kuota hari ini`
                      : `Batas kuota ${operationalStatus.maxDailySlots}/${operationalStatus.maxDailySlots} tercapai`}
                  </p>
                </div>

                <Link
                  href="/admin/antrean"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-brand-primary text-white text-xs font-semibold rounded-lg hover:bg-brand-primary/90 transition-colors"
                >
                  <span>Buka Antrean</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>

          {/* Parallel Banner: Slot Kirim Email B2B */}
          {emailOperationalStatus && (
            <div className="bg-white border border-border rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3.5">
                  <div className="p-3 rounded-xl flex-shrink-0 bg-sky-50 text-sky-700">
                    <Mail className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-bold text-brand-primary">
                        Operasional Email B2B Hari Ini
                      </h2>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-100 text-sky-800">
                        {emailOperationalStatus.emailAccounts} pengirim aktif
                      </span>
                    </div>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Pengirim:{' '}
                      <span className="font-mono">
                        {emailOperationalStatus.emailSenderAddress}
                      </span>{' '}
                      · Total lead email (inklusif WA+Email):{' '}
                      <strong>{emailOperationalStatus.totalEmailLeads}</strong>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4 border-t md:border-t-0 pt-3 md:pt-0 border-border">
                  <div className="text-right">
                    <span className="text-2xl font-black text-brand-primary">
                      {emailOperationalStatus.slotsUsedToday} /{' '}
                      {emailOperationalStatus.maxDailySlots}
                    </span>
                    <p className="text-xs text-text-secondary">
                      {emailOperationalStatus.slotsRemaining > 0
                        ? `Tersisa ${emailOperationalStatus.slotsRemaining} kuota email hari ini`
                        : `Batas kuota email ${emailOperationalStatus.maxDailySlots}/${emailOperationalStatus.maxDailySlots} tercapai`}
                    </p>
                  </div>

                  <Link
                    href="/admin/antrean?tab=email"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-sky-700 text-white text-xs font-semibold rounded-lg hover:bg-sky-800 transition-colors"
                  >
                    <span>Antrean Email</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>

              {/* Email B2B KPI Rate Pills */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-3 border-t border-border text-xs">
                <div className="p-2.5 rounded-xl bg-surface border border-border">
                  <span className="text-text-secondary block">Lead Email</span>
                  <strong className="text-sm text-brand-primary">
                    {emailOperationalStatus.totalEmailLeads}
                  </strong>
                  <span className="text-[11px] text-text-secondary block">
                    Terkirim: {emailOperationalStatus.sentLeadsCount}
                  </span>
                </div>

                <Link
                  href={{ pathname: '/admin/leads', query: { status_email_terakhir: 'delivered' } }}
                  className="p-2.5 rounded-xl bg-sky-50/50 border border-sky-200 hover:bg-sky-50 transition-colors"
                >
                  <span className="text-sky-800 block">Delivered</span>
                  <strong className="text-sm text-sky-900">
                    {emailOperationalStatus.deliveredCount} ({formatPercent(emailDeliveryRate)})
                  </strong>
                  <span className="text-[11px] text-sky-700 block">Delivery Rate</span>
                </Link>

                <Link
                  href={{ pathname: '/admin/leads', query: { opened: 'yes' } }}
                  className="p-2.5 rounded-xl bg-emerald-50/50 border border-emerald-200 hover:bg-emerald-50 transition-colors"
                >
                  <span className="text-emerald-800 block">Opened</span>
                  <strong className="text-sm text-emerald-900">
                    {emailOperationalStatus.openedLeadsCount} ({formatPercent(emailOpenRate)})
                  </strong>
                  <span className="text-[11px] text-emerald-700 block">Open Rate</span>
                </Link>

                <Link
                  href={{ pathname: '/admin/leads', query: { status_email_terakhir: 'clicked' } }}
                  className="p-2.5 rounded-xl bg-indigo-50/50 border border-indigo-200 hover:bg-indigo-50 transition-colors"
                >
                  <span className="text-indigo-800 block">Clicked</span>
                  <strong className="text-sm text-indigo-900">
                    {emailOperationalStatus.clickedLeadsCount} ({formatPercent(emailClickRate)})
                  </strong>
                  <span className="text-[11px] text-indigo-700 block">Click Rate</span>
                </Link>

                <Link
                  href={{ pathname: '/admin/leads', query: { bounce: 'yes' } }}
                  className="p-2.5 rounded-xl bg-rose-50/50 border border-rose-200 hover:bg-rose-50 transition-colors"
                >
                  <span className="text-rose-800 block">Bounce</span>
                  <strong className="text-sm text-rose-900">
                    {emailOperationalStatus.bounceCount} ({formatPercent(emailBounceRate)})
                  </strong>
                  <span className="text-[11px] text-rose-700 block">Bounce Rate</span>
                </Link>

                <Link
                  href={{ pathname: '/admin/leads', query: { balasan: 'yes' } }}
                  className="p-2.5 rounded-xl bg-blue-50/50 border border-blue-200 hover:bg-blue-50 transition-colors"
                >
                  <span className="text-blue-800 block">Replied (Email)</span>
                  <strong className="text-sm text-blue-900">
                    {emailOperationalStatus.repliedCount}
                  </strong>
                  <span className="text-[11px] text-blue-700 block">Lihat balasan</span>
                </Link>
              </div>
            </div>
          )}

          {/* Summary KPI Cards (Clickable) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            <Link
              href={buildLeadsHref({})}
              className="bg-white p-4 rounded-xl border border-border hover:border-brand-primary/40 transition-colors block"
            >
              <span className="text-xs font-medium text-text-secondary">Total Leads</span>
              <p className="text-2xl font-bold text-brand-primary mt-1">{totalLeads}</p>
              <span className="text-[11px] text-text-secondary">
                Contacted: {contactedCount}
              </span>
            </Link>

            <Link
              href={buildLeadsHref({ status: 'siap_kirim' })}
              className="bg-white p-4 rounded-xl border border-teal-200 bg-teal-50/20 hover:bg-teal-50/40 transition-colors block"
            >
              <span className="text-xs font-medium text-teal-800">Siap Kirim</span>
              <p className="text-2xl font-bold text-teal-700 mt-1">
                {statusCounts.siap_kirim || 0}
              </p>
              <span className="text-[11px] text-teal-600">Terverifikasi</span>
            </Link>

            <Link
              href={buildLeadsHref({ status: 'terkirim' })}
              className="bg-white p-4 rounded-xl border border-sky-200 bg-sky-50/20 hover:bg-sky-50/40 transition-colors block"
            >
              <span className="text-xs font-medium text-sky-800">Terkirim</span>
              <p className="text-2xl font-bold text-sky-700 mt-1">
                {statusCounts.terkirim || 0}
              </p>
              <span className="text-[11px] text-sky-600">Menunggu respons</span>
            </Link>

            <div className="bg-white p-4 rounded-xl border border-indigo-200 bg-indigo-50/20">
              <Link
                href={buildLeadsHref({ status: 'followup_1' })}
                className="block hover:underline"
              >
                <span className="text-xs font-medium text-indigo-800">
                  Follow-up Berjalan
                </span>
                <p className="text-2xl font-bold text-indigo-700 mt-1">
                  {followupRunning}
                </p>
              </Link>
              <span className="text-[11px] text-indigo-600 flex items-center gap-1.5">
                <Link
                  href={buildLeadsHref({ status: 'followup_1' })}
                  className="hover:underline"
                >
                  FU1: {statusCounts.followup_1 || 0}
                </Link>
                <span>·</span>
                <Link
                  href={buildLeadsHref({ status: 'followup_2' })}
                  className="hover:underline"
                >
                  FU2: {statusCounts.followup_2 || 0}
                </Link>
              </span>
            </div>

            <Link
              href={buildLeadsHref({ status: 'replied' })}
              className="bg-white p-4 rounded-xl border border-blue-200 bg-blue-50/20 hover:bg-blue-50/40 transition-colors block"
            >
              <span className="text-xs font-medium text-blue-800">Replied</span>
              <p className="text-2xl font-bold text-blue-700 mt-1">
                {statusCounts.replied || 0}
              </p>
              <span className="text-[11px] text-blue-700 font-semibold">
                Reply Rate: {formatPercent(replyRate)}
              </span>
            </Link>

            <Link
              href={buildLeadsHref({ status: 'closed' })}
              className="bg-white p-4 rounded-xl border border-emerald-200 bg-emerald-50/20 hover:bg-emerald-50/40 transition-colors block"
            >
              <span className="text-xs font-medium text-emerald-800">Closed</span>
              <p className="text-2xl font-bold text-emerald-700 mt-1">
                {statusCounts.closed || 0}
              </p>
              <span className="text-[11px] text-emerald-700 font-semibold">
                Close Rate: {formatPercent(closeRate)}
              </span>
            </Link>
          </div>

          {/* Complete 13-Status Pipeline Bar */}
          <div className="bg-white p-4 rounded-2xl border border-border space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-bold text-brand-primary">
                Pipeline Status Lengkap ({totalLeads} prospek)
              </span>
              <span className="text-[11px] text-text-secondary">
                Klik status untuk menyaring daftar prospek
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {ALL_LEAD_STATUSES.map((status) => {
                const badge = LEAD_STATUS_BADGES[status];
                const count = statusCounts[status] || 0;
                return (
                  <Link
                    key={status}
                    href={buildLeadsHref({ status })}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-opacity hover:opacity-85 ${badge.bg} ${badge.text} ${badge.border}`}
                  >
                    <span>{LEAD_STATUS_LABELS[status]}</span>
                    <span className="font-bold">{count}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Distribution Bars: Channel & Tier */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white p-4 rounded-xl border border-border flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-brand-primary">Distribusi Channel:</span>
              <div className="flex flex-wrap items-center gap-2">
                {(['whatsapp', 'email', 'keduanya'] as ChannelUtama[]).map((ch) => {
                  const badge = CHANNEL_UTAMA_BADGES[ch];
                  return (
                    <Link
                      key={ch}
                      href={{ pathname: '/admin/leads', query: { channel_utama: ch } }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold border hover:opacity-85 ${badge.bg} ${badge.text} ${badge.border}`}
                    >
                      <span>{CHANNEL_UTAMA_LABELS[ch]}</span>
                      <span className="font-bold">{allFunnel.channelCounts[ch]}</span>
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-border flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-brand-primary">Distribusi Tier Prospek:</span>
              <div className="flex flex-wrap items-center gap-3 text-text-secondary">
                {([1, 2, 3, 4] as const).map((tier) => (
                  <Link
                    key={tier}
                    href={buildLeadsHref({ tier: String(tier) })}
                    className="hover:underline"
                  >
                    {tier === 4 ? 'Tier 4 (Benchmark)' : `Tier ${tier}`}:{' '}
                    <strong className="text-brand-primary">{tierCounts[tier] || 0}</strong>
                  </Link>
                ))}
              </div>
            </div>
          </div>

          {/* Hot Leads Email Panel */}
          <div className="bg-white border border-border rounded-2xl p-5 shadow-xs">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <div className="flex items-center gap-2">
                <Flame className="w-5 h-5 text-amber-600" />
                <div>
                  <h3 className="font-bold text-base text-brand-primary">
                    Hot Leads Email ({hotEmailLeads.length})
                  </h3>
                  <p className="text-xs text-text-secondary">
                    Prospek yang sudah membuka atau mengklik email tetapi belum membalas.
                  </p>
                </div>
              </div>
              <Link
                href={buildLeadsHref({ opened: 'yes', balasan: 'no' })}
                className="text-xs text-brand-accent-strong hover:underline font-semibold"
              >
                Lihat Semua
              </Link>
            </div>

            {hotEmailLeads.length === 0 ? (
              <p className="py-6 text-center text-xs sm:text-sm text-text-secondary">
                Belum ada lead email yang membuka/mengklik penawaran dan menunggu tindak lanjut.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {hotEmailLeads.map((lead) => {
                  const ch = lead.channel_utama || 'email';
                  const chBadge = CHANNEL_UTAMA_BADGES[ch];
                  const canFollowup =
                    lead.status === 'terkirim' || lead.status === 'followup_1';

                  return (
                    <div
                      key={lead.id}
                      className="p-3.5 bg-surface border border-border rounded-xl flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Link
                            href={`/admin/leads/${lead.id}`}
                            className="font-semibold text-sm text-brand-primary hover:underline truncate"
                          >
                            {lead.nama_bisnis}
                          </Link>
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                            Tier {lead.tier}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${chBadge.bg} ${chBadge.text} ${chBadge.border}`}
                          >
                            {CHANNEL_UTAMA_LABELS[ch]}
                          </span>
                        </div>
                        <p className="text-xs text-text-secondary mt-0.5 truncate">
                          {lead.kota} · {lead.sektor}
                        </p>
                        <p className="text-[11px] font-medium text-emerald-700 mt-1">
                          Opened {lead.jumlah_opened || 0}x
                          {(lead.jumlah_klik || 0) > 0 ? ` · Klik ${lead.jumlah_klik}x` : ''}
                          {lead.email_terakhir_dibuka_pada
                            ? ` · Terakhir ${formatWibShortDateTime(lead.email_terakhir_dibuka_pada)} WIB`
                            : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {canFollowup && (
                          <button
                            type="button"
                            onClick={() => {
                              const targetStatus =
                                lead.status === 'terkirim' ? 'followup_1' : 'followup_2';
                              setModalConfig({
                                lead: lead as Lead,
                                targetStatus,
                                interactionType: targetStatus,
                                defaultChannel: 'email',
                                title: `Catat ${targetStatus === 'followup_1' ? 'Follow-up 1' : 'Follow-up 2'}`,
                              });
                            }}
                            className="px-2.5 py-1.5 bg-brand-primary text-white text-xs font-semibold rounded-lg hover:bg-brand-primary/90 transition-colors cursor-pointer"
                          >
                            Follow-up
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setModalConfig({
                              lead: lead as Lead,
                              targetStatus: 'replied',
                              interactionType: 'balasan_masuk',
                              defaultChannel: 'email',
                              title: 'Catat Balasan Masuk',
                            })
                          }
                          className="px-2.5 py-1.5 bg-white border border-border text-xs font-semibold text-brand-primary hover:bg-surface rounded-lg transition-colors cursor-pointer"
                        >
                          Balasan
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Two Columns: Jatuh Tempo Hari Ini & Baru Siap Kirim */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Box 1: Jatuh Tempo Hari Ini */}
            <div className="bg-white border border-border rounded-2xl p-5 shadow-xs flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 text-indigo-600" />
                  <h3 className="font-bold text-base text-brand-primary">
                    Jatuh Tempo Hari Ini ({filteredDueLeads.length})
                  </h3>
                </div>
                <span className="text-xs text-text-secondary">Jeda 7 hari tanpa balasan</span>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto max-h-[380px]">
                {filteredDueLeads.length === 0 ? (
                  <div className="py-12 text-center text-text-secondary text-sm">
                    Tidak ada follow-up yang jatuh tempo hari ini. Operasional aman.
                  </div>
                ) : (
                  filteredDueLeads.map(({ lead, daysOverdue }) => {
                    const ch = lead.channel_utama || 'whatsapp';
                    const chBadge = CHANNEL_UTAMA_BADGES[ch];

                    return (
                      <div
                        key={lead.id}
                        className="p-3.5 bg-surface border border-border rounded-xl flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Link
                              href={`/admin/leads/${lead.id}`}
                              className="font-semibold text-sm text-brand-primary hover:underline truncate"
                            >
                              {lead.nama_bisnis}
                            </Link>
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800">
                              Tier {lead.tier}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${chBadge.bg} ${chBadge.text} ${chBadge.border}`}
                            >
                              {CHANNEL_UTAMA_LABELS[ch]}
                            </span>
                          </div>
                          <p className="text-xs text-text-secondary mt-0.5">
                            {lead.kota} · {lead.sektor}
                          </p>
                          <p className="text-[11px] font-medium text-rose-600 mt-1">
                            {daysOverdue === 0
                              ? 'Jatuh tempo tepat hari ini'
                              : `Terlambat ${daysOverdue} hari`}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const targetStatus =
                                lead.status === 'terkirim' ? 'followup_1' : 'followup_2';
                              setModalConfig({
                                lead,
                                targetStatus,
                                interactionType: targetStatus,
                                defaultChannel:
                                  lead.channel_utama === 'email' ? 'email' : 'whatsapp',
                                title: `Catat ${targetStatus === 'followup_1' ? 'Follow-up 1' : 'Follow-up 2'}`,
                              });
                            }}
                            className="px-2.5 py-1.5 bg-brand-primary text-white text-xs font-semibold rounded-lg hover:bg-brand-primary/90 transition-colors cursor-pointer"
                          >
                            Follow-up
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setModalConfig({
                                lead,
                                targetStatus: 'replied',
                                interactionType: 'balasan_masuk',
                                defaultChannel:
                                  lead.channel_utama === 'email' ? 'email' : 'whatsapp',
                                title: 'Catat Balasan Masuk',
                              })
                            }
                            className="px-2.5 py-1.5 bg-white border border-border text-xs font-semibold text-brand-primary hover:bg-surface rounded-lg transition-colors cursor-pointer"
                          >
                            Balasan
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Box 2: Baru Siap Kirim */}
            <div className="bg-white border border-border rounded-2xl p-5 shadow-xs flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
                <div className="flex items-center gap-2">
                  <Send className="w-5 h-5 text-teal-600" />
                  <h3 className="font-bold text-base text-brand-primary">
                    Baru Siap Kirim (5 Teratas)
                  </h3>
                </div>
                <Link
                  href={
                    channelFilter === 'email'
                      ? '/admin/antrean?tab=email'
                      : '/admin/antrean'
                  }
                  className="text-xs text-brand-accent-strong hover:underline font-semibold"
                >
                  Lihat Semua
                </Link>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto max-h-[380px]">
                {filteredNewestSiapKirim.length === 0 ? (
                  <div className="py-12 text-center text-text-secondary text-sm">
                    Belum ada prospek berstatus Siap Kirim.
                  </div>
                ) : (
                  filteredNewestSiapKirim.map((lead) => {
                    const waUrl = buildLeadWhatsAppUrl(lead.nomor_telepon);
                    const mailUrl = buildLeadMailtoUrl(lead.email);
                    const ch = lead.channel_utama || 'whatsapp';
                    const chBadge = CHANNEL_UTAMA_BADGES[ch];

                    return (
                      <div
                        key={lead.id}
                        className="p-3.5 bg-surface border border-border rounded-xl flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Link
                              href={`/admin/leads/${lead.id}`}
                              className="font-semibold text-sm text-brand-primary hover:underline truncate"
                            >
                              {lead.nama_bisnis}
                            </Link>
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-100 text-teal-800">
                              Tier {lead.tier}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${chBadge.bg} ${chBadge.text} ${chBadge.border}`}
                            >
                              {CHANNEL_UTAMA_LABELS[ch]}
                            </span>
                            {typeof lead.skor === 'number' && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                Skor {lead.skor}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-text-secondary mt-0.5">
                            {lead.kota} · {lead.sektor}
                          </p>
                          {lead.strategi_pitch && (
                            <p className="text-xs text-text-primary italic mt-1 line-clamp-1">
                              &ldquo;{lead.strategi_pitch}&rdquo;
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          {waUrl && ch !== 'email' && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold rounded-lg hover:bg-emerald-100 transition-colors inline-flex items-center gap-1"
                            >
                              <span>WA</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          {mailUrl && ch !== 'whatsapp' && (
                            <a
                              href={mailUrl}
                              className="px-2.5 py-1.5 bg-sky-50 text-sky-800 border border-sky-200 text-xs font-semibold rounded-lg hover:bg-sky-100 transition-colors inline-flex items-center gap-1"
                            >
                              <Mail className="w-3 h-3" />
                              <span>Email</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setModalConfig({
                                lead: lead as Lead,
                                targetStatus: 'terkirim',
                                interactionType: 'penawaran',
                                defaultChannel: ch === 'email' ? 'email' : 'whatsapp',
                                title: 'Tandai Penawaran Terkirim',
                                defaultNote:
                                  ch === 'email'
                                    ? 'Penawaran dikirim via Email B2B'
                                    : 'Penawaran dikirim via WhatsApp',
                              })
                            }
                            className="px-2.5 py-1.5 bg-brand-primary text-white text-xs font-semibold rounded-lg hover:bg-brand-primary/90 transition-colors cursor-pointer"
                          >
                            Tandai Kirim
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <LeadActionModal
        key={modalConfig ? `${modalConfig.lead.id}-${modalConfig.targetStatus}` : 'closed'}
        config={modalConfig}
        onClose={() => setModalConfig(null)}
        onSuccess={() => {
          router.refresh();
        }}
      />

      {isQuotaModalOpen && (
        <QuotaSettingsModal
          initialSettings={operationalSettings}
          onClose={() => setIsQuotaModalOpen(false)}
          onSaved={() => {
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
