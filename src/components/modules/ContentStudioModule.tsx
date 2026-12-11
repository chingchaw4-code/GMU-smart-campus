import { useEffect, useState, type FormEvent } from 'react';
import { Sparkles, Copy, Download, Printer, CheckCircle2, Trash2 } from 'lucide-react';
import { apiRequest, downloadTextFile, exportPrintableHtml } from '../../lib/api';
import { AiBadge } from '../ui/AiBadge';
import type { CampusUser } from '../../types/campus';

interface ContentStudioModuleProps {
  user: CampusUser;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface ContentItem {
  id: number;
  author_name: string;
  content_type: string;
  subject_or_topic: string;
  audience: string;
  tone: string;
  title: string;
  body: string;
  status: 'Draft' | 'Approved' | 'Published';
  ai_provider: string;
  updated_at: string;
}

export function ContentStudioModule({ user, onNotify }: ContentStudioModuleProps) {
  const [items, setItems] = useState<ContentItem[]>([]);
  const [contentType, setContentType] = useState('Announcement');
  const [subjectOrTopic, setSubjectOrTopic] = useState('');
  const [audience, setAudience] = useState('Semester 1 BCA Data Science Students');
  const [tone, setTone] = useState('formal');
  const [length, setLength] = useState('medium');
  const [instructions, setInstructions] = useState('');
  const [loading, setLoading] = useState(false);

  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [meta, setMeta] = useState<{ modeUsed: string; auditLogId: number } | null>(null);

  async function loadContent() {
    const res = await apiRequest<{ items: ContentItem[] }>('/content');
    setItems(res.items);
  }

  useEffect(() => {
    loadContent().catch(() => {});
  }, []);

  async function handleGenerate(e?: FormEvent) {
    if (e) e.preventDefault();
    if (!subjectOrTopic.trim()) return;
    setLoading(true);
    try {
      const res = await apiRequest<{
        draft: { title: string; body: string };
        modeUsed: string;
        auditLogId: number;
      }>('/content/generate', {
        method: 'POST',
        body: { contentType, subjectOrTopic, audience, tone, length, instructions },
      });
      setDraftTitle(res.draft.title);
      setDraftBody(res.draft.body);
      setMeta({ modeUsed: res.modeUsed, auditLogId: res.auditLogId });
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveDraft() {
    if (!draftTitle.trim() || !draftBody.trim()) return;
    try {
      await apiRequest('/content', {
        method: 'POST',
        body: {
          contentType,
          subjectOrTopic,
          audience,
          tone,
          length,
          title: draftTitle,
          body: draftBody,
          aiProvider: meta?.modeUsed || 'offline',
        },
      });
      onNotify('success', 'Saved as Draft for human-in-the-loop review.');
      loadContent();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save draft.');
    }
  }

  async function updateStatus(item: ContentItem, nextStatus: 'Draft' | 'Approved' | 'Published') {
    await apiRequest(`/content/${item.id}`, {
      method: 'PUT',
      body: { title: item.title, body: item.body, status: nextStatus },
    });
    onNotify('success', `Status updated to ${nextStatus}.`);
    loadContent();
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Form */}
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-4 h-fit"
        >
          <div>
            <h2 className="font-display text-lg font-bold">AI Content Generation Studio</h2>
            <p className="text-xs text-stone-500">
              Generate assignments, circulars, lesson plans, and announcements with Draft → Approved → Published workflow.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Content Type</label>
              <select
                value={contentType}
                onChange={(e) => setContentType(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              >
                <option>Announcement</option>
                <option>Assignment</option>
                <option>Quiz</option>
                <option>Circular</option>
                <option>Lesson Plan</option>
                <option>Report</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tone</label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              >
                <option value="formal">Formal</option>
                <option value="friendly">Friendly</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Subject or Topic</label>
            <input
              required
              value={subjectOrTopic}
              onChange={(e) => setSubjectOrTopic(e.target.value)}
              placeholder="e.g. Internal Assessment 2 Timetable & Lab Rules"
              className="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Audience</label>
              <input
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Length</label>
              <select
                value={length}
                onChange={(e) => setLength(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              >
                <option value="short">Short</option>
                <option value="medium">Medium</option>
                <option value="detailed">Detailed</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Extra Instructions</label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Dates, room numbers, submission guidelines..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{loading ? 'Generating Draft...' : 'Generate AI Draft'}</span>
          </button>
        </form>

        {/* Right: Editable Output */}
        <section className="lg:col-span-7 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold">Editable Draft Canvas</h3>
            {meta && <AiBadge modeUsed={meta.modeUsed} auditLogId={meta.auditLogId} compact />}
          </div>

          <input
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="Generated title appears here..."
            className="w-full px-3.5 py-2 text-sm font-semibold rounded-lg border border-stone-200 dark:border-[#4A2529] bg-[#FAF8F6] dark:bg-[#14090A]"
          />
          <textarea
            rows={10}
            value={draftBody}
            onChange={(e) => setDraftBody(e.target.value)}
            placeholder="Generated content appears here for faculty review and editing before approval..."
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-[#FAF8F6] dark:bg-[#14090A]"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!draftBody}
              onClick={handleSaveDraft}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white disabled:opacity-50"
            >
              Save Draft to Review Queue
            </button>
            <button
              type="button"
              disabled={!subjectOrTopic.trim() || loading}
              onClick={() => handleGenerate()}
              className="px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] disabled:opacity-50"
            >
              Regenerate
            </button>
            <button
              type="button"
              disabled={!draftBody}
              onClick={() => {
                navigator.clipboard?.writeText(`${draftTitle}\n\n${draftBody}`);
                onNotify('info', 'Copied to clipboard.');
              }}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] disabled:opacity-50"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </button>
            <button
              type="button"
              disabled={!draftBody}
              onClick={() => downloadTextFile(`${draftTitle || 'gmu_content'}.txt`, `${draftTitle}\n\n${draftBody}`)}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>TXT</span>
            </button>
            <button
              type="button"
              disabled={!draftBody}
              onClick={() =>
                downloadTextFile(
                  `${draftTitle || 'gmu_content'}.doc`,
                  `<html><body><h1>${draftTitle}</h1><p>${draftBody.replace(/\n/g, '<br/>')}</p></body></html>`,
                  'application/msword'
                )
              }
              className="inline-flex items-center gap-1 px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>DOCX</span>
            </button>
            <button
              type="button"
              disabled={!draftBody}
              onClick={() => exportPrintableHtml(draftTitle, draftBody)}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        </section>
      </div>

      {/* Human-in-the-loop Workflow List */}
      <section className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3">
        <h3 className="font-display text-base font-semibold">
          Editorial Workflow Queue (Draft → Approved → Published)
        </h3>
        <div className="divide-y divide-stone-100 dark:divide-[#291417]">
          {items.map((item) => (
            <div key={item.id} className="py-3.5 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1 max-w-3xl">
                <div className="text-xs text-stone-500">
                  {item.content_type} · {item.audience} · By {item.author_name} ·{' '}
                  <strong
                    className={
                      item.status === 'Published'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : item.status === 'Approved'
                          ? 'text-[#8C5E1A] dark:text-[#E5B778]'
                          : 'text-amber-600 dark:text-amber-400'
                    }
                  >
                    {item.status}
                  </strong>
                </div>
                <div className="text-sm font-semibold">{item.title}</div>
                <p className="text-xs text-stone-600 dark:text-stone-300 whitespace-pre-wrap">{item.body}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {item.status === 'Draft' && (
                  <button
                    type="button"
                    onClick={() => updateStatus(item, 'Approved')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#D8A25E] text-[#8C5E1A] dark:text-[#E5B778]"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                )}
                {item.status !== 'Published' && (
                  <button
                    type="button"
                    onClick={() => updateStatus(item, 'Published')}
                    className="px-2.5 py-1.5 text-xs font-semibold rounded bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white"
                  >
                    Publish to Student Feed
                  </button>
                )}
                {(user.role === 'admin' || user.role === 'faculty') && (
                  <button
                    type="button"
                    aria-label={`Delete ${item.title}`}
                    onClick={async () => {
                      await apiRequest(`/content/${item.id}`, { method: 'DELETE' });
                      loadContent();
                    }}
                    className="p-1.5 text-rose-600 rounded hover:bg-rose-50 dark:hover:bg-rose-950"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
