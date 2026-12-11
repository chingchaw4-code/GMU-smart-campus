import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Sparkles, Send, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { ChartCanvas } from '../ui/ChartCanvas';
import { AiBadge } from '../ui/AiBadge';
import type { CampusUser } from '../../types/campus';

interface FeedbackModuleProps {
  user: CampusUser;
  darkMode: boolean;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface FeedbackEntry {
  id: number;
  user_id: number;
  authorDisplay: string;
  category: string;
  rating: number;
  comment: string;
  is_anonymous: boolean;
  sentiment: 'positive' | 'neutral' | 'negative';
  sentiment_score: number;
  keywords: string[];
  issue_topic: string;
  created_at: string;
}

interface FeedbackPayload {
  entries: FeedbackEntry[];
  analytics: {
    total: number;
    sentimentCounts: { positive: number; neutral: number; negative: number };
    categoryRatings: Array<{ category: string; avgRating: number; count: number }>;
    recurringIssues: Array<{ topic: string; count: number }>;
    topKeywords: Array<{ word: string; count: number }>;
  };
}

export function FeedbackModule({ user, darkMode, onNotify }: FeedbackModuleProps) {
  const [data, setData] = useState<FeedbackPayload | null>(null);
  const [category, setCategory] = useState('Courses');
  const [rating, setRating] = useState(4);
  const [comment, setComment] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [catFilter, setCatFilter] = useState('All');

  const [execSummary, setExecSummary] = useState<{ summary: string; modeUsed: string; auditLogId: number } | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  async function loadFeedback() {
    const res = await apiRequest<FeedbackPayload>('/feedback');
    setData(res);
  }

  useEffect(() => {
    loadFeedback().catch(() => {});
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!comment.trim()) return;
    try {
      const res = await apiRequest<{ nlp: { sentiment: string; issueTopic: string } }>('/feedback', {
        method: 'POST',
        body: { category, rating, comment, isAnonymous },
      });
      onNotify('success', `Feedback submitted (NLP detected ${res.nlp.sentiment} sentiment · ${res.nlp.issueTopic}).`);
      setComment('');
      loadFeedback();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to submit feedback.');
    }
  }

  async function handleGenerateSummary() {
    setSummaryLoading(true);
    try {
      const res = await apiRequest<{ summary: string; modeUsed: string; auditLogId: number }>(
        '/feedback/ai-summary',
        { method: 'POST' }
      );
      setExecSummary(res);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Summary failed.');
    } finally {
      setSummaryLoading(false);
    }
  }

  const sentimentPie = useMemo(() => {
    const c = data?.analytics.sentimentCounts || { positive: 0, neutral: 0, negative: 0 };
    return {
      type: 'pie' as const,
      data: {
        labels: ['Positive', 'Neutral', 'Negative'],
        datasets: [
          {
            data: [c.positive, c.neutral, c.negative],
            backgroundColor: ['#16A34A', '#D8A25E', '#DC2626'],
            borderWidth: 0,
          },
        ],
      },
    };
  }, [data]);

  const categoryBar = useMemo(() => {
    const cats = data?.analytics.categoryRatings || [];
    return {
      type: 'bar' as const,
      data: {
        labels: cats.map((c) => c.category),
        datasets: [
          {
            label: 'Average Rating (1-5)',
            data: cats.map((c) => c.avgRating),
            backgroundColor: darkMode ? '#D8A25E' : '#5B1419',
            borderRadius: 6,
          },
        ],
      },
      options: { scales: { y: { min: 0, max: 5 } } },
    };
  }, [data, darkMode]);

  const wordFreqChart = useMemo(() => {
    const kws = data?.analytics.topKeywords || [];
    return {
      type: 'bar' as const,
      data: {
        labels: kws.map((k) => k.word),
        datasets: [
          {
            label: 'Mentions',
            data: kws.map((k) => k.count),
            backgroundColor: '#C99347',
            borderRadius: 5,
          },
        ],
      },
    };
  }, [data]);

  if (!data) return <div className="h-40 rounded-xl bg-stone-200 dark:bg-[#291417] animate-pulse" />;

  const visibleEntries =
    catFilter === 'All' ? data.entries : data.entries.filter((e) => e.category === catFilter);

  return (
    <div className="space-y-6">
      {/* Submit Feedback Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-4"
      >
        <div>
          <h2 className="font-display text-lg font-bold text-[#5B1419] dark:text-[#F3DFBE]">Submit Campus Feedback</h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Every entry is analyzed automatically with NLP sentiment scoring, keyword extraction, and issue categorization.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            >
              {['Courses', 'Faculty', 'Labs', 'Library', 'Canteen', 'Wi-Fi', 'Hostel'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Rating (1–5)</label>
            <select
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            >
              {[5, 4, 3, 2, 1].map((r) => (
                <option key={r} value={r}>{r} / 5</option>
              ))}
            </select>
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="rounded border-stone-300 accent-[#5B1419]"
              />
              <span>Submit anonymously</span>
            </label>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Feedback Details</label>
          <textarea
            required
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share constructive feedback about classes, Wi-Fi speed, lab workstations, hostel, or canteen..."
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
          />
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white border border-[#D8A25E]/40"
        >
          <Send className="w-3.5 h-3.5 text-[#E5B778]" />
          <span>Submit Feedback</span>
        </button>
      </form>

      {/* NLP Analytics Dashboard */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5">
          <h3 className="font-display text-base font-semibold mb-3">Sentiment Distribution</h3>
          <ChartCanvas config={sentimentPie} darkMode={darkMode} heightClass="h-52" ariaLabel="Feedback sentiment pie chart" />
        </div>
        <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5">
          <h3 className="font-display text-base font-semibold mb-3">Category Average Rating</h3>
          <ChartCanvas config={categoryBar} darkMode={darkMode} heightClass="h-52" ariaLabel="Category average rating bar chart" />
        </div>
        <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5">
          <h3 className="font-display text-base font-semibold mb-3">Extracted Keyword Frequency</h3>
          <ChartCanvas config={wordFreqChart} darkMode={darkMode} heightClass="h-52" ariaLabel="Feedback keyword frequency chart" />
        </div>
      </div>

      {/* Top Recurring Issues + AI Executive Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3">
          <h3 className="font-display text-base font-semibold">Top Recurring Campus Issues</h3>
          <div className="divide-y divide-stone-100 dark:divide-[#3E1F23]">
            {data.analytics.recurringIssues.map((issue, idx) => (
              <div key={issue.topic} className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-medium">
                  {idx + 1}. {issue.topic}
                </span>
                <span className="font-mono tabular-nums font-semibold text-rose-600 dark:text-rose-400">
                  {issue.count} reports
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold">AI Executive Summary &amp; Action Plan</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400">Synthesizes recurring issues into concrete recommendations</p>
            </div>
            {user.role !== 'student' && (
              <button
                type="button"
                onClick={handleGenerateSummary}
                disabled={summaryLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white border border-[#D8A25E]/40 disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#E5B778]" />
                <span>{summaryLoading ? 'Generating...' : 'Generate Executive Summary'}</span>
              </button>
            )}
          </div>
          {execSummary ? (
            <div className="p-4 rounded-lg bg-[#FAF8F6] dark:bg-[#14090A] border border-stone-200 dark:border-[#3E1F23] space-y-2.5">
              <AiBadge modeUsed={execSummary.modeUsed} auditLogId={execSummary.auditLogId} />
              <div className="text-sm whitespace-pre-wrap leading-relaxed">{execSummary.summary}</div>
            </div>
          ) : (
            <div className="text-xs text-stone-500 dark:text-stone-400 py-4">
              {user.role === 'student'
                ? 'Executive AI summaries are generated for Faculty & Campus Administrators to prioritize campus improvements.'
                : 'Click "Generate Executive Summary" to create an actionable campus improvement brief.'}
            </div>
          )}
        </section>
      </div>

      {/* Feedback Entries Table */}
      <section className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-semibold">
            {user.role === 'student' ? 'My Submitted Feedback' : `All Feedback Entries (${visibleEntries.length})`}
          </h3>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            aria-label="Filter feedback by category"
            className="px-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
          >
            {['All', 'Courses', 'Faculty', 'Labs', 'Library', 'Canteen', 'Wi-Fi', 'Hostel'].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="divide-y divide-stone-100 dark:divide-[#3E1F23]">
          {visibleEntries.slice(0, 25).map((entry) => (
            <div key={entry.id} className="py-3 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs text-stone-500 dark:text-stone-400">
                  {entry.category} · Rating <span className="font-mono font-semibold">{entry.rating}/5</span> ·{' '}
                  <span
                    className={
                      entry.sentiment === 'positive'
                        ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                        : entry.sentiment === 'negative'
                          ? 'text-rose-600 dark:text-rose-400 font-medium'
                          : 'text-stone-600 dark:text-stone-300 font-medium'
                    }
                  >
                    {entry.sentiment}
                  </span>{' '}
                  · {entry.issue_topic} · {entry.authorDisplay}
                </div>
                <p className="text-sm">{entry.comment}</p>
                {entry.keywords.length > 0 && (
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">
                    Keywords: {entry.keywords.join(' · ')}
                  </div>
                )}
              </div>
              {(user.role === 'admin' || entry.user_id === user.id) && (
                <button
                  type="button"
                  aria-label={`Delete feedback ${entry.id}`}
                  onClick={async () => {
                    await apiRequest(`/feedback/${entry.id}`, { method: 'DELETE' });
                    onNotify('success', 'Feedback removed.');
                    loadFeedback();
                  }}
                  className="p-1.5 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
