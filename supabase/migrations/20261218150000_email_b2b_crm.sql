-- ==============================================================================
-- Migration: Email B2B CRM Schema, Brevo Events & Summary Sync Triggers
-- Date: 2026-12-18
-- Notes:
--   - Extends public.leads (nullable phone, email/domain/channel fields, email summary)
--   - Extends public.interactions (migrates 'wa_business' -> 'whatsapp', email/provider fields)
--   - Creates public.email_events with RLS, unique dedup, and auto-sync triggers
-- ==============================================================================

-- 1. Extend public.leads
alter table public.leads
  alter column nomor_telepon drop not null,
  alter column nomor_telepon_normalized drop not null;

alter table public.leads
  drop constraint if exists leads_nomor_telepon_normalized_nama_bisnis_normalized_key;

drop index if exists public.idx_leads_composite_dedup;

alter table public.leads
  add column if not exists website text,
  add column if not exists domain text,
  add column if not exists email text,
  add column if not exists email_normalized text generated always as (nullif(lower(trim(email)), '')) stored,
  add column if not exists channel_utama text not null default 'whatsapp',
  add column if not exists layanan_pintu_masuk text,
  add column if not exists celah_terlihat text,
  add column if not exists bukti_url text,
  add column if not exists skor integer,
  add column if not exists sumber_lead text,
  add column if not exists email_draft_subject text,
  add column if not exists email_draft_body text,
  add column if not exists email_terakhir_dikirim_pada timestamptz,
  add column if not exists email_terakhir_delivered_pada timestamptz,
  add column if not exists email_pertama_dibuka_pada timestamptz,
  add column if not exists email_terakhir_dibuka_pada timestamptz,
  add column if not exists jumlah_opened integer not null default 0,
  add column if not exists jumlah_klik integer not null default 0,
  add column if not exists status_email_terakhir text,
  add column if not exists followup_email_berikutnya_pada timestamptz,
  add column if not exists balasan_terakhir_pada timestamptz;

alter table public.leads drop constraint if exists leads_channel_utama_check;
alter table public.leads
  add constraint leads_channel_utama_check
  check (channel_utama in ('whatsapp', 'email', 'keduanya'));

alter table public.leads drop constraint if exists leads_skor_check;
alter table public.leads
  add constraint leads_skor_check
  check (skor is null or (skor between 0 and 100));

alter table public.leads drop constraint if exists leads_contact_required;
alter table public.leads
  add constraint leads_contact_required
  check (
    nullif(trim(coalesce(email_normalized, '')), '') is not null
    or nullif(trim(coalesce(nomor_telepon_normalized, '')), '') is not null
  );

-- Partial unique indexes for 3-way deduplication
create unique index if not exists uq_leads_wa_dedup
  on public.leads (nomor_telepon_normalized, nama_bisnis_normalized)
  where nomor_telepon_normalized is not null and trim(nomor_telepon_normalized) <> '';

create unique index if not exists uq_leads_email_dedup
  on public.leads (email_normalized)
  where email_normalized is not null;

create unique index if not exists uq_leads_domain_name_dedup
  on public.leads (domain, nama_bisnis_normalized)
  where domain is not null and trim(domain) <> '';

-- Filter & operational query indexes on leads
create index if not exists idx_leads_channel_utama on public.leads (channel_utama);
create index if not exists idx_leads_batch_riset on public.leads (batch_riset);
create index if not exists idx_leads_status_email_terakhir on public.leads (status_email_terakhir);
create index if not exists idx_leads_jumlah_opened on public.leads (jumlah_opened) where jumlah_opened > 0;
create index if not exists idx_leads_balasan_terakhir on public.leads (balasan_terakhir_pada) where balasan_terakhir_pada is not null;
create index if not exists idx_leads_followup_email_due on public.leads (followup_email_berikutnya_pada) where followup_email_berikutnya_pada is not null;

-- 2. Extend public.interactions & normalize channel values
update public.interactions
  set channel = 'whatsapp'
  where channel = 'wa_business';

alter table public.interactions
  alter column channel set default 'whatsapp';

alter table public.interactions drop constraint if exists interactions_channel_check;
alter table public.interactions
  add constraint interactions_channel_check
  check (channel in ('whatsapp', 'email'));

alter table public.interactions
  add column if not exists subjek_email text,
  add column if not exists email_tujuan text,
  add column if not exists email_pengirim text,
  add column if not exists provider text,
  add column if not exists provider_message_id text,
  add column if not exists batch_kirim text;

create unique index if not exists uq_interactions_provider_message_id
  on public.interactions (provider_message_id)
  where provider_message_id is not null;

create index if not exists idx_interactions_channel_jenis_terjadi
  on public.interactions (channel, jenis, terjadi_pada desc);

-- 3. Create public.email_events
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

create index if not exists idx_email_events_lead_terjadi
  on public.email_events (lead_id, terjadi_pada desc);
create index if not exists idx_email_events_mid
  on public.email_events (provider_message_id);
create index if not exists idx_email_events_event_terjadi
  on public.email_events (event, terjadi_pada desc);

alter table public.email_events enable row level security;

grant select, insert, update, delete on public.email_events to authenticated;
grant select, insert, update, delete on public.email_events to service_role;

drop policy if exists "Authenticated users full access on email_events" on public.email_events;
create policy "Authenticated users full access on email_events"
  on public.email_events
  for all
  to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

-- 4. Auto-sync triggers for email summary & fatal Brevo status rules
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

-- 5. Seed default email operational settings (idempotent)
insert into public.settings (key, value)
values
  ('maxDailyEmailSlots', '25'::jsonb),
  ('emailAccounts', '1'::jsonb),
  ('emailSenderAddress', '"info@nalarsolusidigital.my.id"'::jsonb)
on conflict (key) do nothing;
