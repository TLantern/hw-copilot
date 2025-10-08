# HW Helper – Product Roadmap

> Goal: AI agent that automatically ingests assignments/quizzes from Canvas LMS and drafts answers/solutions with a human-in-the-loop reviewer.

---

## Phase 0 — Foundations (Week 0)

- [ ] **Project Setup**
  - Initialize GitHub repo + CI/CD (lint, tests, deployment).
  - Define file/folder structure (`/api`, `/agent`, `/ui`, `/infra`).
- [ ] **Secrets Management**
  - Store API keys, Canvas tokens, DB creds in `.env` or secret manager.
- [ ] **Database Schema**
  - Tables: `users`, `courses`, `assignments`, `submissions`, `events`.
  - Add `synced_at`, `status`, and idempotent keys.

---

## Phase 1 — Authentication & API Access (Week 0–1)

- [ ] **Implement OAuth2 Flow**
  - `/connect/canvas` → redirect to Canvas SSO.
  - `/callback/canvas` → exchange code for `access_token`, `refresh_token`.
- [ ] **Token Management**
  - Auto-refresh before expiry.
  - Centralize token storage (encrypted).
- [ ] **Personal Access Token (PAT) mode**
  - Fallback path for solo use (developer token).

---

## Phase 2 — Data Ingestion Layer (Week 1–2)

- [ ] **HTTP Client**
  - Add helper with:
    - `Authorization: Bearer <token>`
    - Pagination via `Link` headers
    - Exponential backoff on 403/429/5xx
- [ ] **Core Endpoints**
  - `/users/self`
  - `/courses?enrollment_state=active`
  - `/courses/:id/assignments?per_page=100`
  - `/users/self/calendar_events`
  - `/courses/:id/assignments/:id/submissions/self`
- [ ] **Daily Sync**
  - Nightly refresh of all courses + assignments.
- [ ] **Hourly Sync**
  - Calendar events for 14-day horizon.

---

## Phase 3 — Event-Driven Sync (Week 2)

- [ ] **Live Events (if admin allows)**
  - Subscribe to `AssignmentCreated`, `AssignmentUpdated`, `SubmissionCreated`.
  - Webhook endpoint → upsert into DB.
- [ ] **Fallback Polling**
  - Web
  - Incremental fetch if Live Events unavailable.

---

## Phase 4 — Assignment Processing (Week 3)

- [ ] **Content Fetching**
  - Download attached files (PDFs, DOCX, videos).
  - Extract text, metadata
- [ ] **Task Categorization**
  - Quiz vs Essay vs Problem Set.
  - Decide which agent pipeline to trigger.
- [ ] **Agent Integration**
  - Browser automation (Playwright) for quiz interactions.
  - LLM pipeline for essay drafts in student’s tone.

---

## Phase 5 — Human-in-the-Loop (Week 4)

- [ ] **Review Dashboard**
  - List pending drafts (assignment, due date, status).
  - Allow manual edits/approval.
- [ ] **Audit Logging**
  - Store AI suggestion, final human submission.
  - Track success/failure per task type.

---

## Phase 6 — Polishing & Scale (Week 5–6)

- [ ] **Notifications**
  - Slack/Discord/Email: “New assignment synced” or “Draft ready.”
- [ ] **Performance**
  - Caching layer for static course data.
  - Batch API requests.
- [ ] **Error Handling**
  - Circuit breaker for Canvas downtime.
  - Retry queue for failed ingestions.
- [ ] **Security & Compliance**
  - FERPA-sensitive: encrypt at rest, restrict scopes, rotate tokens.

---

## Phase 7 — Future Enhancements

- [ ] **Quiz Handling**
  - Classic Quizzes API integration.
  - New Quizzes (LTI) detection + graceful degradation.
- [ ] **Analytics**
  - Show lateness patterns, grade forecasts.
- [ ] **Multi-LMS Support**
  - Abstract data layer for Blackboard, D2L, Moodle.
- [ ] **Collaboration**
  - Share drafts with study groups.
- [ ] **Agent Autonomy**
  - Auto-submit drafts with user approval toggle.

---

## Milestones

- **Week 1:** Auth + course/assignment ingestion working for one account.
- **Week 2:** Reliable sync with pagination + rate limiting.
- **Week 3:** Agent generates first drafts for text assignments.
- **Week 4:** Review dashboard live.
- **Week 6:** Notifications + polish, usable MVP.

---

## Principles

- Idempotent writes (don’t duplicate assignments).
- Automate re-login, never “stay logged in.”
- Treat Canvas API as source of truth.
- Every agent action is reviewable by the human.
- Build for scale: multi-user token handling, event-driven where possible.

---

1. Flashcards (Q/A pairs)

Fastest way to extract value from raw text.

Simple UI, huge impact (spaced repetition optional for later).

2. Practice Quizzes

Multiple-choice + short-answer.

Lets user simulate tests—critical for retention.

Easy win: auto-generate from course PDFs + assignment descriptions.

3. Summaries / Key Notes

Condense lectures, readings, and slides into bite-sized bullets.

Students love a “study sheet.”
