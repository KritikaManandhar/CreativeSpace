# CreativeSpace — Database Migration Reconciliation & Reproducibility Plan

**Status:** Finalized & Validated in Isolated PostgreSQL 18.4 (**NOT executed against live Supabase**)  
**Target Schema:** [`prisma/schema.prisma`](../prisma/schema.prisma)  
**Authoritative Business References:** [`CreativeSpace_BRD.md`](../CreativeSpace_BRD.md), [`CreativeSpace_BRD_Stakeholder_Decision_Register_v2_0.md`](../CreativeSpace_BRD_Stakeholder_Decision_Register_v2_0.md)

---

## 1. Existing Database & Migration State Audit (Read-Only Live Inspection)

Read-only inspection of the live Supabase PostgreSQL 17.11 database (`_prisma_migrations`, `pg_catalog`, `information_schema`, `pg_available_extensions`, and table contents) and all 18 pre-existing directories in `prisma/migrations/` confirmed three overlapping sources of drift:

1. **16 Recorded Migrations (`_prisma_migrations`):**
   - `20261015081519_init_creativespace` through `20261123110000_add_booking_module` match disk SHA-256 checksums (`finished_at` populated, `rolled_back_at` null).
2. **2 Unrecorded Migrations on Disk (NOT in `_prisma_migrations`):**
   - `20261126123000_unify_user_role_to_user_and_admin`: **Not applied.** Live `"UserRole"` still holds `['CREATOR', 'VIEWER', 'USER', 'ADMIN']` and live `users` holds `1 CREATOR` (`isAdmin = false`) and `1 USER` (`isAdmin = false`). Executing this migration updates existing `CREATOR`/`VIEWER` rows and swaps `"UserRole"` cleanly.
   - `20261201120000_update_services_bookings_workflow`: **Partially pushed via `prisma db push` / manual DDL, unrecorded in `_prisma_migrations`.** Tables `booking_negotiation_entries` and `booking_messages`, columns on `creator_services` (`availabilitySlots`, `category`, etc.) and `bookings` (`*Label`, `completedAt`), enum additions (`Selected`, `ProposedByCreator`, `ProposedByClient`, `BookingSelected`), and the intermediate `fn_assert_booking_cardinality()` trigger function exist on live Supabase. Every statement in `20261201120000` uses `IF NOT EXISTS` / `CREATE OR REPLACE`, so running it normally via `npx prisma migrate deploy` is safe and idempotent.
3. **Structures Introduced Previously via Direct `prisma db push`:**
   - **22 pushed tables with no `CREATE TABLE` in migrations `1–18`:** `verification_tokens`, `ideas`, `idea_roles`, `idea_applications`, `idea_invitations`, `idea_participants`, `idea_conversations`, `idea_messages`, `idea_activity_logs`, `idea_application_messages`, `idea_compensation_proposals`, `posts`, `post_versions`, `post_media`, `post_comments`, `post_comment_likes`, `post_likes`, `post_bookmarks`, `post_tags`, `post_polls`, `post_poll_options`, `post_poll_votes`.
   - **Push-added columns on older migrated tables:** `users.emailVerified`, `notifications.relatedIdeaId`, `notifications.relatedPostId`, `UserRole.USER` / `ADMIN`.
4. **Live Extensions, Storage & Security Posture:**
   - Installed extensions: `btree_gist 1.7` (`public`), `pgcrypto 1.3` (`extensions`), `uuid-ossp 1.1` (`extensions`), `pg_stat_statements 1.11`, `supabase_vault 0.3.1`.
   - **`pg_cron` (`1.6.4`) and `pg_net` (`0.20.4`) are available in `pg_available_extensions` (`installed_version = null`), NOT installed/enabled.**
   - All 49 domain tables currently have `relrowsecurity = false` (`0` RLS policies); `storage.objects` has RLS enabled (`relrowsecurity = true`), `0` policies, and owner `supabase_storage_admin`; private bucket `creativespace-assets` exists (`public = false`).
5. **Exact Non-Empty Live Data Counts (`SELECT *` verified, all other tables empty `0` rows):**
   - `categories`: **11** rows
   - `creator_services`: **1** row (`availabilitySlots = []`, `durationMinutes = 5`, `priceInMinorUnits = 45000`, `currency = 'USD'`)
   - `ideas`: **2** rows (`status = 'Recruiting'`, `coverImage = null`, `supportingMedia = []`, `objectives = null`, `guidelines = null`)
   - `idea_roles`: **2** dev rows (`title = 'dfdfd'` with `quantityNeeded = 1, compensationType = 'Fixed', compensationAmount = 40000, compensationCurrency = 'NPR', compensationRateType = 'PerPerson'`; and `title = 'fhgh'` with `quantityNeeded = 1, compensationType = 'Fixed', compensationAmount = 4000, compensationCurrency = 'NPR', compensationRateType = 'PerPerson'`)
   - `idea_conversations`: **2** rows
   - `idea_activity_logs`: **2** rows (`IdeaPublished`)
   - `portfolios`: **2** rows (`kritika_manandhar_908`, `anti_gr10`)
   - `tags`: **3** rows
   - `users`: **2** rows (`1 CREATOR`, `1 USER`, both `isAdmin = false`, `disciplines = []`, `socialLinks = null`, `timezone = 'UTC'`, `socialPrivacy = 'Public'`, `emailVerified` populated)

---

## 2. Forward-Only Migration Sequence

Existing migrations (`1`–`18`) are **completely unmodified** (`0` file edits, `0` checksum changes). Running `npx prisma migrate deploy` applies stages `17–22` atomically per migration in order:

| Order | Migration Directory | Live Status Before | Role |
| :--- | :--- | :--- | :--- |
| `1–16` | `20261015081519` … `20261123110000` | Recorded in `_prisma_migrations` | Baseline schema, collaborations, activities, upload intents, initial booking module |
| `17` | `20261126123000_unify_user_role_to_user_and_admin` | Unrecorded | Safely converts `UserRole` (`CREATOR`/`VIEWER`/`USER`/`ADMIN` -> `USER`/`ADMIN`) using `isAdmin` |
| `18` | `20261201120000_update_services_bookings_workflow` | Unrecorded (idempotent) | Idempotent `IF NOT EXISTS` DDL + intermediate `fn_assert_booking_cardinality()` |
| `19` | `20261202100000_reconcile_enums_and_bootstrap_pushed_tables` | **New (Phase 2)** | Drops stale index/check blockers, creates pushed/new enums safely, bootstraps missing pushed tables on fresh DBs (`CREATE TABLE IF NOT EXISTS`), and swaps modified enums via `_new` |
| `20` | `20261202100100_reconcile_tables_backfills_and_relations` | **New (Phase 2)** | Preserving renames/backfills, `TIMESTAMPTZ(3)` UTC normalization, legacy drift cleanup (dropping dependent columns before dropping obsolete enums), creates 9 new target tables, normalizes long index names to Prisma 63-byte `_idx` names, installs FKs & indexes |
| `21` | `20261202100200_integrity_constraints_triggers_and_booking_workflow` | **New (Phase 2)** | Installs `CHECK` constraints, partial unique indexes, non-unique GiST reservation index + `trg_guard_booking_slot_reservation` cross-booking exclusion & lazy hold expiry, updated `fn_assert_booking_cardinality()`, `fn_expire_stale_booking_negotiations()`, same-parent triggers, append-only audit/history/archive & message-protection triggers |
| `22` | `20261202100300_rls_and_supabase_storage_policies` | **New (Phase 2)** | Enables RLS on all 57 public tables, tightens participant/visibility/admin/stranger policies, revokes `PUBLIC`/`anon`/`authenticated` writes & `users` PII/credential columns (`passwordHash`, `email`, etc.) while preserving `service_role`/`postgres`, configures `storage.buckets` + guarded `storage.objects` block |

---

## 3. Data Transformations, Booking Integrity, Expiration & Hardening

### Data Preservation & Cleanup (`20261202100000` & `20261202100100`)
- **Zero-Error Enum Swaps (`55P04`-Safe):** Modified enums use `CREATE TYPE "..._new"` + `ALTER COLUMN ... TYPE "..._new" USING (CASE ... END)` inside a single transaction.
- **Bookings & Outbox Preservation:** Renames `agreedPriceInMinorUnits -> indicativePriceInMinorUnits` (`FIN-003`), remaps legacy unapproved statuses (`AlternativeProposed -> PendingReview`, `Completed -> Confirmed`, etc. per `CL-001`), backfills `pendingResponseFrom` & 48h `selectionReminderDueAt`, and migrates `booking_outbox.availableAt -> nextRetryAt`.
- **Services & Idea Roles (`DEC-004`, `BR-IDEA-005`, `FIN-004`):**
  - Drops empty `creator_services.availabilitySlots = []` and snapshots `idea_roles.title` into `roleTitleSnapshot` before making `roleId` nullable (`ON DELETE SET NULL`).
  - **Lossless Legacy IdeaRole Compensation Preservation & Unresolved Mapping Decision:**
    - Review of [`CreativeSpace_BRD.md`](../CreativeSpace_BRD.md) (`BR-IDEA-001`, `BR-IDEA-005`, `BRULE-009`, `C-FIN-003`), [`CreativeSpace_BRD_Stakeholder_Decision_Register_v2_0.md`](../CreativeSpace_BRD_Stakeholder_Decision_Register_v2_0.md) (`FIN-004` **APPROVED**), and [`prisma/schema.prisma`](../prisma/schema.prisma) confirms that CreativeSpace prohibits in-platform Idea compensation tracking/negotiation and defines **no approved Idea-level compensation fields** (nor an approved text conversion rule into `ideas.description`, `objectives`, or `guidelines`).
    - Because existing live `idea_roles` rows cannot be mapped onto an approved Idea-level compensation representation without inventing unapproved business rules, Migration `20261202100100` creates dedicated non-public archive storage `_migration_archive.legacy_idea_role_compensation` and archives all populated rows **before** dropping `public.idea_roles` legacy columns (`quantityNeeded`, `compensationType`, `compensationAmount`, `compensationCurrency`, `compensationRateType`) and obsolete enums (`IdeaNegotiationStatus`, `IdeaCompensationRateType`, `IdeaCompensationType`):
      - `id = '03e9b5fb-9d11-4659-a2ca-b7440b3f3395'` (`ideaId = 'e0b8fd08-37e0-4825-ab56-07d99000a8fb'`, `ownerId = 'a342802b-32ef-4033-a105-2180988631e8'`, `ideaTitle = 'fdfdfdf'`, `roleTitle = 'dfdfd'`): `Fixed`, `40000`, `NPR`, `PerPerson`.
      - `id = 'd2795d75-e057-45af-8782-1d2fca26641a'` (`ideaId = '95036a49-df75-4f97-98db-c7c6648ea066'`, `ownerId = '0ebfd4fb-636e-4534-b011-9f0885f39059'`, `ideaTitle = 'fhfdh'`, `roleTitle = 'fhgh'`): `Fixed`, `4000`, `NPR`, `PerPerson`.
    - Archiving into `_migration_archive` keeps `public` schema 100% aligned with [`prisma/schema.prisma`](../prisma/schema.prisma) (`0` Prisma drift), while Migration `20261202100300` enables RLS and restricts `_migration_archive` access strictly to `postgres` / `service_role` (revoked from `PUBLIC`, `anon`, and `authenticated`).
    - **Unresolved Mapping Decision (requires stakeholder/operator disposition outside DB migration):** `FIN-004` approves removing in-platform compensation tracking going forward and `DEC-004` rejects `quantityNeeded`, but stakeholders have not specified how pre-existing live `idea_roles` compensation entries (`40000 NPR` and `4000 NPR`) should be disposed of (e.g., retained only in internal migration archive and deleted after owner export, or communicated to owners). Do not delete `_migration_archive.legacy_idea_role_compensation` until that disposition is confirmed.
- **Independent Posts & UploadIntent Expansion:** Drops legacy `posts.projectId/ideaId/collaborationSkills` (`CONTENT-001`), unused `connections`, `users.isAdmin/socialPrivacy`; expands `UploadContextType` to include `Idea`, `Post`, `Service`, `Product`, `Profile` with backfill (`contextType = 'Project'`, `mediaRole = 'Asset'`).
- **Prisma Index Parity:** Adds `notifications_relatedIdeaId_idx`, `notifications_relatedPostId_idx`, and normalizes the 4 >63-char index names (`*_idx`) to match `prisma migrate diff` identically.

### Booking Reservation Integrity (`20261202100200`)
- **Cross-Booking Conflict Protection + Same-Booking S1/S2 Negotiation Support:**
  - Drops legacy `no_overlapping_active_creator_reservations` `EXCLUDE` constraint (which blocked same-booking overlapping S1 + S2 negotiations and Confirmed + S2 rescheduling).
  - Installs non-unique GiST index `idx_bsr_active_creator_buffered_range`, per-booking partial unique indexes (`idx_unique_active_negotiation_original_slot`, `idx_unique_active_tentative_alt`, `idx_unique_active_confirmed_slot`), and **`trg_guard_booking_slot_reservation` (`BEFORE INSERT OR UPDATE` on `booking_slot_reservations`)**.
  - On any `Active` reservation write, `fn_guard_booking_slot_reservation()`:
    1. Verifies `"creatorId"` matches the parent booking and rejects `Active` holds on terminal bookings (`DeclinedByCreator`, `CancelledByClient`, `CancelledByCreator`).
    2. Acquires `pg_advisory_xact_lock(fn_creator_advisory_lock_key(NEW."creatorId"))` to serialize concurrent transactions per creator.
    3. Lazily calls `fn_expire_stale_booking_negotiations(CURRENT_TIMESTAMP, NEW."creatorId", NEW."bookingId")` so expired holds on other bookings never permanently block new slots.
    4. Checks for any other booking (`r."bookingId" <> NEW."bookingId"`) with an `Active` reservation overlapping `fn_buffered_reservation_range(NEW."startsAt", NEW."endsAt", NEW."bufferMinutes")` and raises SQLSTATE `23P01` (`exclusion_violation`) on overlap, while permitting same-booking `NegotiationOriginalSlot` + `TentativeAlternative` or `ConfirmedSlot` + `TentativeAlternative`.
  - Deferred triggers `trg_assert_booking_cardinality_bookings` and `trg_assert_booking_cardinality_reservations` enforce booking state / reservation cardinality & matching slots/creators on commit.

### Negotiation Hold Expiration Deployment & Operations Plan

#### Current Scheduler State (Do Not Assume Configured)
- **No proactive scheduler is currently configured or active** in either the repository or live Supabase:
  - Live Supabase `pg_available_extensions` shows **`pg_cron` (`1.6.4`)** and **`pg_net` (`0.20.4`)** have `installed_version = null` (**NOT installed**).
  - The Next.js `14.2.24` repository currently contains **no** `vercel.json`, **no** `/api/cron/*` endpoint, and **no** background worker daemon.
- Therefore, proactive periodic sweeping **must be configured during deployment** as an explicit operational step below (without assuming a cron job already exists).
- Expiration logic operates within approved boundaries (`BOOK-012`, `CL-001`): when overdue, only negotiation proposal state expires (`proposalStatus = 'Expired'`, `pendingResponseFrom = NULL`) and negotiation holds (`NegotiationOriginalSlot`, `TentativeAlternative`) release; **no primary `BookingStatus` transition is guessed or invented** (resolving `CL-001` stays open).

#### Exact Database Function & Recommended Execution Interval
- **Exact SQL invocation:** `SELECT public.fn_expire_stale_booking_negotiations();`
  - Full signature installed in Migration `20261202100200`: `public.fn_expire_stale_booking_negotiations(p_now TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, p_creator_id TEXT DEFAULT NULL, p_exclude_booking_id TEXT DEFAULT NULL) RETURNS INT`.
  - Direct execution is restricted in Migration `20261202100300` strictly to `postgres` and `service_role` (revoked from `PUBLIC`, `anon`, and `authenticated`).
- **Recommended execution interval:** **Every 1 minute (`* * * * *`)**.
  - A 1-minute cadence limits maximum staleness for outbox expiration events and UI state transitions to ~60 seconds, tolerates occasional missed ticks, and incurs minimal overhead (`FOR UPDATE SKIP LOCKED` over eligible `'Pending'` rows with `"alternativeProposalExpiresAt" <= p_now` returns `0` immediately when idle).

#### Recommended Scheduling Mechanism & Exact Setup Steps
- **Primary Recommended Mechanism — Supabase `pg_cron` (Database-Native Scheduler):**
  - **Why recommended for CreativeSpace:** Supabase PostgreSQL already includes `pg_cron` (`1.6.4`) in `pg_available_extensions`. Running expiration directly inside PostgreSQL avoids serverless HTTP timeouts, cold starts, external cron secrets, or keeping a dedicated Node worker online solely to poll PostgreSQL.
  - **Exact setup steps (execute after applying migrations `17–22`):**
    1. In **Supabase Dashboard -> Database -> Extensions**, locate `pg_cron` and click **Enable**.
    2. Confirm `pg_cron` is installed in **Supabase Dashboard -> SQL Editor** (`postgres` role):
       ```sql
       SELECT extname, extversion FROM pg_extension WHERE extname = 'pg_cron';
       ```
    3. Schedule the 1-minute sweep job as `postgres`:
       ```sql
       SELECT cron.schedule(
         'expire-stale-booking-negotiations',
         '* * * * *',
         $$SELECT public.fn_expire_stale_booking_negotiations();$$
       );
       ```
    4. Confirm registration:
       ```sql
       SELECT jobid, jobname, schedule, command, active
       FROM cron.job
       WHERE jobname = 'expire-stale-booking-negotiations';
       ```
- **Alternative Mechanism (Application / External Cron Worker via Existing `service_role` / Prisma):**
  - If `pg_cron` cannot be enabled on the target Supabase environment (or if operations prefers unifying all periodic tasks alongside future `booking_outbox` dispatch):
    1. Implement a protected internal Next.js App Router cron route in the backend phase (e.g., `/api/internal/cron/expire-booking-negotiations`) gated by a bearer secret header (`CRON_SECRET` environment variable).
    2. Inside that server-only route, invoke either `await prisma.$queryRaw\`SELECT public.fn_expire_stale_booking_negotiations() AS expired_count\`` or `await supabaseAdmin.rpc('fn_expire_stale_booking_negotiations')` (`src/lib/supabase.ts` uses `SUPABASE_SERVICE_ROLE_KEY`, which has `EXECUTE` permission on the function from Migration `20261202100300`).
    3. Configure the hosting scheduler (e.g., platform cron / `vercel.json` or host systemd/cron timer) to call the route every **1 minute (`* * * * *`)**. (This route does not exist yet in the repository; do not assume it is live before implementing and deploying it.)

#### How to Verify Overdue Negotiations Are Expired & Reservation Rows Released
Run the following read-only verification queries (or inspect a test/staging booking whose `"alternativeProposalExpiresAt"` has elapsed):
1. **Scheduler execution history (`pg_cron`):**
   ```sql
   SELECT jobid, runid, status, return_message, start_time, end_time
   FROM cron.job_run_details
   ORDER BY start_time DESC
   LIMIT 20;
   ```
   Confirm recent runs show `status = 'succeeded'`.
2. **Confirm zero overdue unresolved proposals remain:**
   ```sql
   SELECT count(*) AS overdue_pending_proposals
   FROM "public"."bookings"
   WHERE "proposalStatus" = 'Pending'::"BookingProposalStatus"
     AND "alternativeProposalExpiresAt" IS NOT NULL
     AND "alternativeProposalExpiresAt" <= CURRENT_TIMESTAMP;
   ```
   Expected result after a sweep: `0`.
3. **Confirm expired negotiation state, released S1/S2 reservations, history, and outbox rows:**
   ```sql
   -- Check expired booking & active hold cleanup (ConfirmedSlot stays Active on confirmed reschedules)
   SELECT b.id, b.status, b."proposalStatus", b."pendingResponseFrom",
          r.id AS reservation_id, r."slotType", r.status AS reservation_status
   FROM "public"."bookings" b
   LEFT JOIN "public"."booking_slot_reservations" r ON r."bookingId" = b.id
   WHERE b."proposalStatus" = 'Expired'::"BookingProposalStatus"
   ORDER BY b."updatedAt" DESC;

   -- Check audit trail and idempotent outbox event creation
   SELECT "bookingId", action, "actorRole", "fromStatus", "toStatus", payload, "createdAt"
   FROM "public"."booking_history"
   WHERE action = 'PROPOSAL_EXPIRED'
   ORDER BY "createdAt" DESC
   LIMIT 10;

   SELECT "bookingId", "eventType", "idempotencyKey", status, "createdAt"
   FROM "public"."booking_outbox"
   WHERE "eventType" = 'BookingAlternativeExpired'
   ORDER BY "createdAt" DESC
   LIMIT 10;
   ```
   Expected result: `booking_slot_reservations` rows with `"slotType" IN ('NegotiationOriginalSlot', 'TentativeAlternative')` have `status = 'Released'` (while any `'ConfirmedSlot'` on a confirmed booking reschedule remains `'Active'`), `"pendingResponseFrom"` is `NULL`, `booking_negotiation_entries."proposalStatus"` is `'Expired'`, `booking_history` records `'PROPOSAL_EXPIRED'`, and `booking_outbox` records `'BookingAlternativeExpired'`.

#### What Happens If a Scheduled Invocation Fails
- **Transactional atomicity:** Each execution runs inside PostgreSQL. Any SQL/connection error rolls back the failing unit with zero partial mutations across `bookings`, `booking_negotiation_entries`, `booking_slot_reservations`, `booking_history`, and `booking_outbox`.
- **Self-healing on next tick:** Because `fn_expire_stale_booking_negotiations()` selects all bookings where `"proposalStatus" = 'Pending'` and `"alternativeProposalExpiresAt" <= CURRENT_TIMESTAMP`, any booking missed during a failed or delayed run remains eligible and is automatically expired on the next successful invocation.
- **Idempotency:** Concurrent or retried executions use `FOR UPDATE SKIP LOCKED`, per-creator advisory locks (`pg_advisory_xact_lock`), and `ON CONFLICT ("idempotencyKey") DO NOTHING` (`'booking-proposal-expired:' || id || ':r' || "proposalCounter"`) so duplicate notifications/outbox records cannot occur.
- **Operational impact while scheduler is failing:** Proactive expiration alerts (`booking_outbox` `'BookingAlternativeExpired'`) and read-only status display updates are delayed until the next successful sweep (or a lazy trigger). Operators should alert if any overdue row persists (`"alternativeProposalExpiresAt" <= CURRENT_TIMESTAMP - INTERVAL '5 minutes'`) or if `cron.job_run_details` shows `status = 'failed'`.

#### How Lazy Expiration Protects Subsequent Booking Requests in the Meantime
- Every `INSERT` or `UPDATE` activating a slot hold (`status = 'Active'`) in `"booking_slot_reservations"` fires `BEFORE` trigger **`trg_guard_booking_slot_reservation` -> `fn_guard_booking_slot_reservation()`** (`20261202100200`).
- Inside the same database transaction and **before** running the cross-booking range overlap check (`fn_buffered_reservation_range(...) && v_new_range`), the trigger:
  1. Acquires `pg_advisory_xact_lock(public.fn_creator_advisory_lock_key(NEW."creatorId"))` to serialize concurrent writes for that creator.
  2. Invokes `PERFORM public.fn_expire_stale_booking_negotiations(CURRENT_TIMESTAMP, NEW."creatorId", NEW."bookingId");`.
- **Result:** Even if `pg_cron` or the external scheduler has not been enabled yet, is paused, or has failed for hours, an expired 24-hour hold (`NegotiationOriginalSlot` / `TentativeAlternative`) on another booking for that creator is **atomically expired and released inside the incoming booking/reschedule transaction immediately before overlap conflict detection**, preventing zombie holds from blocking valid subsequent bookings.

### RLS, Privilege & Storage Hardening (`20261202100300`)
- **All 57 public tables** enable RLS without `FORCE ROW LEVEL SECURITY` (`postgres` & `service_role` retain `BYPASSRLS` + `GRANT ALL`).
- **Role, Archive & Column Privilege Hardening:** Revokes all writes from `PUBLIC`/`anon`/`authenticated`; enables RLS on `_migration_archive.legacy_idea_role_compensation` and revokes `_migration_archive` access from `PUBLIC`/`anon`/`authenticated` while granting `USAGE`/`SELECT` strictly to `service_role`; revokes `SELECT` on `"users"` and grants `SELECT` strictly on non-sensitive public profile columns (`id`, `username`, `displayName`, `bio`, `avatarUrl`, `bannerUrl`, `disciplines`, `socialLinks`, `timezone`, `createdAt`, `updatedAt`), blocking `passwordHash`, `email`, `emailVerified`, moderation flags, and `tokenVersion` from `anon`/`authenticated`; keeps private/booking/notification/payment tables revoked from `anon` and default-deny tables (`verification_tokens`, `audit_logs`, `booking_outbox`, `project_deletion_records`, `project_contribution_records`) revoked from both `anon` and `authenticated`; revokes direct `EXECUTE` on `fn_expire_stale_booking_negotiations` from `PUBLIC`/`anon`/`authenticated`.
- **Tightened RLS Policies:** Restricts `project_collaborators` public visibility to `Accepted` collaborators only (`Pending`/`Rejected`/`Cancelled` remain inviter/invitee/owner/admin only); restricts `activities` null-project entries to active users' `PortfolioPublished`; restricts `follows`, `portfolios`, `ideas`, `creator_services`, `marketplace_products`, `fn_can_view_project`, `fn_can_view_post` to active (`!isSuspended AND deletedAt IS NULL`) owners/users; gates `creator_availability_templates` & `creator_date_overrides*` behind active non-hidden services; restricts `post_poll_votes` and `promotions` to owner/voter/admin; excludes `booking_messages`/`idea_messages` from direct admin PostgREST `SELECT` so audited `AuditLog` inspection (`BR-MOD-003`/`MSG-005`) cannot be bypassed.
- **Storage Policy Caveat:** Hosted Supabase `storage.objects` is owned by `supabase_storage_admin`. When `prisma migrate deploy` runs as `postgres`, `CREATE POLICY "creativespace_deny_direct_storage_objects"` is guarded with `EXCEPTION WHEN insufficient_privilege` and **will be skipped (NOT installed)** if privileges disallow; verify afterward (or apply in Supabase Dashboard SQL Editor as owner) while noting `storage.objects` already has `relrowsecurity = true` with `0` permissive policies (default-deny).

---

## 4. Validation Results (Isolated Disposable PostgreSQL 18.4 Cluster)

Executed locally against an ephemeral PostgreSQL 18.4 instance (`127.0.0.1:55432`) with Supabase roles (`anon`, `authenticated`, `service_role`) — **live Supabase was untouched**:

1. **Fresh DB Replay (`1–22` from empty DB):** `npx prisma migrate deploy` succeeded cleanly across all 22 migrations (`DEPLOY_EXIT=0`); `npx prisma migrate status` reported `Database schema is up to date!`; `npx prisma migrate diff --from-schema-datasource ... --to-schema-datamodel ... --exit-code` returned empty migration (`DIFF_EXIT=0`).
2. **Existing Live DB Snapshot Replay (`17–22` on simulated live Supabase schema + representative rows):** Seeded exact 52 live tables, enums, triggers, 16 `_prisma_migrations` entries, and representative rows matching all 9 live non-empty tables (`2` users incl. `1 CREATOR`, `11` categories, `3` tags, `2` portfolios, `1` service, `2` ideas, `2` `idea_roles` with legacy compensation data, `2` conversations, `2` activity logs). `npx prisma migrate deploy` applied `17–22` cleanly (`DEPLOY_EXIT=0`), `migrate status` reported up to date, `migrate diff --exit-code` returned empty migration (`DIFF_EXIT=0`), and all preserved rows & converted `UserRole` values verified cleanly.
3. **Functional, Compensation Preservation, Concurrency & RLS Verification Suite (`15/15` groups passed on `cs_existing_sim`):**
   - Verified lossless archival of both live `idea_roles` compensation rows (`40000 NPR` `Fixed` `PerPerson` and `4000 NPR` `Fixed` `PerPerson` with `ideaId`, `ownerId`, `ideaTitle`, `roleTitle`, and `sourceCreatedAt`) in `_migration_archive.legacy_idea_role_compensation`, removal of dropped columns on `public.idea_roles`, RLS enabled, denial to `anon`/`authenticated`, and readability via `service_role`.
   - `BOOK-008` concurrent `PendingReview` requests without holds, same-booking overlapping S1+S2, cross-booking `23P01` exclusion (including symmetric `bufferMinutes`), exact boundary acceptance, cross-creator independence, Confirmed rescheduling S1/S2 overlap, cancellation release & slot reclamation, cardinality & creator mismatch rejection.
   - Concurrent reservation serialization using two parallel Prisma transactions (`Tx1` committed; `Tx2` blocked on `pg_advisory_xact_lock` then rejected with `23P01`).
   - Proactive `fn_expire_stale_booking_negotiations()` and automatic lazy hold expiry on conflicting reservation insert without cron.
   - `audit_logs` check/append-only immutability, `booking_messages`/`idea_conversations` hard-delete protection, and `idea_media`/`upload_intents` ownership/path integrity.
   - Role/column/RLS checks across `anon`, `authenticated` (collaborator, owner, stranger, `ADMIN`), and `service_role` (`BYPASSRLS`).
- **Not Tested Locally:** Actual `storage.objects` DDL execution under hosted `supabase_storage_admin` privileges, live `pg_cron` extension execution (`pg_cron` is not installed locally or on live Supabase), and execution against the live Supabase database itself (intentionally blocked per policy).

---

## 5. Rollback / Recovery & Operator Execution Checklist

> **Recovery Note:** Forward-only migrations `19–22` alter enum types and drop legacy pushed columns (`quantityNeeded`, `compensation*` archived in `_migration_archive.legacy_idea_role_compensation` first, `posts.projectId/ideaId/collaborationSkills`, `availabilitySlots`, `connections`). PostgreSQL enum & column drops cannot be automatically reversed once committed; **a logical backup before deployment is mandatory**. If a partial failure occurs mid-migration, PostgreSQL rolls back that individual migration file transaction automatically (`_prisma_migrations` records failure); restore from the pre-migration `pg_dump` backup or fix forward before running `prisma migrate resolve`.

1. **Take mandatory pre-migration backup of live Supabase:**
   ```bash
   pg_dump "$DIRECT_URL" --format=custom --no-owner --file=backup_pre_phase2.dump
   ```
2. **Pre-flight read-only validation:**
   ```bash
   npx prisma validate
   npx prisma migrate status
   ```
3. **Apply unapplied migrations (`17–22`) once approved:**
   ```bash
   npx prisma migrate deploy
   ```
4. **Verify zero remaining drift:**
   ```bash
   npx prisma migrate status
   npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code --script
   ```
5. **Post-deploy Supabase & scheduler checks:**
   - Confirm `22` finished rows in `_prisma_migrations`, `57` public tables with `relrowsecurity = true`, and `2` archived rows preserved in `_migration_archive.legacy_idea_role_compensation`.
   - Enable and schedule `pg_cron` (or deploy the authenticated `service_role`/Prisma cron route) per the *Negotiation Hold Expiration Deployment & Operations Plan* above, then confirm scheduled execution via `cron.job_run_details` and overdue-proposal queries.
   - Inspect `storage.objects` policies in Supabase Dashboard if an explicit restrictive policy on top of default-deny RLS is desired.
