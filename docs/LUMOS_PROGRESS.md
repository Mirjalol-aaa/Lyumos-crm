# LUMOS CRM — Engineering Progress & Architecture Log

Last Updated: 2026-12-25 (Asia/Tashkent)
Active Branch: `main` (`bf42667` + local workspace upgrades)
Remote Target: `https://github.com/Mirjalol-aaa/Lyumos-crm.git` / `https://mirjalol-aaa.github.io/Lyumos-crm/#/`

---

## 1. Environment & Verification Snapshot

- **Runtime & Tooling:** Node `v22.13.1`, npm `11.1.0`, `gh 2.97.0`, `supabase` CLI not installed locally.
- **Tech Stack:** React `19.0.1`, TypeScript `~5.8.2`, Vite `^6.2.3`, Tailwind CSS `@tailwindcss/vite` `^4.1.14`, `@supabase/supabase-js` `^2.112.2`, `recharts`, `jspdf`, `xlsx`, `canvas-confetti`, `lucide-react`.
- **Latest Verified Command Results (after final code edit):**
  - `npm test` (`node --experimental-strip-types --test "tests/*.test.ts"`): **PASS — exit `0`, 9/9 tests passed, 0 failed, 0 skipped**.
  - `npm run lint` (`tsc --noEmit`): **PASS — exit `0`**.
  - `npm run build` (`tsc --noEmit && vite build`): **PASS — exit `0`**, `2652` modules transformed in `15.78s`.
  - `dist/index.html`: `3275` bytes; uses GitHub Pages-compatible relative `./assets/*` and `./manifest.json` / `./favicon.ico` references.
  - Static security/dialog scan across `src/`:
    - Remaining `alert()` / `confirm()` / `window.alert` / `window.confirm`: **0 files** (`[]`).
    - Remaining hardcoded test passwords (`student123`, `teacher123`, `lumos2025`): **0 files** (`[]`).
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
| **Phase 8** | Production build (`dist/`), CI/CD workflow (`.github/workflows/deploy.yml`), live GitHub Pages deployment | Build & workflow ready; live push/deploy blocked on GitHub repo authorization & Secrets |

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
- `src/types/lms.ts`: Added `'parent'` role plus optional `studentIds` and `branchId` fields.
- `src/context/LMSContext.tsx`, `src/pages/auth/AdminTeacherLogin.tsx`, `StudentLogin.tsx`: Migrated session hydration and sign-in to `supabase.auth` + `public.profiles` (normalizing UUIDs to business codes via `teachers(code)` / `students(code)`), purged legacy credential caches, locked non-admin role/profile switching.
- `src/services/lmsService.ts`: Wired lessons, homework tasks, and homework submissions directly to Supabase tables with explicit error propagation.
- `src/pages/student/StudentDashboardPage.tsx`, `src/pages/teacher/TeacherDashboardPage.tsx`, `src/pages/parent/ParentDashboardPage.tsx` (new), `src/App.tsx`: Locked non-admin switchers, removed fabricated percentage defaults, added parent portal scoped to `currentUser.studentIds`, fixed portal hash routes.
- `src/components/modals/ImportStudentsModal.tsx`: Removed leftover `student123` credential assignment, replaced 6 `alert()` calls with inline error feedback, kept i18n cancel label.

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

## 5. Production Cutover Blockers & Next Operator Actions

Live database changes, Edge Function secret configuration, and remote `git push` / live GitHub Pages deployment require platform credentials and explicit owner approval:

1. **Apply Additive SQL Migration:** Review and execute `supabase/migrations/20260910000000_branches_roles_rls_upgrade.sql` in the Supabase SQL Editor (non-destructive).
2. **Provision Supabase Auth Users & Profiles:** Create real `auth.users` accounts for admins, branch managers, teachers, students, and parents, and populate matching `public.profiles` rows (`role`, `branch_id`, `teacher_id`, `student_id`, `student_ids`).
3. **Cut Over Strict Production RLS:** After all accounts are provisioned in `profiles`, remove legacy `anon_all_*` policies and tighten `authenticated_all_access` policies using `public.lumos_current_profile()` so role and branch isolation is enforced at the database layer.
4. **Deploy Edge Functions & Secrets:** Deploy `create-payme-transaction`, `create-click-invoice`, `payme-webhook`, `click-webhook`, and `ai-assistant`, and configure `PAYME_SECRET_KEY`, `PAYME_MERCHANT_ID`, `CLICK_SECRET_KEY`, `CLICK_SERVICE_ID`, `CLICK_MERCHANT_ID`, `GEMINI_API_KEY` (and optional `TELEGRAM_BOT_TOKEN` / Eskiz credentials).
5. **Configure GitHub Secrets & Deploy:** Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in GitHub Repository Secrets, review local diffs (`git status`), push `main`, and verify `.github/workflows/deploy.yml` publishes cleanly to `https://mirjalol-aaa.github.io/Lyumos-crm/#/`.
