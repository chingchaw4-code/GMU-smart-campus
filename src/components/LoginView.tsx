import { useState, type FormEvent } from 'react';
import { Moon, Sun, ArrowRight, ShieldCheck } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { CampusUser } from '../types/campus';

interface LoginViewProps {
  darkMode: boolean;
  onToggleDark: () => void;
  onLoginSuccess: (user: CampusUser) => void;
}

const BCA_SPECIALIZATIONS = [
  { id: 'BCA - Data Science', shortLabel: 'BCA - Data Science' },
  { id: 'BCA - AI & Data Analyst', shortLabel: 'BCA - AI & Data Analyst' },
  { id: 'BCA - Cyber Security', shortLabel: 'BCA - Cyber Security' },
] as const;

const DEMO_ACCOUNTS = [
  {
    role: 'Student',
    name: 'Sai kiran rao',
    detail: '1GM25DS001',
    email: 'saikiran.rao@gmu.edu.in',
    password: 'student123',
  },
  {
    role: 'Faculty',
    name: 'Basavaraj G V',
    detail: 'EMP-GMU-104 · AI & Data Science',
    email: 'basavaraj.gv@gmu.edu.in',
    password: 'faculty123',
  },
  {
    role: 'Admin',
    name: 'Dr. Swetha',
    detail: 'ADM-GMU-001 · Campus Administration',
    email: 'admin@gmu.edu.in',
    password: 'admin123',
  },
];

export function LoginView({ darkMode, onToggleDark, onLoginSuccess }: LoginViewProps) {
  const [specialization, setSpecialization] = useState<string>(BCA_SPECIALIZATIONS[0].id);
  const [email, setEmail] = useState('saikiran.rao@gmu.edu.in');
  const [password, setPassword] = useState('student123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submitCredentials(targetEmail: string, targetPass: string) {
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest<{ token: string; user: CampusUser }>('/auth/login', {
        method: 'POST',
        body: { email: targetEmail, password: targetPass, specialization },
      });
      setAuthToken(data.token);
      onLoginSuccess(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    submitCredentials(email, password);
  }

  return (
    <div className="min-h-screen bg-[#FAF8F6] dark:bg-[#14090A] text-stone-900 dark:text-stone-100 flex flex-col">
      {/* Clean 3-zone top bar */}
      <header className="flex items-center justify-between gap-8 px-6 py-4 border-b-2 border-[#D8A25E]/70 dark:border-[#785323] bg-white dark:bg-[#1D0E10]">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <img
            src="/assets/aistudio/gm_university_logo_enhanced_e6791d02.png"
            alt="GM University Logo"
            className="w-9 h-9 rounded-lg object-cover border border-[#D8A25E]/60 shrink-0"
          />
          <span className="font-display text-lg font-bold tracking-tight text-[#5B1419] dark:text-[#F3DFBE]">
            GM University Smart Campus
          </span>
        </div>
        <span className="hidden md:inline text-sm text-[#8C5E1A] dark:text-[#E5B778] font-medium whitespace-nowrap">
          Bachelor of Computer Applications, School of Computer Applications
        </span>
        <button
          type="button"
          onClick={onToggleDark}
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#291417] text-stone-800 dark:text-stone-100 hover:border-[#D8A25E] hover:bg-[#FBF6EE] dark:hover:bg-[#351A1E] transition-colors whitespace-nowrap shrink-0"
        >
          {darkMode ? <Sun className="w-4 h-4 text-[#E5B778]" /> : <Moon className="w-4 h-4 text-[#5B1419]" />}
          <span>{darkMode ? 'Light' : 'Dark'}</span>
        </button>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left: Campus Showcase */}
        <section className="lg:col-span-7 flex flex-col bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl overflow-hidden shadow-xs">
          <div className="relative h-64 sm:h-80 w-full bg-stone-200 dark:bg-[#2A1417] overflow-hidden shrink-0">
            <img
              src="/assets/aistudio/gm_university_campus_enhanced_4205446f.jpg"
              alt="GM University Main Campus Building"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center scale-[1.20] -translate-y-1"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#2A090C]/90 via-[#2A090C]/35 to-transparent flex flex-col justify-end p-6">
              <p className="text-xs font-semibold text-[#E5B778] mb-1">
                GM University · Davangere, Karnataka
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight text-balance">
                AI Tool Ecosystem for Smart Campus Management
              </h1>
            </div>
          </div>

          <div className="p-6 flex-1 flex flex-col gap-5">
            <p className="text-sm sm:text-base text-stone-600 dark:text-stone-300 leading-relaxed">
              One integrated platform connecting students, faculty, and campus administrators with
              retrieval-grounded Kannada &amp; English chat, interactive study packs, explainable
              at-risk predictions, NLP feedback insights, career skill-gap matching, and conflict-free
              facility booking.
            </p>

            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-stone-200 dark:border-[#3E1F23]">
              <div>
                <div className="font-mono text-xl font-semibold tabular-nums text-[#5B1419] dark:text-[#E5B778]">10</div>
                <div className="text-xs text-stone-500 dark:text-stone-400">Integrated AI Modules</div>
              </div>
              <div>
                <div className="font-mono text-xl font-semibold tabular-nums text-[#5B1419] dark:text-[#E5B778]">3</div>
                <div className="text-xs text-stone-500 dark:text-stone-400">Role-Based Portals</div>
              </div>
              <div>
                <div className="font-mono text-xl font-semibold tabular-nums text-[#5B1419] dark:text-[#E5B778]">100%</div>
                <div className="text-xs text-stone-500 dark:text-stone-400">Offline Demo Ready</div>
              </div>
            </div>

            <div className="mt-auto flex items-start gap-2.5 text-xs text-stone-600 dark:text-stone-300 pt-4 border-t border-stone-200 dark:border-[#3E1F23]">
              <ShieldCheck className="w-4 h-4 text-[#9A6B22] dark:text-[#E5B778] shrink-0 mt-0.5" />
              <span>
                Responsible AI Built-in: Student identifiers are anonymized before external LLM calls,
                prompts are screened for academic integrity, and every AI output is labeled for human verification.
              </span>
            </div>
          </div>
        </section>

        {/* Right: Sign In Form + Demo Accounts */}
        <section className="lg:col-span-5 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-6 sm:p-8 flex flex-col justify-between shadow-xs">
          <div>
            <h2 className="font-display text-xl font-bold text-[#5B1419] dark:text-[#F5E4C8] mb-1">Campus Portal Sign In</h2>
            <p className="text-sm text-stone-500 dark:text-stone-400 mb-6">
              Sign in with your university email or pick a seeded demo role below.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <span className="block text-sm font-medium mb-1.5">
                  BCA Specialization
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="radiogroup" aria-label="BCA Specialization">
                  {BCA_SPECIALIZATIONS.map((spec) => {
                    const isSelected = specialization === spec.id;
                    return (
                      <button
                        key={spec.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setSpecialization(spec.id)}
                        className={`px-2.5 py-2 rounded-lg border text-xs font-semibold text-center transition-colors ${
                          isSelected
                            ? 'bg-[#5B1419] dark:bg-[#821E26] text-white border-[#D8A25E] ring-1 ring-[#D8A25E]/60'
                            : 'bg-[#FAF8F6] dark:bg-[#14090A] text-stone-700 dark:text-stone-300 border-stone-200 dark:border-[#4A2529] hover:border-[#5B1419] dark:hover:border-[#D8A25E] hover:bg-[#FBF6EE] dark:hover:bg-[#291417]'
                        }`}
                      >
                        {spec.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="login-email" className="block text-sm font-medium mb-1.5">
                  University Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-stone-300 dark:border-[#4A2529] bg-white dark:bg-[#14090A] focus:outline-none focus:ring-2 focus:ring-[#5B1419] dark:focus:ring-[#D8A25E]"
                  placeholder="name@gmu.edu.in"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-sm font-medium mb-1.5">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-stone-300 dark:border-[#4A2529] bg-white dark:bg-[#14090A] focus:outline-none focus:ring-2 focus:ring-[#5B1419] dark:focus:ring-[#D8A25E]"
                />
              </div>

              {error && (
                <div role="alert" className="p-3 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] dark:hover:bg-[#96252E] text-white border border-[#D8A25E]/40 transition-colors disabled:opacity-60"
              >
                <span>{loading ? 'Signing in...' : 'Sign In to Portal'}</span>
                <ArrowRight className="w-4 h-4 text-[#E5B778]" />
              </button>
            </form>
          </div>

          <div className="mt-8 pt-6 border-t border-stone-200 dark:border-[#3E1F23]">
            <h3 className="text-xs font-semibold text-stone-500 dark:text-stone-400 mb-3">
              Quick Demo Accounts (One-Click Sign In)
            </h3>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.password);
                    submitCredentials(acc.email, acc.password);
                  }}
                  className="w-full text-left px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-[#3E1F23] hover:border-[#5B1419] dark:hover:border-[#D8A25E] hover:bg-[#FBF6EE] dark:hover:bg-[#291417] transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">{acc.name}</div>
                    <div className="text-xs text-stone-500 dark:text-stone-400 leading-snug">
                      {acc.role} · {acc.role === 'Student' ? `${acc.detail} · ${specialization}` : acc.detail}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[#8C5E1A] dark:text-[#E5B778] whitespace-nowrap shrink-0">
                    Enter as {acc.role}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="px-6 py-4 border-t border-stone-200 dark:border-[#3E1F23] bg-white/80 dark:bg-[#1D0E10]/80 text-center text-xs text-stone-500 dark:text-stone-400">
        GM University, Davangere, Karnataka · BCA (Semester 1)
      </footer>
    </div>
  );
}
