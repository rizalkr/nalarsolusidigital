'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  ChannelUtama,
  DashboardChannelFilter,
  DashboardEmailEventSnapshot,
  DashboardInteractionSnapshot,
  DashboardLeadSnapshot,
  DashboardTrendDays,
  RecentEmailEventItem,
} from '@/lib/admin/leads/types';
import {
  EMAIL_EVENT_BADGES,
  EMAIL_EVENT_LABELS,
  OPERATIONAL_HOURS,
} from '@/lib/admin/leads/constants';
import {
  buildDailyTrendSeries,
  computeChannelComparison,
  computeDimensionBreakdown,
  formatPercent,
} from '@/lib/admin/leads/dashboard-metrics';
import { BarChart3, Layers, Mail, Activity, ExternalLink } from 'lucide-react';

interface DashboardAnalyticsTabProps {
  allLeads: DashboardLeadSnapshot[];
  filteredLeads: DashboardLeadSnapshot[];
  recentInteractions30d: DashboardInteractionSnapshot[];
  recentEmailEvents30d: DashboardEmailEventSnapshot[];
  latestEmailEvents: RecentEmailEventItem[];
  channelFilter: DashboardChannelFilter;
  referenceDateIso: string;
  trendDays: DashboardTrendDays;
  onTrendDaysChange: (days: DashboardTrendDays) => void;
}

type BreakdownDimension = 'batch_riset' | 'wilayah' | 'sektor';

function formatWibDateTime(iso: string): string {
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

export function DashboardAnalyticsTab({
  allLeads,
  filteredLeads,
  recentInteractions30d,
  recentEmailEvents30d,
  latestEmailEvents,
  channelFilter,
  referenceDateIso,
  trendDays,
  onTrendDaysChange,
}: DashboardAnalyticsTabProps) {
  const [dimension, setDimension] = useState<BreakdownDimension>('batch_riset');

  const leadChannelMap = useMemo(() => {
    const map = new Map<string, ChannelUtama>();
    for (const lead of allLeads) {
      map.set(lead.id, (lead.channel_utama || 'whatsapp') as ChannelUtama);
    }
    return map;
  }, [allLeads]);

  const trendData = useMemo(
    () =>
      buildDailyTrendSeries({
        interactions: recentInteractions30d,
        emailEvents: recentEmailEvents30d,
        leadChannelMap,
        referenceDate: referenceDateIso,
        days: trendDays,
        channelFilter,
      }),
    [
      recentInteractions30d,
      recentEmailEvents30d,
      leadChannelMap,
      referenceDateIso,
      trendDays,
      channelFilter,
    ]
  );

  const periodTotals = useMemo(
    () =>
      trendData.reduce(
        (acc, day) => {
          acc.waPenawaran += day.waPenawaran;
          acc.emailPenawaran += day.emailPenawaran;
          acc.followup += day.followup;
          acc.balasan += day.balasan;
          acc.emailDelivered += day.emailDelivered;
          acc.emailOpened += day.emailOpened;
          acc.emailBounce += day.emailBounce;
          return acc;
        },
        {
          waPenawaran: 0,
          emailPenawaran: 0,
          followup: 0,
          balasan: 0,
          emailDelivered: 0,
          emailOpened: 0,
          emailBounce: 0,
        }
      ),
    [trendData]
  );

  const channelComparison = useMemo(
    () => computeChannelComparison(allLeads),
    [allLeads]
  );

  const dimensionRows = useMemo(
    () => computeDimensionBreakdown(filteredLeads, dimension),
    [filteredLeads, dimension]
  );

  const filteredLatestEvents = useMemo(() => {
    if (channelFilter === 'all') return latestEmailEvents;
    return latestEmailEvents.filter(
      (ev) => (leadChannelMap.get(ev.lead_id) || 'whatsapp') === channelFilter
    );
  }, [latestEmailEvents, channelFilter, leadChannelMap]);

  const buildLeadsQuery = (extra: Record<string, string | undefined>) => {
    const query: Record<string, string> = {};
    if (channelFilter !== 'all') {
      query.channel_utama = channelFilter;
    }
    for (const [k, v] of Object.entries(extra)) {
      if (v) query[k] = v;
    }
    return { pathname: '/admin/leads', query };
  };

  const hasOutreachActivity =
    periodTotals.waPenawaran +
      periodTotals.emailPenawaran +
      periodTotals.followup +
      periodTotals.balasan >
    0;

  const hasEmailEventActivity =
    periodTotals.emailDelivered +
      periodTotals.emailOpened +
      periodTotals.emailBounce >
    0;

  return (
    <div className="space-y-6">
      {/* Range switcher & period totals */}
      <div className="bg-white border border-border rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-brand-accent-strong" />
            <div>
              <h2 className="text-base font-bold text-brand-primary">
                Tren Aktivitas &amp; Engagement ({trendDays} Hari Terakhir)
              </h2>
              <p className="text-xs text-text-secondary">
                Dikelompokkan per hari kalender WIB (Asia/Jakarta).
              </p>
            </div>
          </div>

          <div
            role="group"
            aria-label="Rentang waktu tren"
            className="inline-flex items-center bg-surface border border-border rounded-lg p-1 self-start"
          >
            {([7, 14, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => onTrendDaysChange(days)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  trendDays === days
                    ? 'bg-brand-primary text-white shadow-xs'
                    : 'text-text-secondary hover:text-brand-primary'
                }`}
              >
                {days} Hari
              </button>
            ))}
          </div>
        </div>

        {/* Summary pills for selected window */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
          <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-200">
            <span className="text-emerald-800 block">Penawaran WA</span>
            <strong className="text-base text-emerald-900">{periodTotals.waPenawaran}</strong>
          </div>
          <div className="p-2.5 rounded-lg bg-sky-50/60 border border-sky-200">
            <span className="text-sky-800 block">Penawaran Email</span>
            <strong className="text-base text-sky-900">{periodTotals.emailPenawaran}</strong>
          </div>
          <div className="p-2.5 rounded-lg bg-indigo-50/60 border border-indigo-200">
            <span className="text-indigo-800 block">Follow-up</span>
            <strong className="text-base text-indigo-900">{periodTotals.followup}</strong>
          </div>
          <div className="p-2.5 rounded-lg bg-blue-50/60 border border-blue-200">
            <span className="text-blue-800 block">Balasan Masuk</span>
            <strong className="text-base text-blue-900">{periodTotals.balasan}</strong>
          </div>
          <div className="p-2.5 rounded-lg bg-teal-50/60 border border-teal-200">
            <span className="text-teal-800 block">Delivered</span>
            <strong className="text-base text-teal-900">{periodTotals.emailDelivered}</strong>
          </div>
          <div className="p-2.5 rounded-lg bg-amber-50/60 border border-amber-200">
            <span className="text-amber-800 block">Opened</span>
            <strong className="text-base text-amber-900">{periodTotals.emailOpened}</strong>
          </div>
          <div className="p-2.5 rounded-lg bg-rose-50/60 border border-rose-200">
            <span className="text-rose-800 block">Bounce</span>
            <strong className="text-base text-rose-900">{periodTotals.emailBounce}</strong>
          </div>
        </div>
      </div>

      {/* 2-Column Recharts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Daily Outreach */}
        <div className="bg-white border border-border rounded-2xl p-5 shadow-xs">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-brand-primary">
              Tren Outreach Harian
            </h3>
            <p className="text-xs text-text-secondary">
              Penawaran WA, Penawaran Email, Follow-up, dan Balasan Masuk
            </p>
          </div>

          {!hasOutreachActivity ? (
            <div className="h-[260px] flex items-center justify-center text-xs text-text-secondary border border-dashed border-border rounded-xl">
              Belum ada aktivitas outreach pada rentang {trendDays} hari ini.
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#596575' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#596575' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '0.75rem',
                      borderColor: '#DCE3EB',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    dataKey="waPenawaran"
                    name="Penawaran WA"
                    stackId="outreach"
                    fill="#10B981"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="emailPenawaran"
                    name="Penawaran Email"
                    stackId="outreach"
                    fill="#0284C7"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="followup"
                    name="Follow-up"
                    stackId="outreach"
                    fill="#6366F1"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="balasan"
                    name="Balasan"
                    fill="#1AA99E"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Chart 2: Email Engagement */}
        <div className="bg-white border border-border rounded-2xl p-5 shadow-xs">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-brand-primary">
              Tren Engagement Email (Brevo)
            </h3>
            <p className="text-xs text-text-secondary">
              Delivered, Opened, Clicked, dan Bounce per hari
            </p>
          </div>

          {!hasEmailEventActivity ? (
            <div className="h-[260px] flex items-center justify-center text-xs text-text-secondary border border-dashed border-border rounded-xl">
              Belum ada event email pada rentang {trendDays} hari ini.
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#596575' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#596575' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '0.75rem',
                      borderColor: '#DCE3EB',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    dataKey="emailDelivered"
                    name="Delivered"
                    fill="#0EA5E9"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="emailOpened"
                    name="Opened"
                    fill="#10B981"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="emailClicked"
                    name="Clicked"
                    fill="#6366F1"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="emailBounce"
                    name="Bounce"
                    fill="#F43F5E"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Channel Performance Comparison */}
      <div className="bg-white border border-border rounded-2xl p-5 shadow-xs">
        <div className="flex items-center gap-2 mb-4">
          <Layers className="w-4 h-4 text-brand-accent-strong" />
          <div>
            <h3 className="text-base font-bold text-brand-primary">
              Perbandingan Performa Channel
            </h3>
            <p className="text-xs text-text-secondary">
              Basis Reply Rate &amp; Close Rate dihitung dari prospek yang sudah dihubungi (Contacted).
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-surface/80 border-b border-border text-xs font-semibold text-text-secondary">
              <tr>
                <th className="py-2.5 px-3">Channel</th>
                <th className="py-2.5 px-3 text-right">Total</th>
                <th className="py-2.5 px-3 text-right">Siap Kirim</th>
                <th className="py-2.5 px-3 text-right">Contacted</th>
                <th className="py-2.5 px-3 text-right">Replied + Closed</th>
                <th className="py-2.5 px-3 text-right">Closed</th>
                <th className="py-2.5 px-3 text-right">Reply Rate</th>
                <th className="py-2.5 px-3 text-right">Close Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {channelComparison.map((row) => {
                const isSelected = channelFilter === row.channel;
                return (
                  <tr
                    key={row.channel}
                    className={`transition-colors hover:bg-surface/60 ${
                      isSelected ? 'bg-accent-surface/50 font-semibold' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3">
                      <Link
                        href={{
                          pathname: '/admin/leads',
                          query: { channel_utama: row.channel },
                        }}
                        className="font-semibold text-brand-primary hover:underline inline-flex items-center gap-1"
                      >
                        <span>{row.label}</span>
                        <ExternalLink className="w-3 h-3 text-text-secondary" />
                      </Link>
                    </td>
                    <td className="py-2.5 px-3 text-right">{row.totalLeads}</td>
                    <td className="py-2.5 px-3 text-right">{row.siapKirim}</td>
                    <td className="py-2.5 px-3 text-right">{row.contacted}</td>
                    <td className="py-2.5 px-3 text-right">{row.repliedAndClosed}</td>
                    <td className="py-2.5 px-3 text-right">{row.closed}</td>
                    <td className="py-2.5 px-3 text-right font-semibold text-blue-700">
                      {formatPercent(row.replyRate)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-emerald-700">
                      {formatPercent(row.closeRate)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Grid: Dimension Breakdown + Recent Brevo Email Events */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Breakdown Panel */}
        <div className="bg-white border border-border rounded-2xl p-5 shadow-xs flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border mb-4">
            <div>
              <h3 className="text-base font-bold text-brand-primary">
                Breakdown Prospek
              </h3>
              <p className="text-xs text-text-secondary">
                Klik baris untuk menyaring daftar prospek terkait.
              </p>
            </div>

            <div
              role="group"
              aria-label="Dimensi breakdown"
              className="inline-flex items-center bg-surface border border-border rounded-lg p-1 self-start"
            >
              {(
                [
                  { key: 'batch_riset', label: 'Batch Riset' },
                  { key: 'wilayah', label: 'Wilayah' },
                  { key: 'sektor', label: 'Sektor' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setDimension(item.key)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    dimension === item.key
                      ? 'bg-brand-primary text-white shadow-xs'
                      : 'text-text-secondary hover:text-brand-primary'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
            {dimensionRows.length === 0 ? (
              <p className="text-xs text-text-secondary py-8 text-center">
                Tidak ada data untuk filter channel saat ini.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-surface/80 border-b border-border font-semibold text-text-secondary sticky top-0">
                  <tr>
                    <th className="py-2 px-2.5">Nama Grup</th>
                    <th className="py-2 px-2 text-right">Total</th>
                    <th className="py-2 px-2 text-right">Siap</th>
                    <th className="py-2 px-2 text-right">Contacted</th>
                    <th className="py-2 px-2 text-right">Reply</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {dimensionRows.map((row) => {
                    const rowHref = row.key
                      ? buildLeadsQuery({ [dimension]: row.key })
                      : null;

                    return (
                      <tr key={row.key || '__empty__'} className="hover:bg-surface/60">
                        <td className="py-2 px-2.5 font-medium text-brand-primary">
                          {rowHref ? (
                            <Link href={rowHref} className="hover:underline">
                              {row.label}
                            </Link>
                          ) : (
                            <span className="text-text-secondary">{row.label}</span>
                          )}
                        </td>
                        <td className="py-2 px-2 text-right font-semibold">{row.totalLeads}</td>
                        <td className="py-2 px-2 text-right">{row.siapKirim}</td>
                        <td className="py-2 px-2 text-right">{row.contacted}</td>
                        <td className="py-2 px-2 text-right font-semibold text-blue-700">
                          {formatPercent(row.replyRate)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Feed Event Email Terbaru */}
        <div className="bg-white border border-border rounded-2xl p-5 shadow-xs flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-sky-700" />
              <h3 className="text-base font-bold text-brand-primary">
                Feed Event Email Terbaru
              </h3>
            </div>
            <span className="text-xs text-text-secondary">10 terbaru dari Brevo</span>
          </div>

          <div className="space-y-2.5 overflow-y-auto max-h-[360px]">
            {filteredLatestEvents.length === 0 ? (
              <div className="py-10 text-center text-xs text-text-secondary">
                <Mail className="w-6 h-6 mx-auto mb-2 text-text-secondary/60" />
                Belum ada log event email yang tercatat.
              </div>
            ) : (
              filteredLatestEvents.map((ev) => {
                const badge = EMAIL_EVENT_BADGES[ev.event] || {
                  bg: 'bg-slate-50',
                  text: 'text-slate-700',
                  border: 'border-slate-200',
                };
                const label = EMAIL_EVENT_LABELS[ev.event] || ev.event;

                return (
                  <div
                    key={ev.id}
                    className="p-3 bg-surface border border-border rounded-xl flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badge.bg} ${badge.text} ${badge.border}`}
                        >
                          {label}
                        </span>
                        <Link
                          href={`/admin/leads/${ev.lead_id}`}
                          className="font-semibold text-brand-primary hover:underline truncate"
                        >
                          {ev.lead_name}
                        </Link>
                      </div>
                      <p className="text-[11px] text-text-secondary mt-1 truncate">
                        {ev.email_tujuan}
                      </p>
                      {ev.link_diklik && (
                        <p className="text-[11px] text-indigo-700 mt-0.5 truncate">
                          Link: {ev.link_diklik}
                        </p>
                      )}
                      {ev.alasan && (
                        <p className="text-[11px] text-rose-700 mt-0.5 line-clamp-1">
                          Alasan: {ev.alasan}
                        </p>
                      )}
                    </div>

                    <span className="text-[11px] text-text-secondary whitespace-nowrap flex-shrink-0">
                      {formatWibDateTime(ev.terjadi_pada)} WIB
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
