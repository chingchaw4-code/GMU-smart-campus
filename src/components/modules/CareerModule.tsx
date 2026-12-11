import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Sparkles, Plus, X, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { ChartCanvas } from '../ui/ChartCanvas';
import { AiBadge } from '../ui/AiBadge';
import type { CampusUser } from '../../types/campus';

interface CareerModuleProps {
  user: CampusUser;
  darkMode: boolean;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface CareerItem {
  id: number;
  title: string;
  domain: string;
  description: string;
  requiredSkills: string[];
  avgSalaryInr: string;
  roadmapSummary: string;
  resources: string[];
}

interface Recommendation {
  career: CareerItem;
  matchPercentage: number;
  matchedSkills: string[];
  missingSkills: string[];
  breakdown: { skillMatch: number; interestMatch: number; domainFit: number };
}

export function CareerModule({ user, darkMode, onNotify }: CareerModuleProps) {
  const [skills, setSkills] = useState<string[]>(
    user.skills && user.skills.length > 0
      ? user.skills
      : ['C Programming', 'Linux', 'Python', 'SQL', 'Statistics']
  );
  const [skillInput, setSkillInput] = useState('');
  const [interests, setInterests] = useState(
    user.interests || 'Data science, AI assistants, analytics, and Linux systems'
  );
  const [preferredDomain, setPreferredDomain] = useState(user.preferredDomain || 'Data & Analytics');
  const [cgpa, setCgpa] = useState(String(user.cgpa || '8.4'));

  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [allCareers, setAllCareers] = useState<CareerItem[]>([]);
  const [careerSearch, setCareerSearch] = useState('');

  const [roadmapResult, setRoadmapResult] = useState<{
    careerTitle: string;
    roadmap: string;
    modeUsed: string;
    auditLogId: number;
  } | null>(null);
  const [roadmapLoading, setRoadmapLoading] = useState(false);

  // Admin add career
  const [newCareer, setNewCareer] = useState({
    title: '',
    domain: 'Artificial Intelligence',
    description: '',
    requiredSkills: 'Python, Machine Learning',
    avgSalaryInr: '6 - 14 LPA',
  });

  async function loadCareers() {
    const res = await apiRequest<{ careers: CareerItem[] }>('/careers');
    setAllCareers(res.careers);
  }

  async function runRecommendations() {
    const res = await apiRequest<{ recommendations: Recommendation[] }>('/careers/recommend', {
      method: 'POST',
      body: { skills, interests, preferredDomain, cgpa: Number(cgpa) },
    });
    setRecommendations(res.recommendations);
  }

  useEffect(() => {
    loadCareers().catch(() => {});
    runRecommendations().catch(() => {});
  }, []);

  function addSkillTag() {
    const clean = skillInput.trim();
    if (!clean) return;
    if (!skills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setSkills((prev) => [...prev, clean]);
    }
    setSkillInput('');
  }

  async function generateRoadmap(rec: Recommendation) {
    setRoadmapLoading(true);
    try {
      const res = await apiRequest<{ roadmap: string; modeUsed: string; auditLogId: number }>(
        '/careers/ai-roadmap',
        {
          method: 'POST',
          body: {
            careerTitle: rec.career.title,
            matchedSkills: rec.matchedSkills,
            missingSkills: rec.missingSkills,
          },
        }
      );
      setRoadmapResult({
        careerTitle: rec.career.title,
        roadmap: res.roadmap,
        modeUsed: res.modeUsed,
        auditLogId: res.auditLogId,
      });
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Roadmap generation failed.');
    } finally {
      setRoadmapLoading(false);
    }
  }

  const radarChartConfig = useMemo(() => {
    const top = recommendations[0];
    if (!top) {
      return { type: 'radar' as const, data: { labels: [], datasets: [] } };
    }
    return {
      type: 'radar' as const,
      data: {
        labels: ['Skill Overlap', 'Interest TF-IDF', 'Domain Alignment', 'Overall Match'],
        datasets: recommendations.slice(0, 3).map((rec, idx) => ({
          label: rec.career.title,
          data: [
            rec.breakdown.skillMatch,
            rec.breakdown.interestMatch,
            rec.breakdown.domainFit,
            rec.matchPercentage,
          ],
          borderColor: idx === 0 ? '#5B1419' : idx === 1 ? '#C99347' : '#9F2B34',
          backgroundColor:
            idx === 0
              ? 'rgba(91, 20, 25, 0.16)'
              : idx === 1
                ? 'rgba(201, 147, 71, 0.18)'
                : 'rgba(159, 43, 52, 0.14)',
        })),
      },
    };
  }, [recommendations]);

  async function handleAddCareer(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/careers', {
        method: 'POST',
        body: {
          ...newCareer,
          requiredSkills: newCareer.requiredSkills.split(',').map((s) => s.trim()).filter(Boolean),
        },
      });
      onNotify('success', 'Career added to catalog.');
      setNewCareer({ title: '', domain: 'Artificial Intelligence', description: '', requiredSkills: '', avgSalaryInr: '6 - 14 LPA' });
      loadCareers();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to add career.');
    }
  }

  const filteredCatalog = allCareers.filter(
    (c) =>
      c.title.toLowerCase().includes(careerSearch.toLowerCase()) ||
      c.domain.toLowerCase().includes(careerSearch.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Skill Profile & Recommender Form */}
      <section className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold">Career Profile &amp; Skill-Gap Recommender</h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Matches your skills and interests against {allCareers.length} seeded careers using TF-IDF cosine similarity and skill-overlap scoring.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 space-y-2">
            <label className="block text-xs font-medium">Your Skills (Add tags)</label>
            <div className="flex gap-2">
              <input
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSkillTag();
                  }
                }}
                placeholder="Type a skill (e.g. Python, React, PyTorch, Figma) and press Add"
                className="flex-1 px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              />
              <button
                type="button"
                onClick={addSkillTag}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-stone-200 dark:border-[#4A2529] hover:bg-[#FBF6EE] dark:hover:bg-[#291417]"
              >
                Add Skill
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {skills.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSkills((prev) => prev.filter((x) => x !== s))}
                  aria-label={`Remove skill ${s}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-stone-200 dark:border-[#4A2529] bg-[#FAF8F6] dark:bg-[#14090A] hover:border-rose-400"
                >
                  <span>{s}</span>
                  <X className="w-3 h-3" />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium mb-1">Preferred Domain</label>
              <select
                value={preferredDomain}
                onChange={(e) => setPreferredDomain(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              >
                <option>Artificial Intelligence</option>
                <option>Data &amp; Analytics</option>
                <option>Software Engineering</option>
                <option>Cloud &amp; DevOps</option>
                <option>Cybersecurity</option>
                <option>Product &amp; Design</option>
                <option>IoT &amp; Hardware</option>
                <option>Business &amp; Management</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Current CGPA (Optional)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={cgpa}
                onChange={(e) => setCgpa(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Interests &amp; Goals</label>
          <input
            value={interests}
            onChange={(e) => setInterests(e.target.value)}
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
          />
        </div>

        <button
          type="button"
          onClick={runRecommendations}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white"
        >
          Compute Top 5 Career Matches
        </button>
      </section>

      {/* Top 5 Matches + Radar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-3">
          {recommendations.map((rec, idx) => (
            <div
              key={rec.career.id}
              className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-stone-500 dark:text-stone-400">
                    Rank #{idx + 1} · {rec.career.domain} · {rec.career.avgSalaryInr}
                  </div>
                  <h3 className="font-display text-base font-bold">{rec.career.title}</h3>
                </div>
                <span className="font-mono text-sm font-bold tabular-nums text-[#5B1419] dark:text-[#E5B778]">
                  {rec.matchPercentage}% match
                </span>
              </div>
              <p className="text-xs text-stone-600 dark:text-stone-300">{rec.career.description}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                  <div className="font-semibold text-emerald-800 dark:text-emerald-300 mb-0.5">Matched Skills</div>
                  <div>{rec.matchedSkills.length > 0 ? rec.matchedSkills.join(', ') : 'Transferable foundations'}</div>
                </div>
                <div className="p-2.5 rounded bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
                  <div className="font-semibold text-amber-800 dark:text-amber-300 mb-0.5">Skill Gaps to Learn</div>
                  <div>{rec.missingSkills.length > 0 ? rec.missingSkills.join(', ') : 'All core skills matched!'}</div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-stone-500 truncate pr-2">
                  Resources: {rec.career.resources.join(' · ')}
                </span>
                <button
                  type="button"
                  disabled={roadmapLoading}
                  onClick={() => generateRoadmap(rec)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>6-Month AI Roadmap</span>
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5">
            <h3 className="font-display text-base font-semibold mb-3">Top 3 Career Alignment Radar</h3>
            <ChartCanvas config={radarChartConfig} darkMode={darkMode} heightClass="h-72" ariaLabel="Career alignment radar chart" />
          </div>

          {roadmapResult && (
            <div className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-3">
              <h3 className="font-display text-base font-semibold">
                6-Month Roadmap: {roadmapResult.careerTitle}
              </h3>
              <AiBadge modeUsed={roadmapResult.modeUsed} auditLogId={roadmapResult.auditLogId} />
              <div className="text-xs sm:text-sm whitespace-pre-wrap leading-relaxed text-stone-700 dark:text-stone-300">
                {roadmapResult.roadmap}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Full Career Catalog + Admin CRUD */}
      <section className="bg-white dark:bg-[#1D0E10] border border-stone-200 dark:border-[#3E1F23] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-semibold">Campus Career Dataset ({filteredCatalog.length})</h3>
          <input
            type="search"
            value={careerSearch}
            onChange={(e) => setCareerSearch(e.target.value)}
            placeholder="Search career or domain..."
            className="w-64 px-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-[#4A2529] bg-[#FAF8F6] dark:bg-[#14090A]"
          />
        </div>

        {user.role === 'admin' && (
          <form onSubmit={handleAddCareer} className="grid grid-cols-1 sm:grid-cols-5 gap-2 pb-3 border-b border-stone-200 dark:border-[#3E1F23]">
            <input
              required
              value={newCareer.title}
              onChange={(e) => setNewCareer({ ...newCareer, title: e.target.value })}
              placeholder="Career Title"
              className="px-2.5 py-1.5 text-xs rounded border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            />
            <input
              required
              value={newCareer.domain}
              onChange={(e) => setNewCareer({ ...newCareer, domain: e.target.value })}
              placeholder="Domain"
              className="px-2.5 py-1.5 text-xs rounded border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            />
            <input
              value={newCareer.requiredSkills}
              onChange={(e) => setNewCareer({ ...newCareer, requiredSkills: e.target.value })}
              placeholder="Skills (comma separated)"
              className="px-2.5 py-1.5 text-xs rounded border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            />
            <input
              value={newCareer.description}
              onChange={(e) => setNewCareer({ ...newCareer, description: e.target.value })}
              placeholder="Short description"
              className="px-2.5 py-1.5 text-xs rounded border border-stone-200 dark:border-[#4A2529] bg-white dark:bg-[#14090A]"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold rounded bg-[#5B1419] hover:bg-[#460E12] dark:bg-[#821E26] text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Career</span>
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {filteredCatalog.map((c) => (
            <div key={c.id} className="p-3 rounded-lg border border-stone-200 dark:border-[#3E1F23] flex justify-between gap-2">
              <div className="space-y-1 min-w-0">
                <div className="font-semibold truncate">{c.title}</div>
                <div className="text-stone-500">{c.domain} · {c.avgSalaryInr}</div>
                <div className="text-[11px] text-stone-500 truncate">{c.requiredSkills.join(', ')}</div>
              </div>
              {user.role === 'admin' && (
                <button
                  type="button"
                  aria-label={`Delete ${c.title}`}
                  onClick={async () => {
                    await apiRequest(`/careers/${c.id}`, { method: 'DELETE' });
                    loadCareers();
                  }}
                  className="p-1 text-rose-600 shrink-0 self-start"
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
