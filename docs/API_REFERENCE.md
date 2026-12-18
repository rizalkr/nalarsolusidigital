# Admin Nalar — API Reference

This document serves as the primary API Reference for Admin Nalar's internal APIs and services. The complete specifications, operational constraints, and examples are maintained in:

- [docs/internal-api.md](file:///home/rizalkurnia/Projects/NalarDigital/nalarsolusidigital/docs/internal-api.md)

---

## Quick Summary of Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/internal/queue` | Summary of prioritized outreach queues (`?channel=whatsapp\|email`), daily WA/email slot status, and email operational metrics |
| `GET` | `/api/internal/followups-due` | Leads currently due for follow-up (7-day rule, optional `?date=YYYY-MM-DD&channel=whatsapp\|email`) |
| `GET` | `/api/internal/leads` | Paginated and filtered list of leads (supports channel, batch, open, bounce, and reply filters) |
| `GET` | `/api/internal/leads/[id]` | Full lead detail with `interactions`, `auditLogs`, and `emailEvents` timelines |
| `PATCH` | `/api/internal/leads/[id]` | Status transition, verification updates, or notes |
| `POST` | `/api/internal/leads/[id]/interactions` | Record interaction (`penawaran`, `followup_1`, `followup_2`, `balasan_masuk`, `catatan`) on `whatsapp` or `email` with optional email metadata |
| `POST` | `/api/internal/import` | Batch import WA or Email B2B leads with composite phone+name and `email_normalized` deduplication |
| `GET` | `/api/internal/settings` | Read operational WA & Email limits, account counts, and default email sender address |
| `PATCH` | `/api/internal/settings` | Update operational WA & Email settings (whitelisted fields with strict range/email validation) |
| `POST` | `/api/internal/email-events/import` | Backup ingestion of Brevo transactional events via CSV string or JSON array (idempotent, skips `nalar-email-test`) |
| `POST` | `/api/webhooks/brevo` | Realtime Brevo Transactional Webhook receiver (`Authorization: Bearer <BREVO_WEBHOOK_SECRET>`) |

---

## Base URL & Authentication Notes

- **Canonical Production Base URL**: Always use `https://www.nalarsolusidigital.my.id`. Requests sent to the apex domain (`https://nalarsolusidigital.my.id`) receive a `308` redirect to `www`, which can cause HTTP clients and webhook senders to drop the `Authorization` header.
- **Internal API Auth**: All `/api/internal/*` routes require `Authorization: Bearer <TEPA_API_KEY>`.
- **Brevo Webhook Auth**: `POST /api/webhooks/brevo` requires `Authorization: Bearer <BREVO_WEBHOOK_SECRET>` (query param `?token=` is not accepted).

---

## Import Rules Summary

1. **Contact Requirement & Deduplication**:
   - Each imported lead must have at least one contact method (`nomor_telepon` or `email`), supporting WhatsApp-only, Email-only, and dual-channel (`keduanya`) leads.
   - Deduplication checks both composite phone + business name (`nomor_telepon_normalized` + `nama_bisnis_normalized`, case-insensitive, trimmed) and case-insensitive `email_normalized`.
   - Leads with the same phone number but different business names (e.g., multi-business owners or shared branch lines) are allowed unless they share the same `email_normalized`.
2. **Tier Derivation & Validation**:
   - For Email B2B rows with `skor`, `tier` is automatically mapped if not explicitly provided (`>=90` -> Tier `1`, `80-89` -> Tier `2`, `<80` -> Tier `3`, default `2`).
   - Number and boolean values on text fields are accepted and cleanly coerced (e.g., `Tier: 1`, `Verified GBP: true`).
   - Objects, arrays, or `null` on required fields return HTTP `400 Bad Request`.
3. **Status Handling**:
   - Initial allowed statuses: `'riset'`, `'terverifikasi'`, `'siap_kirim'`, `'hold'`, `'tidak_layak'`, `'do_not_contact'`, `'benchmark_only'`.
   - Outreach statuses (`'terkirim'`, `'followup_1'`, `'followup_2'`, `'replied'`, `'pause'`, `'closed'`) cannot be set directly via the `status` field (returns HTTP `400 Bad Request`).
   - Every import row explicitly reports `status_diminta` vs `status_diterapkan` in the response payload.

