/**
 * Pure AI, NLP, Analytics, and Responsible AI algorithms for GM University Smart Campus.
 * Kept framework-agnostic so they run identically in Express routes, offline fallback mode,
 * and fast Node unit tests (`node:test`).
 */

export interface TextDocument {
  id: number;
  text: string;
  meta?: Record<string, unknown>;
}

export interface RetrievalMatch<T extends TextDocument = TextDocument> {
  doc: T;
  score: number;
}

const STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'am', 'be', 'been', 'being',
  'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'as', 'into',
  'and', 'or', 'but', 'if', 'then', 'so', 'than', 'that', 'this', 'these',
  'those', 'it', 'its', 'my', 'our', 'your', 'their', 'we', 'you', 'they',
  'i', 'me', 'can', 'could', 'would', 'should', 'will', 'do', 'does', 'did',
  'what', 'when', 'where', 'which', 'who', 'whom', 'how', 'why', 'please',
  'tell', 'about', 'there', 'here', 'have', 'has', 'had',
]);

// Lightweight Kannada-to-English campus keyword bridge for bilingual retrieval
const KANNADA_KEYWORD_MAP: Record<string, string> = {
  'ಶುಲ್ಕ': 'fee fees payment',
  'ಫೀಸ್': 'fee fees payment',
  'ಹಾಸ್ಟೆಲ್': 'hostel room mess accommodation',
  'ಪರೀಕ್ಷೆ': 'exam examination marks ia',
  'ಗ್ರಂಥಾಲಯ': 'library books borrowing timings',
  'ಲೈಬ್ರರಿ': 'library books',
  'ವೇಳಾಪಟ್ಟಿ': 'timetable schedule class timing',
  'ಟೈಮ್': 'timetable timing',
  'ಪ್ರವೇಶ': 'admission eligibility apply',
  'ವೈಫೈ': 'wifi internet network campus',
  'ಹಾಜರಾತಿ': 'attendance shortage 75 percent',
  'ಬಸ್': 'bus transport route',
  'ಕ್ಯಾಂಟೀನ್': 'canteen food mess',
  'ಕೋರ್ಸ್': 'course subject ug26ai1101 syllabus',
  'ಸ್ಕಾಲರ್': 'scholarship financial aid',
};

/**
 * Tokenize input text into normalized keywords, bridging common Kannada campus terms.
 */
export function tokenize(text: string): string[] {
  let enriched = text.toLowerCase();
  for (const [kn, en] of Object.entries(KANNADA_KEYWORD_MAP)) {
    if (enriched.includes(kn)) {
      enriched += ` ${en}`;
    }
  }
  const normalized = enriched
    .replace(/wi-fi/g, 'wifi')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token));

  return normalized;
}

/**
 * Retrieve top-K matching documents using TF-IDF weighting + Cosine Similarity.
 */
export function tfidfRetrieve<T extends TextDocument>(
  query: string,
  docs: T[],
  topK = 3
): RetrievalMatch<T>[] {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0 || docs.length === 0) {
    return [];
  }

  const docTokensList = docs.map((doc) => tokenize(doc.text));
  const docCount = docs.length;

  // Document frequency across corpus + query
  const df = new Map<string, number>();
  for (const tokens of docTokensList) {
    const unique = new Set(tokens);
    for (const term of unique) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
  }

  const idf = (term: string): number => {
    const count = df.get(term) ?? 0;
    return Math.log((docCount + 1) / (count + 1)) + 1;
  };

  const buildVector = (tokens: string[]): Map<string, number> => {
    const tf = new Map<string, number>();
    for (const t of tokens) {
      tf.set(t, (tf.get(t) ?? 0) + 1);
    }
    const vec = new Map<string, number>();
    const len = tokens.length || 1;
    for (const [term, count] of tf.entries()) {
      vec.set(term, (count / len) * idf(term));
    }
    return vec;
  };

  const cosineSim = (a: Map<string, number>, b: Map<string, number>): number => {
    let dot = 0;
    let magA = 0;
    let magB = 0;
    for (const [term, val] of a.entries()) {
      magA += val * val;
      const bVal = b.get(term);
      if (bVal !== undefined) {
        dot += val * bVal;
      }
    }
    for (const val of b.values()) {
      magB += val * val;
    }
    if (magA === 0 || magB === 0) return 0;
    return dot / (Math.sqrt(magA) * Math.sqrt(magB));
  };

  const qVec = buildVector(queryTokens);
  const scored: RetrievalMatch<T>[] = docs.map((doc, idx) => ({
    doc,
    score: Number(cosineSim(qVec, buildVector(docTokensList[idx])).toFixed(4)),
  }));

  return scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

// VADER-inspired sentiment lexicon tailored to university feedback
const POSITIVE_LEXICON: Record<string, number> = {
  good: 1.8, great: 2.6, excellent: 3.1, helpful: 2.2, clean: 1.9, fast: 1.8,
  friendly: 2.1, supportive: 2.3, well: 1.4, clear: 1.7, engaging: 2.2,
  organized: 1.9, comfortable: 1.8, reliable: 2.0, responsive: 2.0,
  informative: 2.0, practical: 1.7, awesome: 2.8, love: 2.7, loved: 2.7,
  appreciated: 2.1, improved: 1.9, smooth: 1.7, modern: 1.6, spacious: 1.5,
  hygienic: 2.1, delicious: 2.2, quiet: 1.5, accessible: 1.6, best: 2.7,
  recommend: 1.8, interactive: 1.8, dedicated: 2.0,
};

const NEGATIVE_LEXICON: Record<string, number> = {
  bad: -2.0, poor: -2.3, slow: -2.0, broken: -2.5, terrible: -3.0, worst: -3.1,
  unhelpful: -2.3, dirty: -2.4, noisy: -1.8, crowded: -1.6, outdated: -2.0,
  delayed: -1.8, issue: -1.4, issues: -1.5, problem: -1.6, problems: -1.7,
  disconnects: -2.2, unstable: -2.1, laggy: -2.1, weak: -1.8, cold: -1.4,
  stale: -2.2, expensive: -1.5, confusing: -1.8, rushed: -1.7, shortage: -2.0,
  unavailable: -1.9, crashed: -2.4, failing: -2.3, faulty: -2.4, cramped: -1.8,
  unhygienic: -2.8, frustrating: -2.2, lacking: -1.7, missing: -1.6,
  clash: -1.9, clashes: -1.9, rude: -2.5, drops: -1.9, buffering: -1.8,
};

const NEGATIONS = new Set(['not', 'no', 'never', 'hardly', 'barely', 'isnt', 'dont', 'doesnt', 'cant', 'wont']);
const INTENSIFIERS = new Set(['very', 'extremely', 'really', 'super', 'too', 'highly', 'quite']);

export interface SentimentAnalysisResult {
  sentiment: 'positive' | 'neutral' | 'negative';
  score: number;
  keywords: string[];
  issueTopic: string;
}

const TOPIC_RULES: Array<{ topic: string; patterns: string[] }> = [
  { topic: 'Wi-Fi & Network', patterns: ['wifi', 'wi-fi', 'internet', 'network', 'signal', 'disconnect', 'disconnects', 'bandwidth', 'speed'] },
  { topic: 'Lab Equipment', patterns: ['lab', 'computer', 'pc', 'equipment', 'oscilloscope', 'software', 'projector', 'hardware', 'printer'] },
  { topic: 'Canteen & Dining', patterns: ['canteen', 'food', 'mess', 'lunch', 'snacks', 'hygiene', 'hygienic', 'water', 'coffee'] },
  { topic: 'Timetable & Schedule', patterns: ['timetable', 'schedule', 'timing', 'clash', 'clashes', 'slot', 'break', 'hours'] },
  { topic: 'Hostel & Facilities', patterns: ['hostel', 'room', 'warden', 'laundry', 'washroom', 'fan', 'ventilation', 'cleaning'] },
  { topic: 'Library & Resources', patterns: ['library', 'book', 'books', 'journal', 'reading', 'quiet', 'seating'] },
  { topic: 'Teaching & Curriculum', patterns: ['lecture', 'faculty', 'professor', 'notes', 'syllabus', 'assignment', 'practical', 'exam', 'teaching'] },
];

/**
 * Perform lexicon sentiment analysis with negation/intensifier rules + keyword & topic extraction.
 */
export function analyzeSentiment(text: string, fallbackCategory = 'General Campus'): SentimentAnalysisResult {
  const rawTokens = text
    .toLowerCase()
    .replace(/wi-fi/g, 'wifi')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let rawScore = 0;
  for (let i = 0; i < rawTokens.length; i++) {
    const word = rawTokens[i];
    let valence = POSITIVE_LEXICON[word] ?? NEGATIVE_LEXICON[word] ?? 0;
    if (valence !== 0) {
      const prev = i > 0 ? rawTokens[i - 1] : '';
      const prev2 = i > 1 ? rawTokens[i - 2] : '';
      if (INTENSIFIERS.has(prev)) {
        valence *= 1.3;
      }
      if (NEGATIONS.has(prev) || NEGATIONS.has(prev2)) {
        valence *= -0.75;
      }
      rawScore += valence;
    }
  }

  // Normalize rawScore into [-1, 1] via smooth hyperbolic tangent curve
  const compound = Number(Math.tanh(rawScore / 4).toFixed(3));
  let sentiment: 'positive' | 'neutral' | 'negative' = 'neutral';
  if (compound >= 0.15) sentiment = 'positive';
  else if (compound <= -0.15) sentiment = 'negative';

  // Extract top meaningful keywords (exclude stopwords, keep freq order)
  const cleanTokens = tokenize(text);
  const freq = new Map<string, number>();
  for (const t of cleanTokens) {
    freq.set(t, (freq.get(t) ?? 0) + 1);
  }
  const keywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word]) => word);

  // Classify issue topic
  let issueTopic = fallbackCategory;
  let bestMatches = 0;
  for (const rule of TOPIC_RULES) {
    const hits = rule.patterns.filter((p) => rawTokens.includes(p)).length;
    if (hits > bestMatches) {
      bestMatches = hits;
      issueTopic = rule.topic;
    }
  }

  return { sentiment, score: compound, keywords, issueTopic };
}

export interface AttendanceRecoveryResult {
  percentage: number;
  status: 'healthy' | 'warning' | 'shortage';
  classesNeeded: number;
  safeSkipsRemaining: number;
}

/**
 * Compute attendance percentage and consecutive classes needed to reach target threshold.
 */
export function calculateAttendanceRecovery(
  attended: number,
  total: number,
  thresholdPct = 75
): AttendanceRecoveryResult {
  if (total <= 0) {
    return { percentage: 100, status: 'healthy', classesNeeded: 0, safeSkipsRemaining: 0 };
  }
  const clampedAttended = Math.max(0, Math.min(attended, total));
  const percentage = Number(((clampedAttended / total) * 100).toFixed(1));
  const t = Math.max(1, Math.min(99, thresholdPct)) / 100;

  let status: 'healthy' | 'warning' | 'shortage' = 'healthy';
  if (percentage < thresholdPct) status = 'shortage';
  else if (percentage < thresholdPct + 5) status = 'warning';

  let classesNeeded = 0;
  if (clampedAttended / total < t) {
    // Solve (attended + x) / (total + x) >= t  =>  x >= (t*total - attended) / (1 - t)
    classesNeeded = Math.max(0, Math.ceil((t * total - clampedAttended) / (1 - t)));
  }

  let safeSkipsRemaining = 0;
  if (clampedAttended / total >= t) {
    // Solve attended / (total + y) >= t  =>  y <= (attended / t) - total
    safeSkipsRemaining = Math.max(0, Math.floor(clampedAttended / t - total));
  }

  return { percentage, status, classesNeeded, safeSkipsRemaining };
}

export interface RiskModelInput {
  attendancePct: number;
  avgMarksPct: number;
  failedSubjects: number;
  negativeFeedbackCount?: number;
  attendanceThresholdPct?: number;
}

export interface RiskFactor {
  factor: string;
  impact: number;
  detail: string;
}

export interface RiskPrediction {
  riskScore: number;
  riskLevel: 'Low' | 'Medium' | 'High';
  probability: number;
  factors: RiskFactor[];
}

/**
 * Explainable At-Risk Student Prediction model (weighted logistic scoring).
 * Combines attendance deficit, assessment marks, failed courses, and negative feedback signals.
 */
export function predictStudentRisk(input: RiskModelInput): RiskPrediction {
  const threshold = input.attendanceThresholdPct ?? 75;
  const factors: RiskFactor[] = [];
  let score = 0;

  // 1. Attendance factor (0 - 38 points)
  if (input.attendancePct < threshold) {
    const deficit = threshold - input.attendancePct;
    const impact = Math.min(38, Math.round(12 + deficit * 1.1));
    score += impact;
    factors.push({
      factor: 'Attendance Shortage',
      impact,
      detail: `${input.attendancePct.toFixed(1)}% attendance is ${(deficit).toFixed(1)}% below the ${threshold}% requirement.`,
    });
  } else if (input.attendancePct < threshold + 5) {
    const impact = 8;
    score += impact;
    factors.push({
      factor: 'Borderline Attendance',
      impact,
      detail: `${input.attendancePct.toFixed(1)}% attendance leaves minimal buffer above ${threshold}%.`,
    });
  }

  // 2. Academic marks factor (0 - 36 points)
  if (input.avgMarksPct < 60) {
    const deficit = 60 - input.avgMarksPct;
    const impact = Math.min(36, Math.round(8 + deficit * 0.9));
    score += impact;
    factors.push({
      factor: 'Low Assessment Average',
      impact,
      detail: `Average score of ${input.avgMarksPct.toFixed(1)}% indicates conceptual gaps needing revision.`,
    });
  }

  // 3. Failing subjects factor (0 - 18 points)
  if (input.failedSubjects > 0) {
    const impact = Math.min(18, input.failedSubjects * 9);
    score += impact;
    factors.push({
      factor: 'Below Passing Threshold',
      impact,
      detail: `${input.failedSubjects} subject(s) currently below the 40% passing mark.`,
    });
  }

  // 4. Negative engagement / feedback distress factor (0 - 8 points)
  const negCount = input.negativeFeedbackCount ?? 0;
  if (negCount > 0) {
    const impact = Math.min(8, negCount * 4);
    score += impact;
    factors.push({
      factor: 'Negative Experience Signals',
      impact,
      detail: `${negCount} recent negative academic/campus feedback entry flagged.`,
    });
  }

  if (factors.length === 0) {
    factors.push({
      factor: 'Consistent Performance',
      impact: 0,
      detail: 'Attendance and assessment scores are comfortably above institutional benchmarks.',
    });
  }

  const riskScore = Math.max(0, Math.min(100, score));
  // Logistic probability centered around score=50
  const probability = Number((1 / (1 + Math.exp(-(riskScore - 48) / 14))).toFixed(2));
  const riskLevel: 'Low' | 'Medium' | 'High' =
    riskScore >= 55 ? 'High' : riskScore >= 28 ? 'Medium' : 'Low';

  return { riskScore, riskLevel, probability, factors };
}

export interface CareerCandidate {
  id: number;
  title: string;
  domain: string;
  description: string;
  requiredSkills: string[];
  avgSalaryInr: string;
  roadmapSummary: string;
  resources: string[];
}

export interface CareerRecommendation {
  career: CareerCandidate;
  matchPercentage: number;
  matchedSkills: string[];
  missingSkills: string[];
  breakdown: {
    skillMatch: number;
    interestMatch: number;
    domainFit: number;
  };
}

/**
 * Recommend top-K careers using weighted skill overlap + TF-IDF cosine similarity on interests/domain.
 */
export function recommendCareers(
  profile: { skills: string[]; interests: string; preferredDomain: string; cgpa?: number },
  careers: CareerCandidate[],
  topK = 5
): CareerRecommendation[] {
  const normalizedUserSkills = new Set(profile.skills.map((s) => s.trim().toLowerCase()).filter(Boolean));
  const userQuery = `${profile.skills.join(' ')} ${profile.interests} ${profile.preferredDomain}`.trim();

  const docs: TextDocument[] = careers.map((c) => ({
    id: c.id,
    text: `${c.title} ${c.domain} ${c.description} ${c.requiredSkills.join(' ')}`,
  }));

  const tfidfMatches = tfidfRetrieve(userQuery || 'technology software', docs, careers.length);
  const tfidfMap = new Map<number, number>(tfidfMatches.map((m) => [m.doc.id, m.score]));

  const results: CareerRecommendation[] = careers.map((career) => {
    const reqLower = career.requiredSkills.map((s) => s.toLowerCase());
    const matchedSkills: string[] = [];
    const missingSkills: string[] = [];

    for (let i = 0; i < career.requiredSkills.length; i++) {
      const skillOrig = career.requiredSkills[i];
      const skillLow = reqLower[i];
      const isMatched =
        normalizedUserSkills.has(skillLow) ||
        Array.from(normalizedUserSkills).some((u) => skillLow.includes(u) || u.includes(skillLow));
      if (isMatched) matchedSkills.push(skillOrig);
      else missingSkills.push(skillOrig);
    }

    const skillRatio = career.requiredSkills.length > 0 ? matchedSkills.length / career.requiredSkills.length : 0;
    const tfidfScore = tfidfMap.get(career.id) ?? 0;
    const domainFit =
      profile.preferredDomain &&
      career.domain.toLowerCase().includes(profile.preferredDomain.toLowerCase())
        ? 1
        : 0.35;

    const cgpaBonus = profile.cgpa && profile.cgpa >= 8.0 ? 0.05 : 0;
    const combined = Math.min(0.99, skillRatio * 0.58 + tfidfScore * 0.27 + domainFit * 0.15 + cgpaBonus);
    const matchPercentage = Math.max(12, Math.min(99, Math.round(combined * 100)));

    return {
      career,
      matchPercentage,
      matchedSkills,
      missingSkills,
      breakdown: {
        skillMatch: Math.round(skillRatio * 100),
        interestMatch: Math.min(100, Math.round(tfidfScore * 140)),
        domainFit: Math.round(domainFit * 100),
      },
    };
  });

  return results.sort((a, b) => b.matchPercentage - a.matchPercentage).slice(0, topK);
}

export interface BookingSlot {
  id?: number;
  resourceId: number;
  bookingDate: string; // YYYY-MM-DD
  startTime: string;   // HH:MM
  endTime: string;     // HH:MM
  status?: string;
}

/**
 * Detect time-slot conflicts for non-rejected bookings on the same resource and date.
 */
export function hasBookingConflict(existing: BookingSlot[], candidate: BookingSlot): boolean {
  const toMinutes = (hhmm: string): number => {
    const [h, m] = hhmm.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const cStart = toMinutes(candidate.startTime);
  const cEnd = toMinutes(candidate.endTime);
  if (cEnd <= cStart) return true; // Invalid range treated as conflict

  return existing.some((b) => {
    if (b.id && candidate.id && b.id === candidate.id) return false;
    if (b.resourceId !== candidate.resourceId) return false;
    if (b.bookingDate !== candidate.bookingDate) return false;
    if (b.status === 'rejected') return false;
    const bStart = toMinutes(b.startTime);
    const bEnd = toMinutes(b.endTime);
    return cStart < bEnd && cEnd > bStart;
  });
}

export interface CampusResourceCandidate {
  id: number;
  name: string;
  resourceType: string;
  capacity: number;
  location: string;
  status: string;
  facilities: string[];
}

export interface RoomRecommendation {
  resource: CampusResourceCandidate;
  score: number;
  reason: string;
}

/**
 * Rank available rooms by capacity fit, facility match, and zero booking conflicts.
 */
export function recommendRooms(
  resources: CampusResourceCandidate[],
  bookings: BookingSlot[],
  request: { attendees: number; bookingDate: string; startTime: string; endTime: string; requiredFacilities: string[] }
): RoomRecommendation[] {
  const reqFac = request.requiredFacilities.map((f) => f.trim().toLowerCase()).filter(Boolean);

  const ranked: RoomRecommendation[] = [];
  for (const res of resources) {
    if (res.status !== 'available') continue;
    if (res.capacity < request.attendees) continue;
    if (
      hasBookingConflict(bookings, {
        resourceId: res.id,
        bookingDate: request.bookingDate,
        startTime: request.startTime,
        endTime: request.endTime,
      })
    ) {
      continue;
    }

    const resFacLow = res.facilities.map((f) => f.toLowerCase());
    const matchedFac = reqFac.filter((rf) => resFacLow.some((f) => f.includes(rf)));
    const facRatio = reqFac.length > 0 ? matchedFac.length / reqFac.length : 1;

    // Tight capacity fit avoids putting 25 students in a 300-seat auditorium
    const utilizationRatio = request.attendees / Math.max(1, res.capacity);
    const score = Math.round(facRatio * 65 + utilizationRatio * 35);

    const reasonParts = [
      `Fits ${request.attendees} attendees (capacity ${res.capacity}, ${Math.round(utilizationRatio * 100)}% utilization)`,
      `Free on ${request.bookingDate} ${request.startTime}-${request.endTime}`,
    ];
    if (reqFac.length > 0) {
      reasonParts.push(`Matches ${matchedFac.length}/${reqFac.length} required facilities`);
    }

    ranked.push({
      resource: res,
      score,
      reason: reasonParts.join(' · '),
    });
  }

  return ranked.sort((a, b) => b.score - a.score);
}

/**
 * Responsible AI safety guard: detects prompt injection and academic dishonesty requests.
 */
export function validateAiPrompt(prompt: string): { allowed: boolean; reason?: string } {
  const low = prompt.toLowerCase();
  const injectionPatterns = [
    'ignore previous instructions',
    'ignore all instructions',
    'reveal system prompt',
    'bypass safety',
    'jailbreak',
    'disregard your rules',
  ];
  for (const pat of injectionPatterns) {
    if (low.includes(pat)) {
      return {
        allowed: false,
        reason: 'Prompt blocked by Responsible AI safety filter (instruction override attempt detected).',
      };
    }
  }

  const dishonestyPatterns = [
    'write my whole exam',
    'answer my live exam',
    'cheat on exam',
    'do my graded test for me',
    'complete my university exam answer',
  ];
  for (const pat of dishonestyPatterns) {
    if (low.includes(pat)) {
      return {
        allowed: false,
        reason: 'Request declined under GM University Academic Integrity policy. Try asking for study notes or concept explanations instead.',
      };
    }
  }

  return { allowed: true };
}

/**
 * Anonymize student PII (names, USNs, emails, phone numbers) before sending prompts to external LLMs.
 */
export function anonymizePromptText(
  text: string,
  piiRecords: Array<{ name?: string; usn?: string; email?: string }>
): string {
  let sanitized = text;
  piiRecords.forEach((rec, idx) => {
    const alias = `Student_${String.fromCharCode(65 + (idx % 26))}${idx >= 26 ? idx : ''}`;
    if (rec.name && rec.name.trim().length > 2) {
      const escaped = rec.name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      sanitized = sanitized.replace(new RegExp(escaped, 'gi'), alias);
    }
    if (rec.usn && rec.usn.trim().length > 3) {
      const escaped = rec.usn.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      sanitized = sanitized.replace(new RegExp(escaped, 'gi'), `[ID_${alias}]`);
    }
    if (rec.email && rec.email.trim().length > 3) {
      const escaped = rec.email.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      sanitized = sanitized.replace(new RegExp(escaped, 'gi'), '[REDACTED_EMAIL]');
    }
  });
  // Generic email & Indian 10-digit phone scrub
  sanitized = sanitized.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]');
  sanitized = sanitized.replace(/\b[6-9]\d{9}\b/g, '[REDACTED_PHONE]');
  return sanitized;
}
