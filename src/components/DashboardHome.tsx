import { useEffect, useMemo, useState } from 'react';
import { Sparkles, AlertTriangle, Calendar, ArrowRight, Megaphone, BookOpen } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { ChartCanvas } from './ui/ChartCanvas';
import { AiBadge } from './ui/AiBadge';
import type { CampusUser, ModuleId, StudentAnalyticsRow } from '../types/campus';

interface DashboardHomeProps {
  user: CampusUser;
  darkMode: boolean;
  onNavigate: (mod: ModuleId) => void;
}

interface CurriculumSubject {
  id: number;
  code: string;
  short_code: string;
  name: string;
  semester: number;
  credits: number;
  lecture_hours: number;
  tutorial_hours: number;
  practical_hours: number;
  faculty_name: string;
  department: string;
}

interface DashboardPayload {
  role: string;
  thresholdPct: number;
  studentSummary?: StudentAnalyticsRow | null;
  subjectPerformance?: Array<{ code: string; short_code?: string; name: string; pct: number }>;
  subjects?: CurriculumSubject[];
  kpis?: {
    totalStudents: number;
    lowAttendanceCount: number;
    highRiskCount: number;
    pendingApprovals: number;
    resourceUtilizationPct: number;
    aiCallsLogged: number;
  };
  sentimentBreakdown?: Array<{ sentiment: string; cnt: number }>;
  lowAttendanceStudents?: StudentAnalyticsRow[];
  earlyWarningStudents?: StudentAnalyticsRow[];
  upcomingEvents: Array<{
    id: number;
    title: string;
    event_date: string;
    event_time: string;
    venue: string;
    event_type: string;
    registered_count: number;
    capacity: number;
  }>;
  publishedAnnouncements: Array<{
    id: number;
    content_type: string;
    title: string;
    body: string;
    author_name: string;
    updated_at: string;
  }>;
}

export function DashboardHome({ user, darkMode, onNavigate }: DashboardHomeProps) {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [digest, setDigest] = useState<{ text: string; modeUsed: string; auditLogId: number } | null>(null);
  const [digestLoading, setDigestLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiRequest<DashboardPayload>('/dashboard')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user.id]);

  async function handleGenerateDigest() {
    setDigestLoading(true);
    try {
      const res = await apiRequest<{ digest: string; modeUsed: string; auditLogId: number }>(
        '/dashboard/weekly-digest',
        { method: 'POST' }
      );
      setDigest({ text: res.digest, modeUsed: res.modeUsed, auditLogId: res.auditLogId });
    } finally {
      setDigestLoading(false);
    }
  }

  const studentChartConfig = useMemo(() => {
    const subs = data?.subjectPerformance || [];
    return {
      type: 'bar' as const,
      data: {
        labels: subs.map((s) => s.short_code || s.code),
        datasets: [
          {
            label: 'Average Score (%)',
            data: subs.map((s) => Number(s.pct.toFixed(1))),
            backgroundColor: darkMode ? '#D8A25E' : '#5B1419',
            borderRadius: 6,
          },
        ],
      },
      options: {
        scales: { y: { min: 0, max: 100 } },
      },
    };
  }, [data, darkMode]);

  const sentimentChartConfig = useMemo(() => {
    const rows = data?.sentimentBreakdown || [];
    const pos = rows.find((r) => r.sentiment === 'positive')?.cnt || 0;
    const neu = rows.find((r) => r.sentiment === 'neutral')?.cnt || 0;
    const neg = rows.find((r) => r.sentiment === 'negative')?.cnt || 0;
    return {
      type: 'doughnut' as const,
      data: {
        labels: ['Positive', 'Neutral', 'Negative'],
        datasets: [
          {
            data: [pos, neu, neg],
            backgroundColor: ['#16A34A', '#D8A25E', '#DC2626'],
            borderWidth: 0,
          },
        ],
      },
    };
  }, [data]);

  if (loading || !data) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 animate-pulse">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 rounded-xl bg-stone-200 dark:bg-[#291417]" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome & Quick Actions */}
      <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#5B1419] dark:text-[#F3DFBE]">Welcome back, {user.name}</h2>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            {user.role === 'student'
              ? `Semester ${user.semester || 1} · ${user.department} · ${user.usnOrEmpId}`
              : `${user.department} · ${user.usnOrEmpId} · GM University Smart Campus`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {user.role === 'student' ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate('academic')}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] dark:hover:bg-[#96252E] text-white border border-[#D8A25E]/40 transition-colors whitespace-nowrap"
              >
                Open Academic Assistant
              </button>
              <button
                type="button"
                onClick={() => onNavigate('career')}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-[#4A2529] hover:border-[#D8A25E] hover:bg-[#FBF6EE] dark:hover:bg-[#291417] whitespace-nowrap"
              >
                Career Match
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] dark:hover:bg-[#96252E] text-white border border-[#D8A25E]/40 transition-colors whitespace-nowrap"
              >
                Mark Attendance
              </button>
              <button
                type="button"
                onClick={() => onNavigate('content')}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-[#4A2529] hover:border-[#D8A25E] hover:bg-[#FBF6EE] dark:hover:bg-[#291417] whitespace-nowrap"
              >
                Content Studio
              </button>
            </>
          )}
        </div>
      </div>

      {/* Role-Specific KPI Cards */}
      {user.role === 'student' && data.studentSummary ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-4">
            <div className="text-xs text-stone-500 dark:text-stone-400">Overall Attendance</div>
            <div className="font-mono text-2xl font-bold tabular-nums mt-1 text-[#5B1419] dark:text-[#F3DFBE]">
              {data.studentSummary.attendancePct}%
            </div>
            <div className="text-xs mt-1 text-stone-500 dark:text-stone-400">
              {data.studentSummary.attendancePct >= data.thresholdPct
                ? `Above ${data.thresholdPct}% eligibility`
                : `Need ${data.studentSummary.classesNeeded} consecutive classes`}
            </div>
          </div>

          <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-4">
            <div className="text-xs text-stone-500 dark:text-stone-400">Assessment Average</div>
            <div className="font-mono text-2xl font-bold tabular-nums mt-1 text-[#5B1419] dark:text-[#F3DFBE]">
              {data.studentSummary.avgMarksPct}%
            </div>
            <div className="text-xs mt-1 text-stone-500 dark:text-stone-400">
              Class Rank #{data.studentSummary.classRank}
            </div>
          </div>

          <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-4">
            <div className="text-xs text-stone-500 dark:text-stone-400">Standing & Risk Indicator</div>
            <div className="font-mono text-2xl font-bold tabular-nums mt-1">
              {data.studentSummary.risk.riskLevel}
            </div>
            <div className="text-xs mt-1 text-stone-500 dark:text-stone-400">
              Score {data.studentSummary.risk.riskScore}/100
            </div>
          </div>

          <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-4">
            <div className="text-xs text-stone-500 dark:text-stone-400">Upcoming Campus Events</div>
            <div className="font-mono text-2xl font-bold tabular-nums mt-1 text-[#8C5E1A] dark:text-[#E5B778]">
              {data.upcomingEvents.length}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('events')}
              className="text-xs mt-1 text-[#5B1419] dark:text-[#E5B778] font-semibold inline-flex items-center gap-1"
            >
              <span>Browse &amp; Register</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      ) : data.kpis ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-4">
            <div className="text-xs text-stone-500 dark:text-stone-400">Total Enrolled Students</div>
            <div className="font-mono text-2xl font-bold tabular-nums mt-1 text-[#5B1419] dark:text-[#F3DFBE]">
              {data.kpis.totalStudents}
            </div>
            <div className="text-xs mt-1 text-stone-500 dark:text-stone-400">Semester 1 · BCA Data Science</div>
          </div>

          <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-4">
            <div className="text-xs text-stone-500 dark:text-stone-400">Below {data.thresholdPct}% Attendance</div>
            <div className="font-mono text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400 mt-1">
              {data.kpis.lowAttendanceCount}
            </div>
            <div className="text-xs mt-1 text-stone-500 dark:text-stone-400">
              {data.kpis.highRiskCount} High-Risk students flagged
            </div>
          </div>

          <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-4">
            <div className="text-xs text-stone-500 dark:text-stone-400">Resource Utilization</div>
            <div className="font-mono text-2xl font-bold tabular-nums mt-1 text-[#8C5E1A] dark:text-[#E5B778]">
              {data.kpis.resourceUtilizationPct}%
            </div>
            <div className="text-xs mt-1 text-stone-500 dark:text-stone-400">
              {data.kpis.pendingApprovals} pending booking approvals
            </div>
          </div>

          <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-4">
            <div className="text-xs text-stone-500 dark:text-stone-400">AI Audit Log Entries</div>
            <div className="font-mono text-2xl font-bold tabular-nums mt-1 text-[#5B1419] dark:text-[#F3DFBE]">
              {data.kpis.aiCallsLogged}
            </div>
            <div className="text-xs mt-1 text-stone-500 dark:text-stone-400">PII anonymized · Guarded</div>
          </div>
        </div>
      ) : null}

      {/* Admin / Faculty AI Weekly Campus Digest */}
      {(user.role === 'admin' || user.role === 'faculty') && (
        <section className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold">AI Weekly Campus Digest</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Synthesizes attendance alerts, early-warning risk counts, feedback issues, and upcoming events.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateDigest}
              disabled={digestLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white border border-[#D8A25E]/40 transition-colors disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#E5B778]" />
              <span>{digestLoading ? 'Summarizing...' : 'Generate Weekly Digest'}</span>
            </button>
          </div>
          {digest && (
            <div className="p-4 rounded-lg bg-[#FAF8F6] dark:bg-[#14090A] border border-stone-200 dark:border-[#3E1F23] space-y-2.5">
              <AiBadge modeUsed={digest.modeUsed} auditLogId={digest.auditLogId} />
              <div className="text-sm whitespace-pre-wrap leading-relaxed">{digest.text}</div>
            </div>
          )}
        </section>
      )}

      {/* Middle Row: Chart + Early Warning OR Announcements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5">
          <h3 className="font-display text-base font-semibold mb-1">
            {user.role === 'student' ? 'Subject Performance Snapshot' : 'Campus Feedback Sentiment'}
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 mb-4">
            {user.role === 'student'
              ? 'Average percentage across IA-1, IA-2, and Semester End assessments'
              : 'Lexicon-based NLP sentiment classification across student feedback'}
          </p>
          <ChartCanvas
            config={user.role === 'student' ? studentChartConfig : sentimentChartConfig}
            darkMode={darkMode}
            heightClass="h-60"
            ariaLabel={user.role === 'student' ? 'Student subject performance chart' : 'Campus feedback sentiment chart'}
          />
        </section>

        {user.role === 'student' ? (
          <section className="lg:col-span-6 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#5B1419] dark:text-[#E5B778]" />
                <span>Published Campus Announcements</span>
              </h3>
            </div>
            <div className="divide-y divide-stone-200 dark:divide-[#3E1F23]">
              {data.publishedAnnouncements.map((item) => (
                <div key={item.id} className="py-3 first:pt-1 last:pb-1">
                  <div className="text-xs text-[#8C5E1A] dark:text-[#E5B778] font-medium">
                    {item.content_type} · {item.author_name}
                  </div>
                  <div className="text-sm font-semibold mt-0.5">{item.title}</div>
                  <p className="text-xs text-stone-600 dark:text-stone-300 mt-1 line-clamp-2">{item.body}</p>
                </div>
              ))}
            </div>
          </section>
        ) : (
          <section className="lg:col-span-6 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Early-Warning Risk Panel</span>
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Combines attendance shortage, low marks, and negative feedback signals
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('performance')}
                className="text-xs font-semibold text-[#5B1419] dark:text-[#E5B778]"
              >
                Full Analysis
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-[#3E1F23] text-stone-500 dark:text-stone-400">
                    <th className="py-2 text-left font-medium">Student</th>
                    <th className="py-2 text-right font-medium">Attend %</th>
                    <th className="py-2 text-right font-medium">Marks %</th>
                    <th className="py-2 text-right font-medium">Risk Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-[#3E1F23]/70">
                  {(data.earlyWarningStudents || []).slice(0, 6).map((stu) => (
                    <tr key={stu.id} className="hover:bg-[#FBF6EE] dark:hover:bg-[#291417]">
                      <td className="py-2 pr-2">
                        <div className="font-medium">{stu.name}</div>
                        <div className="font-mono text-[11px] text-stone-500 dark:text-stone-400">{stu.usn_or_emp_id}</div>
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums">{stu.attendancePct}%</td>
                      <td className="py-2 text-right font-mono tabular-nums">{stu.avgMarksPct}%</td>
                      <td className="py-2 text-right font-mono tabular-nums">
                        <span
                          className={
                            stu.risk.riskLevel === 'High'
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : 'text-amber-600 dark:text-amber-400 font-semibold'
                          }
                        >
                          {stu.risk.riskScore}/100 ({stu.risk.riskLevel})
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      {/* BCA Data Science Semester 1 Curriculum & Faculty Allocation */}
      {data.subjects && data.subjects.length > 0 && (
        <section className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#5B1419] dark:text-[#E5B778]" />
                <span>BCA Data Science · Semester 1 Subjects &amp; Faculty Allocation</span>
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                School of Computer Applications · 6 Core Courses (17 Credits Total)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('academic')}
              className="text-xs font-semibold text-[#5B1419] dark:text-[#E5B778]"
            >
              Open Study Generator
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-stone-200 dark:border-[#3E1F23] text-stone-500 dark:text-stone-400">
                  <th className="py-2 text-left font-medium">Subject Code</th>
                  <th className="py-2 text-left font-medium">Short</th>
                  <th className="py-2 text-left font-medium">Subject Name</th>
                  <th className="py-2 text-center font-medium">Cr</th>
                  <th className="py-2 text-center font-medium">L-T-P</th>
                  <th className="py-2 text-left font-medium">Faculty Member</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-[#3E1F23]/70">
                {data.subjects.map((sub) => (
                  <tr key={sub.id} className="hover:bg-[#FBF6EE] dark:hover:bg-[#291417]">
                    <td className="py-2 pr-3 font-mono font-semibold text-[#5B1419] dark:text-[#E5B778] whitespace-nowrap">
                      {sub.code}
                    </td>
                    <td className="py-2 pr-3 font-mono text-stone-600 dark:text-stone-300 whitespace-nowrap">
                      {sub.short_code}
                    </td>
                    <td className="py-2 pr-3 font-medium">{sub.name}</td>
                    <td className="py-2 px-2 text-center font-mono tabular-nums">{sub.credits}</td>
                    <td className="py-2 px-2 text-center font-mono tabular-nums whitespace-nowrap text-stone-500 dark:text-stone-400">
                      {sub.lecture_hours}-{sub.tutorial_hours}-{sub.practical_hours}
                    </td>
                    <td className="py-2 pl-2 font-medium">{sub.faculty_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Upcoming Events Strip */}
      <section className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-base font-semibold flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#5B1419] dark:text-[#E5B778]" />
            <span>Upcoming Campus Events</span>
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('events')}
            className="text-xs font-semibold text-[#5B1419] dark:text-[#E5B778]"
          >
            View All Events
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {data.upcomingEvents.map((ev) => (
            <div
              key={ev.id}
              className="p-3.5 rounded-lg border border-stone-200 dark:border-[#3E1F23] bg-[#FAF8F6] dark:bg-[#14090A] space-y-1.5"
            >
              <div className="text-xs text-[#8C5E1A] dark:text-[#E5B778] font-medium">
                {ev.event_type} · {ev.event_date}
              </div>
              <div className="text-sm font-semibold line-clamp-1">{ev.title}</div>
              <div className="text-xs text-stone-500 dark:text-stone-400 truncate">{ev.venue}</div>
              <div className="text-xs font-mono tabular-nums text-stone-600 dark:text-stone-300">
                {ev.registered_count}/{ev.capacity} registered
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
