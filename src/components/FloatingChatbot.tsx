import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageSquare, X, Send, Mic, MicOff, Trash2, ThumbsUp, ThumbsDown, Languages } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  language: 'en' | 'kn';
  source_faq_id: number | null;
  source_label: string;
  is_ai_generated: number;
  feedback_vote: 'up' | 'down' | null;
  created_at: string;
}

const SUGGESTED_CHIPS_EN = [
  'BCA Data Science Sem 1 subjects & faculty?',
  'What is the minimum attendance for exams?',
  'Central Library timings & borrowing limit?',
  'How do I fix Hostel Wi-Fi?',
];

const SUGGESTED_CHIPS_KN = [
  'ಪರೀಕ್ಷೆಗೆ ಕನಿಷ್ಠ ಹಾಜರಾತಿ ಎಷ್ಟು?',
  'ಗ್ರಂಥಾಲಯದ ಸಮಯ ಏನು?',
  'ಹಾಸ್ಟೆಲ್ ವೈಫೈ ಸಮಸ್ಯೆ ಪರಿಹಾರ ಹೇಗೆ?',
];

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

export function FloatingChatbot() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [language, setLanguage] = useState<'en' | 'kn'>('en');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [modeNote, setModeNote] = useState<string>('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    apiRequest<{ messages: ChatMessage[] }>('/chatbot/history')
      .then((res) => setMessages(res.messages))
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  async function sendQuestion(textToAsk: string) {
    const clean = textToAsk.trim();
    if (!clean || loading) return;

    const optimisticUser: ChatMessage = {
      id: Date.now(),
      role: 'user',
      content: clean,
      language,
      source_faq_id: null,
      source_label: '',
      is_ai_generated: 0,
      feedback_vote: null,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setInput('');
    setLoading(true);
    try {
      const res = await apiRequest<{ message: ChatMessage; modeUsed: string }>('/chatbot/ask', {
        method: 'POST',
        body: { question: clean, language },
      });
      setModeNote(res.modeUsed === 'gemini' ? 'Live Gemini' : 'Offline Fallback');
      setMessages((prev) => [...prev, res.message]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          content: err instanceof Error ? err.message : 'Unable to reply right now.',
          language,
          source_faq_id: null,
          source_label: 'System Notice',
          is_ai_generated: 0,
          feedback_vote: null,
          created_at: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    sendQuestion(input);
  }

  async function clearChat() {
    try {
      await apiRequest('/chatbot/history', { method: 'DELETE' });
      setMessages([]);
    } catch {
      // ignore
    }
  }

  async function voteMessage(messageId: number, vote: 'up' | 'down') {
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, feedback_vote: vote } : m)));
    try {
      await apiRequest('/chatbot/vote', { method: 'POST', body: { messageId, vote } });
    } catch {
      // ignore
    }
  }

  function startVoiceInput() {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setInput(language === 'kn' ? 'ಹಾಸ್ಟೆಲ್ ಮಾಹಿತಿ ಬೇಕು' : 'What are the Central Library timings?');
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
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) setInput(transcript);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  const chips = language === 'kn' ? SUGGESTED_CHIPS_KN : SUGGESTED_CHIPS_EN;

  return (
    <div className="fixed bottom-5 right-5 z-40 no-print">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open GMU Campus AI Chatbot"
          className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] dark:hover:bg-[#96252E] text-white border border-[#D8A25E]/70 shadow-lg text-sm font-semibold transition-transform hover:scale-105"
        >
          <MessageSquare className="w-4 h-4 text-[#E5B778]" />
          <span>Campus Assistant</span>
        </button>
      ) : (
        <section
          aria-label="Floating Campus AI Chatbot"
          className="w-[calc(100vw-2rem)] sm:w-96 h-[520px] max-h-[80vh] bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#4A2529] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="px-4 py-3 bg-[#5B1419] dark:bg-[#2F1115] border-b border-[#D8A25E]/50 text-white flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">GMU Campus Assistant</div>
              <div className="text-[11px] text-[#F2D5A5] truncate">
                RAG FAQ Bot · {modeNote || 'Kannada / English'}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setLanguage((l) => (l === 'en' ? 'kn' : 'en'))}
                aria-label="Toggle chatbot language between English and Kannada"
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-xs font-medium whitespace-nowrap"
              >
                <Languages className="w-3.5 h-3.5 text-[#E5B778]" />
                <span>{language === 'en' ? 'EN' : 'ಕನ್ನಡ'}</span>
              </button>
              <button
                type="button"
                onClick={clearChat}
                aria-label="Clear chat history"
                className="p-1.5 rounded hover:bg-white/15"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close chatbot widget"
                className="p-1.5 rounded hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-3 text-sm bg-[#FAF8F6] dark:bg-[#14090A]">
            {messages.length === 0 && (
              <div className="text-xs text-stone-500 dark:text-stone-400 p-2">
                Ask anything about GM University courses, exams, fees, hostel, library, Wi-Fi, or buses.
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[85%] rounded-xl px-3 py-2 whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-[#5B1419] dark:bg-[#821E26] text-white'
                      : 'bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] text-stone-800 dark:text-stone-100'
                  }`}
                >
                  {m.is_ai_generated === 1 && (
                    <div className="text-[10px] font-semibold text-[#8C5E1A] dark:text-[#E5B778] mb-1">
                      AI-generated · Verify official circulars
                    </div>
                  )}
                  <div className="text-xs sm:text-sm leading-relaxed">{renderFormattedText(m.content)}</div>
                  {m.role === 'assistant' && m.source_label && (
                    <div className="mt-1.5 pt-1.5 border-t border-stone-100 dark:border-[#3E1F23] flex items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-stone-400">
                      <span className="truncate">{m.source_label}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => voteMessage(m.id, 'up')}
                          aria-label="Helpful reply"
                          className={`p-1 rounded ${m.feedback_vote === 'up' ? 'text-[#8C5E1A] dark:text-[#E5B778]' : 'hover:text-stone-900 dark:hover:text-white'}`}
                        >
                          <ThumbsUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => voteMessage(m.id, 'down')}
                          aria-label="Unhelpful reply"
                          className={`p-1 rounded ${m.feedback_vote === 'down' ? 'text-rose-600' : 'hover:text-stone-900 dark:hover:text-white'}`}
                        >
                          <ThumbsDown className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="text-xs text-stone-500 dark:text-stone-400 italic px-1">
                Searching campus FAQs and drafting reply...
              </div>
            )}
          </div>

          {/* Suggested chips */}
          <div className="px-3 py-2 border-t border-stone-200 dark:border-[#3E1F23] bg-white dark:bg-[#1D0E10] flex gap-1.5 overflow-x-auto">
            {chips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => sendQuestion(chip)}
                className="px-2.5 py-1 text-[11px] rounded-md border border-stone-200 dark:border-[#4A2529] hover:border-[#D8A25E] hover:bg-[#FBF6EE] dark:hover:bg-[#291417] whitespace-nowrap shrink-0"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Input bar */}
          <form onSubmit={handleSubmit} className="p-2.5 border-t border-stone-200 dark:border-[#3E1F23] bg-white dark:bg-[#1D0E10] flex items-center gap-2">
            <button
              type="button"
              onClick={startVoiceInput}
              aria-label="Voice input for chatbot"
              className={`p-2 rounded-lg border transition-colors shrink-0 ${
                listening
                  ? 'border-rose-500 bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300'
                  : 'border-stone-200 dark:border-[#4A2529] text-stone-600 dark:text-stone-300 hover:bg-[#FBF6EE] dark:hover:bg-[#291417]'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={language === 'kn' ? 'ಕನ್ನಡ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಕೇಳಿ...' : 'Ask campus question...'}
              className="flex-1 min-w-0 px-3 py-1.5 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-[#FAF8F6] dark:bg-[#14090A] focus:outline-none focus:ring-2 focus:ring-[#5B1419] dark:focus:ring-[#D8A25E]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="p-2 rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
