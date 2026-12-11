import { useEffect, useState } from 'react';
import { ShieldCheck, Lock, UserCheck, AlertCircle, Cpu } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { CampusUser } from '../../types/campus';

interface ResponsibleAiModuleProps {
  user: CampusUser;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface OverviewPayload {
  aiMode: 'auto' | 'gemini' | 'offline';
  liveGeminiAvailable: boolean;
  rateLimit: { used: number; limit: number; remaining: number };
  stats: { totalAiCalls: number; blockedPrompts: number };
  auditLogs: Array<{
    id: number;
    user_name: string | null;
    user_role: string;
    module: string;
    prompt_summary: string;
    mode_used: string;
    anonymized: number;
    blocked_reason: string;
    feedback_vote: string | null;
    latency_ms: number;
    created_at: string;
  }>;
}

const AI_TECHNIQUE_MATRIX = [
  ['1. AI Campus Chatbot', 'TF-IDF + Cosine Similarity (Top-3 RAG), Grounded LLM Prompting, Bilingual EN/KN + Web Speech'],
  ['2. Academic Assistance', 'Structured JSON Schema Prompting, Extractive Summarization, Active-Recall Quiz & Flashcards'],
  ['3. Student Performance', 'Explainable Logistic-Weighted Risk Scoring, Statistical Aggregation, Anonymized Study Plan LLM'],
  ['4. Attendance Analysis', 'Threshold Recovery Math, Time-Series Weekly Trend, Human-in-the-Loop Advisory Drafting'],
  ['5. Feedback Analysis', 'Lexicon Sentiment Analysis (Negation & Intensifiers), Keyword Frequency, Topic Classification'],
  ['6. Event Management', 'Prompted Announcement/Tagline/Agenda Synthesis with Human Edit Before Publishing'],
  ['7. Career Guidance', 'TF-IDF Cosine + Weighted Skill Overlap Recommender, Skill-Gap Analysis, 6-Month Roadmap'],
  ['8. Resource Management', 'Interval Conflict Detection, Multi-Criteria Room Ranking, AI Utilization Summary'],
  ['9. AI Content Studio', 'Audience/Tone-Conditioned Generation + Draft → Approved → Published Approval Gate'],
  ['10. Responsible AI Hub', 'PII Anonymization, Prompt-Injection & Academic Integrity Guard, Rate Limiting, Audit Trail'],
];

export function ResponsibleAiModule({ user, onNotify }: ResponsibleAiModuleProps) {
  const [data, setData] = useState<OverviewPayload | null>(null);

  async function loadOverview() {
    const res = await apiRequest<OverviewPayload>('/responsible-ai/overview');
    setData(res);
  }

  useEffect(() => {
    loadOverview().catch(() => {});
  }, []);

  async function changeAiMode(mode: 'auto' | 'gemini' | 'offline') {
    try {
      await apiRequest('/admin/ai-mode', { method: 'PUT', body: { mode } });
      onNotify('success', `AI provider mode set to ${mode.toUpperCase()}.`);
      loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update mode.');
    }
  }

  if (!data) return <div className="h-40 rounded-xl bg-stone-200 dark:bg-[#291417] animate-pulse" />;

  return (
    <div className="space-y-6">
      {/* Visible Disclaimer */}
      <div className="bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl p-4 flex items-start gap-3 text-sm">
        <AlertCircle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
        <div>
          <div className="font-semibold text-amber-900 dark:text-amber-200">
            Verification Notice: AI Can Make Mistakes
          </div>
          <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
            All AI-generated study guides, chatbot answers, at-risk flags, and draft notices are clearly labeled.
            Always verify exam rules, fee figures, and academic decisions against official GM University circulars.
          </p>
        </div>
      </div>

      {/* Safeguards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Lock className="w-4 h-4 text-[#5B1419] dark:text-[#E5B778]" />
            <span>Privacy &amp; PII Anonymization</span>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
            Real student names, USNs, emails, and phone numbers are scrubbed and replaced with aliases (e.g.{' '}
            <code className="font-mono">Student_A</code>) before any prompt leaves the server.
          </p>
        </div>

        <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <UserCheck className="w-4 h-4 text-[#5B1419] dark:text-[#E5B778]" />
            <span>Human-in-the-Loop &amp; Explainability</span>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
            Faculty and admins review all AI shortage notices, announcements, and at-risk flags. Every prediction lists exact contributing factors.
          </p>
        </div>

        <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <ShieldCheck className="w-4 h-4 text-[#5B1419] dark:text-[#E5B778]" />
            <span>Safety, Integrity &amp; Rate Limit</span>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
            Prompt-injection and exam-cheating requests are blocked automatically. Your current quota:{' '}
            <strong className="font-mono tabular-nums">
              {data.rateLimit.remaining}/{data.rateLimit.limit}
            </strong>{' '}
            calls remaining in this 5-minute window.
          </p>
        </div>
      </div>

      {/* Mode Status & Admin Control */}
      <section className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-display text-base font-semibold">
            <Cpu className="w-4 h-4 text-[#5B1419] dark:text-[#E5B778]" />
            <span>Active AI Engine Mode: {data.aiMode.toUpperCase()}</span>
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Live Gemini API Key Configured: <strong>{data.liveGeminiAvailable ? 'Yes' : 'No (Using Offline Fallback)'}</strong> ·
            Total Audited Calls: <span className="font-mono">{data.stats.totalAiCalls}</span> · Guard Blocks:{' '}
            <span className="font-mono">{data.stats.blockedPrompts}</span>
          </p>
        </div>

        {user.role === 'admin' && (
          <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-[#291417] rounded-lg">
            {(['auto', 'gemini', 'offline'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => changeAiMode(m)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize ${
                  data.aiMode === m ? 'bg-white dark:bg-[#1D0E10] shadow-sm' : 'text-stone-600 dark:text-stone-300'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* How This System Uses AI + Bias & Limitations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3">
          <h3 className="font-display text-base font-semibold">How This System Uses AI (Transparency Matrix)</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-stone-200 dark:border-[#3E1F23] text-stone-500">
                  <th className="py-2 text-left font-medium">Module</th>
                  <th className="py-2 text-left font-medium">AI / NLP / Analytics Techniques</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-[#291417]">
                {AI_TECHNIQUE_MATRIX.map(([mod, tech]) => (
                  <tr key={mod}>
                    <td className="py-2 pr-3 font-semibold whitespace-nowrap">{mod}</td>
                    <td className="py-2 text-stone-600 dark:text-stone-300">{tech}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-4 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3">
          <h3 className="font-display text-base font-semibold">Bias, Fairness &amp; Limitations</h3>
          <ul className="text-xs text-stone-600 dark:text-stone-300 space-y-2.5 list-disc list-inside leading-relaxed">
            <li>
              <strong>No Protected-Attribute Bias:</strong> At-risk predictions exclude gender, caste, religion, and socioeconomic status—using only attendance, marks, and feedback signals.
            </li>
            <li>
              <strong>Lexicon Limitations:</strong> Offline sentiment analysis may miss heavy sarcasm or regional slang; faculty review raw comments before policy action.
            </li>
            <li>
              <strong>Scope Boundary:</strong> Chatbot answers strictly from seeded FAQs and refuses to fabricate unknown fees or dates.
            </li>
          </ul>
        </section>
      </div>

      {/* Admin Audit Log */}
      {user.role === 'admin' && (
        <section className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3">
          <h3 className="font-display text-base font-semibold">Admin AI Usage Audit Log</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-stone-200 dark:border-[#3E1F23] text-stone-500">
                  <th className="py-2 text-left">Time</th>
                  <th className="py-2 text-left">User / Role</th>
                  <th className="py-2 text-left">Module</th>
                  <th className="py-2 text-left">Prompt Summary</th>
                  <th className="py-2 text-left">Mode</th>
                  <th className="py-2 text-right">Feedback</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-[#291417]">
                {data.auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 pr-2 font-mono whitespace-nowrap">{log.created_at.slice(0, 16).replace('T', ' ')}</td>
                    <td className="py-2 pr-2 whitespace-nowrap">
                      {log.user_name || 'User'} ({log.user_role})
                    </td>
                    <td className="py-2 pr-2 font-medium whitespace-nowrap">{log.module}</td>
                    <td className="py-2 pr-2 max-w-xs truncate">
                      {log.blocked_reason ? `[BLOCKED] ${log.blocked_reason}` : log.prompt_summary}
                    </td>
                    <td className="py-2 pr-2 font-mono">{log.mode_used}</td>
                    <td className="py-2 text-right font-mono">{log.feedback_vote || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
