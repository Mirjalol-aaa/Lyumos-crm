# LUMOS CRM — Engineering Progress & Architecture Log

Last Updated: 2026-12-30 (Asia/Tashkent)
Active Branch: `main` (`8afe9c7` + full security/RLS/webhook/frontend-bug hardening)
Remote Target: `https://github.com/Mirjalol-aaa/Lyumos-crm.git` / `https://mirjalol-aaa.github.io/Lyumos-crm/#/`

---

## 1. Environment & Verification Snapshot

- **Runtime & Tooling:** Node `v22.13.1`, npm `11.1.0`, `gh 2.97.0` (unauthenticated), `npx --no-install supabase 3.8.0` (no `SUPABASE_ACCESS_TOKEN`), `vercel` CLI not installed.
- **Tech Stack:** React `19.0.1`, TypeScript `~5.8.2`, Vite `^6.2.3`, Tailwind CSS `@tailwindcss/vite` `^4.1.14`, `@supabase/supabase-js` `^2.112.2`, `recharts`, `jspdf`, `xlsx`, `canvas-confetti`, `lucide-react`.
- **Latest Verified Command Results:**
  - `npm test` (`node --experimental-strip-types --test "tests/*.test.ts"`): **PASS — exit `0`, 21/21 tests passed (9 CRM utils + 12 Auth/RBAC, CORS allowlist, Click MD5 signature, payment return URL & Supabase key guard tests), 0 failed, 0 skipped**.
  - `npm run lint` (`tsc --noEmit`): **PASS — exit `0`**.
  - `npm run build` (`tsc --noEmit && vite build`): **PASS — exit `0`** (`vite.config.ts` blocks any `VITE_*` `sb_secret_`/`service_role` key; `dist/` 85-file scan and last 20-commit Git diff scan found 0 real leaked secrets).
- **Latest Hardening & DevOps Audit Additions (post-`8afe9c7`):**
  - Audited remote `vgdopenwvkoajbtumcwl` schema via read-only PostgREST probe: core CRM tables from `20250811` & `20260813` exist (`HTTP 200`), whereas `20260902` (`profiles`, `lessons`, `homework_tasks`, `homework_submissions`), `20260903` (`payment_transactions`), `20260910` (`branches`, `courses`, `applications`, `audit_logs`), and `20260915` (`auth_login_attempts`, RBAC) return **`HTTP 404` (NOT YET APPLIED)**.
  - Added [`supabase/migrations/20260916000000_rls_multi_tenant_hardening.sql`](../supabase/migrations/20260916000000_rls_multi_tenant_hardening.sql) (atomic brute-force lockout RPCs `lumos_check_and_lock_login`/`lumos_record_failed_login`/`lumos_clear_failed_login`, hardened `profiles` & `homework_submissions` anti-escalation triggers, strict branch-isolated least-privilege RLS across all 18 tables removing `anon_all_*` & `authenticated_all_access`, plus performance indexes) and made [`20260903000000_add_payment_transactions.sql`](../supabase/migrations/20260903000000_add_payment_transactions.sql) idempotent.
  - Hardened all 7 Edge Functions + [`supabase/functions/_shared/security.ts`](../supabase/functions/_shared/security.ts): origin-allowlist CORS, `cf-connecting-ip`/`x-real-ip` preference + account-wide brute-force lockout, `is_active` check moved after password verification to block enumeration, removed client-writable `user_metadata` role trust, Click Complete (`action=1`) MD5 `merchant_prepare_id` compliance + Payme/Click idempotency + `timingSafeEqual` + `returnUrl` open-redirect validation, and sanitized error responses.
  - Fixed critical frontend bugs: moved redirect `useEffect` in [`src/App.tsx`](../src/App.tsx) above early returns (fixing React hooks order crash on login), scoped `<TelegramBotPoller />` strictly to active `admin` sessions, removed `user_metadata` role/ID trust from [`LMSContext.tsx`](../src/context/LMSContext.tsx), aligned default theme to `'light'` in [`CRMContext.tsx`](../src/context/CRMContext.tsx)/[`initialData.ts`](../src/data/initialData.ts), deduplicated concurrent `refreshData()`, fixed [`paymentGatewayService.ts`](../src/services/paymentGatewayService.ts) subpath `returnUrl` for GitHub Pages (`/Lyumos-crm/`), made `upsertSettings` throw on DB error in [`crmService.ts`](../src/services/crmService.ts), and removed cross-user `teachers[0]`/`students[0]`/`groups[0]` fallbacks across all teacher/student portal pages & sidebars.
  - **Vercel Env Finding:** `https://lyumos-crm.vercel.app/` and `https://lumosuz.vercel.app/` bundles confirmed missing `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`, causing the `"Supabase ulanmagan"` banner on Vercel.
- **Env Config:**
  - `.env.local` exists locally with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

---

## 2. Roadmap & Phase Status

| Phase | Scope | Status |
| :--- | :--- | :--- |
| **Phase 1** | Repository audit, baseline checks, and initial `docs/LUMOS_PROGRESS.md` | Done |
| **Phase 2** | Shared foundations: Lumos Light theme default (`#F8F6F2` / `#6F1028` / `#C89B3C`), pure `crmUtils.ts`, `DataLoader`/`Toast`/`NotificationDrawer`/`GlobalSearchModal`/`LogoutConfirmModal`, `Sidebar`/`Header`/`App` routing, awaited `CRMContext` mutations | Done |
| **Phase 3** | Auth/RBAC hardening (`LMSContext` via Supabase Auth + `profiles`, emptied `authCredentials.ts`, async login UIs), Supabase LMS persistence (`lmsService.ts`), fail-closed Payme/Click checkout & webhooks + `PaymentSuccessPage` verification, additive SQL migration (`20260910000000_branches_roles_rls_upgrade.sql`) | Done (Code complete; live DB apply & Edge Function deploy pending admin access) |
| **Phase 4** | Core modules wired to persisted data: `AdminOverviewPage`, `TeachersPage` + modals, `GroupsPage` + `AddGroupModal`, `StudentsPage` + `AddStudentModal` + `ImportStudentsModal` + `StudentProfileModal`, `AdminBranchesPage`, `AdminCredentialsPage`, `AdminApplicationsPage` + public registration/diagnostic modals | Done |
| **Phase 5** | `AdminSchedulePage` (live groups + conflict detection), `AttendancePage` / `TeacherAttendancePage`, `ReceivePaymentModal`, `ExpensesPage` + `AddExpenseModal`, `ReportsPage` + PDF/Excel exports, `AdminGradesPage`, `AdminHomeworkPage`, `AdminCoursesGroupsPage`, `AdminAuditSettingsPage` | Done |
| **Phase 6** | Portals & integrations: `TeacherDashboardPage`, `StudentDashboardPage` (locked role switchers), `ParentDashboardPage`, `StudentPaymentsPage`, `StudentRewardsPage`, `SettingsPage` UZS enforcement + token security notices, `aiService.ts` + `supabase/functions/ai-assistant` | Done (Edge Function deploy pending) |
| **Phase 7** | Unit tests (`tests/crmUtils.test.ts`), blocking dialog removal, static security scans, TypeScript strict check | Done |
| **Phase 8** | Production build (`dist/`), CI/CD workflow (`.github/workflows/deploy.yml`), live GitHub Pages deployment | `bc4aa62` live on GitHub Pages + Vercel; post-`bc4aa62` Edge Function hardening ready for push; live Supabase deploy requires owner `SUPABASE_ACCESS_TOKEN` |

---

## 3. Summary of Changes by Area

### Shared Utilities, Contexts & Foundations
- `src/lib/crmUtils.ts` (new): `formatUzs`, `cleanUzbekPhone`, `isValidUzbekPhone`, `normalizeDayToken`, `parseScheduleDays`, `parseTimeRangeMinutes`, `detectScheduleConflicts`, `calculateTeacherWeeklyHours`, `checkGroupCapacity`, `formatSupabaseError`, `calculateFinancialSummary`, `getTeacherStats`, `calculateReportByTimeframe`.
- `tests/crmUtils.test.ts` (new) + `package.json`: Added 9 Node 22 native unit tests covering currency formatting, Uzbek phone normalization, schedule/time parsing, teacher & room conflict detection, weekly hour aggregation, group capacity limits, financial/teacher stats, Postgres/RLS error translation, and timeframe reports.
- `index.html`, `public/manifest.json`: Switched default theme bootstrapper to Lumos Light (`#F8F6F2` background, `#6F1028` theme color).
- `src/components/common/DataLoader.tsx`, `NotificationDrawer.tsx`, `GlobalSearchModal.tsx`, `Toast.tsx`, `src/components/modals/LogoutConfirmModal.tsx`: Rebuilt in Lumos Light tokens; removed error suppression in `DataLoader.tsx`; fixed dead routes in `GlobalSearchModal.tsx`.
- `src/components/layout/Sidebar.tsx`, `Header.tsx`: Added `applications`, `attendance`, `expenses` navigation items and bound header profile/avatar display to authenticated user.
- `src/context/CRMContext.tsx`: Awaited Supabase mutations (`updateSettings`, `addStudent`, `addStudentsBulk`, `updateStudent`, `deleteStudent`, `recordPayment`, `addTeacher`, `updateTeacher`, `deleteTeacher`, `addGroup`, `updateGroup`, `deleteGroup`, `addExpense`, `updateExpense`, `deleteExpense`, `saveAttendance`, `markNotificationRead`, `clearAllNotifications`) prior to updating state; added group capacity and duplicate same-day payment checks; gated demo seeding behind `VITE_ENABLE_DEMO_SEED === 'true'`; removed silent fallback to `INITIAL_GROUPS`.

### Authentication, Security & Portals
- `src/data/authCredentials.ts`: Cleared `OFFICIAL_CREDENTIALS = []` (removed all client-side plaintext passwords).
- `src/types/lms.ts`: Added `DbUserRole` (`super_admin`, `admin`, `manager`, `teacher`, `student`, `parent`), `ManagedUserRecord`, `username`, `branchIds`, `isActive`, and `mustChangePassword`.
- `src/lib/authUtils.ts` (new) + `tests/authUtils.test.ts` (new): Pure username normalization/validation, internal auth email builder (`@users.lumos.local`), password strength verification, strict role resolution (never silently downgrades missing/unknown roles to `student`), portal scope gating, hierarchical manager/branch RBAC checks, and CSPRNG temp password generation.
- `supabase/functions/auth-login/index.ts` (new): Server-side username/phone/email + password login via Supabase Auth (`service_role` lookup only on server), `auth_login_attempts` brute-force lockout (5 attempts -> 15 min lock), active-status enforcement, portal-scope checks, `last_login_at` update, and `'LOGIN'` audit logging.
- `supabase/functions/admin-users/index.ts` (new) + `src/services/adminUsersService.ts` (new): Authenticated JWT + RBAC-enforced server endpoint for creating username-based accounts (without requiring Gmail), editing usernames/roles/branches/entity links, activating/blocking (`is_active` + Auth ban), resetting temporary passwords without email (`must_change_password`), and safe deletion.
- `supabase/migrations/20260915000000_username_auth_and_rbac.sql` (new): Non-destructive migration adding `profiles.username` (unique index), `branch_ids`, `is_active`, `must_change_password`, `last_login_at`, `auth_login_attempts` (server-only RLS), non-destructive backfill for legacy admin UUID `2579a451-f91c-4a0f-ab0b-33eccb8d9006`, anti-privilege-escalation `BEFORE UPDATE` trigger on `profiles`, and role/branch-scoped policies on `profiles`, `lessons`, `homework_tasks`, and `homework_submissions`.
- `src/components/auth/UsernameLoginShell.tsx` (new), `ForcePasswordChangeModal.tsx` (new), `src/pages/auth/AdminTeacherLogin.tsx`, `StudentLogin.tsx`: Switched login screens from forced Gmail/email (`Xodimlar kirishi`) to username (`Login`) + password with show/hide toggle, email-free password recovery guidance, and first-login temporary password update modal.
- `src/pages/admin/AdminCredentialsPage.tsx`: Rebuilt from localStorage mock array to live Supabase user/login/role/branch/block/reset-password administration via `admin-users` Edge Function.
- `src/context/LMSContext.tsx` & `src/context/CRMContext.tsx`: Migrated sign-in to `auth-login` + `supabase.auth.setSession`, purged legacy caches, gated private CRM/LMS fetching on active authenticated sessions (`onAuthStateChange` reload on sign-in, clear on sign-out).
- `src/components/layout/Sidebar.tsx`, `Header.tsx`, `src/pages/public/LandingPage.tsx`, `src/App.tsx`: Updated sidebar/header identity labels (`@username` + role), fixed parent portal links, redirected signed-in users away from `#/login`, added `ForcePasswordChangeModal`, and loaded `ParentDashboardPage` cleanly.

### CRM & LMS Modules
- `src/pages/GroupsPage.tsx`, `src/components/modals/AddGroupModal.tsx`: Lumos Light redesign, `so‘m` currency formatting, validation, sorting/filtering, `ConfirmDialog`.
- `src/pages/TeachersPage.tsx`, `src/components/modals/AddTeacherModal.tsx`, `EditTeacherModal.tsx`: Wired to live `useCRM().teachers` + `getTeacherStats` + `ConfirmDialog`.
- `src/pages/StudentsPage.tsx`, `src/components/modals/AddStudentModal.tsx`, `src/components/common/StudentProfileModal.tsx`, `src/pages/admin/AdminStudentsHubPage.tsx`: Capacity checks, Uzbek phone validation, awaited mutations, `ConfirmDialog` for deletes, inline validation errors (zero `alert`/`confirm`).
- `src/pages/admin/AdminOverviewPage.tsx`: Real KPIs from `useCRM()`, `joinedDate` enrollment chart, subject donut chart, overdue student list, notification feed, and AI operational summary widget.
- `src/pages/admin/AdminSchedulePage.tsx`: Live group timetable grid with `detectScheduleConflicts` warnings and inline schedule editing via `updateGroup`.
- `src/pages/admin/AdminBranchesPage.tsx`, `AdminCredentialsPage.tsx`: Connected `AdminBranchesPage` to `CRMContext` branches and clarified local/auth state cleanly.
- `src/pages/admin/AdminApplicationsPage.tsx`, `src/components/modals/MultiStepRegisterModal.tsx`, `DiagnosticTestModal.tsx`: Connected public intake and admin lead management to Supabase `applications` table (removed fake success/enroll stubs).
- `src/pages/admin/AdminHomeworkPage.tsx`: Replaced hardcoded `INITIAL_ASSIGNMENTS` with `useLMS().homeworkTasks` & `submissions` + `useCRM().groups`/`teachers`/`students` + submission drawer + `ConfirmDialog` delete, Lumos Light UI.
- `src/pages/admin/AdminCoursesGroupsPage.tsx`: Fixed `$250000` -> `so‘m` currency bug, computed real active matching groups from `useCRM().groups`, converted lines 106–260 to Lumos Light UI with transparent template notice.
- `src/pages/admin/AdminGradesPage.tsx`: Replaced hardcoded mock students (`Azizbek` etc.) and fabricated test scores with live metrics computed from `students`, `groups`, `attendanceRecords`, and graded `submissions`, Lumos Light UI.
- `src/pages/admin/AdminAuditSettingsPage.tsx`: Replaced fake `INITIAL_AUDIT_LOGS` (`Dr. Alexander Wright`, `$180`) with real Supabase `audit_logs` query + explicit migration-pending notice when unprovisioned, wired template editor to `localStorage`, Lumos Light UI.
- `src/pages/student/StudentRewardsPage.tsx`: Replaced fake `340 Coins` / `Level 7` and `window.alert` with calculations from real attendance + graded submissions, inline banners, and explicit Beta notice, Lumos Light UI.
- `src/pages/AttendancePage.tsx`, `TeacherAttendancePage.tsx`, `TeacherLessonsPage.tsx`, `ExpensesPage.tsx`, `AddExpenseModal.tsx`, `ReceivePaymentModal.tsx`, `ReportsPage.tsx`: Replaced blocking dialogs with `ConfirmDialog` / inline state, awaited Supabase calls, wired `ReportsPage` to real `calculateReportByTimeframe` and real PDF/Excel exports.
- `src/pages/SettingsPage.tsx`: Enforced `UZS (so‘m)` defaults, awaited settings saves, added explicit security advisories under Telegram Bot Token and Eskiz SMS credential inputs recommending Supabase Edge Function Secrets for multi-user production.

### Payments, AI & Deployment Infrastructure
- `src/services/paymentGatewayService.ts`, `src/pages/student/StudentPaymentsPage.tsx`, `src/pages/payment/PaymentSuccessPage.tsx`, `PaymentFailedPage.tsx`: Stopped premature `recordPayment()` before checkout completion; moved checkout initialization to Supabase Edge Functions and verified transaction status against `payment_transactions` on `PaymentSuccessPage`.
- `supabase/functions/create-payme-transaction/index.ts`, `create-click-invoice/index.ts`, `payme-webhook/index.ts`, `click-webhook/index.ts`: Added student code -> UUID resolution, fail-closed secret env checks, and confirmed-payment sync to `public.payments`.
- `src/services/aiService.ts` (new), `supabase/functions/ai-assistant/index.ts` (new): Deterministic local operational analysis plus isolated Edge Function wrapper for server-side `GEMINI_API_KEY`.
- `supabase/migrations/20260910000000_branches_roles_rls_upgrade.sql` (new): Additive migration creating `branches`, `courses`, `applications`, `audit_logs`, nullable `branch_id` foreign keys, expanded `profiles.role` (`super_admin`, `manager`, `parent`) & `student_ids`, `lumos_current_profile()` helper, and baseline RLS policies.
- `.github/workflows/deploy.yml` (new): GitHub Actions CI/CD workflow running `npm ci`, `npm test`, `npm run lint`, `npm run build` (injecting `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` from repo secrets), and GitHub Pages upload/deploy.

---

## 4. Remaining Limitations & Known Follow-Ups

1. **Secondary Theme & Heuristic Pages Remaining in `src/`:**
   - `41` older files still retain optional Tailwind `dark:` classes (primarily secondary modals, shared UI primitives, `AttendancePage.tsx`, `ExpensesPage.tsx`, `PaymentsPage.tsx`, `SettingsPage.tsx`, `StudentsPage.tsx`, `AdminFinancePayrollPage.tsx`, `AdminTeachersWorkloadPage.tsx`, `AdminStudentsHubPage.tsx`, and teacher/student lesson/homework views), and `StudentProfileModal.tsx` still uses a dark card body layout. App boot defaults to Lumos Light (`#F8F6F2`).
   - `AdminTeachersWorkloadPage.tsx` still uses deterministic index heuristics for `avgGradingTurnaroundHours` / `studentRetentionRate` and fixed `groups.length * 6` weekly hours instead of `calculateTeacherWeeklyHours`; `AdminFinancePayrollPage.tsx` computes teacher payroll using a fixed 50% fee-share rule.
   - `DashboardPage.tsx` is a legacy file not routed in `Sidebar.tsx` (`AdminOverviewPage.tsx` serves as the live dashboard).
2. **Client-Side Notification Transports:**
   - `telegramService.ts` and `eskizSmsService.ts` still perform requests from the browser when an administrator enters keys in `SettingsPage.tsx`. Moving these calls into Supabase Edge Functions is recommended before multi-user production rollout.
3. **Runtime Browser Verification Not Performed:**
   - Unit tests, TypeScript check (`tsc --noEmit`), and Vite production build succeeded, while interactive live browser clicks against a running Supabase project and Edge Functions have not been executed in this environment.

---

## 5. Production Cutover & Deployment Steps

1. **Apply Additive SQL Migrations in Order (Supabase SQL Editor):**
   - Ensure `20260902000000_add_lms_and_roles.sql` and `20260910000000_branches_roles_rls_upgrade.sql` are applied.
   - Apply `supabase/migrations/20260915000000_username_auth_and_rbac.sql` (non-destructive; adds `username`, `is_active`, `must_change_password`, `auth_login_attempts`, privilege trigger, and role-scoped RLS).
2. **Deploy New Auth & Existing Edge Functions (`supabase functions deploy`):**
   - Deploy `auth-login` and `admin-users` alongside `create-payme-transaction`, `create-click-invoice`, `payme-webhook`, `click-webhook`, `ai-assistant`.
   - Ensure `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, plus payment/AI secrets are configured in Supabase Edge Function Secrets.
3. **Seed/Verify First Super Admin Account:**
   - Ensure your admin account exists in Supabase **Authentication -> Users** (matching UUID `2579a451-f91c-4a0f-ab0b-33eccb8d9006` or set its `profiles` row `role = 'super_admin'`, `username = 'Mirjalol'`, `is_active = true`). Log in via `#/login` using username + password and provision manager/teacher/student/parent logins in `Foydalanuvchilar`.
4. **Tighten Legacy Core CRM Table Policies (After Profiles Provisioned):**
   - Drop legacy `anon_all_*` policies across `teachers`, `groups`, `students`, `payments`, `attendance`, `expenses`, `notifications`, `calendar_events`, `center_settings` and enable `lumos_is_staff_or_manager(branch_id)` policies.
5. **Sync & Redeploy Hosting:**
   - Review `git status`, commit & push updated `main`, ensure `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` are set in GitHub Actions Secrets and Vercel Environment Variables, and deploy both GitHub Pages (switching Source to GitHub Actions or updating `gh-pages`) and Vercel Production.
