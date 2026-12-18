import React from 'react';
import { getQueueData } from '@/lib/admin/leads/repository';
import { AntreanView } from '@/components/admin/AntreanView';

export const dynamic = 'force-dynamic';

interface AntreanPageProps {
  searchParams: Promise<{ tab?: string }>;
}

export default async function AntreanPage({ searchParams }: AntreanPageProps) {
  const params = await searchParams;
  const initialTab = params.tab === 'email' ? 'email' : 'whatsapp';

  const [waQueue, emailQueue] = await Promise.all([
    getQueueData(new Date(), false, 'whatsapp'),
    getQueueData(new Date(), false, 'email'),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-brand-primary">Antrean Operasional Outreach</h1>
        <p className="text-sm text-text-secondary mt-1">
          Antrean WhatsApp terisolasi dari prospek khusus Email. Gunakan tab di bawah untuk berpindah channel.
        </p>
      </div>

      <AntreanView
        initialTab={initialTab}
        waQueue={waQueue}
        emailQueue={emailQueue}
      />
    </div>
  );
}
