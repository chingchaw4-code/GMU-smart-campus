import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Sparkles, Plus, Trash2, UserPlus, Search } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { ChartCanvas } from '../ui/ChartCanvas';
import { AiBadge } from '../ui/AiBadge';
import type { CampusUser, StudentAnalyticsRow } from '../../types/campus';

interface PerformanceModuleProps {
  user: CampusUser;
  darkMode: boolean;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface PerformancePayload {
  selectedStudent: StudentAnalyticsRow | null;
  subjectBreakdown: Array<{ code: string; shortCode?: string; subject: string; percentage: number }>;
  strengths: Array<{ code: string; shortCode?: string; subject: string; percentage: number }>;
  weaknesses: Array<{ code: string; shortCode?: string; subject: string; percentage: number }>;
  assessmentTrend: Array<{ assessment: string; percentage: number }>;
  marks: Array<{
    id: number;
    student_id: number;
    student_name: string;
    usn_or_emp_id: string;
    subject_code: string;
    subject_name: string;
    assessment_name: string;
    internal_marks: number;
    internal_max: number;
    exam_marks: number;
    exam_max: number;
  }>;
  students: StudentAnalyticsRow[];
  classStats: {
    averagePct: number;
    highestPct: number;
    lowestPct: number;
    passPct: number;
    histogram: Array<{ bucket: string; count: number }>;
    topPerformers: StudentAnalyticsRow[];
    needingSupport: StudentAnalyticsRow[];
  } | null;
}

export function PerformanceModule({ user, darkMode, onNotify }: PerformanceModuleProps) {
  const [data, setData] = useState<PerformancePayload | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<number>(user.id);
  const [subjects, setSubjects] = useState<Array<{ id: number; code: string; name: string; faculty_name?: string }>>([]);
  const [search, setSearch] = useState('');

  // AI insight state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<{
    insight: string;
    studyPlan: string;
    anonymizedAlias: string;
    modeUsed: string;
    auditLogId: number;
  } | null>(null);

  // Add Mark Form (Faculty/Admin)
  const [markForm, setMarkForm] = useState({
    studentId: '',
    subjectId: '',
    assessmentName: 'IA-1',
    internalMarks: '38',
    examMarks: '76',
  });

  // Add Student Form (Admin)
  const [studentForm, setStudentForm] = useState({ name: '', email: '', usn: '', department: 'BCA - Data Science' });

  async function loadPerformance(sid?: number) {
    const query = user.role === 'student' ? '' : `?studentId=${sid || selectedStudentId}`;
    const res = await apiRequest<PerformancePayload>(`/performance${query}`);
    setData(res);
    if (res.selectedStudent && !sid) {
      setSelectedStudentId(res.selectedStudent.id);
    }
  }

  useEffect(() => {
    loadPerformance().catch(() => {});
    apiRequest<{ subjects: Array<{ id: number; code: string; name: string; faculty_name?: string }> }>('/subjects')
      .then((res) => {
        setSubjects(res.subjects);
        if (res.subjects[0]) setMarkForm((f) => ({ ...f, subjectId: String(res.subjects[0].id) }));
      })
      .catch(() => {});
  }, []);

  async function handleAiInsight() {
    setAiLoading(true);
    try {
      const res = await apiRequest<{
        insight: string;
        studyPlan: string;
        anonymizedAlias: string;
        modeUsed: string;
        auditLogId: number;
      }>('/performance/ai-insight', {
        method: 'POST',
        body: { studentId: selectedStudentId },
      });
      setAiResult(res);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Insight generation failed.');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleAddMark(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/marks', {
        method: 'POST',
        body: {
          studentId: Number(markForm.studentId || selectedStudentId),
          subjectId: Number(markForm.subjectId),
          assessmentName: markForm.assessmentName,
          internalMarks: Number(markForm.internalMarks),
          examMarks: Number(markForm.examMarks),
        },
      });
      onNotify('success', 'Marks recorded.');
      loadPerformance(selectedStudentId);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not save marks.');
    }
  }

  async function handleAddStudent(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/students', { method: 'POST', body: studentForm });
      onNotify('success', 'Student enrolled.');
      setStudentForm({ name: '', email: '', usn: '', department: 'BCA - Data Science' });
      loadPerformance(selectedStudentId);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to enroll student.');
    }
  }

  const subjectChart = useMemo(() => {
    const list = data?.subjectBreakdown || [];
    return {
      type: 'bar' as const,
      data: {
        labels: list.map((s) => s.shortCode || s.code),
        datasets: [
          {
            label: 'Subject %',
            data: list.map((s) => s.percentage),
            backgroundColor: darkMode ? '#D8A25E' : '#5B1419',
            borderRadius: 6,
          },
        ],
      },
      options: { scales: { y: { min: 0, max: 100 } } },
    };
  }, [data, darkMode]);

  const trendChart = useMemo(() => {
    const trend = data?.assessmentTrend || [];
    return {
      type: 'line' as const,
      data: {
        labels: trend.map((t) => t.assessment),
        datasets: [
          {
            label: 'Assessment Trend %',
            data: trend.map((t) => t.percentage),
            borderColor: darkMode ? '#E5B778' : '#5B1419',
            backgroundColor: darkMode ? 'rgba(216, 162, 94, 0.16)' : 'rgba(91, 20, 25, 0.12)',
            tension: 0.3,
            fill: true,
          },
        ],
      },
      options: { scales: { y: { min: 0, max: 100 } } },
    };
  }, [data, darkMode]);

  const histogramChart = useMemo(() => {
    const hist = data?.classStats?.histogram || [];
    return {
      type: 'bar' as const,
      data: {
        labels: hist.map((h) => h.bucket),
        datasets: [
          {
            label: 'Students',
            data: hist.map((h) => h.count),
            backgroundColor: ['#DC2626', '#D97706', '#C99347', '#5B1419', '#16A34A'],
            borderRadius: 6,
          },
        ],
      },
    };
  }, [data]);

  if (!data) return <div className="h-40 rounded-xl bg-stone-200 dark:bg-[#291417] animate-pulse" />;

  const stu = data.selectedStudent;
  const filteredMarks = data.marks.filter(
    (m) =>
      m.student_name.toLowerCase().includes(search.toLowerCase()) ||
      m.subject_code.toLowerCase().includes(search.toLowerCase()) ||
      m.usn_or_emp_id.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Faculty/Admin Student Selector & Class KPIs */}
      {user.role !== 'student' && data.classStats && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-4">
              <div className="text-xs text-stone-500 dark:text-stone-400">Class Average</div>
              <div className="font-mono text-2xl font-bold tabular-nums text-[#5B1419] dark:text-[#F3DFBE]">
                {data.classStats.averagePct}%
              </div>
            </div>
            <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-4">
              <div className="text-xs text-stone-500 dark:text-stone-400">Highest / Lowest</div>
              <div className="font-mono text-2xl font-bold tabular-nums">
                {data.classStats.highestPct}% / {data.classStats.lowestPct}%
              </div>
            </div>
            <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-4">
              <div className="text-xs text-stone-500 dark:text-stone-400">Pass Percentage</div>
              <div className="font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {data.classStats.passPct}%
              </div>
            </div>
            <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-4">
              <div className="text-xs text-stone-500 dark:text-stone-400">Inspect Student</div>
              <select
                aria-label="Select student to inspect"
                value={selectedStudentId}
                onChange={(e) => {
                  const sid = Number(e.target.value);
                  setSelectedStudentId(sid);
                  setAiResult(null);
                  loadPerformance(sid);
                }}
                className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              >
                {data.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.usn_or_emp_id})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Selected Student Snapshot + Explainable At-Risk Model */}
      {stu && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[#5B1419] dark:text-[#F3DFBE]">{stu.name}</h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {stu.usn_or_emp_id} · Class Rank #{stu.classRank} · Overall {stu.avgMarksPct}%
                </p>
              </div>
              <button
                type="button"
                onClick={handleAiInsight}
                disabled={aiLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white border border-[#D8A25E]/40 disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#E5B778]" />
                <span>{aiLoading ? 'Analyzing...' : 'Generate AI Insight & Study Plan'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3 rounded-lg bg-[#FAF8F6] dark:bg-[#14090A] border border-stone-200 dark:border-[#3E1F23]">
                <div className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1">Top Strengths</div>
                {data.strengths.map((s) => (
                  <div key={s.code} className="flex justify-between py-0.5">
                    <span className="truncate pr-2">{s.subject}</span>
                    <span className="font-mono tabular-nums font-semibold">{s.percentage}%</span>
                  </div>
                ))}
              </div>
              <div className="p-3 rounded-lg bg-[#FAF8F6] dark:bg-[#14090A] border border-stone-200 dark:border-[#3E1F23]">
                <div className="font-semibold text-amber-700 dark:text-amber-400 mb-1">Focus Areas</div>
                {data.weaknesses.map((s) => (
                  <div key={s.code} className="flex justify-between py-0.5">
                    <span className="truncate pr-2">{s.subject}</span>
                    <span className="font-mono tabular-nums font-semibold">{s.percentage}%</span>
                  </div>
                ))}
              </div>
            </div>

            {aiResult && (
              <div className="p-4 rounded-lg bg-[#FAF8F6] dark:bg-[#14090A] border border-stone-200 dark:border-[#3E1F23] space-y-2.5">
                <AiBadge modeUsed={aiResult.modeUsed} auditLogId={aiResult.auditLogId} />
                <div className="text-xs text-stone-500 dark:text-stone-400">
                  Privacy verified: External prompt anonymized as <strong>{aiResult.anonymizedAlias}</strong>
                </div>
                <p className="text-sm leading-relaxed">{aiResult.insight}</p>
                <pre className="text-xs whitespace-pre-wrap font-sans text-stone-700 dark:text-stone-300 leading-relaxed">
                  {aiResult.studyPlan}
                </pre>
              </div>
            )}
          </section>

          {/* Explainable At-Risk ML Card */}
          <section className="lg:col-span-5 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">Explainable At-Risk Prediction</h3>
              <span
                className={`font-mono text-xs font-bold px-2.5 py-1 rounded border ${
                  stu.risk.riskLevel === 'High'
                    ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300'
                    : stu.risk.riskLevel === 'Medium'
                      ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                }`}
              >
                {stu.risk.riskLevel} Risk · {stu.risk.riskScore}/100
              </span>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Logistic risk probability: <span className="font-mono font-semibold">{Math.round(stu.risk.probability * 100)}%</span>. Contributing factors:
            </p>
            <div className="space-y-2.5">
              {stu.risk.factors.map((f, i) => (
                <div key={i} className="p-3 rounded-lg bg-[#FAF8F6] dark:bg-[#14090A] border border-stone-200 dark:border-[#3E1F23] text-xs">
                  <div className="flex items-center justify-between font-semibold mb-1">
                    <span>{f.factor}</span>
                    <span className="font-mono tabular-nums text-[#8C5E1A] dark:text-[#E5B778]">+{f.impact} pts</span>
                  </div>
                  <div className="text-stone-600 dark:text-stone-300">{f.detail}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5">
          <h3 className="font-display text-base font-semibold mb-3">Subject-Wise Percentage</h3>
          <ChartCanvas config={subjectChart} darkMode={darkMode} heightClass="h-56" ariaLabel="Subject-wise marks bar chart" />
        </div>
        <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5">
          <h3 className="font-display text-base font-semibold mb-3">
            {user.role === 'student' ? 'Assessment Trend (IA-1 to Finals)' : 'Class Score Distribution Histogram'}
          </h3>
          <ChartCanvas
            config={user.role === 'student' ? trendChart : histogramChart}
            darkMode={darkMode}
            heightClass="h-56"
            ariaLabel="Assessment trend or distribution chart"
          />
        </div>
      </div>

      {/* Faculty / Admin: Record Marks + Admin Enroll Student */}
      {user.role !== 'student' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleAddMark}
            className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3"
          >
            <h3 className="font-display text-base font-semibold">Record Assessment Marks</h3>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={markForm.studentId || selectedStudentId}
                onChange={(e) => setMarkForm({ ...markForm, studentId: e.target.value })}
                aria-label="Student"
                className="px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              >
                {data.students.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.usn_or_emp_id})</option>
                ))}
              </select>
              <select
                value={markForm.subjectId}
                onChange={(e) => setMarkForm({ ...markForm, subjectId: e.target.value })}
                aria-label="Subject"
                className="px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              >
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.code} - {sub.name}{sub.faculty_name ? ` (${sub.faculty_name})` : ''}
                  </option>
                ))}
              </select>
              <input
                value={markForm.assessmentName}
                onChange={(e) => setMarkForm({ ...markForm, assessmentName: e.target.value })}
                placeholder="Assessment (e.g. IA-1)"
                className="px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={markForm.internalMarks}
                  onChange={(e) => setMarkForm({ ...markForm, internalMarks: e.target.value })}
                  placeholder="IA /50"
                  className="w-1/2 px-2.5 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={markForm.examMarks}
                  onChange={(e) => setMarkForm({ ...markForm, examMarks: e.target.value })}
                  placeholder="Exam /100"
                  className="w-1/2 px-2.5 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
                />
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white"
            >
              <Plus className="w-3.5 h-3.5 text-[#E5B778]" />
              <span>Save Marks</span>
            </button>
          </form>

          {user.role === 'admin' && (
            <form
              onSubmit={handleAddStudent}
              className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3"
            >
              <h3 className="font-display text-base font-semibold">Enroll New Student</h3>
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  value={studentForm.name}
                  onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })}
                  placeholder="Full Name"
                  className="px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
                />
                <input
                  required
                  value={studentForm.usn}
                  onChange={(e) => setStudentForm({ ...studentForm, usn: e.target.value })}
                  placeholder="USN (e.g. 1GM25DS031)"
                  className="px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
                />
                <input
                  required
                  type="email"
                  value={studentForm.email}
                  onChange={(e) => setStudentForm({ ...studentForm, email: e.target.value })}
                  placeholder="student@gmu.edu.in"
                  className="px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
                />
                <input
                  value={studentForm.department}
                  onChange={(e) => setStudentForm({ ...studentForm, department: e.target.value })}
                  placeholder="Department"
                  className="px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#E5B778]" />
                <span>Add Student</span>
              </button>
            </form>
          )}
        </div>
      )}

      {/* Marks Ledger Table */}
      <section className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-semibold">Assessment Marks Ledger</h3>
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-[#8C5E1A] dark:text-[#D8A25E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by student or subject..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-[#FAF8F6] dark:bg-[#14090A]"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-stone-200 dark:border-[#3E1F23] text-stone-500 dark:text-stone-400">
                <th className="py-2 text-left font-medium">Student</th>
                <th className="py-2 text-left font-medium">Subject</th>
                <th className="py-2 text-left font-medium">Assessment</th>
                <th className="py-2 text-right font-medium">Internal</th>
                <th className="py-2 text-right font-medium">Exam</th>
                <th className="py-2 text-right font-medium">Total %</th>
                {user.role !== 'student' && <th className="py-2 text-right font-medium">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-[#3E1F23]/70">
              {filteredMarks.slice(0, 30).map((m) => {
                const pct = (((m.internal_marks + m.exam_marks) * 100) / (m.internal_max + m.exam_max)).toFixed(1);
                return (
                  <tr key={m.id} className="hover:bg-[#FBF6EE] dark:hover:bg-[#291417]">
                    <td className="py-2 pr-2">
                      <span className="font-medium">{m.student_name}</span>{' '}
                      <span className="font-mono text-stone-500 dark:text-stone-400">({m.usn_or_emp_id})</span>
                    </td>
                    <td className="py-2 pr-2">{m.subject_code}</td>
                    <td className="py-2 pr-2">{m.assessment_name}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{m.internal_marks}/{m.internal_max}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{m.exam_marks}/{m.exam_max}</td>
                    <td className="py-2 text-right font-mono tabular-nums font-semibold">{pct}%</td>
                    {user.role !== 'student' && (
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          aria-label={`Delete mark row ${m.id}`}
                          onClick={async () => {
                            await apiRequest(`/marks/${m.id}`, { method: 'DELETE' });
                            onNotify('success', 'Mark deleted.');
                            loadPerformance(selectedStudentId);
                          }}
                          className="p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
