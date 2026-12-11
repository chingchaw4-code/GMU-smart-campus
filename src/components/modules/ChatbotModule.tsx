import { useEffect, useState, type FormEvent } from 'react';
import { Send, Mic, MicOff, Trash2, ThumbsUp, ThumbsDown, Languages, Plus, Pencil, Search } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { CampusUser } from '../../types/campus';

interface ChatbotModuleProps {
  user: CampusUser;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  language: 'en' | 'kn';
  source_label: string;
  is_ai_generated: number;
  feedback_vote: 'up' | 'down' | null;
  created_at: string;
}

interface FaqItem {
  id: number;
  question: string;
  answer: string;
  category: string;
  office_contact: string;
}

const FAQ_CATEGORIES = ['All', 'Courses', 'Campus Facilities', 'Timetable', 'Exams', 'Fees', 'Hostel', 'Library', 'Admission', 'Administration'];

function renderFormattedText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={idx} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export function ChatbotModule({ user, onNotify }: ChatbotModuleProps) {
  const [tab, setTab] = useState<'chat' | 'faqs'>('chat');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [language, setLanguage] = useState<'en' | 'kn'>('en');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);

  // FAQ management state
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [faqSearch, setFaqSearch] = useState('');
  const [faqCategory, setFaqCategory] = useState('All');
  const [editingFaq, setEditingFaq] = useState<FaqItem | null>(null);
  const [faqForm, setFaqForm] = useState({ question: '', answer: '', category: 'Courses', officeContact: '' });

  async function loadChat() {
    const res = await apiRequest<{ messages: ChatMessage[] }>('/chatbot/history');
    setMessages(res.messages);
  }

  async function loadFaqs() {
    const res = await apiRequest<{ faqs: FaqItem[] }>(
      `/faqs?q=${encodeURIComponent(faqSearch)}&category=${encodeURIComponent(faqCategory)}`
    );
    setFaqs(res.faqs);
  }

  useEffect(() => {
    loadChat().catch(() => {});
  }, []);

  useEffect(() => {
    loadFaqs().catch(() => {});
  }, [faqSearch, faqCategory]);

  async function askChatbot(text: string) {
    const clean = text.trim();
    if (!clean || loading) return;
    setMessages((prev) => [
      ...prev,
      {
        id: Date.now(),
        role: 'user',
        content: clean,
        language,
        source_label: '',
        is_ai_generated: 0,
        feedback_vote: null,
        created_at: new Date().toISOString(),
      },
    ]);
    setQuestion('');
    setLoading(true);
    try {
      const res = await apiRequest<{ message: ChatMessage; modeUsed: string }>('/chatbot/ask', {
        method: 'POST',
        body: { question: clean, language },
      });
      setMessages((prev) => [...prev, res.message]);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Chatbot request failed.');
    } finally {
      setLoading(false);
    }
  }

  function handleVoice() {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setQuestion(language === 'kn' ? 'ಗ್ರಂಥಾಲಯದ ಸಮಯ ಏನು?' : 'What are the Central Library timings?');
      onNotify('info', 'Browser SpeechRecognition unavailable here; inserted sample voice query.');
      return;
    }

    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
    };
    rec.lang = language === 'kn' ? 'kn-IN' : 'en-IN';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (ev) => {
      const t = ev.results?.[0]?.[0]?.transcript || '';
      if (t) setQuestion(t);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  async function saveFaq(e: FormEvent) {
    e.preventDefault();
    try {
      if (editingFaq) {
        await apiRequest(`/faqs/${editingFaq.id}`, { method: 'PUT', body: faqForm });
        onNotify('success', 'FAQ updated.');
      } else {
        await apiRequest('/faqs', { method: 'POST', body: faqForm });
        onNotify('success', 'FAQ added to knowledge base.');
      }
      setEditingFaq(null);
      setFaqForm({ question: '', answer: '', category: 'Courses', officeContact: '' });
      loadFaqs();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save FAQ.');
    }
  }

  async function deleteFaq(id: number) {
    try {
      await apiRequest(`/faqs/${id}`, { method: 'DELETE' });
      onNotify('success', 'FAQ deleted.');
      loadFaqs();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete FAQ.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-stone-200/70 dark:bg-[#291417] rounded-lg">
          <button
            type="button"
            onClick={() => setTab('chat')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              tab === 'chat'
                ? 'bg-white dark:bg-[#1D0E10] text-[#5B1419] dark:text-[#E5B778] shadow-sm'
                : 'text-stone-600 dark:text-stone-300'
            }`}
          >
            AI Campus Chat
          </button>
          <button
            type="button"
            onClick={() => setTab('faqs')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              tab === 'faqs'
                ? 'bg-white dark:bg-[#1D0E10] text-[#5B1419] dark:text-[#E5B778] shadow-sm'
                : 'text-stone-600 dark:text-stone-300'
            }`}
          >
            FAQ Knowledge Base ({faqs.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLanguage((l) => (l === 'en' ? 'kn' : 'en'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#1D0E10] hover:border-[#D8A25E]"
          >
            <Languages className="w-3.5 h-3.5 text-[#8C5E1A] dark:text-[#E5B778]" />
            <span>Language: {language === 'en' ? 'English' : 'ಕನ್ನಡ (Kannada)'}</span>
          </button>
          {tab === 'chat' && (
            <button
              type="button"
              onClick={() => {
                apiRequest('/chatbot/history', { method: 'DELETE' }).then(() => setMessages([]));
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#1D0E10] hover:bg-[#FBF6EE] dark:hover:bg-[#291417]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Chat</span>
            </button>
          )}
        </div>
      </div>

      {tab === 'chat' ? (
        <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl flex flex-col h-[560px] overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.length === 0 && (
              <div className="text-center py-10 space-y-3">
                <h2 className="font-display text-lg font-semibold text-[#5B1419] dark:text-[#F3DFBE]">
                  GM University RAG Campus Assistant
                </h2>
                <p className="text-sm text-stone-500 dark:text-stone-400 max-w-lg mx-auto">
                  Answers strictly from our verified campus FAQ knowledge base using TF-IDF + Cosine Similarity retrieval.
                  Toggle English or Kannada anytime, or use voice input.
                </p>
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-2xl rounded-xl px-4 py-3 text-sm whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-[#5B1419] dark:bg-[#821E26] text-white'
                      : 'bg-[#FAF8F6] dark:bg-[#14090A] border border-stone-200 dark:border-[#3E1F23]'
                  }`}
                >
                  {m.is_ai_generated === 1 && (
                    <div className="text-[11px] font-semibold text-[#8C5E1A] dark:text-[#E5B778] mb-1">
                      AI-generated · Grounded in Campus FAQ
                    </div>
                  )}
                  <div>{renderFormattedText(m.content)}</div>
                  {m.role === 'assistant' && m.source_label && (
                    <div className="mt-2 pt-2 border-t border-stone-200 dark:border-[#3E1F23] flex items-center justify-between gap-3 text-xs text-stone-500 dark:text-stone-400">
                      <span>{m.source_label}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest('/chatbot/vote', { method: 'POST', body: { messageId: m.id, vote: 'up' } });
                            setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, feedback_vote: 'up' } : x)));
                          }}
                          aria-label="Thumbs up"
                          className={`p-1 rounded ${m.feedback_vote === 'up' ? 'text-[#8C5E1A] dark:text-[#E5B778]' : ''}`}
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest('/chatbot/vote', { method: 'POST', body: { messageId: m.id, vote: 'down' } });
                            setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, feedback_vote: 'down' } : x)));
                          }}
                          aria-label="Thumbs down"
                          className={`p-1 rounded ${m.feedback_vote === 'down' ? 'text-rose-600' : ''}`}
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && <div className="text-xs text-stone-500 dark:text-stone-400 italic">Retrieving top-3 FAQ matches...</div>}
          </div>

          <div className="px-4 py-2 border-t border-stone-200 dark:border-[#3E1F23] flex gap-2 overflow-x-auto bg-[#FAF8F6] dark:bg-[#14090A]">
            {[
              'What are Semester 1 BCA Data Science subjects & faculty?',
              'What is the syllabus for UG26AI1101?',
              'Where are Linux & C Programming labs?',
              'How do I pay semester fees?',
              'Hostel curfew and mess timings?',
            ].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => askChatbot(chip)}
                className="px-3 py-1 text-xs rounded-md border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#1D0E10] hover:border-[#D8A25E] hover:bg-[#FBF6EE] dark:hover:bg-[#291417] whitespace-nowrap shrink-0"
              >
                {chip}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              askChatbot(question);
            }}
            className="p-3 border-t border-stone-200 dark:border-[#3E1F23] flex items-center gap-2"
          >
            <button
              type="button"
              onClick={handleVoice}
              aria-label="Speak question using voice input"
              className={`p-2.5 rounded-lg border ${
                listening ? 'border-rose-500 text-rose-600' : 'border-stone-200 dark:border-[#4A2529]'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                language === 'kn'
                  ? 'ಕನ್ನಡ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಕ್ಯಾಂಪಸ್ ಪ್ರಶ್ನೆ ಕೇಳಿ...'
                  : 'Ask about courses, exams, fees, hostel, library, or Wi-Fi...'
              }
              className="flex-1 px-3.5 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A] focus:outline-none focus:ring-2 focus:ring-[#5B1419] dark:focus:ring-[#D8A25E]"
            />
            <button
              type="submit"
              disabled={loading || !question.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white border border-[#D8A25E]/40 disabled:opacity-50"
            >
              <Send className="w-4 h-4 text-[#E5B778]" />
              <span>Send</span>
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Admin FAQ Form */}
          {user.role === 'admin' && (
            <form
              onSubmit={saveFaq}
              className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-4"
            >
              <h3 className="font-display text-base font-semibold text-[#5B1419] dark:text-[#F3DFBE]">
                {editingFaq ? `Edit FAQ #${editingFaq.id}` : 'Add New Campus FAQ'}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium mb-1">Question</label>
                  <input
                    required
                    value={faqForm.question}
                    onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
                    placeholder="e.g. Where is the Exam Cell located?"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Category</label>
                  <select
                    value={faqForm.category}
                    onChange={(e) => setFaqForm({ ...faqForm, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
                  >
                    {FAQ_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium mb-1">Verified Answer</label>
                  <textarea
                    required
                    rows={2}
                    value={faqForm.answer}
                    onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Office Contact</label>
                  <input
                    value={faqForm.officeContact}
                    onChange={(e) => setFaqForm({ ...faqForm, officeContact: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
                    placeholder="e.g. Exam Cell, Admin Block"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white border border-[#D8A25E]/40"
                >
                  <Plus className="w-3.5 h-3.5 text-[#E5B778]" />
                  <span>{editingFaq ? 'Update FAQ' : 'Add FAQ'}</span>
                </button>
                {editingFaq && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFaq(null);
                      setFaqForm({ question: '', answer: '', category: 'Courses', officeContact: '' });
                    }}
                    className="px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529]"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          )}

          {/* Filter & FAQ List */}
          <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-[#8C5E1A] dark:text-[#D8A25E] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={faqSearch}
                  onChange={(e) => setFaqSearch(e.target.value)}
                  placeholder="Search campus FAQs..."
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-[#FAF8F6] dark:bg-[#14090A]"
                />
              </div>
              <select
                value={faqCategory}
                onChange={(e) => setFaqCategory(e.target.value)}
                aria-label="Filter FAQs by category"
                className="px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              >
                {FAQ_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="divide-y divide-stone-200 dark:divide-[#3E1F23]">
              {faqs.map((faq) => (
                <div key={faq.id} className="py-3.5 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs text-[#8C5E1A] dark:text-[#E5B778] font-medium">
                      FAQ #{faq.id} · {faq.category} · {faq.office_contact}
                    </div>
                    <div className="text-sm font-semibold">{faq.question}</div>
                    <p className="text-sm text-stone-600 dark:text-stone-300">{faq.answer}</p>
                  </div>
                  {user.role === 'admin' && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-label={`Edit FAQ ${faq.id}`}
                        onClick={() => {
                          setEditingFaq(faq);
                          setFaqForm({
                            question: faq.question,
                            answer: faq.answer,
                            category: faq.category,
                            officeContact: faq.office_contact,
                          });
                        }}
                        className="p-1.5 rounded border border-stone-200 dark:border-[#4A2529] hover:bg-[#FBF6EE] dark:hover:bg-[#291417]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete FAQ ${faq.id}`}
                        onClick={() => deleteFaq(faq.id)}
                        className="p-1.5 rounded border border-stone-200 dark:border-[#4A2529] text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
