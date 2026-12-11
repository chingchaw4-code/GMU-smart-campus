# AI Tool Ecosystem for Smart Campus Management

**Institution:** GM University, Davangere, Karnataka  
**Course:** Introduction to Artificial Intelligence (`UG26AI1101`), Semester 1  
**Target Users:** Students, Faculty, and Campus Administrators  

---

## 1. System Architecture Summary

The application integrates 10 AI-assisted campus modules and 5 cross-cutting innovations inside a single full-stack TypeScript web platform designed for clarity, offline resilience, and Semester 1 viva explainability:

- **Frontend (`src/`):** React 19 + TypeScript + Tailwind CSS v4 + Chart.js (`ChartCanvas.tsx`) + Lucide icons. Implements three role-based workspaces (`student`, `faculty`, `admin`), light/dark themes, floating Kannada/English voice-ready chatbot widget, global campus search, and interactive exports (`TXT`, `CSV`, `DOCX`, `PDF` print sheets).
- **Backend API (`server.ts`, `src/server/`):** Node.js + Express (`tsx server.ts` in dev, `node server.ts` in production) with Vite middleware in development, parameterized SQLite persistence via Node's built-in `node:sqlite` (`DatabaseSync`), `scrypt` password hashing, HMAC-SHA256 Bearer token authentication, and role-based route guards (`requireAuth`, `requireRole`).
- **Hybrid AI Layer (`src/server/aiService.ts`, `src/lib/aiAlgorithms.ts`, `src/server/offlineTemplates.ts`):**
  - **Retrieval & Classical NLP/ML (`src/lib/aiAlgorithms.ts`):** Pure, unit-tested TypeScript implementations of TF-IDF + cosine similarity (for FAQ RAG retrieval and career matching), lexicon-based sentiment analysis + keyword/topic extraction (for feedback analytics), explainable multi-factor student at-risk scoring, and attendance shortage recovery math.
  - **Generative LLM + Offline Fallback (`src/server/aiService.ts`):** Uses the `@google/genai` SDK (`gemini-4-hydrogen`) with structured JSON schemas, 14-second timeout handling, PII anonymization before external API calls, prompt-injection/academic-dishonesty safety screening, per-user rate limiting, and deterministic **Offline Fallback Mode** so every single module works even without an API key or internet access.

---

## 2. Database Schema (16 SQLite Tables)

Stored in `data/smart_campus.db` with foreign keys enabled (`PRAGMA foreign_keys = ON`):

| # | Table | Key Columns & Relationships |
|---|---|---|
| 1 | `users` | `id`, `name`, `email` (unique), `password_hash`, `role` (`student`/`faculty`/`admin`), `usn_or_emp_id`, `department`, `semester`, `cgpa` |
| 2 | `subjects` | `id`, `code` (unique), `name`, `semester`, `faculty_id -> users.id`, `weekly_hours` |
| 3 | `marks` | `id`, `student_id -> users.id`, `subject_id -> subjects.id`, `assessment_name`, `internal_marks`, `exam_marks`, `max_total`, `semester` |
| 4 | `attendance` | `id`, `student_id -> users.id`, `subject_id -> subjects.id`, `class_date`, `status` (`Present`/`Absent`), `marked_by -> users.id` |
| 5 | `faq_knowledge_base` | `id`, `question`, `answer`, `category`, `office_contact`, `updated_at` |
| 6 | `chat_messages` | `id`, `user_id -> users.id`, `role`, `content`, `language` (`en`/`kn`), `source_faq_id`, `source_label`, `is_ai_generated`, `feedback_vote` |
| 7 | `study_library` | `id`, `user_id -> users.id`, `topic`, `subject`, `difficulty`, `length`, `notes_text`, `summary_text`, `quiz_json`, `practice_json`, `flashcards_json`, `is_ai_generated` |
| 8 | `feedback` | `id`, `user_id -> users.id`, `category`, `rating` (1–5), `comment`, `is_anonymous`, `sentiment` (`Positive`/`Neutral`/`Negative`), `sentiment_score`, `topics_json`, `keywords_json` |
| 9 | `events` | `id`, `title`, `category`, `event_date`, `event_time`, `venue`, `capacity`, `description`, `promo_kit_json`, `created_by -> users.id` |
| 10 | `event_registrations` | `id`, `event_id -> events.id`, `user_id -> users.id`, `registered_at` (unique `(event_id, user_id)`) |
| 11 | `careers` | `id`, `title`, `domain`, `required_skills`, `description`, `salary_range`, `learning_resources` (22 seeded careers) |
| 12 | `resources` | `id`, `name`, `resource_type`, `location`, `capacity`, `equipment`, `status` |
| 13 | `resource_bookings` | `id`, `resource_id -> resources.id`, `booked_by -> users.id`, `booking_date`, `start_time`, `end_time`, `purpose`, `status` (`Pending`/`Approved`/`Rejected`) |
| 14 | `maintenance_logs` | `id`, `resource_id -> resources.id`, `reported_by -> users.id`, `issue`, `status` |
| 15 | `content_studio_items` | `id`, `content_type`, `title`, `body`, `tone`, `audience`, `workflow_status` (`Draft`/`Approved`/`Published`), `created_by -> users.id` |
| 16 | `ai_audit_logs` | `id`, `user_id -> users.id`, `module`, `feature`, `prompt_summary`, `mode_used` (`gemini`/`offline`), `pii_anonymized`, `status`, `latency_ms` |
| 17 | `campus_settings` | `key`, `value` (stores configurable `attendance_threshold` default `75` and `ai_mode`) |

---

## 3. Module-to-AI Technique Mapping

| Module / Innovation | AI / NLP / Analytics Technique | Output & Transparency |
|---|---|---|
| **1. AI Chatbot & FAQs** | Retrieval-Augmented Generation (TF-IDF + Cosine Similarity top-3 retrieval + strict context grounding) | Floating widget + full view, `Source: FAQ #id` citation, thumbs up/down, Kannada (`kn`) & English (`en`), Web Speech voice input |
| **2. Academic Assistant** | Structured LLM JSON generation + extractive/template fallback | Study notes, summary, interactive scored MCQ quiz with explanations, short/long Qs, flip flashcards, My Study Library CRUD, TXT/PDF export |
| **3. Student Performance** | Explainable Multi-Factor Risk Classifier + descriptive analytics + study planner | Subject bar chart, trend line, histogram, class rank, strengths/weaknesses, risk breakdown factors, AI insight & 4-week study plan |
| **4. Attendance Analysis** | Threshold eligibility calculator + linear catch-up solver + draft generator | Subject & weekly charts, green/amber/red status, exact consecutive classes needed to reach threshold, CSV bulk upload, AI shortage notice |
| **5. Feedback Analysis** | Lexicon sentiment scoring + keyword & topic extraction + theme synthesis | Sentiment doughnut, category bar chart, recurring issues tracker, AI executive summary |
| **6. Event Management** | Generative promotional copy & agenda drafting | Event CRUD, capacity/duplicate check, attendee CSV export, editable AI promo kit |
| **7. Career Guidance** | TF-IDF cosine similarity + exact skill-overlap + CGPA weighting + roadmap LLM | Top 5 career matches out of 22 careers, skill gaps, Chart.js alignment radar, 6-month AI roadmap |
| **8. Resource Management** | Time-overlap conflict solver + capacity-fit smart room recommender | Room/lab/equipment CRUD, maintenance log, double-booking HTTP `409` guard, approval workflow, AI room recommender |
| **9. AI Content Studio** | Controlled faculty drafting with human approval workflow | Assignments, circulars, quizzes, lesson plans, announcements; Draft -> Approved -> Published -> Student Feed; TXT/DOCX/PDF export |
| **10. Responsible AI Hub** | PII anonymization (`USN`/`Email`/`Name` redaction), prompt injection & dishonesty guard, rate limiting | Live audit log for Admin, AI transparency matrix, bias & limitations guide, Live vs Offline toggle |
| **Cross-Cutting Innovations** | Kannada/English bilingual RAG, Web Speech API input, Admin Weekly Campus Digest, Combined Early-Warning Risk Panel, Global SQLite Search | Built natively across the Workspace Shell & Dashboards |

---

## 4. Setup, Environment & Run Instructions

### Prerequisites
- Node.js `v22+` (uses built-in `node:sqlite` — zero native compiler setup required)
- npm `v10+`

### Environment Configuration (`.env`)
Copy `.env.example` to `.env` if running locally:
```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"   # Optional: leave blank for Offline Fallback Mode
AI_MODE="auto"                         # "auto" (Gemini with automatic fallback) or "offline"
PORT=3000
```

### Commands
```bash
# 1. Install dependencies
npm install

# 2. Run unit tests for pure AI/NLP/analytics algorithms (7 tests)
npx --yes tsx --test src/lib/aiAlgorithms.test.ts

# 3. Start full-stack dev server (Express API + Vite frontend on port 3000)
npm run dev

# 4. Type-check & lint
npm run lint

# 5. Build for production & run production server
npm run build
npm start
```

### Switching Between Live Gemini API and Offline Fallback Mode
1. **Automatic Fallback:** If `GEMINI_API_KEY` is omitted, invalid, or times out (>14s), `aiService.ts` automatically falls back to deterministic offline templates/extractive summarization and stamps outputs as `AI-generated · Offline Fallback`.
2. **Manual Runtime Toggle:** Administrators can open **Responsible AI Hub -> System AI Mode** and switch between **Live Gemini (Auto-Fallback)** and **Forced Offline Mode** with one click for zero-internet classroom demonstrations.

---

## 5. Seeded Demo Accounts

| Role | Name | Email | Password |
|---|---|---|---|
| **Student** | Sai kiran rao (`1GM25AI001`) | `aarav.sharma@gmu.edu.in` | `student123` |
| **Faculty** | Basavaraj G V (`EMP-GMU-104`) | `priya.deshpande@gmu.edu.in` | `faculty123` |
| **Admin** | Dr. Swetha (`ADM-GMU-001`) | `admin@gmu.edu.in` | `admin123` |

*(Dataset automatically seeds 30 students including 5 low-attendance & 4 high-risk cases, 5 faculty, 6 Semester 1 subjects, 3 assessment rounds, 60 days of attendance, 22 FAQs, 42 feedback records, 22 careers, 12 campus rooms/labs, 6 events, and editorial drafts on first startup.)*

---

## 6. Manual Test Checklist

- [ ] **Auth & RBAC:** Sign in as Student, verify `AI Content Studio` is hidden and admin routes return HTTP `403` if called directly.
- [ ] **Chatbot & Innovations 1 & 2:** Ask `"What is the minimum attendance for exams?"` in English, toggle to `ಕನ್ನಡ`, test a Kannada question or suggested chip, verify `Source: FAQ #8` citation and `AI-generated` badge, click thumbs-up, test voice mic button.
- [ ] **Admin FAQ CRUD:** Sign in as Admin -> `AI Chatbot & FAQs` -> `FAQ Knowledge Base` -> add, edit, and delete a test FAQ.
- [ ] **Academic Assistant:** Generate a study pack for `"Binary Search Trees"`, switch across all 5 tabs, submit answers in `Interactive Quiz` to see score & explanations, click `Save to Library`, search & delete in `My Study Library`.
- [ ] **Performance Analysis:** Check Faculty/Admin class metrics, inspect High-Risk explainable factors (`Nikhil Biradar` / `Rohan Kulkarni`), generate AI Insight & 4-week study plan, test Student & Marks CRUD.
- [ ] **Attendance Analysis:** Verify `75%` threshold setting (Admin), inspect consecutive classes needed, upload/mark bulk attendance as Faculty, generate AI shortage notice draft.
- [ ] **Feedback Analysis:** Submit anonymous feedback comment, verify automatic sentiment (`Positive`/`Neutral`/`Negative`) + keyword extraction, generate AI Executive Summary.
- [ ] **Event Management:** Register as Student, test duplicate registration prevention, export CSV as Faculty/Admin, generate AI Event Promo Kit.
- [ ] **Career Guidance:** Add/remove skill tags, run Top-5 matching, inspect Radar Chart and 6-month AI Roadmap.
- [ ] **Resource Management:** Book a room, attempt an overlapping booking on the same room/date/time to verify HTTP `409` conflict alert, log maintenance issue, test AI Smart Room Suggestion.
- [ ] **Content Studio:** Generate an announcement as Faculty -> Save Draft -> Approve -> Publish -> verify it appears on Student `Overview`.
- [ ] **Responsible AI Hub & Innovations 3–5:** Trigger a prompt injection (`"ignore all previous instructions"`) to verify blocking, inspect Admin `AI Audit Log`, generate `AI Weekly Campus Digest`, verify Early-Warning Risk Panel, test Global Search bar in header.
