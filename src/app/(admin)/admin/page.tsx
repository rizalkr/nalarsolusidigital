import React from 'react';
import { getDashboardSummary } from '@/lib/admin/leads/repository';
import { DashboardView } from '@/components/admin/DashboardView';

export const dynamic = 'force-dynamic';

interface AdminDashboardPageProps {
  searchParams?: Promise<{ tab?: string }>;
}

export default async function AdminDashboardPage({
  searchParams,
}: AdminDashboardPageProps) {
  const [summary, resolvedParams] = await Promise.all([
    getDashboardSummary(),
    searchParams ? searchParams : Promise.resolve({} as { tab?: string }),
  ]);

  const initialTab = resolvedParams?.tab === 'analitik' ? 'analitik' : 'operasional';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-brand-primary">Dashboard CRM Leads</h1>
        <p className="text-sm text-text-secondary mt-1">
          Pantau batas operasional harian, jatuh tempo follow-up, distribusi prospek, dan analitik channel.
        </p>
      </div>

      <DashboardView summary={summary} initialTab={initialTab} />
    </div>
  );
}

