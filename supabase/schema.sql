-- ==============================================================================
-- Schema Admin Nalar - Modul 1: CRM Leads (WhatsApp & Email B2B)
-- Jalankan skema ini di Supabase SQL Editor pada project Supabase khusus Admin Nalar.
-- ==============================================================================

-- 0. Ekstensi UUID
create extension if not exists "pgcrypto";

-- 1. Enum lead_status
do $$ begin
  create type public.lead_status as enum (
    'riset',
    'terverifikasi',
    'hold',
    'tidak_layak',
    'siap_kirim',
    'terkirim',
    'followup_1',
    'followup_2',
    'pause',
    'replied',
    'closed',
    'do_not_contact',
    'benchmark_only'
  );
exception
  when duplicate_object then null;
end $$;

-- 2. Tabel leads
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  tier smallint not null check (tier between 1 and 4),
  sub_kelompok text,
  sektor text not null,
  kota text not null,
  wilayah text not null default '',
  nama_bisnis text not null,
  nama_bisnis_normalized text generated always as (lower(trim(nama_bisnis))) stored,
  tipe_usaha text,
  verified_gbp boolean,
  jumlah_ulasan integer,
  rating numeric(3, 2),
  jumlah_foto integer,
  nomor_telepon text,
  nomor_telepon_normalized text,
  tipe_kontak text,
  link_wa text,
  website text,
  domain text,
  email text,
  email_normalized text generated always as (nullif(lower(trim(email)), '')) stored,
  channel_utama text not null default 'whatsapp'
    check (channel_utama in ('whatsapp', 'email', 'keduanya')),
  layanan_pintu_masuk text,
  celah_terlihat text,
  bukti_url text,
  skor integer check (skor is null or (skor between 0 and 100)),
  sumber_lead text,
  email_draft_subject text,
  email_draft_body text,
  status_web text,
  url_medsos text,
  strategi_pitch text,
  alamat text,
  link_maps text,
  status public.lead_status not null default 'riset',
  verification_status text not null default 'belum'
    check (verification_status in ('belum', 'terverifikasi', 'parsial', 'hold', 'tidak_layak')),
  verification_source text,
  batch_riset text,
  catatan text,
  email_terakhir_dikirim_pada timestamptz,
  email_terakhir_delivered_pada timestamptz,
  email_pertama_dibuka_pada timestamptz,
  email_terakhir_dibuka_pada timestamptz,
  jumlah_opened integer not null default 0,
  jumlah_klik integer not null default 0,
  status_email_terakhir text,
  followup_email_berikutnya_pada timestamptz,
  balasan_terakhir_pada timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint leads_contact_required check (
    nullif(trim(coalesce(email_normalized, '')), '') is not null
    or nullif(trim(coalesce(nomor_telepon_normalized, '')), '') is not null
  )
);

-- 3. Tabel interactions
create table if not exists public.interactions (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  jenis text not null
    check (jenis in ('penawaran', 'followup_1', 'followup_2', 'balasan_masuk', 'catatan')),
  isi text,
  subjek_email text,
  email_tujuan text,
  email_pengirim text,
  provider text,
  provider_message_id text,
  batch_kirim text,
  terjadi_pada timestamptz not null default now(),
  channel text not null default 'whatsapp'
    check (channel in ('whatsapp', 'email')),
  created_at timestamptz not null default now()
);

-- 4. Tabel email_events
create table if not exists public.email_events (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  interaction_id uuid references public.interactions(id) on delete set null,
  provider text not null default 'brevo',
  provider_message_id text not null,
  event text not null check (
    event in (
      'sent',
      'delivered',
      'opened',
      'clicked',
      'soft_bounce',
      'hard_bounce',
      'blocked',
      'deferred',
      'invalid',
      'spam',
      'unsubscribed',
      'error'
    )
  ),
  email_tujuan text not null,
  tag text,
  link_diklik text,
  alasan text,
  terjadi_pada timestamptz not null,
  raw_payload jsonb,
  created_at timestamptz not null default now(),
  constraint uq_email_events_dedup unique (provider, provider_message_id, event, terjadi_pada)
);

-- 5. Tabel audit_logs
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads(id) on delete cascade,
  aksi text not null,
  detail text,
  created_at timestamptz not null default now()
);

-- 6. Tabel settings
create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- 7. Indexes
create unique index if not exists uq_leads_wa_dedup
  on public.leads (nomor_telepon_normalized, nama_bisnis_normalized)
  where nomor_telepon_normalized is not null and trim(nomor_telepon_normalized) <> '';
create unique index if not exists uq_leads_email_dedup
  on public.leads (email_normalized)
  where email_normalized is not null;
create unique index if not exists uq_leads_domain_name_dedup
  on public.leads (domain, nama_bisnis_normalized)
  where domain is not null and trim(domain) <> '';

create index if not exists idx_leads_status on public.leads(status);
create index if not exists idx_leads_tier on public.leads(tier);
create index if not exists idx_leads_wilayah on public.leads(wilayah);
create index if not exists idx_leads_updated_at on public.leads(updated_at desc);
create index if not exists idx_leads_channel_utama on public.leads(channel_utama);
create index if not exists idx_leads_batch_riset on public.leads(batch_riset);
create index if not exists idx_leads_status_email_terakhir on public.leads(status_email_terakhir);
create index if not exists idx_leads_jumlah_opened on public.leads(jumlah_opened) where jumlah_opened > 0;
create index if not exists idx_leads_balasan_terakhir on public.leads(balasan_terakhir_pada) where balasan_terakhir_pada is not null;
create index if not exists idx_leads_followup_email_due on public.leads(followup_email_berikutnya_pada) where followup_email_berikutnya_pada is not null;

create unique index if not exists uq_interactions_provider_message_id
  on public.interactions(provider_message_id)
  where provider_message_id is not null;
create index if not exists idx_interactions_lead_terjadi on public.interactions(lead_id, terjadi_pada desc);
create index if not exists idx_interactions_jenis_terjadi on public.interactions(jenis, terjadi_pada desc);
create index if not exists idx_interactions_channel_jenis_terjadi on public.interactions(channel, jenis, terjadi_pada desc);

create index if not exists idx_email_events_lead_terjadi on public.email_events(lead_id, terjadi_pada desc);
create index if not exists idx_email_events_mid on public.email_events(provider_message_id);
create index if not exists idx_email_events_event_terjadi on public.email_events(event, terjadi_pada desc);

create index if not exists idx_audit_logs_lead_created on public.audit_logs(lead_id, created_at desc);

-- 8. Triggers
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_leads_updated_at on public.leads;
create trigger trg_leads_updated_at
  before update on public.leads
  for each row
  execute function public.set_updated_at();

create or replace function public.sync_lead_email_summary_from_event()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_last_sent timestamptz;
  v_last_delivered timestamptz;
  v_first_opened timestamptz;
  v_last_opened timestamptz;
  v_opened_count integer;
  v_clicked_count integer;
  v_last_event text;
  v_status public.lead_status;
  v_new_status public.lead_status;
  v_channel_utama text;
  v_balasan_terakhir timestamptz;
  v_existing_sent timestamptz;
  v_next_followup timestamptz;
begin
  select
    max(terjadi_pada) filter (where event = 'sent'),
    max(terjadi_pada) filter (where event = 'delivered'),
    min(terjadi_pada) filter (where event = 'opened'),
    max(terjadi_pada) filter (where event = 'opened'),
    count(*) filter (where event = 'opened')::integer,
    count(*) filter (where event = 'clicked')::integer
  into
    v_last_sent,
    v_last_delivered,
    v_first_opened,
    v_last_opened,
    v_opened_count,
    v_clicked_count
  from public.email_events
  where lead_id = new.lead_id;

  select event
  into v_last_event
  from public.email_events
  where lead_id = new.lead_id
  order by
    terjadi_pada desc,
    case event
      when 'unsubscribed' then 12
      when 'spam' then 11
      when 'hard_bounce' then 10
      when 'invalid' then 9
      when 'blocked' then 8
      when 'soft_bounce' then 7
      when 'deferred' then 6
      when 'error' then 5
      when 'clicked' then 4
      when 'opened' then 3
      when 'delivered' then 2
      when 'sent' then 1
      else 0
    end desc
  limit 1;

  select status, channel_utama, balasan_terakhir_pada, email_terakhir_dikirim_pada
  into v_status, v_channel_utama, v_balasan_terakhir, v_existing_sent
  from public.leads
  where id = new.lead_id;

  v_new_status := v_status;

  if new.event in ('spam', 'unsubscribed') and v_status <> 'do_not_contact' then
    v_new_status := 'do_not_contact';
    insert into public.audit_logs (lead_id, aksi, detail)
    values (
      new.lead_id,
      'brevo: status: ' || v_status::text || ' -> do_not_contact',
      'Auto-updated from Brevo event: ' || new.event || coalesce(' (' || new.alasan || ')', '')
    );
  elsif new.event in ('hard_bounce', 'invalid')
    and v_channel_utama = 'email'
    and v_status not in ('do_not_contact', 'tidak_layak', 'closed')
  then
    v_new_status := 'tidak_layak';
    insert into public.audit_logs (lead_id, aksi, detail)
    values (
      new.lead_id,
      'brevo: status: ' || v_status::text || ' -> tidak_layak',
      'Auto-updated from Brevo event: ' || new.event || coalesce(' (' || new.alasan || ')', '')
    );
  end if;

  if v_last_delivered is not null
    and (v_balasan_terakhir is null or v_balasan_terakhir < v_last_delivered)
    and v_new_status not in ('do_not_contact', 'tidak_layak', 'replied', 'closed', 'pause')
  then
    v_next_followup := v_last_delivered + interval '7 days';
  else
    v_next_followup := null;
  end if;

  update public.leads
  set
    email_terakhir_dikirim_pada = coalesce(
      greatest(coalesce(v_existing_sent, v_last_sent), coalesce(v_last_sent, v_existing_sent)),
      email_terakhir_dikirim_pada
    ),
    email_terakhir_delivered_pada = v_last_delivered,
    email_pertama_dibuka_pada = v_first_opened,
    email_terakhir_dibuka_pada = v_last_opened,
    jumlah_opened = coalesce(v_opened_count, 0),
    jumlah_klik = coalesce(v_clicked_count, 0),
    status_email_terakhir = v_last_event,
    followup_email_berikutnya_pada = v_next_followup,
    status = v_new_status
  where id = new.lead_id;

  return new;
end;
$$;

drop trigger if exists trg_email_events_sync_lead on public.email_events;
create trigger trg_email_events_sync_lead
  after insert on public.email_events
  for each row
  execute function public.sync_lead_email_summary_from_event();

create or replace function public.sync_lead_summary_from_interaction()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.jenis = 'balasan_masuk' then
    update public.leads
    set
      balasan_terakhir_pada = greatest(coalesce(balasan_terakhir_pada, new.terjadi_pada), new.terjadi_pada),
      followup_email_berikutnya_pada = null
    where id = new.lead_id;
  elsif new.channel = 'email' and new.jenis in ('penawaran', 'followup_1', 'followup_2') then
    update public.leads
    set
      email_terakhir_dikirim_pada = greatest(coalesce(email_terakhir_dikirim_pada, new.terjadi_pada), new.terjadi_pada)
    where id = new.lead_id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_interactions_sync_lead on public.interactions;
create trigger trg_interactions_sync_lead
  after insert on public.interactions
  for each row
  execute function public.sync_lead_summary_from_interaction();

-- 9. Row Level Security (RLS) & Hak Akses
alter table public.leads enable row level security;
alter table public.interactions enable row level security;
alter table public.email_events enable row level security;
alter table public.audit_logs enable row level security;
alter table public.settings enable row level security;

grant select, insert, update, delete on public.leads to authenticated;
grant select, insert, update, delete on public.interactions to authenticated;
grant select, insert, update, delete on public.email_events to authenticated;
grant select, insert, update, delete on public.email_events to service_role;
grant select, insert, update, delete on public.audit_logs to authenticated;
grant select, insert, update, delete on public.settings to authenticated;

drop policy if exists "Authenticated users full access on leads" on public.leads;
create policy "Authenticated users full access on leads"
  on public.leads
  for all
  to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

drop policy if exists "Authenticated users full access on interactions" on public.interactions;
create policy "Authenticated users full access on interactions"
  on public.interactions
  for all
  to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

drop policy if exists "Authenticated users full access on email_events" on public.email_events;
create policy "Authenticated users full access on email_events"
  on public.email_events
  for all
  to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

drop policy if exists "Authenticated users full access on audit_logs" on public.audit_logs;
create policy "Authenticated users full access on audit_logs"
  on public.audit_logs
  for all
  to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

drop policy if exists "Authenticated users full access on settings" on public.settings;
create policy "Authenticated users full access on settings"
  on public.settings
  for all
  to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

-- 10. Default email settings
insert into public.settings (key, value)
values
  ('maxDailyEmailSlots', '25'::jsonb),
  ('emailAccounts', '1'::jsonb),
  ('emailSenderAddress', '"info@nalarsolusidigital.my.id"'::jsonb)
on conflict (key) do nothing;
