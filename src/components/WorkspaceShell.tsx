import { useEffect, useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  MessageSquare,
  BookOpen,
  TrendingUp,
  CalendarCheck,
  MessageCircleHeart,
  CalendarDays,
  Compass,
  Building2,
  FileText,
  ShieldCheck,
  Search,
  Moon,
  Sun,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { CampusUser, ModuleId, ToastMessage } from '../types/campus';

interface WorkspaceShellProps {
  user: CampusUser;
  activeModule: ModuleId;
  onSelectModule: (mod: ModuleId) => void;
  darkMode: boolean;
  onToggleDark: () => void;
  onLogout: () => void;
  toasts: ToastMessage[];
  onDismissToast: (id: number) => void;
  children: ReactNode;
}

interface NavItem {
  id: ModuleId;
  label: string;
  icon: typeof LayoutDashboard;
  roles: Array<'student' | 'faculty' | 'admin'>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard, roles: ['student', 'faculty', 'admin'] },
  { id: 'chatbot', label: 'AI Chatbot & FAQs', icon: MessageSquare, roles: ['student', 'faculty', 'admin'] },
  { id: 'academic', label: 'Academic Assistant', icon: BookOpen, roles: ['student', 'faculty', 'admin'] },
  { id: 'performance', label: 'Performance Analysis', icon: TrendingUp, roles: ['student', 'faculty', 'admin'] },
  { id: 'attendance', label: 'Attendance Analysis', icon: CalendarCheck, roles: ['student', 'faculty', 'admin'] },
  { id: 'feedback', label: 'Feedback Analysis', icon: MessageCircleHeart, roles: ['student', 'faculty', 'admin'] },
  { id: 'events', label: 'Event Management', icon: CalendarDays, roles: ['student', 'faculty', 'admin'] },
  { id: 'career', label: 'Career Guidance', icon: Compass, roles: ['student', 'faculty', 'admin'] },
  { id: 'resources', label: 'Resource Management', icon: Building2, roles: ['student', 'faculty', 'admin'] },
  { id: 'content', label: 'AI Content Studio', icon: FileText, roles: ['faculty', 'admin'] },
  { id: 'responsible-ai', label: 'Responsible AI Hub', icon: ShieldCheck, roles: ['student', 'faculty', 'admin'] },
];

interface SearchResults {
  faqs: Array<{ id: number; question: string; category: string }>;
  events: Array<{ id: number; title: string; event_date: string; venue: string }>;
  resources: Array<{ id: number; name: string; resource_type: string; location: string }>;
  students: Array<{ id: number; name: string; usn_or_emp_id: string }>;
}

export function WorkspaceShell({
  user,
  activeModule,
  onSelectModule,
  darkMode,
  onToggleDark,
  onLogout,
  toasts,
  onDismissToast,
  children,
}: WorkspaceShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest<SearchResults>(`/search?q=${encodeURIComponent(q)}`);
        setSearchResults(res);
      } catch {
        setSearchResults(null);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const activeLabel = visibleNav.find((n) => n.id === activeModule)?.label || 'Overview';

  const hasSearchHits =
    searchResults &&
    (searchResults.faqs.length > 0 ||
      searchResults.events.length > 0 ||
      searchResults.resources.length > 0 ||
      searchResults.students.length > 0);

  return (
    <div className="min-h-screen bg-[#FAF8F6] dark:bg-[#14090A] text-stone-900 dark:text-stone-100 flex">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#14090A]/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white dark:bg-[#1D0E10] border-r border-stone-200 dark:border-[#3E1F23] flex flex-col transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 shrink-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-5 py-4 border-b border-[#D8A25E]/40 dark:border-[#4A2529] flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/assets/aistudio/gm_university_logo_enhanced_e6791d02.png"
              alt="GM University Logo"
              className="w-8 h-8 rounded-lg object-cover border border-[#D8A25E]/60 shrink-0"
            />
            <div className="min-w-0">
              <div className="font-display text-sm font-bold text-[#5B1419] dark:text-[#F3DFBE] truncate">
                GM University
              </div>
              <div className="text-xs text-[#8C5E1A] dark:text-[#E5B778] truncate">Smart Campus AI</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-lg hover:bg-[#FBF6EE] dark:hover:bg-[#2E1619]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="Primary module navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectModule(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left whitespace-nowrap ${
                  isActive
                    ? 'bg-[#5B1419] text-white dark:bg-[#821E26] ring-1 ring-[#D8A25E]/60'
                    : 'text-stone-700 dark:text-stone-300 hover:bg-[#FBF6EE] hover:text-[#5B1419] dark:hover:bg-[#291417] dark:hover:text-[#F3DFBE]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#E5B778]' : 'text-[#8C5E1A] dark:text-[#D8A25E]'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-stone-200 dark:border-[#3E1F23] bg-[#FBF6EE]/60 dark:bg-[#190C0E] text-xs text-stone-500 dark:text-stone-400 space-y-1">
          <div className="font-semibold text-[#5B1419] dark:text-[#F3DFBE] truncate">{user.name}</div>
          <div className="truncate">
            {user.role.toUpperCase()} · {user.usnOrEmpId}
          </div>
          <div className="truncate">{user.department}</div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#1D0E10]/95 backdrop-blur border-b border-[#D8A25E]/40 dark:border-[#3E1F23] px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg border border-stone-200 dark:border-[#4A2529] hover:bg-[#FBF6EE] dark:hover:bg-[#2E1619]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-xs text-[#8C5E1A] dark:text-[#E5B778] font-medium truncate">
                GM University, Davangere · Smart Campus
              </div>
              <h1 className="font-display text-base sm:text-lg font-semibold truncate">{activeLabel}</h1>
            </div>
          </div>

          {/* Global Search Bar */}
          <div className="relative hidden md:block w-72 lg:w-80">
            <label htmlFor="global-campus-search" className="sr-only">
              Search students, events, FAQs, and resources
            </label>
            <Search className="w-4 h-4 text-[#8C5E1A] dark:text-[#D8A25E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="global-campus-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search FAQs, events, rooms, students..."
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-[#FAF8F6] dark:bg-[#14090A] focus:outline-none focus:ring-2 focus:ring-[#5B1419] dark:focus:ring-[#D8A25E]"
            />
            {searchQuery.trim() && searchResults && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#4A2529] rounded-xl shadow-lg p-3 z-50 max-h-80 overflow-y-auto space-y-3 text-xs">
                {!hasSearchHits && (
                  <div className="text-stone-500 dark:text-stone-400 py-2 text-center">
                    No matching records for &ldquo;{searchQuery}&rdquo;
                  </div>
                )}
                {searchResults.students.length > 0 && (
                  <div>
                    <div className="font-semibold text-[#8C5E1A] dark:text-[#E5B778] mb-1">Students</div>
                    {searchResults.students.map((s) => (
                      <button
                        key={`stu-${s.id}`}
                        type="button"
                        onClick={() => {
                          onSelectModule('performance');
                          setSearchQuery('');
                        }}
                        className="w-full text-left px-2 py-1.5 rounded hover:bg-[#FBF6EE] dark:hover:bg-[#291417] flex justify-between"
                      >
                        <span className="font-medium">{s.name}</span>
                        <span className="font-mono text-stone-500 dark:text-stone-400">{s.usn_or_emp_id}</span>
                      </button>
                    ))}
                  </div>
                )}
                {searchResults.faqs.length > 0 && (
                  <div>
                    <div className="font-semibold text-[#8C5E1A] dark:text-[#E5B778] mb-1">Campus FAQs</div>
                    {searchResults.faqs.map((f) => (
                      <button
                        key={`faq-${f.id}`}
                        type="button"
                        onClick={() => {
                          onSelectModule('chatbot');
                          setSearchQuery('');
                        }}
                        className="w-full text-left px-2 py-1.5 rounded hover:bg-[#FBF6EE] dark:hover:bg-[#291417] block truncate"
                      >
                        {f.question}
                      </button>
                    ))}
                  </div>
                )}
                {searchResults.events.length > 0 && (
                  <div>
                    <div className="font-semibold text-[#8C5E1A] dark:text-[#E5B778] mb-1">Events</div>
                    {searchResults.events.map((ev) => (
                      <button
                        key={`ev-${ev.id}`}
                        type="button"
                        onClick={() => {
                          onSelectModule('events');
                          setSearchQuery('');
                        }}
                        className="w-full text-left px-2 py-1.5 rounded hover:bg-[#FBF6EE] dark:hover:bg-[#291417] flex justify-between gap-2"
                      >
                        <span className="truncate font-medium">{ev.title}</span>
                        <span className="text-stone-500 dark:text-stone-400 shrink-0">{ev.event_date}</span>
                      </button>
                    ))}
                  </div>
                )}
                {searchResults.resources.length > 0 && (
                  <div>
                    <div className="font-semibold text-[#8C5E1A] dark:text-[#E5B778] mb-1">Resources</div>
                    {searchResults.resources.map((r) => (
                      <button
                        key={`res-${r.id}`}
                        type="button"
                        onClick={() => {
                          onSelectModule('resources');
                          setSearchQuery('');
                        }}
                        className="w-full text-left px-2 py-1.5 rounded hover:bg-[#FBF6EE] dark:hover:bg-[#291417] flex justify-between gap-2"
                      >
                        <span className="truncate font-medium">{r.name}</span>
                        <span className="text-stone-500 dark:text-stone-400 shrink-0">{r.location}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Actions: Theme + Role Info + Logout */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleDark}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg border border-stone-200 dark:border-[#4A2529] hover:border-[#D8A25E] hover:bg-[#FBF6EE] dark:hover:bg-[#291417] transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4 text-[#E5B778]" /> : <Moon className="w-4 h-4 text-[#5B1419]" />}
            </button>
            <div className="hidden sm:block text-right leading-tight">
              <div className="text-xs font-semibold">{user.name}</div>
              <div className="text-[11px] text-[#8C5E1A] dark:text-[#E5B778] capitalize">{user.role}</div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Log out"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-[#4A2529] hover:border-[#5B1419] hover:bg-[#FBF6EE] dark:hover:bg-[#291417] transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 text-[#5B1419] dark:text-[#E5B778]" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 pb-24 max-w-7xl w-full mx-auto">{children}</main>

        {/* Footer */}
        <footer className="px-6 py-4 border-t border-stone-200 dark:border-[#3E1F23] bg-white/70 dark:bg-[#1D0E10]/70 text-xs text-stone-500 dark:text-stone-400 flex flex-wrap items-center justify-between gap-2">
          <span>GM University, Davangere, Karnataka · Smart Campus AI Ecosystem</span>
          <span>Course: Introduction to AI (UG26AI1101) · BCA Data Science (Semester 1)</span>
        </footer>
      </div>

      {/* Toast Notifications */}
      <div className="fixed bottom-4 left-4 z-50 space-y-2 max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto px-4 py-3 rounded-lg border text-sm shadow-md flex items-center justify-between gap-3 ${
              t.type === 'error'
                ? 'bg-rose-50 dark:bg-rose-950 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                : t.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : 'bg-white dark:bg-[#1D0E10] border-stone-200 dark:border-[#4A2529] text-stone-800 dark:text-stone-200'
            }`}
          >
            <span>{t.text}</span>
            <button
              type="button"
              onClick={() => onDismissToast(t.id)}
              aria-label="Dismiss notification"
              className="text-xs opacity-70 hover:opacity-100"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
