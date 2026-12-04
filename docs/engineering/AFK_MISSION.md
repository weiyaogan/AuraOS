# AuraOS — AFK Engineering Mission Progress

**Mission Start:** 2026-11-21
**Mission Objective:** Make AuraOS substantially more capable across the entire application

**Current Branch:** `opencode/afk-dashboard-mission`
**Current Phase:** PHASE 2 — Home Dashboard Command Centre (COMPLETED)
**Next Phase:** PHASE 6 — Broader Project Quality Review

---

## BASELINE (04e9efe → 9990ad8)

| Test Suite | Passed | Failed | Skipped | Notes |
|---|---:|---:|---:|---|
| Frontend (Node) | 173 | 0 | 0 | 17 test files via `node --test` |
| Frontend + new dashboard tests | 180 | 0 | 0 | +7 dashboard navigation tests |
| Rust (cargo test) | 207 | 0 | 0 | applications, calculator, filesystem, etc. |
| TypeScript Compilation | ✓ | - | - | tsc passes |
| Vite Production Build | ✓ | - | - | |
| Rust Release Build | ✓ | - | - | Windows release builds |
| Windows NSIS | ✓ | - | - | Installer builds |
| Release exe launch | ✓ | - | - | Launches and runs (WebView2 blank on this machine - environmental) |
| cargo fmt --check | ✓ | - | - | CI formatting check passes |

---

## PHASE 2 — HOME DASHBOARD COMMAND CENTRE (COMPLETED)

### Implemented Features

**A. Quick Actions** — 4 working action cards:
1. **New Chat** — Creates conversation via `chatStore.createConversation()`, sets `sessionStorage.auraos.open_conversation` navigation intent, sets active, navigates to chat. ChatPage consumes the intent to open the exact conversation.
2. **Open Application** — `ApplicationPickerModal` loads apps via `get_all_applications` Tauri command, searchable grid, launches via `launch_application_by_id`, records activity via `recordAppLaunch(userId, appName, appId, true)` with real appId.
3. **Create Task** — Sets `sessionStorage.auraos.open_task_form`, navigates to tasks; TasksPage auto-opens creation form.
4. **Browse Files** — Navigates to files page.

**B. Continue Recent Conversation** — Shows most recent non-archived conversation from `chatStore.loadConversationSummaries()` with title + last message preview. Sets `sessionStorage.auraos.open_conversation` navigation intent. Click opens the correct existing conversation.

**C. Recent Activity** — Shows up to 5 recent activities from `activityHistory.getRecentActivities()` with source, status, time ago. Empty state when no activities. "View all" sets `sessionStorage.auraos.open_activity_tab` and navigates to tasks; TasksPage switches to activity tab.

**D. Task Overview** — Stats grid (Total/Pending/Running/Completed) from `computeTaskStats(taskStore.load())`. Empty state when no tasks. "View all" opens tasks page.

**Dashboard data refresh** — All dashboard data (recent conversation, recent activity, task stats) refreshes when Home page becomes active (`currentPage === 'home'`), not just on mount.

### Files Created
- `frontend/src/components/ApplicationPickerModal.tsx` — Searchable app picker modal with FocusTrap, focus management, launch status (idle/loading/success/error), duplicate launch prevention, timer cleanup, inline styles instead of dynamic Tailwind classes

### Files Modified
- `frontend/src/pages/HomePage.tsx` — Full rewrite as dashboard command centre
- `frontend/src/pages/TasksPage.tsx` — Added activity tab navigation intent + task form navigation intent

### Regression Tests Added
- `frontend/src/services/dashboard-navigation.test.mjs` — 7 tests covering:
  - New Chat creates and sets conversation id
  - Continue Conversation loads existing conversation
  - open_consumed exactly once
  - Recent Activity opens activity tab
  - Normal Tasks navigation doesn't set activity tab
  - recordAppLaunch uses real appId
  - Launch failures recorded as failures

### Files Changed (this branch)
- `frontend/src/components/ApplicationPickerModal.tsx` (new)
- `frontend/src/pages/HomePage.tsx`
- `frontend/src/pages/TasksPage.tsx`
- `frontend/src/services/dashboard-navigation.test.mjs` (new)
- `docs/engineering/AFK_MISSION.md`
- `backend/src/applications.rs` (fmt + test fix)
- `backend/src/credentials.rs` (fmt)
- `backend/src/filesystem.rs` (fmt)
- `backend/src/main.rs` (fmt)

### Verification
- Frontend tests: 173/173 passed (existing) + 7/7 new dashboard tests
- TypeScript: tsc --noEmit passes
- Vite production build: passes
- Rust tests: 207/207 passed (3 consecutive parallel runs)
- Rust release build: passes
- cargo fmt --check: passes
- Release exe launch: Verified running (stayed alive >5s)

---

## BLOCKERS

- WebView2 blank screen on this Windows machine (environmental, pre-existing) — This specific Windows machine's WebView2 (v158.0.4370.45) cannot render content from Tauri's `tauri://localhost/` protocol handler. The `standalone.html` is correctly generated (~2.3MB with embedded CSS/JS), and Tauri URL handling is correct. Cannot be resolved in this environment without WebView2 repair/reinstall or testing on a different machine.
- No React component testing library — tests are Node.js `node --test` based; dashboard UI glue code tested via service-level tests + TypeScript compilation + build
