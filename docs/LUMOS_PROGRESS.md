# LUMOS CRM — Engineering Progress & Architecture Log

Last Updated: 2026-12-30 (Asia/Tashkent)
Active Branch: `main` (post-`e4c8f12`)
Remote Target: `https://github.com/Mirjalol-aaa/Lyumos-crm.git` / `https://mirjalol-aaa.github.io/Lyumos-crm/#/` / `https://lyumos-crm.vercel.app/#/`

---

## 1. Environment & Verification Snapshot

- **Live Supabase Project:** `vgdopenwvkoajbtumcwl` (`https://vgdopenwvkoajbtumcwl.supabase.co`), **ACTIVE & HEALTHY**.
  - Remote migrations applied cleanly via Supabase MCP (non-destructive, zero rows lost; preserved `teachers=3, groups=2, students=3, payments=36, attendance=5, users=1`):
    - `20261230102514_add_lms_and_roles`
    - `20261230103217_add_payment_transactions`
    - `20261230103609_branches_roles_rls_base`
    - `202612301038xx_harden_grants_triggers_fk_indexes`
  - Seeded `public.profiles` row for legacy admin `2579a451-f91c-4a0f-ab0b-33eccb8d9006` (`admin@lyumos.uz`) with `username = 'mirjalol'`, `role = 'admin'`, `is_active = true`.
  - All 7 Supabase Edge Functions **DEPLOYED & ACTIVE** (`verify_jwt: false`, internal `userClient.auth.getUser()` / provider signature validation + `_shared/security.ts`):
    - `auth-login`, `admin-users`, `ai-assistant` (v2), `create-payme-transaction` (v2), `create-click-invoice` (v2), `payme-webhook`, `click-webhook`.
- **Live Hosting Status:**
  - **Vercel (`lyumos-crm` & `lumosuz`):** Added `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` (`sb_publishable_...`) to `lyumos-crm` (`prj_DCNF5pDNIzt6veYlE08ulOYIz1C6`, `saytama879-6513` team) across Production/Preview/Development and deployed `https://lyumos-crm.vercel.app/`. `lumosuz` (`https://lumosuz.vercel.app/`) belongs to a separate inaccessible Vercel account (`GET /v9/projects/lumosuz` returned `404`), and its live bundle is still missing `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` (`exact_url=False, exact_pub_key=False`).
  - **GitHub Pages (`https://mirjalol-aaa.github.io/Lyumos-crm/`):** Browser verification caught GitHub Actions secret `VITE_SUPABASE_URL` ending in `/rest/v1/`, causing `auth-login` calls to hit `/rest/v1/functions/v1/auth-login` (HTTP 404). Fixed defensively in `normalizeSupabaseUrl()` (`src/lib/authUtils.ts` + `src/lib/supabase.ts`).
  - **Performance & Reliability Audit:** Eliminated duplicate startup `profiles` + LMS queries in `LMSContext.tsx` (`refreshLmsInFlightRef`, skipping duplicate `INITIAL_SESSION` and unchanged-user `TOKEN_REFRESHED`), prevented `TelegramBotPoller` interval thrashing in `src/App.tsx`, and added deterministic `.limit()` caps on `crmService.ts`, `lmsService.ts`, and `AdminApplicationsPage.tsx`.
- **Remaining Owner / Manual Actions:**
  1. Run the SQL Editor cleanup snippet (in Section 5 below) once in Supabase SQL Editor to drop `profiles_role_check` (enabling `'super_admin'`, `'manager'`, `'parent'`), promote `'mirjalol'` to `'super_admin'`, and drop legacy duplicate `*_admin_access` / `lyumos_admin_all` / `Allow authenticated read payment_transactions` policies.
  2. Configure Edge Function Secrets for optional integrations (`GEMINI_API_KEY`, `PAYME_MERCHANT_ID`, `PAYME_SECRET_KEY`, `CLICK_SERVICE_ID`, `CLICK_MERCHANT_ID`, `CLICK_SECRET_KEY`) when activating AI / Payme / Click.
  3. Enable Leaked Password Protection (HaveIBeenPwned) in Supabase Auth Settings.
  4. Optional hygiene: remove trailing `/rest/v1/` from GitHub Repository Secret `VITE_SUPABASE_URL` (`https://vgdopenwvkoajbtumcwl.supabase.co`).
- **Env Config:**
  - `.env.local` exists locally with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

---

## 2. Roadmap & Phase Status

| Phase | Scope | Status |
| :--- | :--- | :--- |
| **Phase 1** | Repository audit, baseline checks, and initial `docs/LUMOS_PROGRESS.md` | Done |
| **Phase 2** | Shared foundations: Lumos Light theme default (`#F8F6F2` / `#6F1028` / `#C89B3C`), pure `crmUtils.ts`, `DataLoader`/`Toast`/`NotificationDrawer`/`GlobalSearchModal`/`LogoutConfirmModal`, `Sidebar`/`Header`/`App` routing, awaited `CRMContext` mutations | Done |
| **Phase 3** | Auth/RBAC hardening (`LMSContext` via Supabase Auth + `profiles`, emptied `authCredentials.ts`, async login UIs), Supabase LMS persistence (`lmsService.ts`), fail-closed Payme/Click checkout & webhooks + `PaymentSuccessPage` verification, additive SQL migrations | Done (Live DB additive migrations + all 7 Edge Functions deployed) |
| **Phase 4** | Core modules wired to persisted data: `AdminOverviewPage`, `TeachersPage` + modals, `GroupsPage` + `AddGroupModal`, `StudentsPage` + `AddStudentModal` + `ImportStudentsModal` + `StudentProfileModal`, `AdminBranchesPage`, `AdminCredentialsPage`, `AdminApplicationsPage` + public registration/diagnostic modals | Done |
| **Phase 5** | `AdminSchedulePage` (live groups + conflict detection), `AttendancePage` / `TeacherAttendancePage`, `ReceivePaymentModal`, `ExpensesPage` + `AddExpenseModal`, `ReportsPage` + PDF/Excel exports, `AdminGradesPage`, `AdminHomeworkPage`, `AdminCoursesGroupsPage`, `AdminAuditSettingsPage` | Done |
| **Phase 6** | Portals & integrations: `TeacherDashboardPage`, `StudentDashboardPage` (locked role switchers), `ParentDashboardPage`, `StudentPaymentsPage`, `StudentRewardsPage`, `SettingsPage` UZS enforcement + token security notices, `aiService.ts` + `supabase/functions/ai-assistant` | Done (`ai-assistant` Edge Function deployed; `GEMINI_API_KEY` secret optional) |
| **Phase 7** | Unit tests (`tests/crmUtils.test.ts`, `tests/authUtils.test.ts`), blocking dialog removal, static security scans, TypeScript strict check | Done |
| **Phase 8** | Production build (`dist/`), CI/CD workflow (`.github/workflows/deploy.yml`), live GitHub Pages & Vercel deployments | Live on GitHub Pages (`mirjalol-aaa.github.io/Lyumos-crm`) & Vercel (`lyumos-crm.vercel.app`) |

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
3. **Authenticated Dashboard Mutation Flows (Manual Credentials Required):**
   - Public login pages, role switches, invalid-login error handling (`401`), anon RLS blocking (`401` on private tables), and all 7 Edge Function endpoints were verified live. Authenticated in-portal CRUD clicks (creating students, grading homework, Payme/Click live transactions) require the owner's password and integration secrets.

---

## 5. Remaining Owner / Production Checklist

1. **One-Time Supabase SQL Editor Cleanup (to unlock `super_admin` / `manager` / `parent` roles & remove legacy duplicate policies):**
   Run the non-additive cleanup block in Supabase Dashboard -> SQL Editor (dropping `profiles_role_check`, updating `2579a451-f91c-4a0f-ab0b-33eccb8d9006` from `'admin'` to `'super_admin'`, and dropping legacy `*_admin_access` / `lyumos_admin_all` / `Allow authenticated read payment_transactions` / duplicate index `payments_student_month_unique`). Until then, `'mirjalol'` logs in cleanly with `'admin'` full privileges.
2. **Optional Integration Secrets (Supabase -> Edge Functions -> Secrets):**
   Configure `GEMINI_API_KEY`, `PAYME_MERCHANT_ID`, `PAYME_SECRET_KEY`, `CLICK_SERVICE_ID`, `CLICK_MERCHANT_ID`, and `CLICK_SECRET_KEY` when activating AI Assistant, Payme, or Click.
3. **Supabase Auth Security Setting:**
   Enable **Leaked Password Protection** in Supabase Dashboard -> Authentication -> Providers / Security.
4. **GitHub Secret Hygiene (Optional):**
   Clean `VITE_SUPABASE_URL` in GitHub Repository Secrets from `https://vgdopenwvkoajbtumcwl.supabase.co/rest/v1/` to `https://vgdopenwvkoajbtumcwl.supabase.co` (`normalizeSupabaseUrl()` already handles this automatically in code).
