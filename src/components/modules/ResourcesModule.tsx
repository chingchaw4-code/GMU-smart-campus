import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Sparkles, Plus, Check, X, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { ChartCanvas } from '../ui/ChartCanvas';
import { AiBadge } from '../ui/AiBadge';
import type { CampusUser } from '../../types/campus';

interface ResourcesModuleProps {
  user: CampusUser;
  darkMode: boolean;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface ResourceItem {
  id: number;
  name: string;
  resource_type: string;
  capacity: number;
  location: string;
  status: 'available' | 'maintenance';
  facilities: string[];
  maintenance_notes: string;
}

interface BookingItem {
  id: number;
  resource_id: number;
  resource_name: string;
  user_id: number;
  requester_name: string;
  requester_role: string;
  purpose: string;
  attendees: number;
  booking_date: string;
  start_time: string;
  end_time: string;
  status: 'pending' | 'approved' | 'rejected';
}

export function ResourcesModule({ user, darkMode, onNotify }: ResourcesModuleProps) {
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [utilization, setUtilization] = useState<Array<{ name: string; booking_count: number }>>([]);
  const [typeFilter, setTypeFilter] = useState('All');
  const [search, setSearch] = useState('');

  // Booking form
  const [bookingForm, setBookingForm] = useState({
    resourceId: '',
    purpose: '',
    attendees: '30',
    bookingDate: '2026-12-12',
    startTime: '10:00',
    endTime: '12:00',
  });
  const [bookingError, setBookingError] = useState('');

  // Smart Room Suggestion AI
  const [reqFacilities, setReqFacilities] = useState('Projector, Whiteboard');
  const [aiRooms, setAiRooms] = useState<{
    recommendations: Array<{ resource: { id: number; name: string; location: string; capacity: number }; score: number; reason: string }>;
    aiSummary: string;
    modeUsed: string;
    auditLogId: number;
  } | null>(null);

  // Admin Add Resource
  const [newResource, setNewResource] = useState({
    name: '',
    resourceType: 'Classroom',
    capacity: '60',
    location: 'Block A',
    facilities: 'Projector, Whiteboard',
  });

  async function loadResources() {
    const res = await apiRequest<{
      resources: ResourceItem[];
      bookings: BookingItem[];
      utilization: Array<{ name: string; booking_count: number }>;
    }>('/resources');
    setResources(res.resources);
    setBookings(res.bookings);
    setUtilization(res.utilization);
    if (res.resources[0] && !bookingForm.resourceId) {
      setBookingForm((f) => ({ ...f, resourceId: String(res.resources[0].id) }));
    }
  }

  useEffect(() => {
    loadResources().catch(() => {});
  }, []);

  async function handleBook(e: FormEvent) {
    e.preventDefault();
    setBookingError('');
    try {
      const res = await apiRequest<{ id: number; status: string }>('/resources/book', {
        method: 'POST',
        body: {
          ...bookingForm,
          resourceId: Number(bookingForm.resourceId),
          attendees: Number(bookingForm.attendees),
        },
      });
      onNotify('success', `Booking submitted (status: ${res.status}).`);
      setBookingForm((f) => ({ ...f, purpose: '' }));
      loadResources();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Booking failed.';
      setBookingError(msg);
      onNotify('error', msg);
    }
  }

  async function handleSmartSuggest() {
    try {
      const res = await apiRequest<NonNullable<typeof aiRooms>>('/resources/ai-suggest', {
        method: 'POST',
        body: {
          attendees: Number(bookingForm.attendees),
          bookingDate: bookingForm.bookingDate,
          startTime: bookingForm.startTime,
          endTime: bookingForm.endTime,
          requiredFacilities: reqFacilities,
        },
      });
      setAiRooms(res);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Room suggestion failed.');
    }
  }

  const utilizationChart = useMemo(() => {
    return {
      type: 'bar' as const,
      data: {
        labels: utilization.map((u) => u.name.slice(0, 18)),
        datasets: [
          {
            label: 'Active Bookings',
            data: utilization.map((u) => u.booking_count),
            backgroundColor: darkMode ? '#D8A25E' : '#5B1419',
            borderRadius: 6,
          },
        ],
      },
    };
  }, [utilization, darkMode]);

  const filteredResources = resources.filter((r) => {
    if (typeFilter !== 'All' && r.resource_type !== typeFilter) return false;
    if (search && !r.name.toLowerCase().includes(search.toLowerCase()) && !r.location.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Booking Form + Smart Room Suggestion AI */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleBook}
          className="lg:col-span-6 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-4"
        >
          <div>
            <h2 className="font-display text-lg font-bold">Book Campus Resource</h2>
            <p className="text-xs text-stone-500">
              Real-time conflict detection blocks double-booking and rooms under maintenance.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Resource / Room</label>
              <select
                value={bookingForm.resourceId}
                onChange={(e) => setBookingForm({ ...bookingForm, resourceId: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              >
                {resources.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} (Cap {r.capacity} · {r.status})
                  </option>
                ))}
              </select>
            </div>
            <input
              required
              value={bookingForm.purpose}
              onChange={(e) => setBookingForm({ ...bookingForm, purpose: e.target.value })}
              placeholder="Purpose (e.g. AI Club Demo)"
              className="px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            />
            <input
              type="number"
              min={1}
              value={bookingForm.attendees}
              onChange={(e) => setBookingForm({ ...bookingForm, attendees: e.target.value })}
              placeholder="Attendees"
              className="px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            />
            <input
              type="date"
              value={bookingForm.bookingDate}
              onChange={(e) => setBookingForm({ ...bookingForm, bookingDate: e.target.value })}
              className="px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            />
            <div className="flex gap-2">
              <input
                type="time"
                value={bookingForm.startTime}
                onChange={(e) => setBookingForm({ ...bookingForm, startTime: e.target.value })}
                aria-label="Start time"
                className="w-1/2 px-2 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              />
              <input
                type="time"
                value={bookingForm.endTime}
                onChange={(e) => setBookingForm({ ...bookingForm, endTime: e.target.value })}
                aria-label="End time"
                className="w-1/2 px-2 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              />
            </div>
          </div>

          {bookingError && (
            <div role="alert" className="p-3 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-xs text-rose-700 dark:text-rose-300">
              {bookingError}
            </div>
          )}

          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white"
          >
            Request Booking Slot
          </button>
        </form>

        {/* AI Smart Room Suggestion */}
        <section className="lg:col-span-6 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold">AI Smart Room Suggestion</h3>
              <p className="text-xs text-stone-500">
                Ranks available, conflict-free rooms matching attendees, slot, and facilities.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSmartSuggest}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Find Best Room</span>
            </button>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Required Facilities (comma separated)</label>
            <input
              value={reqFacilities}
              onChange={(e) => setReqFacilities(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-[#FAF8F6] dark:bg-[#14090A]"
            />
          </div>
          {aiRooms && (
            <div className="space-y-2.5 pt-1">
              <AiBadge modeUsed={aiRooms.modeUsed} auditLogId={aiRooms.auditLogId} compact />
              <p className="text-xs text-stone-600 dark:text-stone-300">{aiRooms.aiSummary}</p>
              <div className="space-y-2">
                {aiRooms.recommendations.map((rec) => (
                  <div
                    key={rec.resource.id}
                    className="p-2.5 rounded-lg border border-stone-200 dark:border-[#3E1F23] flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold">{rec.resource.name}</div>
                      <div className="text-stone-500">{rec.reason}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBookingForm((f) => ({ ...f, resourceId: String(rec.resource.id) }))}
                      className="px-2.5 py-1 rounded border border-[#5B1419] dark:border-[#D8A25E] text-[#5B1419] dark:text-[#E5B778] shrink-0"
                    >
                      Select
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Utilization Chart + Bookings Approval Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5">
          <h3 className="font-display text-base font-semibold mb-3">Resource Utilization</h3>
          <ChartCanvas config={utilizationChart} darkMode={darkMode} heightClass="h-56" ariaLabel="Resource booking utilization chart" />
        </div>

        <section className="lg:col-span-7 bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3">
          <h3 className="font-display text-base font-semibold">Booking Requests &amp; Approvals</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-stone-200 dark:border-[#3E1F23] text-stone-500">
                  <th className="py-2 text-left">Resource &amp; Purpose</th>
                  <th className="py-2 text-left">Slot</th>
                  <th className="py-2 text-left">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-[#291417]">
                {bookings.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2 pr-2">
                      <div className="font-medium">{b.resource_name}</div>
                      <div className="text-stone-500">
                        {b.purpose} · {b.requester_name}
                      </div>
                    </td>
                    <td className="py-2 pr-2 font-mono whitespace-nowrap">
                      {b.booking_date} {b.start_time}-{b.end_time}
                    </td>
                    <td className="py-2 pr-2 capitalize font-medium">{b.status}</td>
                    <td className="py-2 text-right space-x-1 whitespace-nowrap">
                      {user.role === 'admin' && b.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            aria-label={`Approve booking ${b.id}`}
                            onClick={async () => {
                              await apiRequest(`/resources/bookings/${b.id}/status`, {
                                method: 'PUT',
                                body: { status: 'approved' },
                              });
                              onNotify('success', 'Booking approved.');
                              loadResources();
                            }}
                            className="p-1 rounded border border-emerald-500 text-emerald-600"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Reject booking ${b.id}`}
                            onClick={async () => {
                              await apiRequest(`/resources/bookings/${b.id}/status`, {
                                method: 'PUT',
                                body: { status: 'rejected' },
                              });
                              onNotify('info', 'Booking rejected.');
                              loadResources();
                            }}
                            className="p-1 rounded border border-rose-500 text-rose-600"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {(user.role === 'admin' || b.user_id === user.id) && (
                        <button
                          type="button"
                          aria-label={`Delete booking ${b.id}`}
                          onClick={async () => {
                            await apiRequest(`/resources/bookings/${b.id}`, { method: 'DELETE' });
                            loadResources();
                          }}
                          className="p-1 text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Campus Resources & Maintenance Log */}
      <section className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-semibold">Campus Rooms, Labs &amp; Maintenance Log</h3>
          <div className="flex items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search resources..."
              className="px-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-[#FAF8F6] dark:bg-[#14090A]"
            />
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filter resources by type"
              className="px-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            >
              {['All', 'Classroom', 'Lab', 'Seminar Hall', 'Equipment'].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>

        {user.role === 'admin' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest('/resources', {
                method: 'POST',
                body: {
                  ...newResource,
                  facilities: newResource.facilities.split(',').map((f) => f.trim()).filter(Boolean),
                },
              });
              onNotify('success', 'Resource added.');
              setNewResource({ name: '', resourceType: 'Classroom', capacity: '60', location: 'Block A', facilities: 'Projector' });
              loadResources();
            }}
            className="grid grid-cols-1 sm:grid-cols-5 gap-2 pb-3 border-b border-stone-200 dark:border-[#3E1F23]"
          >
            <input
              required
              value={newResource.name}
              onChange={(e) => setNewResource({ ...newResource, name: e.target.value })}
              placeholder="Room / Equipment Name"
              className="px-2.5 py-1.5 text-xs rounded border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            />
            <select
              value={newResource.resourceType}
              onChange={(e) => setNewResource({ ...newResource, resourceType: e.target.value })}
              className="px-2.5 py-1.5 text-xs rounded border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            >
              <option>Classroom</option>
              <option>Lab</option>
              <option>Seminar Hall</option>
              <option>Equipment</option>
            </select>
            <input
              type="number"
              value={newResource.capacity}
              onChange={(e) => setNewResource({ ...newResource, capacity: e.target.value })}
              placeholder="Capacity"
              className="px-2.5 py-1.5 text-xs rounded border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            />
            <input
              required
              value={newResource.location}
              onChange={(e) => setNewResource({ ...newResource, location: e.target.value })}
              placeholder="Location"
              className="px-2.5 py-1.5 text-xs rounded border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold rounded bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Resource</span>
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {filteredResources.map((r) => (
            <div key={r.id} className="p-3.5 rounded-lg border border-stone-200 dark:border-[#3E1F23] space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold">{r.name}</div>
                <span
                  className={
                    r.status === 'available'
                      ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                      : 'text-amber-600 dark:text-amber-400 font-medium'
                  }
                >
                  {r.status}
                </span>
              </div>
              <div className="text-stone-500">
                {r.resource_type} · Cap {r.capacity} · {r.location}
              </div>
              <div className="text-[11px] text-stone-500">Facilities: {r.facilities.join(', ')}</div>
              <div className="text-[11px] text-stone-500 italic">Log: {r.maintenance_notes || 'No issues'}</div>
              {user.role === 'admin' && (
                <div className="pt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const next = r.status === 'available' ? 'maintenance' : 'available';
                      await apiRequest(`/resources/${r.id}`, {
                        method: 'PUT',
                        body: {
                          status: next,
                          maintenanceNotes: next === 'maintenance' ? 'Scheduled inspection' : 'Verified operational',
                          capacity: r.capacity,
                        },
                      });
                      loadResources();
                    }}
                    className="px-2 py-1 rounded border border-stone-200 dark:border-[#4A2529] hover:bg-[#FBF6EE] dark:hover:bg-[#291417]"
                  >
                    Toggle {r.status === 'available' ? 'Maintenance' : 'Available'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
