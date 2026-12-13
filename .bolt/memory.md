# Project memory

## Product intent & audience

- "Mini Cookies" Agency Admin Portal + Creator (Model) Portal — internal admin tool plus creator-facing portal for a talent/creator agency; not public-facing.
- All 9 Admin sections complete: Dashboard, Statistics, Payouts, Schedule, Staff, Onboarding, Competitions, Library, Tasks.
- Model Portal complete: onboarding, streaming, off-platform, subscriptions, settings, competitions, credentials, library, meetings.
- `/model-overview` is the per-creator admin summary page: shows every item/setting/note/payout/upload a model enters anywhere in the Model Portal, with live sync on saves, cross-tab `storage` events, and window focus. Zero-omission standard: identity/onboarding, equipment/toys/space/outfits, boundaries & geo-blocks, schedule + platform setups, full content vault (browse/preview/download), off-platform & fan calls, subscriptions/PPV/custom orders, financials, notes/meetings/competitions, credentials/2FA, plus a collapsible **Raw Model Record Inspector** listing every raw key/value for the model.
- Audit fixes: model identifier binding normalized; agency revenue entries render on overview; competition pills show real titles; fan-call notes visible on admin side.
- `/model/credentials` ("Credentials Vault"): 5 Quick Links tiles; masked entries with Show/Hide/Copy; never store actual secrets.
- `/model/competitions` reads shared competitions data; persists joined state, claims, strategy notes; no fabricated runs/winners.
- `/model/library`: header + search + 6 tiles; 15 starter guides; full-screen mobile reader; `.txt` download; Save/Bookmark persisted.
- `/model/meetings`: schedule sheet, Meeting Type/Platform pills, date/time pickers, Upcoming/Past tabs, Reschedule/Complete/Cancel actions.
- **Onboarding page (`/onboarding`) fully redesigned (latest work):** header with "Welcome to Mini Cookies!" + live progress bar (X% complete, X of 6 steps), flips to "You are all set." at 100% after submit; support box removed. Step 1: 3 setup options; "Already Have Accounts"/"Mix" reveals multi-select pills for Streaming (Stripchat, Chaturbate, MyFreeCams + Other free-text) and Subscription (OnlyFans, Fansly + Other), optional per-platform handles. Step 2: 6-item checklist — stage name & @username; country + geo-block tag input; Government ID front/back/selfie uploads with thumbnails; 15-photo uploader (X/15 bar, removable thumbs); 15-SFW-video uploader with previews; 7-day rolling booking calendar (first-date driven, Wed→Tue if Wednesday, "Booked" badges, auto-advance to next unbooked day, edit/remove any day). Single pink Submit & Save button persists everything.
- Onboarding submit flows: name/username/country/geo-blocks → Model Settings (Settings is live source, bi-directional edits); photos/videos → streaming Vault; booked days → admin Schedule shifts + model bookings; roster badge jumps to 100% onboarded; all surfaced on `/model-overview` (geo-blocks, platforms, ID images, starter counts, booked week).
- Model drawer has "Viewing as" creator selector pill (Dashboard roster, Guest empty state). `/model/settings` drawer label: `Settings & Preferences`.
- Strictly no fabricated data — user-created records start zero/empty; derived figures from real data only.

## Brand personality & voice

- Minimalist, modern dark-mode SaaS aesthetic; crisp and understated.
- Wordmark "Mini Cookies." with trailing period accented in pink.

## Visual design & UX direction

- Palette: pure black (#000000) canvas; cards #0A0A0A / #111111 with thin borders; pink (#FF1493) accent for active states, primary actions, pills, progress bars; white primary text; gray (#888888) secondary. Do not alter the design system.
- **Model Portal UX standard:** mobile-first, single-column centered, generous padding; body 16–18px, headings 22–26px bold; controls ≥48–56px; no dense tables/tiny text.
- **Quick Links tile pattern** (off-platform, subscriptions, settings, competitions, credentials, library): header + 2-col mobile / 3-col desktop grid of dark tiles with rounded colored icon badges, bold title, 1-line subtitle; tiles open sub-views with `← Back`; strictly group by platform/category/status.
- Top header: Menu toggle + wordmark left; `Admin`/`Model` switcher pill + Logout right. Shared left drawer with pink active highlight; hosts Snapshot Export/Import/Reset controls.
- Admin page pattern: pink primary + secondary config action → filter bar → KPI row → breakdown/ledger cards → detail drawer/modal. `/model-overview` follows `/statistics` card-grid UI (no scattered drawers/extra sub-pages).
- Platform rosters: Streaming = Stripchat, Chaturbate, MyFreeCams + 2 optional; Off-Platform = WhatsApp, Telegram, Snapchat + 2; Subscription = OnlyFans, Fansly + 2; optional names sync via `minicookies_platform_config`.
- `/model/subscriptions`: 6 tiles (Subscription Vault, Scripts & PPV Flows, Custom Fan Orders, Feed & Promo Ideas, Page Notes & Rules, My Ideas).
- `/model/settings`: 5 tiles (Profile & Bio, Payout Method, Equipment/Toys & Space, Privacy & Boundaries, Notifications); big pink save buttons with saved-confirmation.
- `/model-overview` Content Vault: Category → Platform → Folder grouping, counts, category pills, per-folder search, type filters, breadcrumbs; previews (image render, inline video/audio, icon fallback); details modal; per-item/per-folder downloads.

## Decisions, constraints & rationale

- Stack: Vite + React, Tailwind, lucide-react, `@/` alias (per `.bolt/prompt`); React Router; `/` → `/dashboard`; route-based role gating.
- **Repo-backed JSON snapshot system:** `src/data/projectSnapshot.json` is primary baseline for all non-media data. Zero Supabase/network/`.env`. Session updates mirrored to `localStorage` (`minicookies_*`, per-creator); "Reset to Repo Snapshot" clears session changes. Snapshot store is a shared module (`getSnapshot()` with `.kv`/`.tables`) used by admin tables, all model-portal libraries, payout-stage/admin-notes helpers, onboarding tables.
- Null-safe helpers (`safeTrim`, `safeArr`, `safeObj`, `[]`/`{}` fallbacks) for all field access — snapshot load, model switching, rendering never throw.
- **Unified vault collector:** data-layer builder aggregates uploads from all three vaults for `/model-overview`'s Content Vault; new Model Portal features must register items with it.
- Download helper: real file for valid data/live URLs; expired session blob URLs fall back to clean `.json` metadata record with status feedback, zero crashes.
- **Payout sync:** `/model/settings` writes payout details in the exact shape `ModelStatistics.tsx` and `/model-overview` read; save gated on required fields; appears live.
- **File limit:** uploads >2.5 MB stay session-only previews (can't persist in browser storage); same limit across the portal; media previews via `URL.createObjectURL`.
- Dashboard (`Dashboard.tsx`) locked; roster (Sara, Amy) drives creator selectors. Never modify completed pages — add features via new files + drawer/router updates.
- Off-Platform folder structure (exact order): L1 platforms → L2: Morning/Daily/Night Selfies-Photos, Lifestyle Photos, Morning/Daily/Night Selfies-Videos, Lifestyle Videos, Voice Notes, then VIPs and Whales (L3: Photos, Videos, Custom Content, Voice Notes). Coaching Description bullets + expandable Detailed Description per folder.
- Sandbox resets can revert edited files — verify file state before re-applying edits; onboarding redesign typecheck and production build pass.

## Open questions & assumptions

- Assumed ID uploads and SFW videos require no external verification flow — handled locally only.
- Geo-block list is free-form tags; no canonical state/region list yet.
- Whether booked onboarding days should sync bidirectionally with Schedule edits (currently schedule admin can see shifts; conflict handling undefined).
- Sandbox persistence is session-scoped; production deployment/storage strategy still undecided.