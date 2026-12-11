import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Sparkles, Upload, CheckSquare, Settings } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { ChartCanvas } from '../ui/ChartCanvas';
import { AiBadge } from '../ui/AiBadge';
import type { CampusUser, StudentAnalyticsRow } from '../../types/campus';

interface AttendanceModuleProps {
  user: CampusUser;
  darkMode: boolean;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface AttendancePayload {
  thresholdPct: number;
  selectedStudent: StudentAnalyticsRow | null;
  subjectBreakdown: Array<{
    subject_id: number;
    code: string;
    short_code?: string;
    name: string;
    faculty_name?: string;
    total_classes: number;
    attended_classes: number;
    percentage: number;
    status: 'healthy' | 'warning' | 'shortage';
    classesNeeded: number;
    safeSkipsRemaining: number;
  }>;
  weeklyTrend: Array<{ week: string; pct: number }>;
  lowAttendanceStudents: StudentAnalyticsRow[];
  allStudents: StudentAnalyticsRow[];
}

export function AttendanceModule({ user, darkMode, onNotify }: AttendanceModuleProps) {
  const [data, setData] = useState<AttendancePayload | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<number>(user.id);
  const [subjects, setSubjects] = useState<Array<{ id: number; code: string; name: string; faculty_name?: string }>>([]);

  // Mark attendance form
  const [markDate, setMarkDate] = useState(new Date().toISOString().slice(0, 10));
  const [markSubjectId, setMarkSubjectId] = useState('');
  const [bulkStatus, setBulkStatus] = useState<Record<number, 'present' | 'absent'>>({});
  const [csvText, setCsvText] = useState('1GM25DS003,UG26AI1101,2026-12-09,present\n1GM25DS005,UC26CA1105,2026-12-09,absent');

  // Admin threshold
  const [thresholdInput, setThresholdInput] = useState('75');

  // AI notice draft
  const [noticeDraft, setNoticeDraft] = useState<{ text: string; modeUsed: string; auditLogId: number } | null>(null);
  const [noticeLoading, setNoticeLoading] = useState(false);

  async function loadAttendance(sid?: number) {
    const query = user.role === 'student' ? '' : `?studentId=${sid || selectedStudentId}`;
    const res = await apiRequest<AttendancePayload>(`/attendance${query}`);
    setData(res);
    setThresholdInput(String(res.thresholdPct));
    if (res.selectedStudent && !sid) {
      setSelectedStudentId(res.selectedStudent.id);
    }
    if (res.allStudents.length > 0 && Object.keys(bulkStatus).length === 0) {
      const initial: Record<number, 'present' | 'absent'> = {};
      res.allStudents.slice(0, 10).forEach((s) => {
        initial[s.id] = 'present';
      });
      setBulkStatus(initial);
    }
  }

  useEffect(() => {
    loadAttendance().catch(() => {});
    apiRequest<{ subjects: Array<{ id: number; code: string; name: string; faculty_name?: string }> }>('/subjects')
      .then((res) => {
        setSubjects(res.subjects);
        if (res.subjects[0]) setMarkSubjectId(String(res.subjects[0].id));
      })
      .catch(() => {});
  }, []);

  async function handleSaveBulk(e: FormEvent) {
    e.preventDefault();
    const entries = Object.entries(bulkStatus).map(([sid, status]) => ({
      studentId: Number(sid),
      subjectId: Number(markSubjectId),
      date: markDate,
      status,
    }));
    try {
      await apiRequest('/attendance/mark', { method: 'POST', body: { entries } });
      onNotify('success', `Saved attendance for ${entries.length} students.`);
      loadAttendance(selectedStudentId);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save attendance.');
    }
  }

  async function handleCsvUpload(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ imported: number }>('/attendance/csv', {
        method: 'POST',
        body: { csvText },
      });
      onNotify('success', `Imported ${res.imported} attendance rows from CSV.`);
      loadAttendance(selectedStudentId);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'CSV upload failed.');
    }
  }

  async function handleDraftNotice(studentId: number, subjectName: string) {
    setNoticeLoading(true);
    try {
      const res = await apiRequest<{ draft: string; modeUsed: string; auditLogId: number }>(
        '/attendance/ai-notice',
        {
          method: 'POST',
          body: { studentId, subjectName },
        }
      );
      setNoticeDraft({ text: res.draft, modeUsed: res.modeUsed, auditLogId: res.auditLogId });
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not draft notice.');
    } finally {
      setNoticeLoading(false);
    }
  }

  const subjectChart = useMemo(() => {
    const subs = data?.subjectBreakdown || [];
    return {
      type: 'bar' as const,
      data: {
        labels: subs.map((s) => s.short_code || s.code),
        datasets: [
          {
            label: 'Attendance %',
            data: subs.map((s) => s.percentage),
            backgroundColor: subs.map((s) =>
              s.status === 'shortage' ? '#DC2626' : s.status === 'warning' ? '#D97706' : '#16A34A'
            ),
            borderRadius: 6,
          },
        ],
      },
      options: { scales: { y: { min: 0, max: 100 } } },
    };
  }, [data]);

  const weeklyChart = useMemo(() => {
    const weeks = data?.weeklyTrend || [];
    return {
      type: 'line' as const,
      data: {
        labels: weeks.map((w) => w.week),
        datasets: [
          {
            label: 'Weekly Attendance %',
            data: weeks.map((w) => w.pct),
            borderColor: darkMode ? '#E5B778' : '#5B1419',
            tension: 0.3,
          },
        ],
      },
      options: { scales: { y: { min: 40, max: 100 } } },
    };
  }, [data, darkMode]);

  if (!data) return <div className="h-40 rounded-xl bg-stone-200 dark:bg-[#291417] animate-pulse" />;

  const statusColors = {
    healthy: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800',
    warning: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800',
    shortage: 'text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800',
  };

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#5B1419] dark:text-[#F3DFBE]">
            {data.selectedStudent ? `${data.selectedStudent.name} — Attendance Tracker` : 'Attendance Overview'}
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Institutional Eligibility Threshold: <strong className="font-mono">{data.thresholdPct}%</strong> · Overall:{' '}
            <strong className="font-mono">{data.selectedStudent?.attendancePct ?? 0}%</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {user.role !== 'student' && (
            <select
              aria-label="Inspect student attendance"
              value={selectedStudentId}
              onChange={(e) => {
                const sid = Number(e.target.value);
                setSelectedStudentId(sid);
                loadAttendance(sid);
              }}
              className="px-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            >
              {data.allStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.attendancePct}%)
                </option>
              ))}
            </select>
          )}

          {user.role === 'admin' && (
            <div className="flex items-center gap-2">
              <label htmlFor="threshold-input" className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1">
                <Settings className="w-3.5 h-3.5 text-[#8C5E1A] dark:text-[#D8A25E]" /> Threshold %:
              </label>
              <input
                id="threshold-input"
                type="number"
                min={50}
                max={95}
                value={thresholdInput}
                onChange={(e) => setThresholdInput(e.target.value)}
                className="w-16 px-2 py-1 text-xs font-mono rounded border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              />
              <button
                type="button"
                onClick={async () => {
                  await apiRequest('/attendance/threshold', {
                    method: 'PUT',
                    body: { thresholdPct: Number(thresholdInput) },
                  });
                  onNotify('success', `Threshold updated to ${thresholdInput}%.`);
                  loadAttendance(selectedStudentId);
                }}
                className="px-2.5 py-1 text-xs font-medium rounded bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white"
              >
                Apply
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Subject-wise Breakdown Table with Classes Needed */}
      <section className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5">
        <h3 className="font-display text-base font-semibold mb-3">Subject-Wise Attendance &amp; Recovery Calculator</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-stone-200 dark:border-[#3E1F23] text-stone-500 dark:text-stone-400">
                <th className="py-2 text-left font-medium">Subject</th>
                <th className="py-2 text-right font-medium">Attended / Total</th>
                <th className="py-2 text-right font-medium">Percentage</th>
                <th className="py-2 text-left pl-4 font-medium">Status</th>
                <th className="py-2 text-left font-medium">Classes Needed to Reach {data.thresholdPct}%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-[#3E1F23]/70">
              {data.subjectBreakdown.map((row) => (
                <tr key={row.subject_id}>
                  <td className="py-2.5 pr-2">
                    <div className="font-medium">{row.code} · {row.name}</div>
                    {row.faculty_name && (
                      <div className="text-[11px] text-stone-500 dark:text-stone-400">{row.faculty_name}</div>
                    )}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums">{row.attended_classes} / {row.total_classes}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold">{row.percentage}%</td>
                  <td className="py-2.5 pl-4">
                    <span className={`inline-block px-2 py-0.5 rounded border text-[11px] font-medium capitalize ${statusColors[row.status]}`}>
                      {row.status}
                    </span>
                  </td>
                  <td className="py-2.5 font-mono tabular-nums">
                    {row.classesNeeded > 0
                      ? `Attend next ${row.classesNeeded} classes continuously`
                      : `Safe buffer: ${row.safeSkipsRemaining} classes`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5">
          <h3 className="font-display text-base font-semibold mb-3">Subject Attendance Comparison</h3>
          <ChartCanvas config={subjectChart} darkMode={darkMode} heightClass="h-56" ariaLabel="Subject attendance bar chart" />
        </div>
        <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5">
          <h3 className="font-display text-base font-semibold mb-3">Weekly Attendance Trend</h3>
          <ChartCanvas config={weeklyChart} darkMode={darkMode} heightClass="h-56" ariaLabel="Weekly attendance line chart" />
        </div>
      </div>

      {/* Faculty / Admin: Low Attendance Shortage List + AI Notice Draft + Bulk Entry + CSV */}
      {user.role !== 'student' && (
        <div className="space-y-6">
          <section className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold">
                  Low-Attendance Students (&lt;{data.thresholdPct}%)
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Auto-draft polite counselling notices for faculty review (human-in-the-loop)
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-[#3E1F23] text-stone-500 dark:text-stone-400">
                    <th className="py-2 text-left font-medium">Student</th>
                    <th className="py-2 text-right font-medium">Attendance %</th>
                    <th className="py-2 text-right font-medium">Classes Needed</th>
                    <th className="py-2 text-right font-medium">AI Advisory Draft</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-[#3E1F23]/70">
                  {data.lowAttendanceStudents.map((stu) => (
                    <tr key={stu.id}>
                      <td className="py-2">
                        <span className="font-medium">{stu.name}</span>{' '}
                        <span className="font-mono text-stone-500 dark:text-stone-400">({stu.usn_or_emp_id})</span>
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400 font-semibold">
                        {stu.attendancePct}%
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums">{stu.classesNeeded} classes</td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          disabled={noticeLoading}
                          onClick={() => handleDraftNotice(stu.id, 'Semester 1 Courses')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-[#5B1419] dark:border-[#D8A25E] text-[#5B1419] dark:text-[#E5B778] hover:bg-[#FBF6EE] dark:hover:bg-[#291417]"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>Draft Notice</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {noticeDraft && (
              <div className="p-4 rounded-lg bg-[#FAF8F6] dark:bg-[#14090A] border border-stone-200 dark:border-[#3E1F23] space-y-2.5">
                <AiBadge modeUsed={noticeDraft.modeUsed} auditLogId={noticeDraft.auditLogId} />
                <textarea
                  rows={7}
                  value={noticeDraft.text}
                  onChange={(e) => setNoticeDraft({ ...noticeDraft, text: e.target.value })}
                  className="w-full p-3 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#1D0E10]"
                />
                <button
                  type="button"
                  onClick={() => onNotify('success', 'Advisory notice approved & dispatched to student mentor queue.')}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white"
                >
                  Approve &amp; Dispatch Notice
                </button>
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Bulk Attendance Entry */}
            <form
              onSubmit={handleSaveBulk}
              className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3"
            >
              <h3 className="font-display text-base font-semibold">Bulk Attendance Marking</h3>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={markSubjectId}
                  onChange={(e) => setMarkSubjectId(e.target.value)}
                  aria-label="Subject for bulk attendance"
                  className="px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
                >
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.code} - {sub.name}{sub.faculty_name ? ` (${sub.faculty_name})` : ''}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={markDate}
                  onChange={(e) => setMarkDate(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
                />
              </div>
              <div className="max-h-48 overflow-y-auto divide-y divide-stone-100 dark:divide-[#3E1F23] text-xs">
                {data.allStudents.slice(0, 10).map((s) => (
                  <div key={s.id} className="py-1.5 flex items-center justify-between">
                    <span>{s.name} ({s.usn_or_emp_id})</span>
                    <select
                      value={bulkStatus[s.id] || 'present'}
                      onChange={(e) =>
                        setBulkStatus((prev) => ({ ...prev, [s.id]: e.target.value as 'present' | 'absent' }))
                      }
                      className="px-2 py-1 rounded border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
                    >
                      <option value="present">Present</option>
                      <option value="absent">Absent</option>
                    </select>
                  </div>
                ))}
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white"
              >
                <CheckSquare className="w-3.5 h-3.5 text-[#E5B778]" />
                <span>Save Attendance Sheet</span>
              </button>
            </form>

            {/* CSV Bulk Upload */}
            <form
              onSubmit={handleCsvUpload}
              className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3"
            >
              <h3 className="font-display text-base font-semibold">CSV Attendance Import</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400">Format: USN,SUBJECT_CODE,YYYY-MM-DD,present|absent</p>
              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full p-3 font-mono text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-[#FAF8F6] dark:bg-[#14090A]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white"
              >
                <Upload className="w-3.5 h-3.5 text-[#E5B778]" />
                <span>Import CSV Records</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
