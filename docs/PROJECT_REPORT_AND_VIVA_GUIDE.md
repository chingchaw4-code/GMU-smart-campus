# Project Report & Viva Preparation Guide
**Project Title:** AI Tool Ecosystem for Smart Campus Management  
**Institution:** GM University, Davangere, Karnataka  
**Course:** Introduction to Artificial Intelligence (`UG26AI1101`) — Semester 1  

---

## 1. 5-Minute Live Demo Script

### Minute 0:00 – 0:45 | Problem Statement & Architecture Introduction
- Start on the **Login Page** (`http://localhost:3000`).
- Explain the core problem: Universities currently scatter student queries, study tools, attendance alerts, feedback forms, career prep, and room bookings across disconnected portals and manual spreadsheets.
- Highlight the GM University campus showcase, 3 role-based portals, 10 integrated AI modules, and **Responsible AI** guardrails built in from day one.
- Mention the dual-engine AI design: **Live Gemini API** with automatic or one-click **Offline Fallback Mode** so demos never fail without Wi-Fi.

### Minute 0:45 – 2:00 | Student Experience (Innovations + Learning)
- Click **"Enter as Student"** (`Sai kiran rao · 1GM25AI001`).
- Show the Student Dashboard: personal attendance (`100%`), assessment average (`79.5%`), class rank (`#11`), subject performance chart, and faculty-published announcements.
- Open **Floating Campus Assistant**:
  - Ask *"What is the minimum attendance for exams?"* -> highlight the `AI-generated` badge and `Source: FAQ #8 (Exams)` RAG citation (TF-IDF + Cosine Similarity).
  - Toggle language to **ಕನ್ನಡ (Kannada)** -> click a Kannada chip -> show regional language accessibility and voice input button.
- Open **Academic Assistant**:
  - Enter *"Binary Search Trees"*, click **Generate Study Pack**, switch to **Interactive Quiz**, select answers, click **Submit Quiz Answers** to demonstrate scored instant feedback & explanations, and click **Save to Library**.
- Open **Career Guidance**:
  - Add skills (`Python`, `SQL`, `Statistics`), compute Top-5 Career Matches, show skill gaps and the Chart.js alignment radar.

### Minute 2:00 – 3:20 | Faculty Experience (Teaching & Analytics)
- Log out and click **"Enter as Faculty"** (`Basavaraj G V`).
- Open **Performance Analysis**: highlight the **Explainable At-Risk Predictor** (`Nikhil Biradar`, score `86/100 High Risk`) showing exact contributing factors (attendance shortage, internal marks average, negative feedback signals). Click **Generate AI Insight & Study Plan** (note PII anonymization).
- Open **Attendance Analysis**: show the red/amber/green shortage table and exact *"classes to attend continuously to reach 75%"* math; click **Draft Shortage Notice** to show human-in-the-loop faculty communication.
- Open **AI Content Studio**: generate a draft announcement, edit it on the canvas, save to queue, and click **Approve -> Publish to Student Feed**.

### Minute 3:20 – 4:30 | Administrator Experience & Governance
- Log out and click **"Enter as Admin"** (`Dr. Swetha`).
- On **Overview**, click **Generate Weekly Digest** (Innovation #3) and inspect the **Early-Warning Risk Panel** (Innovation #4).
- Type `"Seminar"` or `"Wi-Fi"` in the **Global Search Bar** (Innovation #5) to jump directly across students, events, FAQs, and rooms.
- Open **Resource Management**: attempt to book `Sir M. Visvesvaraya Seminar Hall` on `2026-12-12` `10:00–12:00` to trigger the live **HTTP 409 Double-Booking Conflict Guard**.
- Open **Responsible AI Hub**: toggle between Live/Offline mode, show the live **AI Audit Log** (including PII anonymization badges), and optionally demonstrate prompt-injection blocking.

### Minute 4:30 – 5:00 | Wrap-Up & Course Alignment
- Summarize how all units of `UG26AI1101` (Knowledge Representation/RAG, Heuristic & Classical ML Scoring, NLP Sentiment/Keywords, Generative AI with Guardrails, Responsible AI Ethics) operate cohesively inside one working codebase.

---

## 2. Recommended Screenshots for Project Report

1. **Fig 1.1:** Login Portal showing GM University Davangere campus hero, 3 demo roles, and Responsible AI pledge.
2. **Fig 2.1:** Student Overview Dashboard with Subject Performance Bar Chart and Published Campus Announcements.
3. **Fig 3.1:** Floating Kannada & English RAG Chatbot displaying retrieved FAQ source citation and thumbs-up feedback.
4. **Fig 3.2:** Admin FAQ Knowledge Base CRUD screen.
5. **Fig 4.1:** Academic Assistant displaying generated study pack, Interactive Quiz score (`4/4`), and `My Study Library`.
6. **Fig 5.1:** Performance Analysis showing Class Distribution Histogram + Explainable High-Risk Student Factors.
7. **Fig 6.1:** Attendance Analysis showing color-coded (<75%) list, catch-up class count, and AI shortage notice draft.
8. **Fig 7.1:** Feedback Analysis displaying Sentiment Doughnut Chart, Recurring Issues, and AI Executive Summary.
9. **Fig 8.1:** Career Guidance Top-5 Recommendations + Alignment Radar Chart.
10. **Fig 9.1:** Resource Management showing Double-Booking Conflict Alert (`409 Conflict`) + AI Smart Room Recommendation.
11. **Fig 10.1:** AI Content Studio showing `Draft -> Approved -> Published` workflow.
12. **Fig 11.1:** Responsible AI Hub showing live Admin Audit Log, Transparency Matrix, and Offline Mode toggle.

---

## 3. System Diagrams (Text & Mermaid Descriptions)

### 3.1 System Architecture Diagram
```
+-------------------------------------------------------------------+
|                   CLIENT LAYER (Browser - Port 3000)              |
|  React 19 + TypeScript + Tailwind CSS v4 + Chart.js + Web Speech  |
|  [LoginView] -> [WorkspaceShell + GlobalSearch + FloatingChatbot] |
|  Portals: Student | Faculty | Admin (10 Module Views)             |
+---------------------------------+---------------------------------+
                                  | HTTPS / JSON + Bearer Token
                                  v
+-------------------------------------------------------------------+
|                 API & SECURITY LAYER (Express + server.ts)        |
|  Auth Middleware (scrypt + HMAC-SHA256) | RBAC (requireRole)      |
|  Rate Limiter (25 req/5m) | PII Anonymizer | Prompt Safety Guard  |
+----------------+---------------------------------+----------------+
                 |                                 |
                 v                                 v
+----------------------------------+  +-----------------------------+
|  CLASSICAL AI ENGINE             |  | HYBRID GENERATIVE AI LAYER  |
|  (src/lib/aiAlgorithms.ts)       |  | (src/server/aiService.ts)   |
|  - TF-IDF + Cosine Similarity    |  | - @google/genai (Gemini)    |
|  - Lexicon Sentiment & Keywords  |  | - 14s Timeout Handling      |
|  - Multi-Factor Risk Classifier  |  | - Deterministic Offline     |
|  - Attendance & Conflict Solvers |  |   Fallback Templates        |
+----------------+-----------------+  +--------------+--------------+
                 |                                   |
                 +-----------------+-----------------+
                                   | Parameterized SQL
                                   v
+-------------------------------------------------------------------+
|              PERSISTENCE LAYER (node:sqlite DatabaseSync)         |
|  16 Normalized Tables + Campus Settings (data/smart_campus.db)    |
|  Auto-seeded GMU Davangere Dataset + Live AI Audit Logs           |
+-------------------------------------------------------------------+
```

### 3.2 Data Flow Diagram (DFD Level 0 & Level 1)
- **Level 0 (Context Diagram):**
  - External Entities: `Student`, `Faculty`, `Admin`, `Gemini LLM API`
  - Central System: `GMU Smart Campus AI Ecosystem`
  - Flows: Credentials/Queries/Feedback/Bookings IN -> Dashboards/Study Packs/Risk Reports/Audit Logs OUT -> Anonymized Prompts OUT to Gemini -> Structured JSON/Text IN from Gemini (or Offline Templates).
- **Level 1 (Core Processes):**
  - `P1 Authentication & RBAC`: Validates credentials via `scrypt`, issues role-scoped session token.
  - `P2 RAG FAQ Chatbot`: User query -> `P10 Safety Check` -> TF-IDF retrieval over `faq_knowledge_base` (top 3) -> LLM/Offline grounding -> `chat_messages` + `ai_audit_logs`.
  - `P3 Academic & Content Generation`: Topic/Params -> `P10 Safety + PII Check` -> LLM JSON/Text or template -> `study_library` / `content_studio_items`.
  - `P4 Predictive & NLP Analytics`: Reads `marks`, `attendance`, `feedback` -> computes risk scores, sentiment polarity, consecutive classes needed -> updates dashboards + anonymized AI summaries.
  - `P5 Facility & Event Operations`: Checks capacity (`events`) and time-slot overlaps (`resource_bookings`) before committing to SQLite.

### 3.3 Entity-Relationship (ER) Summary
- `users (1)` --- `<marks (N)>` --- `(1) subjects`
- `users (1)` --- `<attendance (N)>` --- `(1) subjects`
- `users (1)` --- `<chat_messages (N)>` --- `(0..1) faq_knowledge_base`
- `users (1)` --- `<study_library (N)>`
- `users (1)` --- `<feedback (N)>`
- `users (1)` --- `<event_registrations (N)>` --- `(1) events`
- `users (1)` --- `<resource_bookings (N)>` --- `(1) resources`
- `resources (1)` --- `<maintenance_logs (N)>`
- `users (1)` --- `<content_studio_items (N)>`
- `users (1)` --- `<ai_audit_logs (N)>`

---

## 4. Course Alignment (`UG26AI1101` — Introduction to AI)

| Course Unit / Concept | Where Implemented in Ecosystem |
|---|---|
| **Unit 1: Foundations & Intelligent Agents** | Goal-based campus assistant, utility-based resource recommender, environment sensors (marks, attendance, bookings) & actuators (alerts, notices). |
| **Unit 2: Problem Solving, Search & Constraint Checking** | Time-slot interval conflict solver in Resource Management (`startA < endB && startB < endA`), Global Search ranking, threshold catch-up solver. |
| **Unit 3: Knowledge Representation & RAG** | Structured `faq_knowledge_base` + TF-IDF vector space representation + Cosine Similarity top-3 retrieval grounding LLM answers to reduce hallucinations. |
| **Unit 4: Machine Learning & Explainable Classification** | Multi-factor weighted At-Risk Prediction Model (`Attendance %`, `Internal/Exam Marks %`, `Negative Feedback Count`) exposing human-readable weights/factors; Career skill-overlap matcher. |
| **Unit 5: Natural Language Processing & Generative AI** | Tokenization, stop-word removal, lexicon sentiment scoring, keyword frequency extraction, Kannada/English bilingual prompting, structured JSON quiz generation, Responsible AI governance (PII redaction, injection defense, audit logs). |

---

## 5. 15 Viva Questions & Clear Answers

1. **Q: Why is this called an "AI Tool Ecosystem" instead of just a chatbot?**  
   **A:** A single chatbot only answers questions. An ecosystem connects 10 daily campus workflows—study packs, marks risk prediction, attendance notices, NLP feedback analysis, career matching, room booking, and faculty content publishing—sharing one SQLite database and one Responsible AI audit pipeline.
2. **Q: How does Retrieval-Augmented Generation (RAG) prevent chatbot hallucinations?**  
   **A:** Before calling the LLM, we compute TF-IDF + cosine similarity between the user's question and our verified `faq_knowledge_base` table, retrieve only the top 3 matching FAQs, instruct the model to answer *only* from that context, and display the exact `Source: FAQ #id` citation below the reply.
3. **Q: Explain TF-IDF and Cosine Similarity in simple terms.**  
   **A:** TF (Term Frequency) counts how often a word appears in a document; IDF (Inverse Document Frequency) down-weights common words like "campus" and boosts rare terms like "Wi-Fi" or "hostel". Cosine similarity measures the angle between two TF-IDF vectors (from 0 to 1) so documents sharing important keywords score highest regardless of length.
4. **Q: What happens if the internet or API key stops working during the demo?**  
   **A:** Every endpoint calls `aiService.ts`, which catches timeouts (14s) or missing keys and seamlessly activates deterministic Offline Fallback Mode (best-match FAQ retrieval, extractive summaries, template MCQs, and rule-based drafts) labeled `AI-generated · Offline Fallback`.
5. **Q: How do you guarantee strict JSON from the LLM for interactive quizzes?**  
   **A:** We pass an explicit `responseSchema` to `@google/genai`, parse the returned JSON inside a `try/catch`, validate question arrays/option indices, and fall back to verified quiz templates if parsing ever fails.
6. **Q: How is the At-Risk Student Predictor explainable?**  
   **A:** Instead of a black-box neural network, our risk engine outputs a `0–100` score plus exact contributing reasons: e.g., `Attendance 56.7% (18.3% below 75% threshold)`, `Assessment average 38.2%`, and `1 negative feedback signal`. Faculty can immediately verify *why* a student is flagged.
7. **Q: How does the "classes needed to reach 75%" formula work?**  
   **A:** Given attended classes $A$, total held classes $T$, and threshold $p = 0.75$, solving $(A + x)/(T + x) \ge p$ yields $x = \lceil (pT - A) / (1 - p) \rceil$. We implemented and unit-tested this exact ceiling formula in `src/lib/aiAlgorithms.ts`.
8. **Q: How did you prevent double-booking rooms in Resource Management?**  
   **A:** Before inserting a booking, the backend checks existing `Pending`/`Approved` bookings for the same `resource_id` and `booking_date` using interval overlap (`existing.start < req.end && req.start < existing.end`). Any collision returns HTTP `409 Conflict` with a descriptive warning.
9. **Q: How do you protect student privacy before sending analytics to an external LLM?**  
   **A:** `anonymizeCampusText()` strips USNs (`1GM25AI...`), university emails, and explicit student names into anonymous tokens like `[STUDENT_ID]` and `[EMAIL]` before external LLM prompts are dispatched, and records `pii_anonymized = 1` in `ai_audit_logs`.
10. **Q: What security controls guard against prompt injection or academic dishonesty?**  
    **A:** `checkPromptSafety()` blocks known jailbreak patterns (e.g., `"ignore previous instructions"`, `"reveal system prompt"`) and direct cheating requests (`"write my entire exam"`), returning HTTP `400` and logging the blocked attempt in `ai_audit_logs`.
11. **Q: Why use hashed passwords and Bearer tokens instead of storing user IDs in `localStorage`?**  
    **A:** Storing sensitive tokens in `localStorage` exposes them to XSS scripts. Passwords are salted and hashed with Node `crypto.scryptSync` (compared with `timingSafeEqual`), and HMAC-SHA256 Bearer tokens live strictly in memory on the client.
12. **Q: How does Feedback Analysis classify comments without calling an external LLM for every row?**  
    **A:** Each submitted comment runs locally through a fast lexicon sentiment analyzer (`Positive` / `Neutral` / `Negative`), extracts top keywords excluding stop words, and tags campus topics (`Hostel`, `Wi-Fi`, `Library`, `Academics`, etc.). The LLM is only called on aggregate anonymized statistics for the Executive Summary.
13. **Q: How does Career Guidance match students to the 22 careers?**  
    **A:** It combines 55% exact skill-overlap ratio, 35% TF-IDF cosine similarity between student skills/interests and career descriptions, and 10% domain/CGPA weighting, then lists both matched skills and missing skill gaps.
14. **Q: Why label every AI output with an `AI-generated` badge?**  
    **A:** Human-in-the-loop transparency is a core Responsible AI principle—students and faculty should always know when text was generated probabilistically so they verify official circulars, grades, and notices before acting.
15. **Q: How did you verify that your core AI math has zero bugs?**  
    **A:** We decoupled all pure AI, NLP, risk, and attendance algorithms into `src/lib/aiAlgorithms.ts` and wrote automated tests in `src/lib/aiAlgorithms.test.ts` executed via `node:test`, verifying TF-IDF ranking, sentiment polarity, shortage math, and career gap detection.

---

## 6. Limitations & Future Scope

### Current Limitations
- **Rule-Based / Lexicon Sentiment:** Sarcasm or code-mixed Kannada-English slang (Kanglish) may be misclassified by dictionary-based sentiment weights.
- **Single-Campus SQLite Storage:** Ideal for single-server demos and college labs; multi-campus concurrent writes would benefit from PostgreSQL/Cloud SQL.
- **Browser Speech API Availability:** Web Speech API voice input depends on Chromium/Chrome microphone permissions (gracefully inserts sample query if unavailable).

### Future Scope
1. **Biometric / QR Attendance Integration:** Auto-ingest classroom QR scans into the `attendance` table in real time.
2. **Fine-Tuned Kannada Academic Embeddings:** Replace TF-IDF with dense multilingual vector embeddings (`bge-m3` / Gemini embeddings) for cross-lingual Kannada-to-English retrieval.
3. **LMS & Placement Cell Sync:** Export Career Skill-Gap profiles directly to the GM University Training & Placement Portal.
4. **Parent Notification Gateway:** Send faculty-approved attendance notices via SMS/WhatsApp after human review.
