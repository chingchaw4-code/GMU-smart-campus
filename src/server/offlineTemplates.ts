/**
 * Deterministic Offline Fallback generators for every Smart Campus module.
 * Ensures the entire GM University Smart Campus demo works smoothly without internet or an API key.
 */

export interface AcademicOutputPayload {
  notes: string;
  summary: string;
  quiz: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
  practiceQuestions: {
    shortAnswer: string[];
    longAnswer: string[];
  };
  flashcards: Array<{ front: string; back: string }>;
}

/**
 * Generate structured study notes, extractive summary, strict-JSON quiz, practice Qs, and flashcards offline.
 */
export function buildOfflineAcademicPack(input: {
  topicOrNotes: string;
  subject: string;
  difficulty: string;
  length: string;
}): AcademicOutputPayload {
  const raw = input.topicOrNotes.trim();
  const isLongNotes = raw.split(/\s+/).length > 25;
  const sentences = raw
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 10);

  const topicTitle = isLongNotes ? `${input.subject} — Pasted Notes Study Guide` : raw;
  const keyConcepts = sentences.length >= 2
    ? sentences.slice(0, 4)
    : [
        `Core definition and architectural purpose of ${topicTitle} in ${input.subject}.`,
        `Step-by-step working mechanism, input/output flow, and time-space trade-offs.`,
        `Real-world campus or analytics applications relevant to Semester 1 BCA Data Science.`,
        `Common misconceptions and exam problem-solving checkpoints (${input.difficulty} level).`,
      ];

  const notes = [
    `# ${topicTitle}`,
    `**Subject:** ${input.subject} · **Difficulty:** ${input.difficulty.toUpperCase()} · **Depth:** ${input.length}`,
    ``,
    `## 1. Core Concept Overview`,
    keyConcepts[0],
    ``,
    `## 2. Key Mechanisms & Rules`,
    ...keyConcepts.slice(1).map((line, i) => `- **Point ${i + 1}:** ${line}`),
    ``,
    `## 3. Practical Exam & Viva Checklist`,
    `- Trace at least one dry-run example step by step.`,
    `- Compare edge cases (empty input, boundary values, worst-case behavior).`,
    `- Connect ${topicTitle} to lab exercises in ${input.subject}.`,
  ].join('\n');

  const summary =
    sentences.length >= 2
      ? `Extractive Summary: ${sentences.slice(0, 3).join(' ')}`
      : `${topicTitle} is a foundational concept in ${input.subject}. Mastering it at a ${input.difficulty} level requires understanding its core definition, tracing worked examples, and identifying boundary conditions in assessments.`;

  const quiz = [
    {
      question: `Which statement best describes the primary role of ${topicTitle.slice(0, 50)} in ${input.subject}?`,
      options: [
        'It provides a structured method to organize, analyze, or compute solutions reliably',
        'It replaces all database storage with hardware interrupts',
        'It is only applicable to analog circuit voltage regulation',
        'It removes the need for input validation in software systems',
      ],
      correctIndex: 0,
      explanation: `In ${input.subject}, ${topicTitle.slice(0, 50)} establishes structured rules to solve problems systematically and predictably.`,
    },
    {
      question: `When preparing ${topicTitle.slice(0, 45)} for a ${input.difficulty} assessment, what should you verify first?`,
      options: [
        'Only memorize syntax without testing edge cases',
        'Base assumptions, boundary conditions, and step-by-step trace output',
        'Skip complexity analysis and focus purely on font styling',
        'Disable all error handling during execution',
      ],
      correctIndex: 1,
      explanation: 'Verifying assumptions, boundary conditions, and dry-run traces prevents logical errors in exams and lab vivas.',
    },
    {
      question: `Which study strategy yields the strongest retention for ${input.subject}?`,
      options: [
        'Passive re-reading once before the exam',
        'Active recall using flashcards paired with worked practice problems',
        'Ignoring lab exercises and relying only on titles',
        'Studying without checking feedback or explanations',
      ],
      correctIndex: 1,
      explanation: 'Active recall with flashcards and self-testing reinforces conceptual pathways far better than passive reading.',
    },
    {
      question: `In a university viva for ${input.subject}, how should you explain ${topicTitle.slice(0, 45)}?`,
      options: [
        'Give a one-word definition without examples',
        'State the core principle, walk through one concrete example, and mention a limitation',
        'Recite unrelated hardware specifications',
        'Avoid mentioning inputs or outputs',
      ],
      correctIndex: 1,
      explanation: 'Examiners look for clear definitions backed by a concrete trace example and awareness of trade-offs.',
    },
  ];

  const practiceQuestions = {
    shortAnswer: [
      `Define ${topicTitle.slice(0, 60)} in two sentences and give one practical use case.`,
      `List two common errors students make when applying ${topicTitle.slice(0, 50)}.`,
      `How does ${topicTitle.slice(0, 50)} connect to your Semester 1 lab work in ${input.subject}?`,
    ],
    longAnswer: [
      `Explain ${topicTitle.slice(0, 60)} in detail with a labeled diagram or step-by-step dry-run example, and discuss its advantages and limitations.`,
      `Compare ${topicTitle.slice(0, 50)} against an alternative approach in ${input.subject}, highlighting efficiency and real-world suitability.`,
    ],
  };

  const flashcards = [
    {
      front: `What is ${topicTitle.slice(0, 55)}?`,
      back: keyConcepts[0],
    },
    {
      front: `Key exam rule for ${topicTitle.slice(0, 50)}`,
      back: 'Always verify initial conditions, step transitions, and edge cases before finalizing output.',
    },
    {
      front: `Primary real-world application in ${input.subject}`,
      back: `Used to improve clarity, reliability, and analytical accuracy in ${input.subject} problem solving.`,
    },
    {
      front: `Top viva tip (${input.difficulty} level)`,
      back: 'Explain the intuition in plain English first, then support it with one concrete worked example.',
    },
  ];

  return { notes, summary, quiz, practiceQuestions, flashcards };
}

/**
 * Offline FAQ chatbot response builder supporting English and Kannada toggles.
 */
export function buildOfflineChatReply(params: {
  question: string;
  language: 'en' | 'kn';
  matches: Array<{ id: number; question: string; answer: string; category: string; officeContact: string; score: number }>;
}): { reply: string; sourceFaqId: number | null; sourceLabel: string } {
  const best = params.matches[0];
  if (!best || best.score < 0.08) {
    if (params.language === 'kn') {
      return {
        reply:
          'ಕ್ಷಮಿಸಿ, ನಿಮ್ಮ ಪ್ರಶ್ನೆಗೆ ನಿಖರವಾದ ಮಾಹಿತಿ ಕ್ಯಾಂಪಸ್ FAQ ಡೇಟಾಬೇಸ್‌ನಲ್ಲಿ ಕಂಡುಬಂದಿಲ್ಲ. ದಯವಿಟ್ಟು GM ವಿಶ್ವವಿದ್ಯಾಲಯದ ಆಡಳಿತ ಕಚೇರಿ (registrar@gmu.edu.in) ಅಥವಾ ಸಂಬಂಧಿತ ವಿಭಾಗವನ್ನು ಸಂಪರ್ಕಿಸಿ.',
        sourceFaqId: null,
        sourceLabel: 'Out of scope — Contact Campus Helpdesk',
      };
    }
    return {
      reply:
        'I could not find a high-confidence match in the GM University FAQ knowledge base for that question. To avoid guessing, please contact the GMU Student Services / Registrar Office (registrar@gmu.edu.in) or ask about courses, exams, fees, hostel, library, Wi-Fi, or timetable.',
      sourceFaqId: null,
      sourceLabel: 'Out of scope — Contact Campus Helpdesk',
    };
  }

  if (params.language === 'kn') {
    return {
      reply: `GM ವಿಶ್ವವಿದ್ಯಾಲಯದ ಮಾಹಿತಿ (${best.category}): ${best.answer}\n\nಸಂಪರ್ಕ ಕಚೇರಿ: ${best.officeContact}`,
      sourceFaqId: best.id,
      sourceLabel: `Source: FAQ #${best.id} (${best.category})`,
    };
  }

  return {
    reply: `${best.answer}\n\nRelevant Office: ${best.officeContact}`,
    sourceFaqId: best.id,
    sourceLabel: `Source: FAQ #${best.id} (${best.category})`,
  };
}

/**
 * Offline performance insight & personalized 4-week study plan.
 */
export function buildOfflinePerformanceInsight(params: {
  alias: string;
  avgPct: number;
  strongest: string;
  weakest: string;
  riskLevel: string;
  attendancePct: number;
}): { insight: string; studyPlan: string } {
  const insight = `${params.alias} currently holds an overall assessment average of ${params.avgPct.toFixed(1)}% with ${params.attendancePct.toFixed(1)}% attendance (Risk Level: ${params.riskLevel}). Strongest performance is in ${params.strongest}, whereas ${params.weakest} shows the largest opportunity for targeted revision before Semester End examinations.`;

  const studyPlan = [
    `Personalized 4-Week Action Plan for ${params.alias}:`,
    `• Week 1 (Concept Repair): Dedicate 45 mins daily to ${params.weakest} core fundamentals and solve IA-1/IA-2 missed questions.`,
    `• Week 2 (Active Practice): Complete 2 timed practice quizzes in Academic Assistance and review flashcards for ${params.weakest}.`,
    `• Week 3 (Lab & Peer Mentoring): Attend faculty doubt-clearing hours and pair-program key topics while maintaining 100% class attendance.`,
    `• Week 4 (Mock Consolidation): Leverage strength in ${params.strongest} to stabilize overall SGPA and run a full mock revision.`,
  ].join('\n');

  return { insight, studyPlan };
}

/**
 * Offline polite attendance shortage / counselling notice.
 */
export function buildOfflineAttendanceNotice(params: {
  studentAlias: string;
  subjectName: string;
  attendancePct: number;
  thresholdPct: number;
  classesNeeded: number;
}): string {
  return `Subject: Academic Attendance Advisory — ${params.subjectName}

Dear ${params.studentAlias},

Our Semester 1 attendance review indicates your current attendance in ${params.subjectName} stands at ${params.attendancePct.toFixed(1)}%, which is below GM University's ${params.thresholdPct}% examination eligibility threshold.

To restore eligibility, you will need to attend the next ${params.classesNeeded} consecutive scheduled sessions without absence. Please meet your Faculty Advisor during office hours this week so we can support your schedule and help you stay on track.

Warm regards,
Department Faculty Advisor · GM University, Davangere`;
}

/**
 * Offline executive summary for Feedback Analysis.
 */
export function buildOfflineFeedbackSummary(params: {
  total: number;
  negPct: number;
  topIssues: Array<{ topic: string; count: number }>;
  lowestCategory: string;
}): string {
  const topList = params.topIssues.slice(0, 3).map((i) => `${i.topic} (${i.count} mentions)`).join(', ');
  return [
    `Executive Summary (${params.total} Student Feedback Entries Analyzed):`,
    `• Overall Sentiment Snapshot: ${params.negPct}% negative feedback detected, with lowest category satisfaction in ${params.lowestCategory}.`,
    `• Top Recurring Themes: ${topList || 'Campus Infrastructure & Academics'}.`,
    `• Recommended Actions:`,
    `  1. IT Infrastructure: Audit Wi-Fi access points in Hostel Block B and Block B Seminar Hall during peak evening hours.`,
    `  2. Lab & Facilities: Schedule preventive workstation maintenance and replace faulty lab peripherals before practical exams.`,
    `  3. Canteen & Timetable: Add a second UPI billing counter during 1:00–1:30 PM lunch peak and resolve Wednesday lab clashes.`,
  ].join('\n');
}

/**
 * Offline event promotional kit (announcement, tagline, agenda, reminder).
 */
export function buildOfflineEventKit(params: {
  title: string;
  eventType: string;
  eventDate: string;
  venue: string;
  description: string;
}): { announcement: string; tagline: string; agenda: string; reminder: string } {
  return {
    announcement: `GM University invites students and faculty to ${params.title} (${params.eventType}) on ${params.eventDate} at ${params.venue}. ${params.description} Register early through the Smart Campus Event portal to reserve your seat.`,
    tagline: `${params.title} — Learn, Build & Lead at GM University`,
    agenda: `09:30 AM Registration & Welcome · 10:00 AM Keynote Session · 11:30 AM Interactive Activity · 01:00 PM Wrap-up & Certificates`,
    reminder: `Reminder: ${params.title} takes place on ${params.eventDate} at ${params.venue}. Please carry your GMU ID card and arrive 15 minutes early.`,
  };
}

/**
 * Offline 6-month personalized career roadmap.
 */
export function buildOfflineCareerRoadmap(params: {
  careerTitle: string;
  matchedSkills: string[];
  missingSkills: string[];
}): string {
  const gapText = params.missingSkills.length > 0 ? params.missingSkills.join(', ') : 'Advanced Portfolio Projects';
  const haveText = params.matchedSkills.length > 0 ? params.matchedSkills.join(', ') : 'Core Semester 1 Foundations';
  return [
    `6-Month Learning Roadmap: ${params.careerTitle}`,
    `Current Strengths: ${haveText}`,
    `Priority Skill Gaps to Close: ${gapText}`,
    ``,
    `• Months 1–2 (Foundations): Strengthen ${params.missingSkills[0] || 'core programming'} with 1 hour daily practice and complete 2 mini-exercises.`,
    `• Months 3–4 (Core Stack): Build a guided campus project integrating ${params.missingSkills.slice(0, 2).join(' & ') || params.careerTitle} workflows and push clean code to GitHub.`,
    `• Month 5 (Applied Integration): Participate in a GMU hackathon or departmental seminar, write technical documentation, and practice mock viva questions.`,
    `• Month 6 (Portfolio & Placement Prep): Polish 2 end-to-end projects, refine your resume with measurable outcomes, and review Training & Placement Cell interview banks.`,
  ].join('\n');
}

/**
 * Offline Content Studio generator for Faculty & Admin.
 */
export function buildOfflineStudioContent(params: {
  contentType: string;
  subjectOrTopic: string;
  audience: string;
  tone: string;
  length: string;
  instructions: string;
}): { title: string; body: string } {
  const title = `${params.contentType}: ${params.subjectOrTopic}`;
  const greeting = params.tone === 'friendly' ? `Dear ${params.audience},` : `Attention: ${params.audience},`;
  const closing = params.tone === 'friendly' ? 'Best wishes,\nGM University Faculty Team' : 'By Order,\nAcademic Office, GM University, Davangere';
  const extra = params.instructions ? `\nAdditional Notes: ${params.instructions}\n` : '';
  const body = `${greeting}

This ${params.contentType.toLowerCase()} addresses "${params.subjectOrTopic}" prepared for ${params.audience}.

Key Details:
1. Scope & Objective: Ensure all participants review the core guidelines and timelines ahead of schedule.
2. Action Required: Complete the assigned preparation steps and bring required lab/ID credentials.
3. Support: Reach out to the department coordinator in Visvesvaraya Block during working hours for clarifications.${extra}
${closing}`;

  return { title, body };
}

/**
 * Offline Weekly Campus Digest for Admin dashboard.
 */
export function buildOfflineWeeklyDigest(params: {
  totalStudents: number;
  lowAttendanceCount: number;
  highRiskCount: number;
  upcomingEventsCount: number;
  topIssue: string;
  negFeedbackCount: number;
}): string {
  return [
    `GM University Weekly Campus Digest:`,
    `• Academic & Attendance Watch: Out of ${params.totalStudents} enrolled students, ${params.lowAttendanceCount} are currently below the attendance threshold and ${params.highRiskCount} are flagged as High Risk for early mentoring.`,
    `• Student Experience Signal: ${params.negFeedbackCount} negative feedback entries logged recently; top recurring operational focus is "${params.topIssue}".`,
    `• Campus Engagement: ${params.upcomingEventsCount} upcoming campus events open for student registration. Recommended admin priority: dispatch faculty mentoring advisories and review pending resource bookings.`,
  ].join('\n');
}
