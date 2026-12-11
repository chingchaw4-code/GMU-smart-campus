import { useEffect, useState, type FormEvent } from 'react';
import { Sparkles, BookmarkPlus, Download, Printer, Trash2, CheckCircle2, XCircle, RotateCw, Search } from 'lucide-react';
import { apiRequest, downloadTextFile, exportPrintableHtml } from '../../lib/api';
import { AiBadge } from '../ui/AiBadge';

interface AcademicModuleProps {
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface StudyPack {
  notes: string;
  summary: string;
  quiz: QuizQuestion[];
  practiceQuestions: { shortAnswer: string[]; longAnswer: string[] };
  flashcards: Array<{ front: string; back: string }>;
}

interface SavedLibraryItem extends StudyPack {
  id: number;
  title: string;
  subject: string;
  difficulty: string;
  length: string;
  notes_md: string;
  summary_md: string;
  ai_provider: string;
  created_at: string;
}

const DEFAULT_BCA_SUBJECTS = [
  'UG26AI1101 Introduction to AI',
  'UC26CA1104 Introduction to Linux with Practice',
  'UC26CA1105 Programming in C',
  'UC26CA1106 Mathematical Foundation',
  'UL26FHE12 English Insight',
  'UL26FHK11/H13 Ksheera Kannada / Katha Sourabha',
];

export function AcademicModule({ onNotify }: AcademicModuleProps) {
  const [topicOrNotes, setTopicOrNotes] = useState('');
  const [subjectOptions, setSubjectOptions] = useState<Array<{ label: string; value: string }>>(
    DEFAULT_BCA_SUBJECTS.map((s) => ({ label: s, value: s }))
  );
  const [subject, setSubject] = useState(DEFAULT_BCA_SUBJECTS[0]);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [length, setLength] = useState<'short' | 'medium' | 'detailed'>('medium');
  const [loading, setLoading] = useState(false);

  const [pack, setPack] = useState<StudyPack | null>(null);
  const [meta, setMeta] = useState<{ modeUsed: string; auditLogId: number } | null>(null);
  const [activeTab, setActiveTab] = useState<'notes' | 'summary' | 'quiz' | 'practice' | 'flashcards'>('notes');

  // Interactive Quiz state
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  // Flashcard flip state
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});

  // Study Library state
  const [library, setLibrary] = useState<SavedLibraryItem[]>([]);
  const [libSearch, setLibSearch] = useState('');

  async function loadLibrary() {
    const res = await apiRequest<{ items: SavedLibraryItem[] }>(
      `/academic/library?q=${encodeURIComponent(libSearch)}`
    );
    setLibrary(res.items);
  }

  useEffect(() => {
    loadLibrary().catch(() => {});
  }, [libSearch]);

  useEffect(() => {
    apiRequest<{ subjects: Array<{ code: string; name: string; faculty_name?: string }> }>('/subjects')
      .then((res) => {
        if (res.subjects && res.subjects.length > 0) {
          const opts = res.subjects.map((s) => ({
            value: `${s.code} ${s.name}`,
            label: s.faculty_name ? `${s.code} ${s.name} (${s.faculty_name})` : `${s.code} ${s.name}`,
          }));
          setSubjectOptions(opts);
          const aiSub = opts.find((o) => o.value.includes('UG26AI1101')) || opts[0];
          if (aiSub) setSubject(aiSub.value);
        }
      })
      .catch(() => {});
  }, []);

  async function handleGenerate(e: FormEvent) {
    e.preventDefault();
    if (!topicOrNotes.trim()) return;
    setLoading(true);
    setQuizSubmitted(false);
    setSelectedAnswers({});
    setFlippedCards({});
    try {
      const res = await apiRequest<{
        generated: StudyPack;
        modeUsed: string;
        auditLogId: number;
      }>('/academic/generate', {
        method: 'POST',
        body: { topicOrNotes, subject, difficulty, length },
      });
      setPack(res.generated);
      setMeta({ modeUsed: res.modeUsed, auditLogId: res.auditLogId });
      setActiveTab('notes');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveToLibrary() {
    if (!pack) return;
    try {
      const title = topicOrNotes.trim().slice(0, 65) || `${subject} Study Pack`;
      await apiRequest('/academic/library', {
        method: 'POST',
        body: {
          title,
          subject,
          difficulty,
          length,
          notes: pack.notes,
          summary: pack.summary,
          quiz: pack.quiz,
          practiceQuestions: pack.practiceQuestions,
          flashcards: pack.flashcards,
          aiProvider: meta?.modeUsed || 'offline',
        },
      });
      onNotify('success', 'Saved to My Study Library.');
      loadLibrary();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save.');
    }
  }

  function handleDownloadTxt() {
    if (!pack) return;
    const text = [
      `GM UNIVERSITY SMART CAMPUS — STUDY PACK`,
      `Subject: ${subject}`,
      `\n--- STUDY NOTES ---\n${pack.notes}`,
      `\n--- SUMMARY ---\n${pack.summary}`,
      `\n--- PRACTICE QUESTIONS ---\nShort Answer:\n${pack.practiceQuestions.shortAnswer.map((q, i) => `${i + 1}. ${q}`).join('\n')}\n\nLong Answer:\n${pack.practiceQuestions.longAnswer.map((q, i) => `${i + 1}. ${q}`).join('\n')}`,
    ].join('\n');
    downloadTextFile('gmu_study_pack.txt', text);
  }

  const quizScore = pack
    ? pack.quiz.reduce((acc, q, idx) => acc + (selectedAnswers[idx] === q.correctIndex ? 1 : 0), 0)
    : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Input Generator & Active Pack */}
      <div className="lg:col-span-8 space-y-6">
        <form
          onSubmit={handleGenerate}
          className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-4"
        >
          <div>
            <h2 className="font-display text-lg font-semibold text-[#5B1419] dark:text-[#F3DFBE]">
              AI Academic Study Generator
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Enter a syllabus topic or paste lecture notes to generate structured notes, summary, interactive quiz, practice questions, and flashcards.
            </p>
          </div>

          <div>
            <label htmlFor="academic-topic" className="block text-xs font-medium mb-1">
              Topic or Pasted Lecture Notes
            </label>
            <textarea
              id="academic-topic"
              required
              rows={3}
              value={topicOrNotes}
              onChange={(e) => setTopicOrNotes(e.target.value)}
              placeholder="e.g. Pointers & Arrays in C, Linux File Permissions, or A* Search in AI..."
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A] focus:outline-none focus:ring-2 focus:ring-[#5B1419] dark:focus:ring-[#D8A25E]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Subject</label>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              >
                {subjectOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              >
                <option value="easy">Easy (Foundational)</option>
                <option value="medium">Medium (Exam Standard)</option>
                <option value="hard">Hard (Analytical / Viva)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Length</label>
              <select
                value={length}
                onChange={(e) => setLength(e.target.value as 'short' | 'medium' | 'detailed')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              >
                <option value="short">Short</option>
                <option value="medium">Medium</option>
                <option value="detailed">Detailed</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white border border-[#D8A25E]/40 transition-colors disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4 text-[#E5B778]" />
            <span>{loading ? 'Generating Study Pack...' : 'Generate Study Pack'}</span>
          </button>
        </form>

        {/* Output Tabs */}
        {pack ? (
          <section className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <AiBadge modeUsed={meta?.modeUsed} auditLogId={meta?.auditLogId} />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveToLibrary}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-[#4A2529] hover:border-[#D8A25E] hover:bg-[#FBF6EE] dark:hover:bg-[#291417]"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-[#8C5E1A] dark:text-[#E5B778]" />
                  <span>Save to Library</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTxt}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-[#4A2529] hover:bg-[#FBF6EE] dark:hover:bg-[#291417]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>TXT</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportPrintableHtml(subject, `${pack.notes}\n\n${pack.summary}`)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-[#4A2529] hover:bg-[#FBF6EE] dark:hover:bg-[#291417]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1 p-1 bg-stone-100 dark:bg-[#291417] rounded-lg">
              {(
                [
                  ['notes', 'Study Notes'],
                  ['summary', 'Summary'],
                  ['quiz', 'Interactive Quiz'],
                  ['practice', 'Practice Qs'],
                  ['flashcards', 'Flashcards'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    activeTab === id
                      ? 'bg-white dark:bg-[#1D0E10] text-[#5B1419] dark:text-[#E5B778] shadow-sm'
                      : 'text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeTab === 'notes' && (
              <div className="p-4 rounded-lg bg-[#FAF8F6] dark:bg-[#14090A] border border-stone-200 dark:border-[#3E1F23] text-sm whitespace-pre-wrap leading-relaxed">
                {pack.notes}
              </div>
            )}

            {activeTab === 'summary' && (
              <div className="p-4 rounded-lg bg-[#FAF8F6] dark:bg-[#14090A] border border-stone-200 dark:border-[#3E1F23] text-sm whitespace-pre-wrap leading-relaxed">
                {pack.summary}
              </div>
            )}

            {activeTab === 'quiz' && (
              <div className="space-y-4">
                {pack.quiz.map((q, qIdx) => {
                  const chosen = selectedAnswers[qIdx];
                  return (
                    <div key={qIdx} className="p-4 rounded-lg border border-stone-200 dark:border-[#3E1F23] space-y-2.5">
                      <div className="text-sm font-semibold">
                        Q{qIdx + 1}. {q.question}
                      </div>
                      <div className="space-y-1.5">
                        {q.options.map((opt, optIdx) => {
                          const isSelected = chosen === optIdx;
                          const isRight = q.correctIndex === optIdx;
                          let style = 'border-stone-200 dark:border-[#4A2529] hover:bg-[#FBF6EE] dark:hover:bg-[#291417]';
                          if (quizSubmitted) {
                            if (isRight) style = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50';
                            else if (isSelected && !isRight) style = 'border-rose-500 bg-rose-50 dark:bg-rose-950/50';
                          } else if (isSelected) {
                            style = 'border-[#5B1419] dark:border-[#D8A25E] bg-[#FBF6EE] dark:bg-[#291417]';
                          }
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              disabled={quizSubmitted}
                              onClick={() => setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                              className={`w-full text-left px-3 py-2 text-xs sm:text-sm rounded-lg border flex items-center justify-between gap-2 ${style}`}
                            >
                              <span>{opt}</span>
                              {quizSubmitted && isRight && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                              {quizSubmitted && isSelected && !isRight && <XCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                      {quizSubmitted && (
                        <div className="text-xs text-stone-600 dark:text-stone-300 bg-[#FAF8F6] dark:bg-[#14090A] p-2.5 rounded border border-stone-200 dark:border-[#3E1F23]">
                          <strong>Explanation:</strong> {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  {!quizSubmitted ? (
                    <button
                      type="button"
                      onClick={() => setQuizSubmitted(true)}
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white"
                    >
                      Submit Quiz Answers
                    </button>
                  ) : (
                    <div className="flex items-center gap-4">
                      <span className="font-mono text-sm font-bold tabular-nums">
                        Score: {quizScore} / {pack.quiz.length} ({Math.round((quizScore / pack.quiz.length) * 100)}%)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setQuizSubmitted(false);
                          setSelectedAnswers({});
                        }}
                        className="px-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529]"
                      >
                        Retry Quiz
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'practice' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="p-4 rounded-lg border border-stone-200 dark:border-[#3E1F23] space-y-2">
                  <h4 className="font-semibold">Short Answer Questions (2–3 Marks)</h4>
                  <ol className="list-decimal list-inside space-y-2 text-stone-700 dark:text-stone-300 text-xs sm:text-sm">
                    {pack.practiceQuestions.shortAnswer.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ol>
                </div>
                <div className="p-4 rounded-lg border border-stone-200 dark:border-[#3E1F23] space-y-2">
                  <h4 className="font-semibold">Long Answer Questions (8–10 Marks)</h4>
                  <ol className="list-decimal list-inside space-y-2 text-stone-700 dark:text-stone-300 text-xs sm:text-sm">
                    {pack.practiceQuestions.longAnswer.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ol>
                </div>
              </div>
            )}

            {activeTab === 'flashcards' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {pack.flashcards.map((card, i) => {
                  const flipped = Boolean(flippedCards[i]);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setFlippedCards((prev) => ({ ...prev, [i]: !prev[i] }))}
                      className="text-left p-4 min-h-32 rounded-xl border border-stone-200 dark:border-[#4A2529] bg-[#FAF8F6] dark:bg-[#14090A] hover:border-[#5B1419] dark:hover:border-[#D8A25E] transition-colors flex flex-col justify-between gap-3"
                    >
                      <div className="text-[11px] font-medium text-[#8C5E1A] dark:text-[#E5B778] flex items-center justify-between">
                        <span>Card {i + 1} · {flipped ? 'Answer' : 'Prompt'}</span>
                        <RotateCw className="w-3.5 h-3.5" />
                      </div>
                      <div className="text-sm font-medium">{flipped ? card.back : card.front}</div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          <div className="bg-white dark:bg-[#1D0E10] border border-dashed border-stone-300 dark:border-[#4A2529] rounded-xl p-8 text-center text-sm text-stone-500 dark:text-stone-400">
            Enter a topic like <strong>&ldquo;C Pointers &amp; Arrays&rdquo;</strong> or <strong>&ldquo;Linux File Permissions&rdquo;</strong> above to build an interactive study pack.
          </div>
        )}
      </div>

      {/* Right: My Study Library */}
      <aside className="lg:col-span-4 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-4 h-fit">
        <div>
          <h3 className="font-display text-base font-semibold text-[#5B1419] dark:text-[#F3DFBE]">My Study Library</h3>
          <p className="text-xs text-stone-500 dark:text-stone-400">Saved study packs for revision</p>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#8C5E1A] dark:text-[#D8A25E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={libSearch}
            onChange={(e) => setLibSearch(e.target.value)}
            placeholder="Search saved notes..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-[#FAF8F6] dark:bg-[#14090A]"
          />
        </div>

        {library.length === 0 ? (
          <div className="text-xs text-stone-500 dark:text-stone-400 py-6 text-center">
            No saved study packs yet. Generate one and click &ldquo;Save to Library&rdquo;.
          </div>
        ) : (
          <div className="space-y-2.5">
            {library.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-lg border border-stone-200 dark:border-[#3E1F23] space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPack({
                        notes: item.notes_md,
                        summary: item.summary_md,
                        quiz: item.quiz,
                        practiceQuestions: item.practiceQuestions,
                        flashcards: item.flashcards,
                      });
                      setMeta({ modeUsed: item.ai_provider, auditLogId: 0 });
                      setQuizSubmitted(false);
                      setSelectedAnswers({});
                    }}
                    className="text-left text-sm font-semibold hover:text-[#5B1419] dark:hover:text-[#E5B778] line-clamp-1"
                  >
                    {item.title}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${item.title}`}
                    onClick={async () => {
                      await apiRequest(`/academic/library/${item.id}`, { method: 'DELETE' });
                      onNotify('success', 'Removed from library.');
                      loadLibrary();
                    }}
                    className="p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950 rounded shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                  {item.subject} · {item.difficulty}
                </div>
              </div>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}
