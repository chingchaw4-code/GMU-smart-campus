import { Router, type Response } from 'express';
import { Type, type Schema } from '@google/genai';
import type { DatabaseSync } from 'node:sqlite';
import {
  hashPassword,
  verifyPassword,
  signSessionToken,
  requireAuth,
  requireRole,
  type AuthenticatedRequest,
} from './auth.ts';
import {
  tfidfRetrieve,
  analyzeSentiment,
  calculateAttendanceRecovery,
  predictStudentRisk,
  recommendCareers,
  hasBookingConflict,
  recommendRooms,
  type CareerCandidate,
} from '../lib/aiAlgorithms.ts';
import {
  generateAI,
  getConfiguredAiMode,
  getUserRateLimitStatus,
  hasLiveGeminiKey,
} from './aiService.ts';
import {
  buildOfflineAcademicPack,
  buildOfflineAttendanceNotice,
  buildOfflineCareerRoadmap,
  buildOfflineChatReply,
  buildOfflineEventKit,
  buildOfflineFeedbackSummary,
  buildOfflinePerformanceInsight,
  buildOfflineStudioContent,
  buildOfflineWeeklyDigest,
  type AcademicOutputPayload,
} from './offlineTemplates.ts';

function getThresholdPct(db: DatabaseSync): number {
  const row = db
    .prepare("SELECT value FROM campus_settings WHERE key = 'attendance_threshold_pct'")
    .get() as { value: string } | undefined;
  return Number(row?.value ?? 75) || 75;
}

function computeAllStudentAnalytics(db: DatabaseSync) {
  const threshold = getThresholdPct(db);
  const students = db
    .prepare(
      `SELECT id, name, email, usn_or_emp_id, department, semester, cgpa
       FROM users WHERE role = 'student' ORDER BY id ASC`
    )
    .all() as Array<{
    id: number;
    name: string;
    email: string;
    usn_or_emp_id: string;
    department: string;
    semester: number;
    cgpa: number;
  }>;

  const marksAgg = db
    .prepare(
      `SELECT student_id,
              AVG((internal_marks + exam_marks) * 100.0 / (internal_max + exam_max)) AS avg_pct,
              SUM(CASE WHEN ((internal_marks + exam_marks) * 100.0 / (internal_max + exam_max)) < 40 THEN 1 ELSE 0 END) AS failed_rows
       FROM marks
       GROUP BY student_id`
    )
    .all() as Array<{ student_id: number; avg_pct: number; failed_rows: number }>;

  const attAgg = db
    .prepare(
      `SELECT student_id,
              COUNT(*) AS total_classes,
              SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS attended_classes
       FROM attendance
       GROUP BY student_id`
    )
    .all() as Array<{ student_id: number; total_classes: number; attended_classes: number }>;

  const negFbAgg = db
    .prepare(
      `SELECT user_id, COUNT(*) AS neg_count
       FROM feedback
       WHERE sentiment = 'negative'
       GROUP BY user_id`
    )
    .all() as Array<{ user_id: number; neg_count: number }>;

  const marksMap = new Map(marksAgg.map((m) => [m.student_id, m]));
  const attMap = new Map(attAgg.map((a) => [a.student_id, a]));
  const negMap = new Map(negFbAgg.map((f) => [f.user_id, f.neg_count]));

  const rows = students.map((stu) => {
    const m = marksMap.get(stu.id);
    const a = attMap.get(stu.id);
    const avgPct = m ? Number(m.avg_pct.toFixed(1)) : 0;
    const failedSubjects = m ? Math.min(6, Math.ceil(m.failed_rows / 3)) : 0;
    const recovery = calculateAttendanceRecovery(a?.attended_classes ?? 0, a?.total_classes ?? 0, threshold);
    const negFeedbackCount = negMap.get(stu.id) ?? 0;
    const risk = predictStudentRisk({
      attendancePct: recovery.percentage,
      avgMarksPct: avgPct,
      failedSubjects,
      negativeFeedbackCount: negFeedbackCount,
      attendanceThresholdPct: threshold,
    });

    return {
      ...stu,
      avgMarksPct: avgPct,
      failedSubjects,
      attendedClasses: a?.attended_classes ?? 0,
      totalClasses: a?.total_classes ?? 0,
      attendancePct: recovery.percentage,
      attendanceStatus: recovery.status,
      classesNeeded: recovery.classesNeeded,
      negativeFeedbackCount: negFeedbackCount,
      risk,
    };
  });

  // Compute class rank by avgMarksPct descending
  const sortedForRank = [...rows].sort((a, b) => b.avgMarksPct - a.avgMarksPct);
  const rankMap = new Map(sortedForRank.map((r, i) => [r.id, i + 1]));
  return rows.map((r) => ({ ...r, classRank: rankMap.get(r.id) ?? 1 }));
}

const ALLOWED_BCA_SPECIALIZATIONS = new Set([
  'BCA - Data Science',
  'BCA - AI & Data Analyst',
  'BCA - Cyber Security',
]);

export function createApiRouter(db: DatabaseSync): Router {
  const router = Router();

  // ==================== AUTH ROUTES ====================
  router.post('/auth/login', (req, res) => {
    const { email, password, specialization } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const user = db
      .prepare(
        `SELECT id, name, email, password_hash, role, usn_or_emp_id, department, semester, cgpa, skills_json, interests, preferred_domain
         FROM users WHERE LOWER(email) = LOWER(?)`
      )
      .get(email.trim()) as
      | {
          id: number;
          name: string;
          email: string;
          password_hash: string;
          role: 'student' | 'faculty' | 'admin';
          usn_or_emp_id: string;
          department: string;
          semester: number;
          cgpa: number;
          skills_json: string;
          interests: string;
          preferred_domain: string;
        }
      | undefined;

    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    let activeDepartment = user.department;
    if (
      user.role === 'student' &&
      typeof specialization === 'string' &&
      ALLOWED_BCA_SPECIALIZATIONS.has(specialization.trim())
    ) {
      activeDepartment = specialization.trim();
      db.prepare(`UPDATE users SET department = ? WHERE id = ?`).run(activeDepartment, user.id);
    }

    const sessionUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      usnOrEmpId: user.usn_or_emp_id,
      department: activeDepartment,
    };

    const token = signSessionToken(sessionUser);
    res.json({
      token,
      user: {
        ...sessionUser,
        semester: user.semester,
        cgpa: user.cgpa,
        skills: JSON.parse(user.skills_json || '[]'),
        interests: user.interests,
        preferredDomain: user.preferred_domain,
      },
    });
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const userRow = db
      .prepare(
        `SELECT id, name, email, role, usn_or_emp_id, department, semester, cgpa, skills_json, interests, preferred_domain
         FROM users WHERE id = ?`
      )
      .get(req.user!.id) as Record<string, unknown> | undefined;

    if (!userRow) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    res.json({
      user: {
        id: userRow.id,
        name: userRow.name,
        email: userRow.email,
        role: userRow.role,
        usnOrEmpId: userRow.usn_or_emp_id,
        department: userRow.department,
        semester: userRow.semester,
        cgpa: userRow.cgpa,
        skills: JSON.parse(String(userRow.skills_json || '[]')),
        interests: userRow.interests,
        preferredDomain: userRow.preferred_domain,
      },
      aiStatus: {
        mode: getConfiguredAiMode(db),
        liveGeminiAvailable: hasLiveGeminiKey(),
        rateLimit: getUserRateLimitStatus(req.user!.id),
      },
    });
  });

  // ==================== DASHBOARD & GLOBAL SEARCH ====================
  router.get('/dashboard', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const threshold = getThresholdPct(db);
    const studentAnalytics = computeAllStudentAnalytics(db);
    const today = new Date().toISOString().slice(0, 10);

    const upcomingEvents = db
      .prepare(
        `SELECT e.*, (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id) AS registered_count
         FROM events e WHERE e.event_date >= ? ORDER BY e.event_date ASC LIMIT 4`
      )
      .all(today);

    const publishedAnnouncements = db
      .prepare(
        `SELECT id, content_type, title, body, author_name, updated_at
         FROM content_studio WHERE status = 'Published' ORDER BY updated_at DESC LIMIT 5`
      )
      .all();

    const curriculumSubjects = db
      .prepare(
        `SELECT s.id, s.code, s.short_code, s.name, s.semester, s.credits,
                s.lecture_hours, s.tutorial_hours, s.practical_hours, s.department,
                COALESCE(u.name, 'Faculty TBA') AS faculty_name
         FROM subjects s LEFT JOIN users u ON u.id = s.faculty_id
         ORDER BY s.id ASC`
      )
      .all();

    if (user.role === 'student') {
      const me = studentAnalytics.find((s) => s.id === user.id);
      const myMarks = db
        .prepare(
          `SELECT s.code, s.short_code, s.name,
                  AVG((m.internal_marks + m.exam_marks) * 100.0 / (m.internal_max + m.exam_max)) AS pct
           FROM marks m JOIN subjects s ON s.id = m.subject_id
           WHERE m.student_id = ?
           GROUP BY s.id ORDER BY s.id ASC`
        )
        .all(user.id);

      res.json({
        role: 'student',
        thresholdPct: threshold,
        studentSummary: me ?? null,
        subjectPerformance: myMarks,
        subjects: curriculumSubjects,
        upcomingEvents,
        publishedAnnouncements,
      });
      return;
    }

    const totalStudents = studentAnalytics.length;
    const lowAttendanceList = studentAnalytics
      .filter((s) => s.attendancePct < threshold)
      .sort((a, b) => a.attendancePct - b.attendancePct);
    const earlyWarningList = studentAnalytics
      .filter((s) => s.risk.riskLevel !== 'Low')
      .sort((a, b) => b.risk.riskScore - a.risk.riskScore);

    const fbCounts = db
      .prepare(`SELECT sentiment, COUNT(*) AS cnt FROM feedback GROUP BY sentiment`)
      .all() as Array<{ sentiment: string; cnt: number }>;

    const pendingBookings = db
      .prepare(`SELECT COUNT(*) AS cnt FROM resource_bookings WHERE status = 'pending'`)
      .get() as { cnt: number };

    const totalBookings = db.prepare(`SELECT COUNT(*) AS cnt FROM resource_bookings`).get() as { cnt: number };
    const totalResources = db.prepare(`SELECT COUNT(*) AS cnt FROM resources WHERE status = 'available'`).get() as { cnt: number };
    const aiUsageTotal = db.prepare(`SELECT COUNT(*) AS cnt FROM ai_audit_logs`).get() as { cnt: number };

    res.json({
      role: user.role,
      thresholdPct: threshold,
      kpis: {
        totalStudents,
        lowAttendanceCount: lowAttendanceList.length,
        highRiskCount: studentAnalytics.filter((s) => s.risk.riskLevel === 'High').length,
        pendingApprovals: pendingBookings.cnt,
        resourceUtilizationPct: Math.min(100, Math.round((totalBookings.cnt / Math.max(1, totalResources.cnt)) * 28)),
        aiCallsLogged: aiUsageTotal.cnt,
      },
      subjects: curriculumSubjects,
      sentimentBreakdown: fbCounts,
      lowAttendanceStudents: lowAttendanceList.slice(0, 8),
      earlyWarningStudents: earlyWarningList.slice(0, 10),
      upcomingEvents,
      publishedAnnouncements,
    });
  });

  router.post(
    '/dashboard/weekly-digest',
    requireAuth,
    requireRole('admin', 'faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const threshold = getThresholdPct(db);
        const analytics = computeAllStudentAnalytics(db);
        const lowAttendanceCount = analytics.filter((s) => s.attendancePct < threshold).length;
        const highRiskCount = analytics.filter((s) => s.risk.riskLevel === 'High').length;
        const upcoming = db
          .prepare(`SELECT COUNT(*) AS cnt FROM events WHERE event_date >= ?`)
          .get(new Date().toISOString().slice(0, 10)) as { cnt: number };
        const negFb = db.prepare(`SELECT COUNT(*) AS cnt FROM feedback WHERE sentiment = 'negative'`).get() as {
          cnt: number;
        };
        const topTopic = db
          .prepare(
            `SELECT issue_topic, COUNT(*) AS cnt FROM feedback WHERE sentiment = 'negative' GROUP BY issue_topic ORDER BY cnt DESC LIMIT 1`
          )
          .get() as { issue_topic: string } | undefined;

        const prompt = `Summarize GM University Davangere weekly campus metrics (no student PII): Total Students=${analytics.length}, Low Attendance (<${threshold}%)=${lowAttendanceCount}, High Risk Students=${highRiskCount}, Upcoming Events=${upcoming.cnt}, Negative Feedback Count=${negFb.cnt}, Top Recurring Issue=${topTopic?.issue_topic || 'Wi-Fi & Network'}. Provide 3 concise executive bullet insights and 2 immediate actions.`;

        const ai = await generateAI({
          db,
          userId: req.user!.id,
          userRole: req.user!.role,
          module: 'Weekly Campus Digest',
          systemPrompt: 'You are an academic operations advisor for GM University, Davangere. Be concise and factual.',
          userPrompt: prompt,
          offlineBuilder: () =>
            buildOfflineWeeklyDigest({
              totalStudents: analytics.length,
              lowAttendanceCount,
              highRiskCount,
              upcomingEventsCount: upcoming.cnt,
              topIssue: topTopic?.issue_topic || 'Wi-Fi & Network',
              negFeedbackCount: negFb.cnt,
            }),
        });

        res.json({
          digest: ai.text,
          modeUsed: ai.modeUsed,
          auditLogId: ai.auditLogId,
          fallbackNotice: ai.fallbackNotice,
        });
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode || 500;
        res.status(code).json({ error: err instanceof Error ? err.message : 'Failed to generate digest.' });
      }
    }
  );

  router.get('/search', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const q = String(req.query.q || '').trim();
    if (!q) {
      res.json({ faqs: [], events: [], resources: [], students: [] });
      return;
    }
    const like = `%${q}%`;
    const faqs = db
      .prepare(`SELECT id, question, category FROM faq_knowledge_base WHERE question LIKE ? OR answer LIKE ? LIMIT 5`)
      .all(like, like);
    const events = db
      .prepare(`SELECT id, title, event_date, venue, event_type FROM events WHERE title LIKE ? OR description LIKE ? LIMIT 5`)
      .all(like, like);
    const resources = db
      .prepare(`SELECT id, name, resource_type, location, status FROM resources WHERE name LIKE ? OR location LIKE ? LIMIT 5`)
      .all(like, like);

    const students =
      req.user!.role === 'student'
        ? []
        : db
            .prepare(
              `SELECT id, name, usn_or_emp_id, department FROM users WHERE role = 'student' AND (name LIKE ? OR usn_or_emp_id LIKE ?) LIMIT 6`
            )
            .all(like, like);

    res.json({ faqs, events, resources, students });
  });

  // ==================== MODULE 1: AI CHATBOT & FAQs ====================
  router.get('/faqs', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const search = String(req.query.q || '').trim().toLowerCase();
    const category = String(req.query.category || '').trim();
    let rows = db.prepare(`SELECT * FROM faq_knowledge_base ORDER BY id DESC`).all() as Array<{
      id: number;
      question: string;
      answer: string;
      category: string;
      office_contact: string;
      updated_at: string;
    }>;

    if (category && category !== 'All') {
      rows = rows.filter((r) => r.category === category);
    }
    if (search) {
      rows = rows.filter(
        (r) =>
          r.question.toLowerCase().includes(search) ||
          r.answer.toLowerCase().includes(search) ||
          r.category.toLowerCase().includes(search)
      );
    }
    res.json({ faqs: rows });
  });

  router.post('/faqs', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const { question, answer, category, officeContact } = req.body ?? {};
    if (!question?.trim() || !answer?.trim() || !category?.trim()) {
      res.status(400).json({ error: 'Question, answer, and category are required.' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO faq_knowledge_base (question, answer, category, office_contact, updated_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        question.trim(),
        answer.trim(),
        category.trim(),
        (officeContact || 'GMU Student Helpdesk').trim(),
        new Date().toISOString()
      );
    const created = db.prepare(`SELECT * FROM faq_knowledge_base WHERE id = ?`).get(info.lastInsertRowid);
    res.status(201).json({ faq: created });
  });

  router.put('/faqs/:id', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const { question, answer, category, officeContact } = req.body ?? {};
    if (!question?.trim() || !answer?.trim() || !category?.trim()) {
      res.status(400).json({ error: 'Question, answer, and category are required.' });
      return;
    }
    db.prepare(
      `UPDATE faq_knowledge_base SET question = ?, answer = ?, category = ?, office_contact = ?, updated_at = ? WHERE id = ?`
    ).run(question.trim(), answer.trim(), category.trim(), (officeContact || 'GMU Helpdesk').trim(), new Date().toISOString(), id);
    const updated = db.prepare(`SELECT * FROM faq_knowledge_base WHERE id = ?`).get(id);
    res.json({ faq: updated });
  });

  router.delete('/faqs/:id', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    db.prepare(`DELETE FROM faq_knowledge_base WHERE id = ?`).run(Number(req.params.id));
    res.json({ deleted: true });
  });

  router.get('/chatbot/history', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const messages = db
      .prepare(`SELECT * FROM chat_messages WHERE user_id = ? ORDER BY id ASC LIMIT 80`)
      .all(req.user!.id);
    res.json({ messages });
  });

  router.delete('/chatbot/history', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    db.prepare(`DELETE FROM chat_messages WHERE user_id = ?`).run(req.user!.id);
    res.json({ cleared: true });
  });

  router.post('/chatbot/ask', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { question, language } = req.body ?? {};
    if (typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ error: 'Please enter a question.' });
      return;
    }
    const lang: 'en' | 'kn' = language === 'kn' ? 'kn' : 'en';
    const userMsg = question.trim();
    const now = new Date().toISOString();

    try {
      const faqs = db.prepare(`SELECT * FROM faq_knowledge_base`).all() as Array<{
        id: number;
        question: string;
        answer: string;
        category: string;
        office_contact: string;
      }>;

      const docs = faqs.map((f) => ({
        id: f.id,
        text: `${f.category} ${f.question} ${f.answer}`,
        meta: f,
      }));

      const matches = tfidfRetrieve(userMsg, docs, 3).map((m) => ({
        id: m.doc.id,
        question: m.doc.meta!.question as string,
        answer: m.doc.meta!.answer as string,
        category: m.doc.meta!.category as string,
        officeContact: m.doc.meta!.office_contact as string,
        score: m.score,
      }));

      const top = matches[0];
      const hasStrongContext = Boolean(top && top.score >= 0.08);
      const contextText = matches
        .map(
          (m, idx) =>
            `[FAQ #${m.id} | ${m.category} | Score ${m.score}]\nQ: ${m.question}\nA: ${m.answer}\nOffice: ${m.officeContact}${idx === 0 ? '' : ''}`
        )
        .join('\n\n');

      const offlineReply = buildOfflineChatReply({
        question: userMsg,
        language: lang,
        matches,
      });

      const systemPrompt =
        lang === 'kn'
          ? `You are the official GM University Davangere Smart Campus assistant. Answer ONLY using the provided FAQ excerpts below. Reply clearly in Kannada (ಕನ್ನಡ). If the answer is not present in the FAQ excerpts, politely say you do not have that detail and advise contacting the relevant campus office. Never invent facts or numbers.`
          : `You are the official GM University Davangere Smart Campus assistant. Answer ONLY using the provided FAQ excerpts below. Be concise and helpful. If the answer is not present in the FAQ excerpts, state honestly that it is outside the FAQ database and suggest contacting the relevant campus office. Never invent facts.`;

      const prompt = hasStrongContext
        ? `Retrieved Campus FAQs:\n${contextText}\n\nStudent/User Question: ${userMsg}`
        : `No high-confidence FAQ match was retrieved for: "${userMsg}". Politely inform the user and suggest contacting GM University Student Services / Registrar Office.`;

      const ai = await generateAI({
        db,
        userId: req.user!.id,
        userRole: req.user!.role,
        module: 'Campus Chatbot',
        systemPrompt,
        userPrompt: prompt,
        offlineBuilder: () => offlineReply.reply,
      });

      // Persist user message + assistant message
      db.prepare(
        `INSERT INTO chat_messages (user_id, role, content, language, source_faq_id, source_label, is_ai_generated, created_at)
         VALUES (?, 'user', ?, ?, NULL, '', 0, ?)`
      ).run(req.user!.id, userMsg, lang, now);

      const sourceFaqId = hasStrongContext ? top.id : null;
      const sourceLabel = hasStrongContext
        ? `Source: FAQ #${top.id} (${top.category})`
        : 'Out of scope — Contact Campus Helpdesk';

      const assistantInfo = db
        .prepare(
          `INSERT INTO chat_messages (user_id, role, content, language, source_faq_id, source_label, is_ai_generated, audit_log_id, created_at)
           VALUES (?, 'assistant', ?, ?, ?, ?, 1, ?, ?)`
        )
        .run(req.user!.id, ai.text, lang, sourceFaqId, sourceLabel, ai.auditLogId, new Date().toISOString());

      const savedMsg = db
        .prepare(`SELECT * FROM chat_messages WHERE id = ?`)
        .get(assistantInfo.lastInsertRowid);

      res.json({
        message: savedMsg,
        modeUsed: ai.modeUsed,
        retrievedFaqs: matches.map((m) => ({ id: m.id, category: m.category, score: m.score })),
        fallbackNotice: ai.fallbackNotice,
      });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode || 500;
      res.status(code).json({ error: err instanceof Error ? err.message : 'Chatbot failed to respond.' });
    }
  });

  router.post('/chatbot/vote', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const { messageId, vote } = req.body ?? {};
    if (vote !== 'up' && vote !== 'down') {
      res.status(400).json({ error: 'Vote must be up or down.' });
      return;
    }
    const msg = db
      .prepare(`SELECT id, audit_log_id FROM chat_messages WHERE id = ? AND user_id = ?`)
      .get(Number(messageId), req.user!.id) as { id: number; audit_log_id: number | null } | undefined;

    if (!msg) {
      res.status(404).json({ error: 'Chat message not found.' });
      return;
    }
    db.prepare(`UPDATE chat_messages SET feedback_vote = ? WHERE id = ?`).run(vote, msg.id);
    if (msg.audit_log_id) {
      db.prepare(`UPDATE ai_audit_logs SET feedback_vote = ? WHERE id = ?`).run(vote, msg.audit_log_id);
    }
    res.json({ updated: true, vote });
  });

  // ==================== MODULE 2: ACADEMIC ASSISTANCE ====================
  router.post('/academic/generate', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { topicOrNotes, subject, difficulty, length } = req.body ?? {};
    if (typeof topicOrNotes !== 'string' || !topicOrNotes.trim()) {
      res.status(400).json({ error: 'Please enter a topic or paste study notes.' });
      return;
    }
    const subj = String(subject || 'UG26AI1101 Introduction to AI').trim();
    const diff = ['easy', 'medium', 'hard'].includes(String(difficulty)) ? String(difficulty) : 'medium';
    const len = ['short', 'medium', 'detailed'].includes(String(length)) ? String(length) : 'medium';

    try {
      const offlinePack = buildOfflineAcademicPack({
        topicOrNotes: topicOrNotes.trim(),
        subject: subj,
        difficulty: diff,
        length: len,
      });

      const academicSchema: Schema = {
        type: Type.OBJECT,
        properties: {
          notes: { type: Type.STRING },
          summary: { type: Type.STRING },
          quiz: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctIndex: { type: Type.INTEGER },
                explanation: { type: Type.STRING },
              },
              required: ['question', 'options', 'correctIndex', 'explanation'],
            },
          },
          practiceQuestions: {
            type: Type.OBJECT,
            properties: {
              shortAnswer: { type: Type.ARRAY, items: { type: Type.STRING } },
              longAnswer: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['shortAnswer', 'longAnswer'],
          },
          flashcards: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                front: { type: Type.STRING },
                back: { type: Type.STRING },
              },
              required: ['front', 'back'],
            },
          },
        },
        required: ['notes', 'summary', 'quiz', 'practiceQuestions', 'flashcards'],
      };

      const ai = await generateAI({
        db,
        userId: req.user!.id,
        userRole: req.user!.role,
        module: 'Academic Assistance',
        systemPrompt: `You are an undergraduate study coach at GM University. Generate structured markdown study notes, a concise summary, a 4-question MCQ quiz with explanations (strictly 4 options and correctIndex 0-3), 3 short & 2 long practice questions, and 4 flashcards. Match difficulty=${diff} and length=${len}.`,
        userPrompt: `Subject: ${subj}\nTopic or Pasted Notes:\n${topicOrNotes.trim()}`,
        jsonMode: true,
        responseSchema: academicSchema,
        offlineBuilder: () => JSON.stringify(offlinePack),
      });

      let parsed: AcademicOutputPayload;
      try {
        const candidate = JSON.parse(ai.text) as AcademicOutputPayload;
        if (
          !candidate.notes ||
          !candidate.summary ||
          !Array.isArray(candidate.quiz) ||
          candidate.quiz.length === 0 ||
          !Array.isArray(candidate.flashcards)
        ) {
          throw new Error('Incomplete JSON structure');
        }
        parsed = candidate;
      } catch {
        parsed = offlinePack;
      }

      res.json({
        generated: parsed,
        modeUsed: ai.modeUsed,
        auditLogId: ai.auditLogId,
        fallbackNotice: ai.fallbackNotice,
      });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode || 500;
      res.status(code).json({ error: err instanceof Error ? err.message : 'Academic assistant failed.' });
    }
  });

  router.get('/academic/library', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    let items = db
      .prepare(`SELECT * FROM study_library WHERE user_id = ? ORDER BY id DESC`)
      .all(req.user!.id) as Array<Record<string, unknown>>;
    if (q) {
      items = items.filter(
        (it) =>
          String(it.title).toLowerCase().includes(q) || String(it.subject).toLowerCase().includes(q)
      );
    }
    res.json({
      items: items.map((it) => ({
        ...it,
        quiz: JSON.parse(String(it.quiz_json || '[]')),
        practiceQuestions: JSON.parse(String(it.practice_json || '{"shortAnswer":[],"longAnswer":[]}')),
        flashcards: JSON.parse(String(it.flashcards_json || '[]')),
      })),
    });
  });

  router.post('/academic/library', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const { title, subject, difficulty, length, notes, summary, quiz, practiceQuestions, flashcards, aiProvider } =
      req.body ?? {};
    if (!title?.trim() || !notes?.trim()) {
      res.status(400).json({ error: 'Title and study notes are required to save.' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO study_library (
          user_id, title, subject, difficulty, length, notes_md, summary_md,
          quiz_json, practice_json, flashcards_json, ai_provider, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.user!.id,
        title.trim().slice(0, 120),
        (subject || 'General').trim(),
        difficulty || 'medium',
        length || 'medium',
        notes,
        summary || '',
        JSON.stringify(quiz || []),
        JSON.stringify(practiceQuestions || { shortAnswer: [], longAnswer: [] }),
        JSON.stringify(flashcards || []),
        aiProvider || 'offline',
        new Date().toISOString()
      );
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  router.delete('/academic/library/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    db.prepare(`DELETE FROM study_library WHERE id = ? AND user_id = ?`).run(
      Number(req.params.id),
      req.user!.id
    );
    res.json({ deleted: true });
  });

  // ==================== MODULE 3: PERFORMANCE & STUDENTS CRUD ====================
  router.get('/subjects', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    const subjects = db
      .prepare(
        `SELECT s.*, COALESCE(u.name, 'Faculty TBA') AS faculty_name
         FROM subjects s LEFT JOIN users u ON u.id = s.faculty_id
         ORDER BY s.id ASC`
      )
      .all();
    res.json({ subjects });
  });

  router.post('/subjects', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const { code, shortCode, name, semester, credits, lectureHours, tutorialHours, practicalHours, facultyId, department } = req.body ?? {};
    if (!code?.trim() || !name?.trim()) {
      res.status(400).json({ error: 'Subject code and name are required.' });
      return;
    }
    try {
      const info = db
        .prepare(
          `INSERT INTO subjects (code, short_code, name, semester, credits, lecture_hours, tutorial_hours, practical_hours, faculty_id, department)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          code.trim().toUpperCase(),
          (shortCode || code.trim().slice(0, 5)).trim().toUpperCase(),
          name.trim(),
          Number(semester || 1),
          Number(credits || 3),
          Number(lectureHours ?? 2),
          Number(tutorialHours ?? 0),
          Number(practicalHours ?? 0),
          facultyId ? Number(facultyId) : null,
          (department || 'School of Computer Applications').trim()
        );
      res.status(201).json({ id: Number(info.lastInsertRowid) });
    } catch {
      res.status(409).json({ error: 'Subject code already exists.' });
    }
  });

  router.delete('/subjects/:id', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    db.prepare(`DELETE FROM subjects WHERE id = ?`).run(Number(req.params.id));
    res.json({ deleted: true });
  });

  router.get('/students', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const allAnalytics = computeAllStudentAnalytics(db);
    if (req.user!.role === 'student') {
      res.json({ students: allAnalytics.filter((s) => s.id === req.user!.id) });
      return;
    }
    const q = String(req.query.q || '').trim().toLowerCase();
    const filtered = q
      ? allAnalytics.filter(
          (s) => s.name.toLowerCase().includes(q) || s.usn_or_emp_id.toLowerCase().includes(q)
        )
      : allAnalytics;
    res.json({ students: filtered });
  });

  router.post('/students', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const { name, email, usn, department, semester, password } = req.body ?? {};
    if (!name?.trim() || !email?.trim() || !usn?.trim()) {
      res.status(400).json({ error: 'Name, email, and USN are required.' });
      return;
    }
    try {
      const info = db
        .prepare(
          `INSERT INTO users (name, email, password_hash, role, usn_or_emp_id, department, semester, cgpa, created_at)
           VALUES (?, ?, ?, 'student', ?, ?, ?, 7.5, ?)`
        )
        .run(
          name.trim(),
          email.trim().toLowerCase(),
          hashPassword(password || 'student123'),
          usn.trim().toUpperCase(),
          (department || 'BCA - Data Science').trim(),
          Number(semester || 1),
          new Date().toISOString()
        );
      res.status(201).json({ id: Number(info.lastInsertRowid) });
    } catch {
      res.status(409).json({ error: 'Student email or USN already exists.' });
    }
  });

  router.put('/students/:id', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const { name, department, semester, cgpa } = req.body ?? {};
    if (!name?.trim()) {
      res.status(400).json({ error: 'Name is required.' });
      return;
    }
    db.prepare(`UPDATE users SET name = ?, department = ?, semester = ?, cgpa = ? WHERE id = ? AND role = 'student'`).run(
      name.trim(),
      (department || 'BCA - Data Science').trim(),
      Number(semester || 1),
      Number(cgpa || 7.5),
      id
    );
    res.json({ updated: true });
  });

  router.delete('/students/:id', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    db.prepare(`DELETE FROM users WHERE id = ? AND role = 'student'`).run(Number(req.params.id));
    res.json({ deleted: true });
  });

  router.get('/performance', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const allStudents = computeAllStudentAnalytics(db);
    const targetStudentId =
      req.user!.role === 'student' ? req.user!.id : Number(req.query.studentId || allStudents[0]?.id || 0);

    const marksRows = db
      .prepare(
        `SELECT m.*, s.code AS subject_code, s.short_code AS subject_short_code, s.name AS subject_name, u.name AS student_name, u.usn_or_emp_id
         FROM marks m
         JOIN subjects s ON s.id = m.subject_id
         JOIN users u ON u.id = m.student_id
         ${req.user!.role === 'student' ? 'WHERE m.student_id = ?' : ''}
         ORDER BY m.id DESC`
      )
      .all(...(req.user!.role === 'student' ? [req.user!.id] : [])) as Array<Record<string, unknown>>;

    const studentMarks = marksRows.filter((m) => Number(m.student_id) === targetStudentId);

    // Subject-wise averages for selected student
    const subjectMap = new Map<string, { subject: string; code: string; shortCode: string; scores: number[] }>();
    const assessmentMap = new Map<string, number[]>();
    for (const m of studentMarks) {
      const pct = ((Number(m.internal_marks) + Number(m.exam_marks)) * 100) / (Number(m.internal_max) + Number(m.exam_max));
      const key = String(m.subject_code);
      if (!subjectMap.has(key)) {
        subjectMap.set(key, {
          subject: String(m.subject_name),
          code: key,
          shortCode: String(m.subject_short_code || key),
          scores: [],
        });
      }
      subjectMap.get(key)!.scores.push(pct);

      const assess = String(m.assessment_name);
      if (!assessmentMap.has(assess)) assessmentMap.set(assess, []);
      assessmentMap.get(assess)!.push(pct);
    }

    const subjectBreakdown = Array.from(subjectMap.values()).map((s) => ({
      code: s.code,
      shortCode: s.shortCode,
      subject: s.subject,
      percentage: Number((s.scores.reduce((a, b) => a + b, 0) / s.scores.length).toFixed(1)),
    }));
    const sortedSubs = [...subjectBreakdown].sort((a, b) => b.percentage - a.percentage);

    const assessmentTrend = ['IA-1', 'IA-2', 'Semester End'].map((label) => {
      const vals = assessmentMap.get(label) ?? [];
      return {
        assessment: label,
        percentage: vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)) : 0,
      };
    });

    const selectedStudent = allStudents.find((s) => s.id === targetStudentId) ?? null;

    // Class-wide stats for faculty/admin
    const avgVals = allStudents.map((s) => s.avgMarksPct);
    const classStats = {
      averagePct: avgVals.length ? Number((avgVals.reduce((a, b) => a + b, 0) / avgVals.length).toFixed(1)) : 0,
      highestPct: avgVals.length ? Math.max(...avgVals) : 0,
      lowestPct: avgVals.length ? Math.min(...avgVals) : 0,
      passPct: avgVals.length
        ? Number(((allStudents.filter((s) => s.avgMarksPct >= 40).length / avgVals.length) * 100).toFixed(1))
        : 0,
      histogram: [
        { bucket: '<40%', count: allStudents.filter((s) => s.avgMarksPct < 40).length },
        { bucket: '40-59%', count: allStudents.filter((s) => s.avgMarksPct >= 40 && s.avgMarksPct < 60).length },
        { bucket: '60-74%', count: allStudents.filter((s) => s.avgMarksPct >= 60 && s.avgMarksPct < 75).length },
        { bucket: '75-89%', count: allStudents.filter((s) => s.avgMarksPct >= 75 && s.avgMarksPct < 90).length },
        { bucket: '90%+', count: allStudents.filter((s) => s.avgMarksPct >= 90).length },
      ],
      topPerformers: [...allStudents].sort((a, b) => b.avgMarksPct - a.avgMarksPct).slice(0, 5),
      needingSupport: allStudents
        .filter((s) => s.risk.riskLevel !== 'Low')
        .sort((a, b) => b.risk.riskScore - a.risk.riskScore),
    };

    res.json({
      selectedStudent,
      subjectBreakdown,
      strengths: sortedSubs.slice(0, 2),
      weaknesses: sortedSubs.slice(-2).reverse(),
      assessmentTrend,
      marks: req.user!.role === 'student' ? studentMarks : marksRows.slice(0, 120),
      students: req.user!.role === 'student' ? allStudents.filter((s) => s.id === req.user!.id) : allStudents,
      classStats: req.user!.role === 'student' ? null : classStats,
    });
  });

  router.post('/marks', requireAuth, requireRole('faculty', 'admin'), (req: AuthenticatedRequest, res: Response) => {
    const { studentId, subjectId, assessmentName, internalMarks, examMarks } = req.body ?? {};
    if (!studentId || !subjectId || !assessmentName?.trim()) {
      res.status(400).json({ error: 'Student, subject, and assessment name are required.' });
      return;
    }
    const internal = Math.max(0, Math.min(50, Number(internalMarks ?? 0)));
    const exam = Math.max(0, Math.min(100, Number(examMarks ?? 0)));
    const info = db
      .prepare(
        `INSERT INTO marks (student_id, subject_id, assessment_name, internal_marks, internal_max, exam_marks, exam_max, semester, recorded_at)
         VALUES (?, ?, ?, ?, 50, ?, 100, 1, ?)`
      )
      .run(Number(studentId), Number(subjectId), assessmentName.trim(), internal, exam, new Date().toISOString());
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  router.put('/marks/:id', requireAuth, requireRole('faculty', 'admin'), (req: AuthenticatedRequest, res: Response) => {
    const { internalMarks, examMarks } = req.body ?? {};
    const internal = Math.max(0, Math.min(50, Number(internalMarks ?? 0)));
    const exam = Math.max(0, Math.min(100, Number(examMarks ?? 0)));
    db.prepare(`UPDATE marks SET internal_marks = ?, exam_marks = ?, recorded_at = ? WHERE id = ?`).run(
      internal,
      exam,
      new Date().toISOString(),
      Number(req.params.id)
    );
    res.json({ updated: true });
  });

  router.delete('/marks/:id', requireAuth, requireRole('faculty', 'admin'), (req: AuthenticatedRequest, res: Response) => {
    db.prepare(`DELETE FROM marks WHERE id = ?`).run(Number(req.params.id));
    res.json({ deleted: true });
  });

  router.post('/performance/ai-insight', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const allStudents = computeAllStudentAnalytics(db);
      const targetId = req.user!.role === 'student' ? req.user!.id : Number(req.body?.studentId || allStudents[0]?.id);
      const stu = allStudents.find((s) => s.id === targetId);
      if (!stu) {
        res.status(404).json({ error: 'Student not found.' });
        return;
      }

      const subRows = db
        .prepare(
          `SELECT s.name, AVG((m.internal_marks + m.exam_marks)*100.0/(m.internal_max + m.exam_max)) AS pct
           FROM marks m JOIN subjects s ON s.id = m.subject_id
           WHERE m.student_id = ? GROUP BY s.id ORDER BY pct DESC`
        )
        .all(stu.id) as Array<{ name: string; pct: number }>;

      const strongest = subRows[0]?.name || 'UG26AI1101 Introduction to AI';
      const weakest = subRows[subRows.length - 1]?.name || 'UC26CA1106 Mathematical Foundation';
      const alias = 'Student_A';

      const offline = buildOfflinePerformanceInsight({
        alias,
        avgPct: stu.avgMarksPct,
        strongest,
        weakest,
        riskLevel: stu.risk.riskLevel,
        attendancePct: stu.attendancePct,
      });

      const prompt = `Analyze academic telemetry for ${stu.name} (${stu.usn_or_emp_id}): Overall Average=${stu.avgMarksPct}%, Attendance=${stu.attendancePct}%, Risk Level=${stu.risk.riskLevel} (score ${stu.risk.riskScore}/100), Strongest Subject=${strongest}, Weakest Subject=${weakest}. Return JSON with "insight" (2 sentences) and "studyPlan" (concise 4-week study plan).`;

      const ai = await generateAI({
        db,
        userId: req.user!.id,
        userRole: req.user!.role,
        module: 'Student Performance Analysis',
        systemPrompt: 'You are an academic mentor at GM University. Provide encouraging, actionable performance feedback.',
        userPrompt: prompt,
        jsonMode: true,
        piiRecords: [{ name: stu.name, usn: stu.usn_or_emp_id, email: stu.email }],
        offlineBuilder: () => JSON.stringify(offline),
      });

      let parsed = offline;
      try {
        const cand = JSON.parse(ai.text);
        if (cand.insight && cand.studyPlan) parsed = cand;
      } catch {
        parsed = offline;
      }

      res.json({
        ...parsed,
        anonymizedAlias: alias,
        modeUsed: ai.modeUsed,
        auditLogId: ai.auditLogId,
        fallbackNotice: ai.fallbackNotice,
      });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode || 500;
      res.status(code).json({ error: err instanceof Error ? err.message : 'Failed to generate performance insight.' });
    }
  });

  // ==================== MODULE 4: ATTENDANCE ANALYSIS ====================
  router.get('/attendance', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const threshold = getThresholdPct(db);
    const allStudents = computeAllStudentAnalytics(db);
    const targetStudentId =
      req.user!.role === 'student' ? req.user!.id : Number(req.query.studentId || allStudents[0]?.id || 0);

    const subjectStats = db
      .prepare(
        `SELECT s.id AS subject_id, s.code, s.short_code, s.name, COALESCE(u.name, 'Faculty TBA') AS faculty_name,
                COUNT(*) AS total_classes,
                SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) AS attended_classes
         FROM attendance a
         JOIN subjects s ON s.id = a.subject_id
         LEFT JOIN users u ON u.id = s.faculty_id
         WHERE a.student_id = ?
         GROUP BY s.id ORDER BY s.id ASC`
      )
      .all(targetStudentId) as Array<{
      subject_id: number;
      code: string;
      short_code: string;
      name: string;
      faculty_name: string;
      total_classes: number;
      attended_classes: number;
    }>;

    const subjectBreakdown = subjectStats.map((row) => ({
      ...row,
      ...calculateAttendanceRecovery(row.attended_classes, row.total_classes, threshold),
    }));

    // Weekly trend (grouped by ISO week bucket)
    const weeklyTrend = db
      .prepare(
        `SELECT strftime('%Y-W%W', date) AS week,
                ROUND(AVG(CASE WHEN status = 'present' THEN 100.0 ELSE 0.0 END), 1) AS pct
         FROM attendance
         ${req.user!.role === 'student' ? 'WHERE student_id = ?' : ''}
         GROUP BY week
         ORDER BY week ASC`
      )
      .all(...(req.user!.role === 'student' ? [req.user!.id] : []));

    const recentRecords = db
      .prepare(
        `SELECT a.id, a.date, a.status, u.name AS student_name, u.usn_or_emp_id, s.code AS subject_code, s.name AS subject_name
         FROM attendance a
         JOIN users u ON u.id = a.student_id
         JOIN subjects s ON s.id = a.subject_id
         ${req.user!.role === 'student' ? 'WHERE a.student_id = ?' : ''}
         ORDER BY a.date DESC, a.id DESC LIMIT 60`
      )
      .all(...(req.user!.role === 'student' ? [req.user!.id] : []));

    res.json({
      thresholdPct: threshold,
      selectedStudent: allStudents.find((s) => s.id === targetStudentId) ?? null,
      subjectBreakdown,
      weeklyTrend,
      lowAttendanceStudents:
        req.user!.role === 'student'
          ? []
          : allStudents.filter((s) => s.attendancePct < threshold).sort((a, b) => a.attendancePct - b.attendancePct),
      allStudents: req.user!.role === 'student' ? [] : allStudents,
      recentRecords,
    });
  });

  router.post('/attendance/mark', requireAuth, requireRole('faculty', 'admin'), (req: AuthenticatedRequest, res: Response) => {
    const { entries } = req.body ?? {};
    if (!Array.isArray(entries) || entries.length === 0) {
      res.status(400).json({ error: 'Provide at least one attendance entry.' });
      return;
    }
    const stmt = db.prepare(`
      INSERT INTO attendance (student_id, subject_id, date, status, marked_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(student_id, subject_id, date) DO UPDATE SET status = excluded.status, marked_by = excluded.marked_by
    `);
    const now = new Date().toISOString();
    db.exec('BEGIN TRANSACTION;');
    try {
      for (const e of entries) {
        const st = e.status === 'absent' ? 'absent' : 'present';
        stmt.run(Number(e.studentId), Number(e.subjectId), String(e.date), st, req.user!.id, now);
      }
      db.exec('COMMIT;');
      res.json({ saved: entries.length });
    } catch (err) {
      db.exec('ROLLBACK;');
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save attendance.' });
    }
  });

  router.post('/attendance/csv', requireAuth, requireRole('faculty', 'admin'), (req: AuthenticatedRequest, res: Response) => {
    const { csvText } = req.body ?? {};
    if (typeof csvText !== 'string' || !csvText.trim()) {
      res.status(400).json({ error: 'CSV content is required.' });
      return;
    }
    const lines = csvText.trim().split(/\r?\n/).filter(Boolean);
    const studentsByUsn = new Map<string, number>(
      (db.prepare(`SELECT id, usn_or_emp_id FROM users WHERE role = 'student'`).all() as Array<{ id: number; usn_or_emp_id: string }>).map(
        (u) => [u.usn_or_emp_id.toUpperCase(), u.id]
      )
    );
    const subjectsByCode = new Map<string, number>(
      (db.prepare(`SELECT id, code FROM subjects`).all() as Array<{ id: number; code: string }>).map((s) => [
        s.code.toUpperCase(),
        s.id,
      ])
    );

    const stmt = db.prepare(`
      INSERT INTO attendance (student_id, subject_id, date, status, marked_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(student_id, subject_id, date) DO UPDATE SET status = excluded.status
    `);
    let imported = 0;
    const now = new Date().toISOString();
    db.exec('BEGIN TRANSACTION;');
    try {
      for (const line of lines) {
        const [usnRaw, codeRaw, dateRaw, statusRaw] = line.split(',').map((p) => p.trim());
        if (!usnRaw || usnRaw.toLowerCase() === 'usn') continue;
        const sid = studentsByUsn.get(usnRaw.toUpperCase());
        const subId = subjectsByCode.get((codeRaw || '').toUpperCase());
        if (sid && subId && dateRaw) {
          const status = statusRaw?.toLowerCase() === 'absent' ? 'absent' : 'present';
          stmt.run(sid, subId, dateRaw, status, req.user!.id, now);
          imported++;
        }
      }
      db.exec('COMMIT;');
      res.json({ imported });
    } catch (err) {
      db.exec('ROLLBACK;');
      res.status(400).json({ error: err instanceof Error ? err.message : 'CSV import failed.' });
    }
  });

  router.delete('/attendance/:id', requireAuth, requireRole('faculty', 'admin'), (req: AuthenticatedRequest, res: Response) => {
    db.prepare(`DELETE FROM attendance WHERE id = ?`).run(Number(req.params.id));
    res.json({ deleted: true });
  });

  router.put('/attendance/threshold', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const val = Math.max(50, Math.min(95, Number(req.body?.thresholdPct ?? 75)));
    db.prepare(`INSERT OR REPLACE INTO campus_settings (key, value) VALUES ('attendance_threshold_pct', ?)`).run(
      String(val)
    );
    res.json({ thresholdPct: val });
  });

  router.post(
    '/attendance/ai-notice',
    requireAuth,
    requireRole('faculty', 'admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { studentId, subjectName } = req.body ?? {};
        const threshold = getThresholdPct(db);
        const allStudents = computeAllStudentAnalytics(db);
        const stu = allStudents.find((s) => s.id === Number(studentId)) ?? allStudents[0];
        if (!stu) {
          res.status(404).json({ error: 'Student not found.' });
          return;
        }
        const subj = String(subjectName || 'Semester 1 Courses');
        const classesNeeded = stu.classesNeeded || calculateAttendanceRecovery(stu.attendedClasses, stu.totalClasses, threshold).classesNeeded;

        const offline = buildOfflineAttendanceNotice({
          studentAlias: 'Student_A',
          subjectName: subj,
          attendancePct: stu.attendancePct,
          thresholdPct: threshold,
          classesNeeded,
        });

        const prompt = `Draft a polite, encouraging attendance shortage advisory notice for ${stu.name} (${stu.usn_or_emp_id}) in ${subj}. Current attendance: ${stu.attendancePct}%, minimum threshold: ${threshold}%, consecutive classes needed to recover: ${classesNeeded}. Invite them to meet their Faculty Advisor.`;

        const ai = await generateAI({
          db,
          userId: req.user!.id,
          userRole: req.user!.role,
          module: 'Attendance Advisory Draft',
          systemPrompt: 'You are a supportive GM University Faculty Advisor drafting an attendance counselling email for human review.',
          userPrompt: prompt,
          piiRecords: [{ name: stu.name, usn: stu.usn_or_emp_id, email: stu.email }],
          offlineBuilder: () => offline,
        });

        res.json({
          draft: ai.text,
          modeUsed: ai.modeUsed,
          auditLogId: ai.auditLogId,
          fallbackNotice: ai.fallbackNotice,
        });
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode || 500;
        res.status(code).json({ error: err instanceof Error ? err.message : 'Failed to draft notice.' });
      }
    }
  );

  // ==================== MODULE 5: FEEDBACK ANALYSIS ====================
  router.get('/feedback', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const isStaff = req.user!.role === 'admin' || req.user!.role === 'faculty';
    const rows = db
      .prepare(
        `SELECT f.*, u.name AS author_name, u.usn_or_emp_id
         FROM feedback f
         JOIN users u ON u.id = f.user_id
         ${isStaff ? '' : 'WHERE f.user_id = ?'}
         ORDER BY f.created_at DESC, f.id DESC`
      )
      .all(...(isStaff ? [] : [req.user!.id])) as Array<Record<string, unknown>>;

    const sanitizedRows = rows.map((r) => ({
      id: r.id,
      user_id: r.user_id,
      authorDisplay: Number(r.is_anonymous) === 1 ? 'Anonymous Student' : String(r.author_name),
      category: r.category,
      rating: r.rating,
      comment: r.comment,
      is_anonymous: Boolean(r.is_anonymous),
      sentiment: r.sentiment,
      sentiment_score: r.sentiment_score,
      keywords: JSON.parse(String(r.keywords_json || '[]')),
      issue_topic: r.issue_topic,
      created_at: r.created_at,
    }));

    // Analytics across all feedback (safe aggregate)
    const allFb = db.prepare(`SELECT category, rating, sentiment, keywords_json, issue_topic FROM feedback`).all() as Array<{
      category: string;
      rating: number;
      sentiment: string;
      keywords_json: string;
      issue_topic: string;
    }>;

    const sentimentCounts = { positive: 0, neutral: 0, negative: 0 };
    const catMap = new Map<string, { sum: number; count: number }>();
    const issueMap = new Map<string, number>();
    const wordFreq = new Map<string, number>();

    for (const f of allFb) {
      if (f.sentiment === 'positive') sentimentCounts.positive++;
      else if (f.sentiment === 'negative') sentimentCounts.negative++;
      else sentimentCounts.neutral++;

      const c = catMap.get(f.category) ?? { sum: 0, count: 0 };
      c.sum += Number(f.rating);
      c.count += 1;
      catMap.set(f.category, c);

      if (f.sentiment === 'negative' || Number(f.rating) <= 3) {
        issueMap.set(f.issue_topic, (issueMap.get(f.issue_topic) ?? 0) + 1);
      }

      const kws = JSON.parse(f.keywords_json || '[]') as string[];
      for (const kw of kws) {
        wordFreq.set(kw, (wordFreq.get(kw) ?? 0) + 1);
      }
    }

    const categoryRatings = Array.from(catMap.entries()).map(([category, v]) => ({
      category,
      avgRating: Number((v.sum / v.count).toFixed(2)),
      count: v.count,
    }));

    const recurringIssues = Array.from(issueMap.entries())
      .map(([topic, count]) => ({ topic, count }))
      .sort((a, b) => b.count - a.count);

    const topKeywords = Array.from(wordFreq.entries())
      .map(([word, count]) => ({ word, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    res.json({
      entries: sanitizedRows,
      analytics: {
        total: allFb.length,
        sentimentCounts,
        categoryRatings,
        recurringIssues,
        topKeywords,
      },
    });
  });

  router.post('/feedback', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const { category, rating, comment, isAnonymous } = req.body ?? {};
    if (!category?.trim() || !comment?.trim()) {
      res.status(400).json({ error: 'Category and feedback comment are required.' });
      return;
    }
    const cleanRating = Math.max(1, Math.min(5, Number(rating || 3)));
    const nlp = analyzeSentiment(comment.trim(), category.trim());

    const info = db
      .prepare(
        `INSERT INTO feedback (user_id, category, rating, comment, is_anonymous, sentiment, sentiment_score, keywords_json, issue_topic, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.user!.id,
        category.trim(),
        cleanRating,
        comment.trim(),
        isAnonymous ? 1 : 0,
        nlp.sentiment,
        nlp.score,
        JSON.stringify(nlp.keywords),
        nlp.issueTopic,
        new Date().toISOString()
      );

    res.status(201).json({ id: Number(info.lastInsertRowid), nlp });
  });

  router.delete('/feedback/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    if (req.user!.role === 'admin') {
      db.prepare(`DELETE FROM feedback WHERE id = ?`).run(id);
    } else {
      db.prepare(`DELETE FROM feedback WHERE id = ? AND user_id = ?`).run(id, req.user!.id);
    }
    res.json({ deleted: true });
  });

  router.post(
    '/feedback/ai-summary',
    requireAuth,
    requireRole('admin', 'faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const allFb = db
          .prepare(`SELECT category, rating, comment, sentiment, issue_topic FROM feedback ORDER BY id DESC LIMIT 45`)
          .all() as Array<{ category: string; rating: number; comment: string; sentiment: string; issue_topic: string }>;

        const neg = allFb.filter((f) => f.sentiment === 'negative');
        const negPct = allFb.length ? Math.round((neg.length / allFb.length) * 100) : 0;

        const issueCount = new Map<string, number>();
        const catStats = new Map<string, { sum: number; cnt: number }>();
        for (const f of allFb) {
          if (f.sentiment === 'negative') {
            issueCount.set(f.issue_topic, (issueCount.get(f.issue_topic) ?? 0) + 1);
          }
          const c = catStats.get(f.category) ?? { sum: 0, cnt: 0 };
          c.sum += f.rating;
          c.cnt += 1;
          catStats.set(f.category, c);
        }

        const topIssues = Array.from(issueCount.entries())
          .map(([topic, count]) => ({ topic, count }))
          .sort((a, b) => b.count - a.count);
        const lowestCat =
          Array.from(catStats.entries())
            .map(([cat, v]) => ({ cat, avg: v.sum / v.cnt }))
            .sort((a, b) => a.avg - b.avg)[0]?.cat || 'Wi-Fi';

        const anonymizedExcerpts = neg
          .slice(0, 12)
          .map((f) => `[${f.category} | ${f.rating}/5] ${f.comment}`)
          .join('\n');

        const ai = await generateAI({
          db,
          userId: req.user!.id,
          userRole: req.user!.role,
          module: 'Feedback Executive Summary',
          systemPrompt: 'You are a university quality assurance analyst. Summarize recurring student issues and recommend concrete, realistic campus actions.',
          userPrompt: `Analyze these ${allFb.length} anonymized GM University feedback items (${negPct}% negative; lowest rating in ${lowestCat}):\n${anonymizedExcerpts}`,
          offlineBuilder: () =>
            buildOfflineFeedbackSummary({
              total: allFb.length,
              negPct,
              topIssues,
              lowestCategory: lowestCat,
            }),
        });

        res.json({
          summary: ai.text,
          modeUsed: ai.modeUsed,
          auditLogId: ai.auditLogId,
          fallbackNotice: ai.fallbackNotice,
        });
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode || 500;
        res.status(code).json({ error: err instanceof Error ? err.message : 'Summary generation failed.' });
      }
    }
  );

  // ==================== MODULE 6: EVENT MANAGEMENT ====================
  router.get('/events', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const events = db
      .prepare(
        `SELECT e.*,
                (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id) AS registered_count,
                (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id AND er.user_id = ?) AS is_registered
         FROM events e
         ORDER BY e.event_date ASC`
      )
      .all(req.user!.id);
    res.json({ events });
  });

  router.post('/events', requireAuth, requireRole('faculty', 'admin'), (req: AuthenticatedRequest, res: Response) => {
    const {
      title,
      eventType,
      eventDate,
      eventTime,
      venue,
      description,
      capacity,
      aiAnnouncement,
      aiTagline,
      aiAgenda,
      aiReminder,
    } = req.body ?? {};
    if (!title?.trim() || !eventDate?.trim() || !venue?.trim()) {
      res.status(400).json({ error: 'Title, date, and venue are required.' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO events (
          title, event_type, event_date, event_time, venue, description, capacity,
          organizer_id, organizer_name, ai_announcement, ai_tagline, ai_agenda, ai_reminder, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)`
      )
      .run(
        title.trim(),
        (eventType || 'Workshop').trim(),
        eventDate.trim(),
        (eventTime || '10:00').trim(),
        venue.trim(),
        (description || '').trim(),
        Math.max(5, Number(capacity || 100)),
        req.user!.id,
        req.user!.name,
        aiAnnouncement || '',
        aiTagline || '',
        aiAgenda || '',
        aiReminder || '',
        new Date().toISOString()
      );
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  router.put('/events/:id', requireAuth, requireRole('faculty', 'admin'), (req: AuthenticatedRequest, res: Response) => {
    const { title, eventType, eventDate, eventTime, venue, description, capacity } = req.body ?? {};
    if (!title?.trim() || !eventDate?.trim() || !venue?.trim()) {
      res.status(400).json({ error: 'Title, date, and venue are required.' });
      return;
    }
    db.prepare(
      `UPDATE events SET title = ?, event_type = ?, event_date = ?, event_time = ?, venue = ?, description = ?, capacity = ? WHERE id = ?`
    ).run(
      title.trim(),
      (eventType || 'Workshop').trim(),
      eventDate.trim(),
      (eventTime || '10:00').trim(),
      venue.trim(),
      (description || '').trim(),
      Math.max(5, Number(capacity || 100)),
      Number(req.params.id)
    );
    res.json({ updated: true });
  });

  router.delete('/events/:id', requireAuth, requireRole('faculty', 'admin'), (req: AuthenticatedRequest, res: Response) => {
    db.prepare(`DELETE FROM events WHERE id = ?`).run(Number(req.params.id));
    res.json({ deleted: true });
  });

  router.post('/events/:id/register', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const eventId = Number(req.params.id);
    const ev = db.prepare(`SELECT id, capacity FROM events WHERE id = ?`).get(eventId) as
      | { id: number; capacity: number }
      | undefined;
    if (!ev) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }
    const existing = db
      .prepare(`SELECT id FROM event_registrations WHERE event_id = ? AND user_id = ?`)
      .get(eventId, req.user!.id);
    if (existing) {
      res.status(409).json({ error: 'You are already registered for this event.' });
      return;
    }
    const countRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM event_registrations WHERE event_id = ?`)
      .get(eventId) as { cnt: number };
    if (countRow.cnt >= ev.capacity) {
      res.status(409).json({ error: 'Event has reached full capacity.' });
      return;
    }
    db.prepare(`INSERT INTO event_registrations (event_id, user_id, registered_at) VALUES (?, ?, ?)`).run(
      eventId,
      req.user!.id,
      new Date().toISOString()
    );
    res.status(201).json({ registered: true });
  });

  router.delete('/events/:id/register', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    db.prepare(`DELETE FROM event_registrations WHERE event_id = ? AND user_id = ?`).run(
      Number(req.params.id),
      req.user!.id
    );
    res.json({ unregistered: true });
  });

  router.get(
    '/events/:id/registrations',
    requireAuth,
    requireRole('faculty', 'admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const rows = db
        .prepare(
          `SELECT u.name, u.email, u.usn_or_emp_id, u.department, er.registered_at
           FROM event_registrations er JOIN users u ON u.id = er.user_id
           WHERE er.event_id = ? ORDER BY er.registered_at DESC`
        )
        .all(Number(req.params.id));
      res.json({ registrations: rows });
    }
  );

  router.post(
    '/events/ai-kit',
    requireAuth,
    requireRole('faculty', 'admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { title, eventType, eventDate, venue, description } = req.body ?? {};
        if (!title?.trim()) {
          res.status(400).json({ error: 'Event title is required to generate promo kit.' });
          return;
        }
        const offline = buildOfflineEventKit({
          title: title.trim(),
          eventType: eventType || 'Workshop',
          eventDate: eventDate || 'Upcoming',
          venue: venue || 'GM University Campus',
          description: description || 'Interactive student learning session.',
        });

        const ai = await generateAI({
          db,
          userId: req.user!.id,
          userRole: req.user!.role,
          module: 'Event Promo Kit',
          systemPrompt: 'Generate a university event promotional kit as JSON with keys: announcement, tagline, agenda, reminder.',
          userPrompt: `Event: ${title.trim()} (${eventType || 'Workshop'}), Date: ${eventDate || 'TBD'}, Venue: ${venue || 'Campus'}, Details: ${description || ''}`,
          jsonMode: true,
          offlineBuilder: () => JSON.stringify(offline),
        });

        let parsed = offline;
        try {
          const cand = JSON.parse(ai.text);
          if (cand.announcement && cand.tagline) parsed = cand;
        } catch {
          parsed = offline;
        }
        res.json({ kit: parsed, modeUsed: ai.modeUsed, auditLogId: ai.auditLogId, fallbackNotice: ai.fallbackNotice });
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode || 500;
        res.status(code).json({ error: err instanceof Error ? err.message : 'Failed to generate event kit.' });
      }
    }
  );

  // ==================== MODULE 7: CAREER GUIDANCE ====================
  router.get('/careers', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    const rows = db.prepare(`SELECT * FROM careers ORDER BY title ASC`).all() as Array<Record<string, unknown>>;
    res.json({
      careers: rows.map((c) => ({
        id: c.id,
        title: c.title,
        domain: c.domain,
        description: c.description,
        requiredSkills: JSON.parse(String(c.required_skills_json || '[]')),
        avgSalaryInr: c.avg_salary_inr,
        roadmapSummary: c.roadmap_summary,
        resources: JSON.parse(String(c.resources_json || '[]')),
      })),
    });
  });

  router.post('/careers', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const { title, domain, description, requiredSkills, avgSalaryInr, roadmapSummary, resources } = req.body ?? {};
    if (!title?.trim() || !domain?.trim()) {
      res.status(400).json({ error: 'Career title and domain are required.' });
      return;
    }
    try {
      const info = db
        .prepare(
          `INSERT INTO careers (title, domain, description, required_skills_json, avg_salary_inr, roadmap_summary, resources_json)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          title.trim(),
          domain.trim(),
          (description || '').trim(),
          JSON.stringify(Array.isArray(requiredSkills) ? requiredSkills : []),
          (avgSalaryInr || '5 - 12 LPA').trim(),
          (roadmapSummary || 'Foundations -> Projects -> Portfolio').trim(),
          JSON.stringify(Array.isArray(resources) ? resources : [])
        );
      res.status(201).json({ id: Number(info.lastInsertRowid) });
    } catch {
      res.status(409).json({ error: 'Career title already exists.' });
    }
  });

  router.delete('/careers/:id', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    db.prepare(`DELETE FROM careers WHERE id = ?`).run(Number(req.params.id));
    res.json({ deleted: true });
  });

  router.post('/careers/recommend', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const { skills, interests, preferredDomain, cgpa } = req.body ?? {};
    const skillList = Array.isArray(skills)
      ? skills.map((s) => String(s).trim()).filter(Boolean)
      : String(skills || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    db.prepare(`UPDATE users SET skills_json = ?, interests = ?, preferred_domain = ?, cgpa = ? WHERE id = ?`).run(
      JSON.stringify(skillList),
      String(interests || ''),
      String(preferredDomain || ''),
      Number(cgpa || 7.5),
      req.user!.id
    );

    const rows = db.prepare(`SELECT * FROM careers`).all() as Array<Record<string, unknown>>;
    const candidates: CareerCandidate[] = rows.map((c) => ({
      id: Number(c.id),
      title: String(c.title),
      domain: String(c.domain),
      description: String(c.description),
      requiredSkills: JSON.parse(String(c.required_skills_json || '[]')),
      avgSalaryInr: String(c.avg_salary_inr),
      roadmapSummary: String(c.roadmap_summary),
      resources: JSON.parse(String(c.resources_json || '[]')),
    }));

    const recommendations = recommendCareers(
      {
        skills: skillList,
        interests: String(interests || ''),
        preferredDomain: String(preferredDomain || ''),
        cgpa: Number(cgpa || 7.5),
      },
      candidates,
      5
    );

    res.json({ recommendations });
  });

  router.post('/careers/ai-roadmap', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { careerTitle, matchedSkills, missingSkills } = req.body ?? {};
      if (!careerTitle?.trim()) {
        res.status(400).json({ error: 'Career title is required.' });
        return;
      }
      const matched = Array.isArray(matchedSkills) ? matchedSkills.map(String) : [];
      const missing = Array.isArray(missingSkills) ? missingSkills.map(String) : [];

      const offline = buildOfflineCareerRoadmap({
        careerTitle: careerTitle.trim(),
        matchedSkills: matched,
        missingSkills: missing,
      });

      const ai = await generateAI({
        db,
        userId: req.user!.id,
        userRole: req.user!.role,
        module: 'Career 6-Month Roadmap',
        systemPrompt: 'You are a university career mentor for BCA Data Science undergraduates. Create a concrete 6-month learning roadmap broken into Months 1-2, Months 3-4, Month 5, and Month 6.',
        userPrompt: `Target Career: ${careerTitle.trim()}. Already known skills: ${matched.join(', ') || 'Basic Programming'}. Missing skills to learn: ${missing.join(', ') || 'Portfolio Projects'}.`,
        offlineBuilder: () => offline,
      });

      res.json({ roadmap: ai.text, modeUsed: ai.modeUsed, auditLogId: ai.auditLogId, fallbackNotice: ai.fallbackNotice });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode || 500;
      res.status(code).json({ error: err instanceof Error ? err.message : 'Roadmap generation failed.' });
    }
  });

  // ==================== MODULE 8: RESOURCE MANAGEMENT ====================
  router.get('/resources', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    const resources = (db.prepare(`SELECT * FROM resources ORDER BY name ASC`).all() as Array<Record<string, unknown>>).map(
      (r) => ({
        ...r,
        facilities: JSON.parse(String(r.facilities_json || '[]')),
      })
    );
    const bookings = db
      .prepare(
        `SELECT rb.*, r.name AS resource_name, u.name AS requester_name, u.role AS requester_role
         FROM resource_bookings rb
         JOIN resources r ON r.id = rb.resource_id
         JOIN users u ON u.id = rb.user_id
         ORDER BY rb.booking_date DESC, rb.start_time ASC`
      )
      .all();

    const utilization = db
      .prepare(
        `SELECT r.name, COUNT(rb.id) AS booking_count
         FROM resources r LEFT JOIN resource_bookings rb ON rb.resource_id = r.id AND rb.status != 'rejected'
         GROUP BY r.id ORDER BY booking_count DESC LIMIT 8`
      )
      .all();

    res.json({ resources, bookings, utilization });
  });

  router.post('/resources', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const { name, resourceType, capacity, location, status, facilities, maintenanceNotes } = req.body ?? {};
    if (!name?.trim() || !location?.trim()) {
      res.status(400).json({ error: 'Resource name and location are required.' });
      return;
    }
    try {
      const info = db
        .prepare(
          `INSERT INTO resources (name, resource_type, capacity, location, status, facilities_json, maintenance_notes)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          name.trim(),
          (resourceType || 'Classroom').trim(),
          Math.max(1, Number(capacity || 30)),
          location.trim(),
          status === 'maintenance' ? 'maintenance' : 'available',
          JSON.stringify(Array.isArray(facilities) ? facilities : []),
          (maintenanceNotes || '').trim()
        );
      res.status(201).json({ id: Number(info.lastInsertRowid) });
    } catch {
      res.status(409).json({ error: 'Resource name already exists.' });
    }
  });

  router.put('/resources/:id', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const { status, maintenanceNotes, capacity } = req.body ?? {};
    db.prepare(`UPDATE resources SET status = ?, maintenance_notes = ?, capacity = ? WHERE id = ?`).run(
      status === 'maintenance' ? 'maintenance' : 'available',
      String(maintenanceNotes || ''),
      Math.max(1, Number(capacity || 30)),
      Number(req.params.id)
    );
    res.json({ updated: true });
  });

  router.delete('/resources/:id', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    db.prepare(`DELETE FROM resources WHERE id = ?`).run(Number(req.params.id));
    res.json({ deleted: true });
  });

  router.post('/resources/book', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const { resourceId, purpose, attendees, bookingDate, startTime, endTime } = req.body ?? {};
    if (!resourceId || !purpose?.trim() || !bookingDate || !startTime || !endTime) {
      res.status(400).json({ error: 'Resource, purpose, date, start time, and end time are required.' });
      return;
    }
    if (endTime <= startTime) {
      res.status(400).json({ error: 'End time must be after start time.' });
      return;
    }

    const resource = db.prepare(`SELECT * FROM resources WHERE id = ?`).get(Number(resourceId)) as
      | { id: number; name: string; status: string; capacity: number }
      | undefined;
    if (!resource) {
      res.status(404).json({ error: 'Resource not found.' });
      return;
    }
    if (resource.status === 'maintenance') {
      res.status(409).json({ error: `${resource.name} is currently under maintenance and cannot be booked.` });
      return;
    }
    if (Number(attendees || 1) > resource.capacity) {
      res.status(400).json({
        error: `Requested attendees (${attendees}) exceed ${resource.name} capacity (${resource.capacity}).`,
      });
      return;
    }

    const existingBookings = db
      .prepare(`SELECT id, resource_id AS resourceId, booking_date AS bookingDate, start_time AS startTime, end_time AS endTime, status FROM resource_bookings WHERE resource_id = ? AND booking_date = ?`)
      .all(Number(resourceId), String(bookingDate)) as Array<{
      id: number;
      resourceId: number;
      bookingDate: string;
      startTime: string;
      endTime: string;
      status: string;
    }>;

    if (
      hasBookingConflict(existingBookings, {
        resourceId: Number(resourceId),
        bookingDate: String(bookingDate),
        startTime: String(startTime),
        endTime: String(endTime),
      })
    ) {
      res.status(409).json({
        error: `Slot conflict detected: ${resource.name} already has a booking overlapping ${startTime}–${endTime} on ${bookingDate}.`,
      });
      return;
    }

    const initialStatus = req.user!.role === 'admin' ? 'approved' : 'pending';
    const info = db
      .prepare(
        `INSERT INTO resource_bookings (resource_id, user_id, purpose, attendees, booking_date, start_time, end_time, status, reviewed_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        Number(resourceId),
        req.user!.id,
        purpose.trim(),
        Math.max(1, Number(attendees || 1)),
        String(bookingDate),
        String(startTime),
        String(endTime),
        initialStatus,
        initialStatus === 'approved' ? req.user!.id : null,
        new Date().toISOString()
      );

    res.status(201).json({ id: Number(info.lastInsertRowid), status: initialStatus });
  });

  router.put(
    '/resources/bookings/:id/status',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const status = req.body?.status === 'approved' ? 'approved' : 'rejected';
      db.prepare(`UPDATE resource_bookings SET status = ?, reviewed_by = ? WHERE id = ?`).run(
        status,
        req.user!.id,
        Number(req.params.id)
      );
      res.json({ updated: true, status });
    }
  );

  router.delete('/resources/bookings/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    if (req.user!.role === 'admin') {
      db.prepare(`DELETE FROM resource_bookings WHERE id = ?`).run(id);
    } else {
      db.prepare(`DELETE FROM resource_bookings WHERE id = ? AND user_id = ?`).run(id, req.user!.id);
    }
    res.json({ deleted: true });
  });

  router.post('/resources/ai-suggest', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { attendees, bookingDate, startTime, endTime, requiredFacilities } = req.body ?? {};
      const resources = (db.prepare(`SELECT * FROM resources`).all() as Array<Record<string, unknown>>).map((r) => ({
        id: Number(r.id),
        name: String(r.name),
        resourceType: String(r.resource_type),
        capacity: Number(r.capacity),
        location: String(r.location),
        status: String(r.status),
        facilities: JSON.parse(String(r.facilities_json || '[]')) as string[],
      }));
      const bookings = db
        .prepare(
          `SELECT id, resource_id AS resourceId, booking_date AS bookingDate, start_time AS startTime, end_time AS endTime, status FROM resource_bookings`
        )
        .all() as Array<{
        id: number;
        resourceId: number;
        bookingDate: string;
        startTime: string;
        endTime: string;
        status: string;
      }>;

      const reqFac = Array.isArray(requiredFacilities)
        ? requiredFacilities.map(String)
        : String(requiredFacilities || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);

      const recommendations = recommendRooms(resources, bookings, {
        attendees: Math.max(1, Number(attendees || 30)),
        bookingDate: String(bookingDate || new Date().toISOString().slice(0, 10)),
        startTime: String(startTime || '10:00'),
        endTime: String(endTime || '12:00'),
        requiredFacilities: reqFac,
      });

      const summaryPrompt = `Explain in 2 crisp sentences why ${recommendations[0]?.resource.name || 'no room'} is the top campus choice for ${attendees || 30} attendees on ${bookingDate} (${startTime}-${endTime}) needing ${reqFac.join(', ') || 'standard facilities'}, and note overall utilization across ${bookings.length} total bookings.`;

      const ai = await generateAI({
        db,
        userId: req.user!.id,
        userRole: req.user!.role,
        module: 'Smart Room Suggestion',
        systemPrompt: 'You are a campus facilities planner at GM University.',
        userPrompt: summaryPrompt,
        offlineBuilder: () =>
          recommendations.length > 0
            ? `Top recommendation: ${recommendations[0].resource.name} (${recommendations[0].resource.location}). ${recommendations[0].reason}. Overall campus utilization currently tracks ${bookings.length} active/historical bookings across ${resources.length} rooms & equipment.`
            : `No available non-conflicting room fits ${attendees} attendees on ${bookingDate} (${startTime}-${endTime}). Try reducing capacity requirements or choosing an alternate time slot.`,
      });

      res.json({
        recommendations: recommendations.slice(0, 4),
        aiSummary: ai.text,
        modeUsed: ai.modeUsed,
        auditLogId: ai.auditLogId,
      });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode || 500;
      res.status(code).json({ error: err instanceof Error ? err.message : 'Room suggestion failed.' });
    }
  });

  // ==================== MODULE 9: AI CONTENT GENERATION STUDIO ====================
  router.get('/content', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const isStaff = req.user!.role === 'faculty' || req.user!.role === 'admin';
    const items = db
      .prepare(
        `SELECT * FROM content_studio
         ${isStaff ? '' : "WHERE status = 'Published'"}
         ORDER BY updated_at DESC`
      )
      .all();
    res.json({ items });
  });

  router.post(
    '/content/generate',
    requireAuth,
    requireRole('faculty', 'admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { contentType, subjectOrTopic, audience, tone, length, instructions } = req.body ?? {};
        if (!subjectOrTopic?.trim()) {
          res.status(400).json({ error: 'Subject or topic is required.' });
          return;
        }
        const offline = buildOfflineStudioContent({
          contentType: contentType || 'Announcement',
          subjectOrTopic: subjectOrTopic.trim(),
          audience: audience || 'Semester 1 BCA Data Science Students',
          tone: tone || 'formal',
          length: length || 'medium',
          instructions: instructions || '',
        });

        const ai = await generateAI({
          db,
          userId: req.user!.id,
          userRole: req.user!.role,
          module: 'AI Content Studio',
          systemPrompt: `You are an academic writer at GM University, Davangere. Return JSON with "title" and "body". Tone: ${tone || 'formal'}, Length: ${length || 'medium'}.`,
          userPrompt: `Create a ${contentType || 'Announcement'} about "${subjectOrTopic.trim()}" for ${audience || 'Semester 1 BCA Data Science Students'}. Extra instructions: ${instructions || 'None'}.`,
          jsonMode: true,
          offlineBuilder: () => JSON.stringify(offline),
        });

        let parsed = offline;
        try {
          const cand = JSON.parse(ai.text);
          if (cand.title && cand.body) parsed = cand;
        } catch {
          parsed = offline;
        }

        res.json({
          draft: parsed,
          modeUsed: ai.modeUsed,
          auditLogId: ai.auditLogId,
          fallbackNotice: ai.fallbackNotice,
        });
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode || 500;
        res.status(code).json({ error: err instanceof Error ? err.message : 'Content generation failed.' });
      }
    }
  );

  router.post('/content', requireAuth, requireRole('faculty', 'admin'), (req: AuthenticatedRequest, res: Response) => {
    const { contentType, subjectOrTopic, audience, tone, length, title, body, aiProvider } = req.body ?? {};
    if (!title?.trim() || !body?.trim()) {
      res.status(400).json({ error: 'Title and body are required.' });
      return;
    }
    const now = new Date().toISOString();
    const info = db
      .prepare(
        `INSERT INTO content_studio (
          author_id, author_name, content_type, subject_or_topic, audience, tone, length,
          title, body, status, reviewed_by, ai_provider, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', NULL, ?, ?, ?)`
      )
      .run(
        req.user!.id,
        req.user!.name,
        contentType || 'Announcement',
        subjectOrTopic || title.trim(),
        audience || 'Semester 1 BCA Data Science Students',
        tone || 'formal',
        length || 'medium',
        title.trim(),
        body.trim(),
        aiProvider || 'offline',
        now,
        now
      );
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  router.put('/content/:id', requireAuth, requireRole('faculty', 'admin'), (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const { title, body, status } = req.body ?? {};
    const existing = db.prepare(`SELECT * FROM content_studio WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Content item not found.' });
      return;
    }
    let nextStatus = String(existing.status);
    if (status === 'Draft' || status === 'Approved' || status === 'Published') {
      if (status === 'Published' && req.user!.role !== 'admin' && req.user!.role !== 'faculty') {
        res.status(403).json({ error: 'Only faculty or admin can publish.' });
        return;
      }
      nextStatus = status;
    }

    db.prepare(`UPDATE content_studio SET title = ?, body = ?, status = ?, reviewed_by = ?, updated_at = ? WHERE id = ?`).run(
      title ? String(title).trim() : String(existing.title),
      body ? String(body).trim() : String(existing.body),
      nextStatus,
      nextStatus !== 'Draft' ? req.user!.id : null,
      new Date().toISOString(),
      id
    );
    res.json({ updated: true, status: nextStatus });
  });

  router.delete('/content/:id', requireAuth, requireRole('faculty', 'admin'), (req: AuthenticatedRequest, res: Response) => {
    db.prepare(`DELETE FROM content_studio WHERE id = ?`).run(Number(req.params.id));
    res.json({ deleted: true });
  });

  // ==================== MODULE 10: RESPONSIBLE AI HUB & ADMIN ====================
  router.get('/responsible-ai/overview', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const rateLimit = getUserRateLimitStatus(req.user!.id);
    const aiMode = getConfiguredAiMode(db);
    const liveKey = hasLiveGeminiKey();

    const auditLogs =
      req.user!.role === 'admin'
        ? db
            .prepare(
              `SELECT l.*, u.name AS user_name
               FROM ai_audit_logs l LEFT JOIN users u ON u.id = l.user_id
               ORDER BY l.id DESC LIMIT 100`
            )
            .all()
        : [];

    const totalCalls = db.prepare(`SELECT COUNT(*) AS cnt FROM ai_audit_logs`).get() as { cnt: number };
    const blockedCalls = db
      .prepare(`SELECT COUNT(*) AS cnt FROM ai_audit_logs WHERE blocked_reason != ''`)
      .get() as { cnt: number };

    res.json({
      aiMode,
      liveGeminiAvailable: liveKey,
      rateLimit,
      stats: {
        totalAiCalls: totalCalls.cnt,
        blockedPrompts: blockedCalls.cnt,
      },
      auditLogs,
    });
  });

  router.post('/responsible-ai/audit/:id/vote', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const vote = req.body?.vote;
    if (vote !== 'up' && vote !== 'down') {
      res.status(400).json({ error: 'Vote must be up or down.' });
      return;
    }
    db.prepare(`UPDATE ai_audit_logs SET feedback_vote = ? WHERE id = ?`).run(vote, Number(req.params.id));
    res.json({ updated: true, vote });
  });

  router.put('/admin/ai-mode', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const mode = req.body?.mode;
    if (mode !== 'auto' && mode !== 'gemini' && mode !== 'offline') {
      res.status(400).json({ error: 'Invalid AI mode.' });
      return;
    }
    db.prepare(`INSERT OR REPLACE INTO campus_settings (key, value) VALUES ('ai_mode', ?)`).run(mode);
    res.json({ aiMode: mode });
  });

  return router;
}
