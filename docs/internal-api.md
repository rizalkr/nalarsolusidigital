# Admin Nalar — Internal API & Webhook Documentation

This document provides complete reference specifications and usage examples for the internal REST API under `/api/internal/*` (for **Tepa** and internal automation) as well as the Brevo Transactional Webhook endpoint (`/api/webhooks/brevo`).

---

## 1. Authentication & Security

- **Canonical Production Base URL**: Always use `https://www.nalarsolusidigital.my.id`. Requests sent to the apex domain (`https://nalarsolusidigital.my.id`) receive an HTTP `308` redirect to `www`, which can cause `curl` and webhook providers such as Brevo to strip the `Authorization` header.
- **Internal API Auth (`/api/internal/*`)**: Include `TEPA_API_KEY` as a Bearer token:

```http
Authorization: Bearer <TEPA_API_KEY>
```

- **Brevo Webhook Auth (`/api/webhooks/brevo`)**: Include `BREVO_WEBHOOK_SECRET` as a Bearer token (`?token=` query parameters are rejected):

```http
Authorization: Bearer <BREVO_WEBHOOK_SECRET>
```

- **Environment Variables**: `TEPA_API_KEY` and `BREVO_WEBHOOK_SECRET` are stored in `.env.local`/`.env` for development and Vercel Environment Variables for production. Never commit secrets to version control.
- **Validation**: Both secrets are validated with timing-safe comparison via `validateInternalApiKey` and `validateBrevoWebhookAuth` in `src/lib/admin/api-auth.ts`.
- **Audit Logging**: Every internal API mutation automatically writes an audit record in `audit_logs` prefixed with `api: ` (e.g., `api: status: terkirim → followup_1`).
- **Domain Rule Integrity**: Internal API endpoints share the exact same domain rules and validation helpers as the Admin UI (`canTransition` in `src/lib/admin/leads/rules.ts` and `transitionLeadWithAudit` in `src/lib/admin/leads/repository.ts`).

### Error Responses

If the request is unauthenticated or the Bearer token is invalid, the API returns HTTP `401 Unauthorized`:

```json
{
  "ok": false,
  "error": "Invalid API key."
}
```

If a business rule is violated (such as attempting a 3rd follow-up or moving a Tier 4 lead to outreach queues), the API returns HTTP `400 Bad Request`:

```json
{
  "ok": false,
  "error": "Follow-up maksimal 2x — prospek di-pause sesuai aturan."
}
```

---

## 2. API Endpoints

### 2.1. Get Due Follow-ups

Returns the list of active outreach leads whose follow-up is due according to the 7-day rule (`FOLLOW_UP_DAYS = 7`) without subsequent replies.

- **Method**: `GET`
- **Route**: `/api/internal/followups-due`
- **Handler**: `src/app/api/internal/followups-due/route.ts`
- **Query Parameters**:
  - `date` *(optional, string, format: `YYYY-MM-DD`)*: Reference evaluation date in WIB (`Asia/Jakarta`). Defaults to the current date and time.
  - `channel` *(optional, string: `'whatsapp'` | `'email'`)*: Filter due follow-ups to leads matching that channel (`'keduanya'` is included in both).

#### Example Request
```bash
curl -X GET "https://www.nalarsolusidigital.my.id/api/internal/followups-due?date=2026-11-10&channel=email" \
  -H "Authorization: Bearer <TEPA_API_KEY>"
```

#### Example Response (HTTP 200)
```json
{
  "ok": true,
  "data": {
    "date": "2026-11-10T05:00:00.000Z",
    "total_due": 1,
    "due_leads": [
      {
        "id": "e4b2d354-94e8-4665-8b54-7935cf1f9c81",
        "nama_bisnis": "PT Cipta Karya Perkasa",
        "tier": 1,
        "channel_utama": "email",
        "sektor": "Kontraktor Bangunan",
        "kota": "Surakarta",
        "wilayah": "Solo Raya",
        "nomor_telepon": null,
        "email": "sales@ciptakarya.co.id",
        "status": "terkirim",
        "days_overdue": 3,
        "last_interaction_date": "2026-10-31T03:00:00.000Z"
      }
    ]
  }
}
```

---

### 2.2. Get Queue Summary

Retrieves the prioritized operational outreach queues for a given channel (`whatsapp` default, or `email`): leads ready to send (`siap_kirim` sorted by tier and oldest updated timestamp), follow-ups due, and leads on hold awaiting manual verification. Also reports daily slot usage (`operational_status` for WA and `email_operational_status` when `channel=email`).

- **Method**: `GET`
- **Route**: `/api/internal/queue`
- **Handler**: `src/app/api/internal/queue/route.ts`
- **Query Parameters**:
  - `channel` *(optional, string: `'whatsapp'` | `'email'`, default: `'whatsapp'`)*: Selects which isolated queue to return.

#### Example Request
```bash
curl -X GET "https://www.nalarsolusidigital.my.id/api/internal/queue?channel=email" \
  -H "Authorization: Bearer <TEPA_API_KEY>"
```

#### Example Response (HTTP 200)
```json
{
  "ok": true,
  "data": {
    "channel": "email",
    "operational_status": {
      "isOperationalDay": true,
      "isOperationalHour": true,
      "isInOperationalWindow": true,
      "slotsUsedToday": 2,
      "maxDailySlots": 5,
      "slotsRemaining": 3,
      "currentTimeWIB": "10:30 WIB (Wed)",
      "waAccounts": 2
    },
    "email_operational_status": {
      "slotsUsedToday": 18,
      "maxDailySlots": 25,
      "slotsRemaining": 7,
      "emailAccounts": 1,
      "emailSenderAddress": "info@nalarsolusidigital.my.id",
      "totalEmailLeads": 25,
      "deliveredCount": 18,
      "openedLeadsCount": 7,
      "bounceCount": 0,
      "repliedCount": 0
    },
    "siap_kirim_count": 1,
    "followup_due_count": 0,
    "hold_count": 0,
    "siap_kirim": [
      {
        "id": "469bf3d6-8385-45ac-b680-ea0868920895",
        "tier": 1,
        "channel_utama": "email",
        "nama_bisnis": "PT Sena Wijaya Teknik",
        "sektor": "Kontraktor HVAC, Chiller, Cold Storage & Maintenance Industri",
        "kota": "Cikarang, Kabupaten Bekasi, Jawa Barat",
        "wilayah": "Cikarang",
        "nomor_telepon": null,
        "link_wa": null,
        "email": "sales@senawijayateknik.co.id",
        "website": "https://senawijayateknik.co.id",
        "skor": 91,
        "layanan_pintu_masuk": "penyeragaman kontak",
        "email_draft_subject": "Catatan kecil alamat Blok JB 20 & JB 21 di halaman Kontak PT Sena Wijaya Teknik",
        "email_draft_body": "Halo Tim PT Sena Wijaya Teknik, ...",
        "strategi_pitch": "Publikasi artikel kontrak service HVAC pabrik Cikarang-Bekasi.",
        "updated_at": "2026-12-18T08:31:22.1319+00:00"
      }
    ],
    "hold": []
  }
}
```

---

### 2.3. Search and List Leads

Searches, filters, sorts, and paginates the leads database across WhatsApp, Email, and dual-channel leads.

- **Method**: `GET`
- **Route**: `/api/internal/leads`
- **Handler**: `src/app/api/internal/leads/route.ts`
- **Query Parameters**:
  - `q` *(optional, string)*: Substring search across `nama_bisnis`, `kota`, `sektor`, `nomor_telepon`, `email`, and `domain`.
  - `tier` *(optional, number: `1` | `2` | `3` | `4`)*: Filter by prospect tier.
  - `status` *(optional, `LeadStatus`)*: Filter by lead status.
  - `wilayah` *(optional, string)*: Filter by region (e.g. `"Solo Raya"`).
  - `verification_status` *(optional, `VerificationStatus`)*: `belum` | `terverifikasi` | `parsial` | `hold` | `tidak_layak`.
  - `channel_utama` *(optional, `ChannelUtama`)*: `whatsapp` | `email` | `keduanya`.
  - `batch_riset` *(optional, string)*: Filter by exact `batch_riset` identifier.
  - `status_email_terakhir` *(optional, `EmailEventType`)*: Filter by latest Brevo event state (e.g. `delivered`, `opened`, `hard_bounce`).
  - `opened` *(optional, `'yes'` | `'no'`)*: Filter leads with `jumlah_opened > 0` (`yes`) or `0` (`no`).
  - `bounce` *(optional, `'yes'` | `'no'`)*: Filter leads whose latest email event is a bounce/delivery failure (`soft_bounce`, `hard_bounce`, `blocked`, `deferred`, `invalid`, `error`).
  - `balasan` *(optional, `'yes'` | `'no'`)*: Filter leads with (`balasan_terakhir_pada IS NOT NULL` or `status = 'replied'`) vs without replies.
  - `page` *(optional, number, default: `1`)*: Page number.
  - `limit` *(optional, number, default: `25`, max: `100`)*: Records per page.

#### Example Request
```bash
curl -X GET "https://www.nalarsolusidigital.my.id/api/internal/leads?status=siap_kirim&channel_utama=email&tier=1&page=1&limit=10" \
  -H "Authorization: Bearer <TEPA_API_KEY>"
```

#### Example Response (HTTP 200)
```json
{
  "ok": true,
  "data": {
    "leads": [
      {
        "id": "9a3f4e21-508b-4bcf-a6e5-4700d86fc35b",
        "tier": 1,
        "sub_kelompok": "1B - Heavy Hitter",
        "sektor": "Konveksi & Apparel",
        "kota": "Surakarta",
        "wilayah": "Solo Raya",
        "nama_bisnis": "Ruang Konveksi Solo",
        "tipe_usaha": "Manufaktur Lokal",
        "verified_gbp": true,
        "jumlah_ulasan": 50,
        "rating": "4.90",
        "jumlah_foto": 30,
        "nomor_telepon": "0815 2996 4902",
        "nomor_telepon_normalized": "6281529964902",
        "tipe_kontak": "WhatsApp (Seluler)",
        "link_wa": "https://wa.me/6281529964902",
        "status_web": "Instagram Only",
        "url_medsos": "https://instagram.com/ruangkonveksi",
        "strategi_pitch": "Katalog digital produk dan simulasi biaya",
        "alamat": "Jl. Slamet Riyadi No. 120, Surakarta",
        "link_maps": "https://maps.google.com/?cid=123",
        "status": "siap_kirim",
        "verification_status": "terverifikasi",
        "verification_source": "cek live WA",
        "batch_riset": "2026-11-01-wave1",
        "catatan": null,
        "created_at": "2026-11-01T07:00:00.000Z",
        "updated_at": "2026-11-01T08:00:00.000Z"
      }
    ],
    "total": 1,
    "page": 1,
    "limit": 10,
    "totalPages": 1
  }
}
```

---

### 2.4. Get Lead Detail

Retrieves complete profile details, descending interaction timeline, audit history, and Brevo `email_events` timeline for a single lead.

- **Method**: `GET`
- **Route**: `/api/internal/leads/[id]`
- **Handler**: `src/app/api/internal/leads/[id]/route.ts`

#### Example Request
```bash
curl -X GET "https://www.nalarsolusidigital.my.id/api/internal/leads/9a3f4e21-508b-4bcf-a6e5-4700d86fc35b" \
  -H "Authorization: Bearer <TEPA_API_KEY>"
```

#### Example Response (HTTP 200)
```json
{
  "ok": true,
  "data": {
    "lead": {
      "id": "9a3f4e21-508b-4bcf-a6e5-4700d86fc35b",
      "nama_bisnis": "Ruang Konveksi Solo",
      "channel_utama": "whatsapp",
      "status": "siap_kirim"
    },
    "interactions": [
      {
        "id": "23d1c4b7-890e-43a1-9a71-6cbf29ad30e1",
        "lead_id": "9a3f4e21-508b-4bcf-a6e5-4700d86fc35b",
        "jenis": "catatan",
        "isi": "Nomor WhatsApp aktif dan responsif.",
        "terjadi_pada": "2026-11-01T08:00:00.000Z",
        "channel": "whatsapp",
        "created_at": "2026-11-01T08:00:00.000Z"
      }
    ],
    "auditLogs": [
      {
        "id": "8fbc923a-1294-47b2-bd72-4752b0ae4562",
        "lead_id": "9a3f4e21-508b-4bcf-a6e5-4700d86fc35b",
        "aksi": "status: terverifikasi → siap_kirim",
        "detail": "Siap masuk antrean outreach",
        "created_at": "2026-11-01T08:00:00.000Z"
      }
    ],
    "emailEvents": []
  }
}
```

---

### 2.5. Record Interaction & Transition Status

Records an interaction event (`penawaran`, `followup_1`, `followup_2`, `balasan_masuk`, `catatan`) on either `'whatsapp'` or `'email'` and optionally updates the lead's status. Enforces all operational rules (e.g., maximum 2x follow-up).

- **Method**: `POST`
- **Route**: `/api/internal/leads/[id]/interactions`
- **Handler**: `src/app/api/internal/leads/[id]/interactions/route.ts`
- **Request Body (JSON)**:
  - `jenis` *(required, string)*: `'penawaran'` | `'followup_1'` | `'followup_2'` | `'balasan_masuk'` | `'catatan'`
  - `isi` *(optional, string)*: Interaction summary, email body excerpt, or prospect's response text.
  - `terjadi_pada` *(optional, string, ISO 8601)*: Event timestamp (supports backdating). Defaults to now.
  - `channel` *(optional, string)*: `'whatsapp'` | `'email'` (also accepts legacy `'wa_business'` alias; defaults to `'email'` when lead's `channel_utama === 'email'`, otherwise `'whatsapp'`).
  - `subjek_email` *(optional, string)*: Email subject line for email interactions.
  - `email_tujuan` *(optional, string)*: Recipient email address.
  - `email_pengirim` *(optional, string)*: Sender email address (e.g. `info@nalarsolusidigital.my.id`).
  - `provider` *(optional, string)*: Delivery provider (e.g. `'brevo'`).
  - `provider_message_id` *(optional, string)*: SMTP/Brevo `<message-id>` used to correlate incoming `email_events`.
  - `batch_kirim` *(optional, string)*: Send batch/campaign tag.
  - `status` *(optional, `LeadStatus`)*: Target lead status. If omitted, it automatically infers appropriate transitions (`penawaran` -> `terkirim`, `followup_1` -> `followup_1`, `followup_2` -> `followup_2`, `balasan_masuk` -> `replied`).

#### Example Request: Record Email First Offer
```bash
curl -X POST "https://www.nalarsolusidigital.my.id/api/internal/leads/469bf3d6-8385-45ac-b680-ea0868920895/interactions" \
  -H "Authorization: Bearer <TEPA_API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{
    "jenis": "penawaran",
    "channel": "email",
    "subjek_email": "Catatan kecil alamat Blok JB 20 & JB 21 di halaman Kontak PT Sena Wijaya Teknik",
    "email_tujuan": "sales@senawijayateknik.co.id",
    "email_pengirim": "info@nalarsolusidigital.my.id",
    "provider": "brevo",
    "provider_message_id": "<202612180719.123456@smtp-relay.mailin.fr>",
    "batch_kirim": "nalar-b2b-batch15-2026-12-18",
    "isi": "Initial B2B email outreach sent via Brevo SMTP.",
    "terjadi_pada": "2026-12-18T14:19:00+07:00"
  }'
```

#### Example Response (HTTP 200)
```json
{
  "ok": true,
  "data": {
    "lead": {
      "id": "469bf3d6-8385-45ac-b680-ea0868920895",
      "status": "terkirim",
      "updated_at": "2026-12-18T07:19:00.000Z"
    },
    "interaction": {
      "id": "14f2e96d-3199-4c11-9a77-38019b8fc6a4",
      "lead_id": "469bf3d6-8385-45ac-b680-ea0868920895",
      "jenis": "penawaran",
      "channel": "email",
      "provider": "brevo",
      "provider_message_id": "<202612180719.123456@smtp-relay.mailin.fr>",
      "terjadi_pada": "2026-12-18T07:19:00.000Z"
    }
  }
}
```

---

### 2.6. Patch Lead Fields & Status

Directly updates a lead's status, verification status, verification source, or notes. Validates transition rules and logs an audit record.

- **Method**: `PATCH`
- **Route**: `/api/internal/leads/[id]`
- **Handler**: `src/app/api/internal/leads/[id]/route.ts`
- **Request Body (JSON)**:
  - `status` *(required, `LeadStatus`)*: Target status to transition to.
  - `verification_status` *(optional, `VerificationStatus`)*: `'belum'` | `'terverifikasi'` | `'parsial'` | `'hold'` | `'tidak_layak'`.
  - `verification_source` *(optional, string)*: Verification source details.
  - `catatan` *(optional, string)*: Internal operational notes.

#### Example Request: Pause Lead After Follow-up 2
```bash
curl -X PATCH "https://www.nalarsolusidigital.my.id/api/internal/leads/9a3f4e21-508b-4bcf-a6e5-4700d86fc35b" \
  -H "Authorization: Bearer <TEPA_API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "pause",
    "catatan": "Di-pause otomatis sesuai aturan operasional outreach Nalar."
  }'
```

#### Example Response (HTTP 200)
```json
{
  "ok": true,
  "data": {
    "id": "9a3f4e21-508b-4bcf-a6e5-4700d86fc35b",
    "status": "pause",
    "catatan": "Di-pause otomatis sesuai aturan operasional outreach Nalar.",
    "updated_at": "2026-11-02T03:05:00.000Z"
  }
}
```

---

### 2.7. Batch Import Leads

Imports an array of WhatsApp or Email B2B lead objects directly from automated scraping, research batches, or CSV/webhook pipelines. Executes phone normalization (`628...`), email normalization (`email_normalized`), domain extraction (excluding free webmail providers), and deduplication across both (`nomor_telepon_normalized` + `nama_bisnis_normalized`) and `email_normalized`.

- **Method**: `POST`
- **Route**: `/api/internal/import`
- **Handler**: `src/app/api/internal/import/route.ts`
- **Request Body (JSON)**:
  - `batch_riset` *(optional, string)*: Batch tag to associate with this import (e.g. `"2026-12-18-email-batch15"`).
  - `leads` *(required, array of objects)*: Array of lead rows. Key names can match Google Sheets/Email B2B CSV headers or camelCase/snake_case aliases.

#### Supported Field Names in Lead Objects
- `Nama Bisnis` / `nama_bisnis` *(required, string/number)*
- `Nomor Telepon` / `nomor_telepon` *(optional when `email` is provided; string/number)*
- `Email` / `email` *(optional when `nomor_telepon` is provided; string)*
- `Website` / `website` *(optional, string)*
- `Domain` / `domain` *(optional, string; derived from `website` or non-free corporate `email` domain if omitted)*
- `Channel Utama` / `channel_utama` *(optional: `'whatsapp'` | `'email'` | `'keduanya'`)*
- `Tier` / `tier` *(number or string: 1–4; if omitted and `skor` is present, mapped via `>=90` -> 1, `80-89` -> 2, `<80` -> 3; else defaults to 2)*
- `Skor` / `skor` *(optional, number: 0–100)*
- `Layanan Pintu Masuk` / `layanan_pintu_masuk` *(optional, string)*
- `Email Draft Subject` / `email_draft_subject` *(optional, string)*
- `Email Draft Body` / `email_draft_body` *(optional, string)*
- `Sektor` / `sektor` *(string)*
- `Kota` / `kota` *(string)*
- `Wilayah` / `wilayah` *(string)*
- `batch_riset` / `Batch Riset` *(optional, string)*
- `status` / `Status` / `Status WA` / `Status Riset` *(optional, string)*: Initial allowed statuses are `'riset'`, `'terverifikasi'`, `'siap_kirim'`, `'hold'`, `'tidak_layak'`, `'do_not_contact'`, `'benchmark_only'`. Outreach statuses (`'terkirim'`, `'followup_1'`, `'followup_2'`, `'replied'`, `'pause'`, `'closed'`) cannot be set directly via the `status` field and will return HTTP `400 Bad Request`.
- `Status Verifikasi` / `verification_status` *(optional, string)*: `'belum'` | `'terverifikasi'` | `'parsial'` | `'hold'` | `'tidak_layak'`. Setting status to `'siap_kirim'` requires verified/partial status.
- `Sumber Verifikasi` / `verification_source` *(optional, string)*
- `Strategi & Sudut Pandang Pitching` / `strategi_pitch` *(optional, string)*
- `Verified GBP` / `verified_gbp` *(optional, boolean or string: `"ya"`/`"tidak"`, `true`/`false`, `1`/`0`)*
- `Rating` / `rating` *(optional, number)*
- `Jumlah Ulasan` / `jumlah_ulasan` *(optional, number)*

#### Defensive Type Coercion & Validation Rules
- Numbers and booleans passed on text fields (e.g. `Tier: 1`, `Verified GBP: true`) are safely coerced.
- Passing invalid complex types (such as nested objects or arrays on text fields) or passing `null` for required fields returns HTTP `400 Bad Request` specifying the field name and invalid type received.

#### Example Request
```bash
curl -X POST "https://www.nalarsolusidigital.my.id/api/internal/import" \
  -H "Authorization: Bearer <TEPA_API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{
    "batch_riset": "2026-11-01-wave2",
    "leads": [
      {
        "Tier": 1,
        "Nama Bisnis": "Batu Alam Nusantara",
        "Sektor": "Batu Alam & Konstruksi",
        "Kota": "Bandung",
        "Wilayah": "Bandung Jabar",
        "Nomor Telepon": "0815-2996-4902",
        "status": "terverifikasi",
        "Sumber Verifikasi": "situs resmi live cek",
        "Verified GBP": true
      },
      {
        "Tier": 2,
        "Nama Bisnis": "Batu Alam Nusantara",
        "Nomor Telepon": "0815-2996-4902",
        "status": "riset"
      }
    ]
  }'
```

#### Example Response (HTTP 200)
```json
{
  "ok": true,
  "data": {
    "masuk": 1,
    "dilewati_duplikat": 1,
    "gagal": 0,
    "errors": [],
    "rows": [
      {
        "baris": 1,
        "nama_bisnis": "Batu Alam Nusantara",
        "nomor_telepon": "0815-2996-4902",
        "status_diminta": "terverifikasi",
        "status_diterapkan": "terverifikasi",
        "status_verifikasi": "terverifikasi",
        "hasil": "masuk"
      },
      {
        "baris": 2,
        "nama_bisnis": "Batu Alam Nusantara",
        "nomor_telepon": "0815-2996-4902",
        "status_diminta": "riset",
        "status_diterapkan": "riset",
        "status_verifikasi": "belum",
        "hasil": "dilewati_duplikat",
        "pesan": "Duplikat prospek (kombinasi nomor \"6281529964902\" dan nama \"Batu Alam Nusantara\" sudah terdaftar)."
      }
    ]
  }
}
```

---

### 2.8. Get & Update Operational Settings

Reads or updates dynamic CRM operational settings stored in `public.settings`.

- **Method**: `GET` / `PATCH`
- **Route**: `/api/internal/settings`
- **Handler**: `src/app/api/internal/settings/route.ts`
- **Whitelisted Fields (`PATCH`)**:
  - `maxDailySlots` *(integer, `1..50`, default: `5`)*: Daily WhatsApp send cap.
  - `waAccounts` *(integer, `1..10`, default: `2`)*: Active WhatsApp sender accounts.
  - `maxDailyEmailSlots` *(integer, `1..300`, default: `25`)*: Daily Email B2B send cap.
  - `emailAccounts` *(integer, `1..20`, default: `1`)*: Active email sender accounts.
  - `emailSenderAddress` *(valid email string, default: `'info@nalarsolusidigital.my.id'`)*: Primary outreach sender address.

#### Example Request (`PATCH`)
```bash
curl -X PATCH "https://www.nalarsolusidigital.my.id/api/internal/settings" \
  -H "Authorization: Bearer <TEPA_API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{
    "maxDailyEmailSlots": 30,
    "emailAccounts": 1
  }'
```

---

### 2.9. Backup Import Brevo Email Events

Idempotently ingests Brevo transactional email events from a raw CSV export string or a JSON event array (backup mechanism if realtime webhook delivery was missed).

- **Method**: `POST`
- **Route**: `/api/internal/email-events/import`
- **Handler**: `src/app/api/internal/email-events/import/route.ts`
- **Request Body (JSON)**: Provide either `{ "csv": "<raw csv text>" }` or `{ "events": [ ... ] }`.
- **Behavior**:
  - Skips rows tagged `nalar-email-test`.
  - Correlates events by `interactions.provider_message_id` first, falling back to `leads.email_normalized`.
  - Upserts idempotently on `(provider, provider_message_id, event, terjadi_pada)`.

#### Example Request
```bash
curl -X POST "https://www.nalarsolusidigital.my.id/api/internal/email-events/import" \
  -H "Authorization: Bearer <TEPA_API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{
    "events": [
      {
        "event": "delivered",
        "email": "sales@senawijayateknik.co.id",
        "message-id": "<202612180719.123456@smtp-relay.mailin.fr>",
        "tag": "nalar-b2b-batch15-2026-12-18",
        "ts_event": 1766041200
      }
    ]
  }'
```

#### Example Response (HTTP 200)
```json
{
  "ok": true,
  "data": {
    "total_received": 1,
    "inserted": 1,
    "skipped_duplicates": 0,
    "skipped_test": 0,
    "unmatched": 0,
    "invalid_events": 0
  }
}
```

---

### 2.10. Brevo Transactional Webhook Receiver

Receives realtime transactional email lifecycle events from Brevo Outbound Webhooks.

- **Method**: `POST`
- **Route**: `/api/webhooks/brevo`
- **Canonical URL**: `https://www.nalarsolusidigital.my.id/api/webhooks/brevo`
- **Handler**: `src/app/api/webhooks/brevo/route.ts`
- **Authentication**: Requires `Authorization: Bearer <BREVO_WEBHOOK_SECRET>` (query param `?token=` is rejected with `401`).
- **Payload**: Accepts a single Brevo event JSON object or a non-empty JSON array of event objects.
- **Event Mapping & Guards**:
  - Maps `sent`/`request`, `delivered`, `opened`/`first_opening`/`unique_opened`/`proxy_open`, `click`/`clicked`, `soft_bounce`, `hard_bounce`, `blocked`, `deferred`, `invalid`/`invalid_email`, `spam`/`complaint`, `unsubscribed`, and `error` to canonical `EmailEventType`.
  - Automatically skips test events tagged `nalar-email-test` (`skipped_test` incremented, nothing written to DB).
- **Database Trigger Auto-Status Rules** (`trg_email_events_sync_lead`):
  - Updates lead summary metrics (`status_email_terakhir`, `jumlah_opened`, `jumlah_klik`, `email_terakhir_dikirim_pada`, `email_terakhir_delivered_pada`, `email_pertama_dibuka_pada`).
  - `spam` or `unsubscribed` -> sets `leads.status = 'do_not_contact'` and logs an audit entry.
  - `hard_bounce` or `invalid` -> sets `leads.status = 'tidak_layak'` and logs an audit entry **only** when `leads.channel_utama = 'email'` (leads with `channel_utama = 'keduanya'` retain WhatsApp outreach eligibility).
  - `delivered` -> sets `followup_email_berikutnya_pada` to `+7 days` when no subsequent reply exists.

#### Smoke Test Request (Safe on Production)
```bash
curl -i -X POST "https://www.nalarsolusidigital.my.id/api/webhooks/brevo" \
  -H "Authorization: Bearer <BREVO_WEBHOOK_SECRET>" \
  -H "Content-Type: application/json" \
  -d '{
    "event": "delivered",
    "email": "klontongrizal@gmail.com",
    "message-id": "<smoke-test@smtp-relay.mailin.fr>",
    "tag": "nalar-email-test",
    "ts_event": 1766041200
  }'
```

---

## 3. Summary of Status Enums

### `LeadStatus`
- `'riset'`: Initial research stage.
- `'terverifikasi'`: Contact verified.
- `'hold'`: Verification paused / awaiting manual confirmation.
- `'tidak_layak'`: Lead or contact disqualified (including permanent email bounce when `channel_utama = 'email'`).
- `'siap_kirim'`: In outreach queue, ready to send.
- `'terkirim'`: First pitch sent via WhatsApp or Email.
- `'followup_1'`: First follow-up sent.
- `'followup_2'`: Second follow-up sent.
- `'pause'`: Follow-up paused (e.g., after 2 follow-ups without response).
- `'replied'`: Prospect replied.
- `'closed'`: Deal closed successfully.
- `'do_not_contact'`: Prospect permanently blocked from further contact (also triggered by `spam` / `unsubscribed`).
- `'benchmark_only'`: Tier 4 benchmark competitor lead (never contacted).

### `VerificationStatus`
- `'belum'`: Unverified.
- `'terverifikasi'`: Verified and active.
- `'parsial'`: Partially verified (triggers warning when moved to `siap_kirim`).
- `'hold'`: Requires manual check.
- `'tidak_layak'`: Invalid or uncontactable.

### `ChannelUtama`
- `'whatsapp'`: WhatsApp outreach only.
- `'email'`: Email B2B outreach only.
- `'keduanya'`: Eligible for both WhatsApp and Email outreach.

### `InteractionChannel`
- `'whatsapp'`: WhatsApp Business / `wa.me` interaction (accepts legacy `'wa_business'` input alias).
- `'email'`: Email interaction (e.g., Brevo SMTP or manual email).

### `EmailEventType`
- `'sent'`, `'delivered'`, `'opened'`, `'clicked'`, `'soft_bounce'`, `'hard_bounce'`, `'blocked'`, `'deferred'`, `'invalid'`, `'spam'`, `'unsubscribed'`, `'error'`.

