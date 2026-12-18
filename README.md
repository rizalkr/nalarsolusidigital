# Nalar Solusi Digital — Website & Admin CRM

Internal administration system and marketing website for **Nalar Solusi Digital** (digital solution services based in Klaten, Central Java).

---

## Architecture Overview

- **Framework**: Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS.
- **Website Routes**: Public marketing pages (`src/app/page.tsx`, etc.).
- **Admin System**: Route group `(admin)` mapped to path `/admin/*`.
- **Database & Auth**: Supabase (PostgreSQL + Supabase Auth).
- **Testing**: Vitest for pure business rules and data transformations.
- **Deployment**: Single Vercel deployment (existing project, single domain).

---

## Admin Nalar — Module 1: CRM Leads

Module 1 replaces disparate Google Sheets and markdown queues with a unified, dogfooded CRM system to track prospect statuses, monitor daily outreach operational rules, and enforce follow-up rhythms.

### 1. Manual Setup Checklist for Rizal

Complete the following steps before launching Admin Nalar in development or production:

1. **Create a new Supabase Project**:
   - Go to [Supabase Dashboard](https://supabase.com/dashboard) and create a new project on the free tier specifically for Admin Nalar (the marketing website does not use the database).
   - In **Project Settings -> API**, copy:
     - `Project URL` -> `NEXT_PUBLIC_SUPABASE_URL`
     - `anon public key` -> `NEXT_PUBLIC_SUPABASE_ANON_KEY`
     - `service_role secret key` -> `SUPABASE_SERVICE_ROLE_KEY`
2. **Execute Database Schema & Migrations**:
   - In the Supabase SQL Editor, paste and run the contents of [`supabase/schema.sql`](supabase/schema.sql) for a fresh setup, or apply incremental migrations from `supabase/migrations/` (such as [`supabase/migrations/20261218150000_email_b2b_crm.sql`](supabase/migrations/20261218150000_email_b2b_crm.sql) for Email B2B CRM support). This sets up `leads`, `interactions`, `email_events`, `settings`, `audit_logs`, triggers, and Row Level Security (RLS) policies.
3. **Create the Admin User**:
   - In Supabase Dashboard -> **Authentication -> Users -> Add User -> Create User**.
   - Enter your owner email and a strong password (check *Auto Confirm User*).
4. **Configure Environment Variables**:
   - For local development: add credentials to `.env.local` (or `.env`; never commit real credentials).
   - For production deployment: add the variables to the **existing Vercel project** settings (`Settings -> Environment Variables`):
     - `NEXT_PUBLIC_SUPABASE_URL`
     - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`)
     - `SUPABASE_SERVICE_ROLE_KEY`
     - `TEPA_API_KEY` (generate using `openssl rand -hex 32` for Tepa agent access)
     - `BREVO_WEBHOOK_SECRET` (generate using `openssl rand -hex 32` for Brevo transactional webhook auth)
5. **Configure Brevo Transactional Webhook**:
   - In Brevo Dashboard -> **Integrations -> Webhooks -> Add outbound webhook**.
   - Set **URL** to the canonical `www` endpoint `https://www.nalarsolusidigital.my.id/api/webhooks/brevo` (avoid the apex domain because `308` redirects can strip the `Authorization` header).
   - Set **Authentication method** to **Token** and paste `BREVO_WEBHOOK_SECRET` (Brevo sends `Authorization: Bearer <token>`).
   - Select **Transactional email** events (`Sent`, `Delivered`, `Opened`, `Unique opened`, `Clicked`, `Soft Bounced`, `Hard Bounced`, `Blocked`, `Deferred`, `Invalid`, `Complaint`, `Unsubscribed`, `Error`). Events tagged `nalar-email-test` are automatically skipped by the receiver.
6. **Optional Email B2B Backfill**:
   - Preview with `node scripts/backfill-email-b2b.mjs --dry-run` and execute live backfill with `npm run backfill:email-b2b` after the SQL migration is applied.

---

## Business Rules & Operational Limits

1. **Maximum 2x Follow-up**:
   - Prospek can receive up to two follow-ups (`followup_1` then `followup_2`).
   - After `followup_2` without a reply, the prospect can only be moved to `pause` or `replied`. Direct scheduling of further follow-up is blocked.
2. **Tier 4 = Benchmark-Only**:
   - Tier 4 prospects cannot be moved to outreach queues (`siap_kirim`, `terkirim`, `followup_*`).
   - Status transitions are restricted to `benchmark_only`, `tidak_layak`, or `do_not_contact`.
3. **Do Not Contact = Total Block**:
   - Prospects marked `do_not_contact` have all operational action buttons permanently disabled.
4. **Unverified Contacts Cannot Move to Siap Kirim**:
   - Moving to `siap_kirim` requires `verification_status = 'terverifikasi'` or `'parsial'` (with an alert warning). Unverified or hold statuses are blocked.
5. **Daily Outreach Window & Configurable Limits**:
   - WhatsApp outreach limit defaults to `5` sends/day across `2` WA accounts (`09:00 - 15:00 WIB`, Monday to Friday); Email B2B outreach limit defaults to `25` sends/day across `1` sender account (`info@nalarsolusidigital.my.id`).
   - Both limits and sender settings are dynamically configurable via `/api/internal/settings` (or the Admin UI) and stored in `public.settings`.
   - The dashboard displays separate WA and Email operational cards, and `/admin/antrean` separates outreach into two isolated tabs: **Antrean WhatsApp** (`whatsapp`/`keduanya` with phone) and **Antrean Email** (`email`/`keduanya` with email).
6. **Manual Dispatch & Brevo Tracking Triggers**:
   - WhatsApp uses manual `wa.me` dispatch; Email B2B supports draft inspection, `mailto:` / Brevo dispatch logging, and realtime Brevo tracking (`email_events`).
   - Database triggers on `email_events` automatically sync summary metrics onto `leads` and enforce status guardrails: `spam`/`unsubscribed` transitions the lead to `do_not_contact`, while `hard_bounce`/`invalid` transitions to `tidak_layak` only when `channel_utama = 'email'` (preserving WhatsApp outreach for `keduanya` leads).
7. **Follow-up Due in 7 Days**:
   - Follow-up is flagged as due 7 calendar days after the latest outreach interaction without a subsequent reply (`FOLLOW_UP_DAYS = 7`). On `delivered` Brevo events without prior replies, `followup_email_berikutnya_pada` is automatically scheduled `+7 days`.

---

## CSV Import Formats & Mapping

The importer at `/admin/leads/import` supports WhatsApp/Research lead CSVs, Email B2B target CSVs, and a dedicated **Import Brevo Events** backup tab:

### Format 1: Master Sheet (20 Columns)
- **Columns**: `Tier`, `Sub-Kelompok`, `Sektor & Kota`, `Nama Bisnis`, `Tipe Usaha`, `Verified GBP`, `Jumlah Ulasan`, `Rating`, `Jumlah Foto`, `Nomor Telepon`, `Tipe Kontak`, `Link WA`, `Status Web`, `URL / Medsos Saat Ini`, `Strategi & Sudut Pandang Pitching`, `Status WA`, `Tanggal/Waktu Penawaran`, `Detail Penawaran & Catatan`, `Alamat Lengkap`, `Link Google Maps`.
- **Heuristics**:
  - Combined `Sektor & Kota` is split automatically (e.g. `"Kontraktor Bangunan - Surakarta"`).
  - Status defaults to `riset`, or `terkirim` / `siap_kirim` if specified in `Status WA`. If an outreach date exists in `Tanggal/Waktu Penawaran`, an initial `penawaran` interaction is automatically created.

### Format 2: Weekend Research Sheet ("Masterleads Baru")
- **Columns**: Same core columns plus mandatory **`Wilayah`** (e.g., `"Solo Raya"`, `"Bandung Jabar"`) and optional **`Batch Riset`** (or entered manually in the import form).
- **Status Mapping**:
  - `"TERVERIFIKASI"` -> `verification_status = 'terverifikasi'`, initial status `siap_kirim`.
  - `"BELUM PASTI"` / hold -> `verification_status = 'hold'`, status `hold`.
  - `"TIDAK LAYAK WA"` -> `verification_status = 'tidak_layak'`, status `tidak_layak`.
  - Verification details (e.g. "situs resmi", "cek live") are mapped to `verification_source`.

### Format 3: Email B2B Target Sheet & Brevo Events CSV
- **Email B2B Leads**: Supports email-only leads (`nomor_telepon` optional when `email` is present) with `website`, `domain`, `channel_utama` (`email` / `keduanya`), `skor` (auto-mapped to Tier `1..3`), `layanan_pintu_masuk`, `email_draft_subject`, and `email_draft_body`. Deduplicates by both composite phone+business-name and `email_normalized`.
- **Import Brevo Events Tab**: Backup upload for Brevo Transactional Logs CSV (or JSON via `POST /api/internal/email-events/import`) with idempotent upsert on `(provider, provider_message_id, event, terjadi_pada)` and automatic exclusion of `nalar-email-test`.

---

## Internal API for Operator AI Agent (Tepa)

All internal programmatic requests must include:
`Authorization: Bearer <TEPA_API_KEY>`
Always use the canonical `https://www.nalarsolusidigital.my.id` host so `308` apex-to-`www` redirects do not strip `Authorization` headers.

Every mutation writes an audit log entry prefixed with `api: `.

For full payload contracts, query parameters, error responses, and TypeScript type definitions, see the dedicated reference:
**[Full Internal API Documentation](docs/internal-api.md)**

### Endpoints Overview

#### 1. Get Due Follow-ups
`GET /api/internal/followups-due?date=YYYY-MM-DD&channel=whatsapp|email`
```bash
curl -X GET "https://www.nalarsolusidigital.my.id/api/internal/followups-due?date=2026-11-04" \
  -H "Authorization: Bearer <TEPA_API_KEY>"
```

#### 2. Get Queue Summary
`GET /api/internal/queue?channel=whatsapp|email`
```bash
curl -X GET "https://www.nalarsolusidigital.my.id/api/internal/queue?channel=email" \
  -H "Authorization: Bearer <TEPA_API_KEY>"
```

#### 3. Search and List Leads
`GET /api/internal/leads?status=siap_kirim&channel_utama=email&tier=1&q=surakarta&page=1&limit=25`
```bash
curl -X GET "https://www.nalarsolusidigital.my.id/api/internal/leads?status=siap_kirim" \
  -H "Authorization: Bearer <TEPA_API_KEY>"
```

#### 4. Get Lead Detail
`GET /api/internal/leads/<id>`
```bash
curl -X GET "https://www.nalarsolusidigital.my.id/api/internal/leads/<id>" \
  -H "Authorization: Bearer <TEPA_API_KEY>"
```

#### 5. Record Interaction & Transition Status
`POST /api/internal/leads/<id>/interactions`
```bash
curl -X POST "https://www.nalarsolusidigital.my.id/api/internal/leads/<id>/interactions" \
  -H "Authorization: Bearer <TEPA_API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{
    "jenis": "followup_1",
    "channel": "whatsapp",
    "isi": "Follow-up via WhatsApp Business",
    "terjadi_pada": "2026-11-04T10:00:00+07:00"
  }'
```

#### 6. Patch Lead Fields & Status
`PATCH /api/internal/leads/<id>`
```bash
curl -X PATCH "https://www.nalarsolusidigital.my.id/api/internal/leads/<id>" \
  -H "Authorization: Bearer <TEPA_API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "pause",
    "catatan": "Di-pause setelah follow-up ke-2 tanpa balasan"
  }'
```

#### 7. Batch Import Leads
`POST /api/internal/import`
```bash
curl -X POST "https://www.nalarsolusidigital.my.id/api/internal/import" \
  -H "Authorization: Bearer <TEPA_API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{
    "batch_riset": "2026-11-01-wave2",
    "leads": [
      {
        "Tier": "1",
        "Nama Bisnis": "PT Cipta Karya",
        "Sektor": "Kontraktor Bangunan",
        "Kota": "Surakarta",
        "Wilayah": "Solo Raya",
        "Nomor Telepon": "081234567890",
        "Status Riset": "TERVERIFIKASI"
      }
    ]
  }'
```

#### 8. Get & Update Operational Settings
`GET /api/internal/settings` / `PATCH /api/internal/settings`
```bash
curl -X GET "https://www.nalarsolusidigital.my.id/api/internal/settings" \
  -H "Authorization: Bearer <TEPA_API_KEY>"
```

#### 9. Backup Import Brevo Email Events
`POST /api/internal/email-events/import`
```bash
curl -X POST "https://www.nalarsolusidigital.my.id/api/internal/email-events/import" \
  -H "Authorization: Bearer <TEPA_API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{"events":[{"event":"delivered","email":"sales@example.com","message-id":"<msg-1>","ts_event":1766041200}]}'
```

#### 10. Brevo Transactional Webhook
`POST /api/webhooks/brevo` (authenticated via `Authorization: Bearer <BREVO_WEBHOOK_SECRET>`)
```bash
curl -X POST "https://www.nalarsolusidigital.my.id/api/webhooks/brevo" \
  -H "Authorization: Bearer <BREVO_WEBHOOK_SECRET>" \
  -H "Content-Type: application/json" \
  -d '{"event":"delivered","email":"klontongrizal@gmail.com","message-id":"<smoke-test>","tag":"nalar-email-test","ts_event":1766041200}'
```

---

## Roadmap

- **Module 1 (Done)**: CRM Leads (Multi-channel WhatsApp + Email B2B), Queue Management, Follow-up Tracker, CSV/Brevo Importer, Brevo Transactional Webhook, Tepa Internal API.
- **Module 2 (Upcoming)**: Invoice & Payment Reminder (`app/(admin)/admin/(billing)/...`), milestone tracking, and WhatsApp reminder draft generation.
- **Module 3**: Performance analytics, client onboarding portal, and automated weekly digests.

