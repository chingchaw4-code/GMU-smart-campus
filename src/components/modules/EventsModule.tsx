import { useEffect, useState, type FormEvent } from 'react';
import { Sparkles, Plus, Trash2, Users, Download, Calendar, Check } from 'lucide-react';
import { apiRequest, downloadTextFile } from '../../lib/api';
import { AiBadge } from '../ui/AiBadge';
import type { CampusUser } from '../../types/campus';

interface EventsModuleProps {
  user: CampusUser;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface CampusEvent {
  id: number;
  title: string;
  event_type: string;
  event_date: string;
  event_time: string;
  venue: string;
  description: string;
  capacity: number;
  organizer_name: string;
  ai_announcement: string;
  ai_tagline: string;
  ai_agenda: string;
  ai_reminder: string;
  registered_count: number;
  is_registered: number;
}

export function EventsModule({ user, onNotify }: EventsModuleProps) {
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [filter, setFilter] = useState<'all' | 'upcoming' | 'past'>('upcoming');
  const [search, setSearch] = useState('');

  // Create Event + AI Kit form
  const [form, setForm] = useState({
    title: '',
    eventType: 'Workshop',
    eventDate: '2026-12-26',
    eventTime: '10:00',
    venue: 'Sir M. Visvesvaraya Seminar Hall',
    description: '',
    capacity: '120',
    aiAnnouncement: '',
    aiTagline: '',
    aiAgenda: '',
    aiReminder: '',
  });
  const [kitLoading, setKitLoading] = useState(false);
  const [kitMeta, setKitMeta] = useState<{ modeUsed: string; auditLogId: number } | null>(null);

  // Registrations modal/drawer
  const [viewingRegsFor, setViewingRegsFor] = useState<CampusEvent | null>(null);
  const [regs, setRegs] = useState<Array<{ name: string; email: string; usn_or_emp_id: string; department: string; registered_at: string }>>([]);

  async function loadEvents() {
    const res = await apiRequest<{ events: CampusEvent[] }>('/events');
    setEvents(res.events);
  }

  useEffect(() => {
    loadEvents().catch(() => {});
  }, []);

  async function handleGenerateAiKit() {
    if (!form.title.trim()) {
      onNotify('error', 'Enter an event title first.');
      return;
    }
    setKitLoading(true);
    try {
      const res = await apiRequest<{
        kit: { announcement: string; tagline: string; agenda: string; reminder: string };
        modeUsed: string;
        auditLogId: number;
      }>('/events/ai-kit', {
        method: 'POST',
        body: {
          title: form.title,
          eventType: form.eventType,
          eventDate: form.eventDate,
          venue: form.venue,
          description: form.description,
        },
      });
      setForm((f) => ({
        ...f,
        aiAnnouncement: res.kit.announcement,
        aiTagline: res.kit.tagline,
        aiAgenda: res.kit.agenda,
        aiReminder: res.kit.reminder,
      }));
      setKitMeta({ modeUsed: res.modeUsed, auditLogId: res.auditLogId });
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to generate AI kit.');
    } finally {
      setKitLoading(false);
    }
  }

  async function handleCreateEvent(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/events', { method: 'POST', body: form });
      onNotify('success', 'Event published to campus calendar.');
      setForm({
        title: '',
        eventType: 'Workshop',
        eventDate: '2026-12-26',
        eventTime: '10:00',
        venue: 'Sir M. Visvesvaraya Seminar Hall',
        description: '',
        capacity: '120',
        aiAnnouncement: '',
        aiTagline: '',
        aiAgenda: '',
        aiReminder: '',
      });
      setKitMeta(null);
      loadEvents();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not create event.');
    }
  }

  async function toggleRegistration(ev: CampusEvent) {
    try {
      if (ev.is_registered > 0) {
        await apiRequest(`/events/${ev.id}/register`, { method: 'DELETE' });
        onNotify('info', `Registration cancelled for ${ev.title}.`);
      } else {
        await apiRequest(`/events/${ev.id}/register`, { method: 'POST' });
        onNotify('success', `Registered for ${ev.title}.`);
      }
      loadEvents();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Registration action failed.');
    }
  }

  async function openRegistrations(ev: CampusEvent) {
    setViewingRegsFor(ev);
    const res = await apiRequest<{ registrations: typeof regs }>(`/events/${ev.id}/registrations`);
    setRegs(res.registrations);
  }

  function exportRegsCsv() {
    if (!viewingRegsFor) return;
    const header = 'Name,USN/ID,Email,Department,Registered At';
    const rows = regs.map((r) => `"${r.name}","${r.usn_or_emp_id}","${r.email}","${r.department}","${r.registered_at}"`);
    downloadTextFile(`${viewingRegsFor.title.replace(/\s+/g, '_')}_registrations.csv`, [header, ...rows].join('\n'), 'text/csv');
  }

  const today = new Date().toISOString().slice(0, 10);
  const visible = events.filter((ev) => {
    if (filter === 'upcoming' && ev.event_date < today) return false;
    if (filter === 'past' && ev.event_date >= today) return false;
    if (search && !ev.title.toLowerCase().includes(search.toLowerCase()) && !ev.venue.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Faculty/Admin Event Builder + AI Promo Kit */}
      {user.role !== 'student' && (
        <form
          onSubmit={handleCreateEvent}
          className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold">Create Campus Event</h2>
              <p className="text-xs text-stone-500">
                Fill basic details, then use AI to draft the announcement, poster tagline, agenda, and reminder before publishing.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateAiKit}
              disabled={kitLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#5B1419] dark:border-[#D8A25E] text-[#5B1419] dark:text-[#E5B778] hover:bg-[#FBF6EE] dark:hover:bg-[#291417]"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{kitLoading ? 'Drafting Promo Kit...' : 'AI Draft Announcement & Agenda'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Event Title"
              className="lg:col-span-2 px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            />
            <select
              value={form.eventType}
              onChange={(e) => setForm({ ...form, eventType: e.target.value })}
              aria-label="Event type"
              className="px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            >
              <option>Workshop</option>
              <option>Hackathon</option>
              <option>Seminar</option>
              <option>Competition</option>
              <option>Cultural &amp; Tech</option>
            </select>
            <input
              type="number"
              min={5}
              value={form.capacity}
              onChange={(e) => setForm({ ...form, capacity: e.target.value })}
              placeholder="Capacity"
              className="px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            />
            <input
              required
              type="date"
              value={form.eventDate}
              onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
              className="px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            />
            <input
              required
              type="time"
              value={form.eventTime}
              onChange={(e) => setForm({ ...form, eventTime: e.target.value })}
              className="px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            />
            <input
              required
              value={form.venue}
              onChange={(e) => setForm({ ...form, venue: e.target.value })}
              placeholder="Venue"
              className="lg:col-span-2 px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            />
          </div>

          <textarea
            rows={2}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Brief event description..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
          />

          {(form.aiAnnouncement || form.aiTagline) && (
            <div className="p-4 rounded-lg bg-[#FAF8F6] dark:bg-[#14090A] border border-stone-200 dark:border-[#3E1F23] space-y-3">
              {kitMeta && <AiBadge modeUsed={kitMeta.modeUsed} auditLogId={kitMeta.auditLogId} />}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium mb-1">Poster Tagline (Editable)</label>
                  <input
                    value={form.aiTagline}
                    onChange={(e) => setForm({ ...form, aiTagline: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#1D0E10]"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Reminder Message (Editable)</label>
                  <input
                    value={form.aiReminder}
                    onChange={(e) => setForm({ ...form, aiReminder: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#1D0E10]"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Announcement Copy (Editable)</label>
                  <textarea
                    rows={2}
                    value={form.aiAnnouncement}
                    onChange={(e) => setForm({ ...form, aiAnnouncement: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#1D0E10]"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Suggested Agenda (Editable)</label>
                  <textarea
                    rows={2}
                    value={form.aiAgenda}
                    onChange={(e) => setForm({ ...form, aiAgenda: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#1D0E10]"
                  />
                </div>
              </div>
            </div>
          )}

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Publish Event</span>
          </button>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-stone-200/70 dark:bg-[#291417] rounded-lg">
          {(['upcoming', 'past', 'all'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize ${
                filter === f ? 'bg-white dark:bg-[#1D0E10] shadow-sm' : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search events or venue..."
          className="w-64 px-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#1D0E10]"
        />
      </div>

      {/* Events Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {visible.map((ev) => {
          const isFull = ev.registered_count >= ev.capacity;
          return (
            <article
              key={ev.id}
              className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>
                    {ev.event_type} · {ev.event_date} at {ev.event_time}
                  </span>
                </div>
                <h3 className="font-display text-base font-bold">{ev.title}</h3>
                {ev.ai_tagline && (
                  <div className="text-xs font-medium text-[#8C5E1A] dark:text-[#E5B778]">{ev.ai_tagline}</div>
                )}
                <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                  {ev.ai_announcement || ev.description}
                </p>
                {ev.ai_agenda && (
                  <div className="text-[11px] text-stone-500 dark:text-stone-400 pt-1">
                    <strong>Agenda:</strong> {ev.ai_agenda}
                  </div>
                )}
                <div className="text-xs text-stone-500 dark:text-stone-400 pt-1">
                  Venue: {ev.venue} · Organizer: {ev.organizer_name}
                </div>
              </div>

              <div className="pt-3 border-t border-stone-100 dark:border-[#3E1F23] flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs tabular-nums text-stone-600 dark:text-stone-300">
                  {ev.registered_count} / {ev.capacity} seats filled
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isFull && ev.is_registered === 0}
                    onClick={() => toggleRegistration(ev)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                      ev.is_registered > 0
                        ? 'border border-emerald-500 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40'
                        : 'bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white disabled:opacity-50'
                    }`}
                  >
                    {ev.is_registered > 0 && <Check className="w-3.5 h-3.5" />}
                    <span>{ev.is_registered > 0 ? 'Registered' : isFull ? 'Full' : 'Register'}</span>
                  </button>

                  {user.role !== 'student' && (
                    <>
                      <button
                        type="button"
                        onClick={() => openRegistrations(ev)}
                        aria-label={`View registrations for ${ev.title}`}
                        className="p-1.5 rounded-lg border border-stone-200 dark:border-[#4A2529] hover:bg-[#FBF6EE] dark:hover:bg-[#291417]"
                      >
                        <Users className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/events/${ev.id}`, { method: 'DELETE' });
                          onNotify('success', 'Event deleted.');
                          loadEvents();
                        }}
                        aria-label={`Delete ${ev.title}`}
                        className="p-1.5 rounded-lg border border-stone-200 dark:border-[#4A2529] text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Registrations Drawer */}
      {viewingRegsFor && (
        <section className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold">
              Registrations — {viewingRegsFor.title} ({regs.length})
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={exportRegsCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-[#4A2529]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setViewingRegsFor(null)}
                className="px-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529]"
              >
                Close
              </button>
            </div>
          </div>
          {regs.length === 0 ? (
            <p className="text-xs text-stone-500">No registrations yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-[#3E1F23] text-stone-500">
                    <th className="py-2 text-left">Name</th>
                    <th className="py-2 text-left">USN / ID</th>
                    <th className="py-2 text-left">Email</th>
                    <th className="py-2 text-left">Department</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-[#291417]">
                  {regs.map((r, i) => (
                    <tr key={i}>
                      <td className="py-2 font-medium">{r.name}</td>
                      <td className="py-2 font-mono">{r.usn_or_emp_id}</td>
                      <td className="py-2">{r.email}</td>
                      <td className="py-2">{r.department}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
