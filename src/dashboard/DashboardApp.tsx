/**
 * GreenDots – Dashboard Application
 * Full analytics dashboard with charts, heatmap, streak, and problem history.
 */

import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  LineChart as _LineChart,
  Line as _Line,
  Legend,
} from 'recharts';
import { useAnalytics } from '../hooks/useAnalytics';
import { useAuth } from '../hooks/useAuth';
import { sendMessage } from '../hooks/useMessage';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { ProgressBar } from '../components/ui/ProgressBar';
import { Spinner, FullPageSpinner } from '../components/ui/Spinner';
import { capitalize, timeAgo } from '../utils/format';
import { PLATFORM_NAMES, LANGUAGE_META } from '../types/platform';
import type { Problem } from '../types/problem';
import type { Submission } from '../types/submission';

/** Dashboard navigation tabs */
type DashTab = 'overview' | 'problems' | 'submissions';

export const DashboardApp: React.FC = () => {
  const [activeTab, setActiveTab] = useState<DashTab>('overview');
  const { analytics, goalProgress, loading, reload } = useAnalytics();
  const { auth } = useAuth();

  if (loading) return <FullPageSpinner />;

  return (
    <div className="min-h-screen bg-surface-950 text-surface-100">
      {/* Top navigation */}
      <header className="sticky top-0 z-10 border-b border-surface-800 bg-surface-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="text-2xl">🟢</span>
            <h1 className="text-lg font-bold text-surface-100">GreenDots</h1>
          </div>
          <nav className="flex gap-1 rounded-lg bg-surface-800 p-1">
            {(['overview', 'problems', 'submissions'] as DashTab[]).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
                  activeTab === tab
                    ? 'bg-surface-700 text-surface-100'
                    : 'text-surface-400 hover:text-surface-200'
                }`}
              >
                {capitalize(tab)}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            {auth && (
              <div className="flex items-center gap-2">
                {auth.avatarUrl && (
                  <img src={auth.avatarUrl} alt={auth.username} className="h-7 w-7 rounded-full" />
                )}
                <span className="text-sm text-surface-300">{auth.username}</span>
              </div>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={reload}
              icon={
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M1 4v6h6M23 20v-6h-6" />
                  <path d="M20.49 9A9 9 0 005.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 013.51 15" />
                </svg>
              }
            >
              Refresh
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-6">
        {activeTab === 'overview' && analytics && goalProgress && (
          <OverviewTab analytics={analytics} goalProgress={goalProgress} />
        )}
        {activeTab === 'problems' && <ProblemsTab />}
        {activeTab === 'submissions' && <SubmissionsTab />}
      </main>
    </div>
  );
};

// ── Overview Tab ────────────────────────────────────────────────────────────

const DIFFICULTY_COLORS = {
  easy: '#22c55e',
  medium: '#f59e0b',
  hard: '#ef4444',
  unknown: '#6b7280',
};

const CHART_COLORS = ['#00e676', '#00bcd4', '#7c3aed', '#f59e0b', '#ef4444', '#10b981', '#3b82f6'];

const OverviewTab: React.FC<{
  analytics: NonNullable<ReturnType<typeof useAnalytics>['analytics']>;
  goalProgress: NonNullable<ReturnType<typeof useAnalytics>['goalProgress']>;
}> = ({ analytics, goalProgress }) => {
  const diffData = [
    { name: 'Easy', value: analytics.byDifficulty.easy, color: DIFFICULTY_COLORS.easy },
    { name: 'Medium', value: analytics.byDifficulty.medium, color: DIFFICULTY_COLORS.medium },
    { name: 'Hard', value: analytics.byDifficulty.hard, color: DIFFICULTY_COLORS.hard },
  ].filter((d) => d.value > 0);

  const platformData = Object.entries(analytics.byPlatform)
    .filter(([, v]) => v > 0)
    .map(([k, v], i) => ({
      name: PLATFORM_NAMES[k as keyof typeof PLATFORM_NAMES] || k,
      value: v,
      color: CHART_COLORS[i % CHART_COLORS.length],
    }));

  const topTopics = Object.entries(analytics.byTopic)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10)
    .map(([topic, count]) => ({ topic, count }));

  const dailyChartData = analytics.dailyStats.slice(-30).map((s) => ({
    date: s.date.slice(5), // MM-DD
    easy: s.easy,
    medium: s.medium,
    hard: s.hard,
    total: s.count,
  }));

  const langData = Object.entries(analytics.byLanguage)
    .filter(([lang]) => lang !== 'unknown')
    .sort(([, a], [, b]) => (b ?? 0) - (a ?? 0))
    .slice(0, 8)
    .map(([lang, count]) => ({
      lang: LANGUAGE_META[lang as keyof typeof LANGUAGE_META]?.name ?? lang,
      count: count ?? 0,
    }));

  return (
    <div className="space-y-6">
      {/* Top stats */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard
          label="Total Solved"
          value={analytics.totalSolved}
          icon="✅"
          color="green"
        />
        <StatCard
          label="Current Streak"
          value={`${analytics.streak.current}🔥`}
          icon="🔥"
          color="orange"
          sublabel={`Longest: ${analytics.streak.longest} days`}
        />
        <StatCard
          label="Today"
          value={`${goalProgress.todayCount}/${goalProgress.goals.daily}`}
          icon="🎯"
          color="blue"
          sublabel={`${goalProgress.dailyPercent}% done`}
        />
        <StatCard
          label="This Week"
          value={`${goalProgress.weekCount}/${goalProgress.goals.weekly}`}
          icon="📅"
          color="purple"
          sublabel={`${goalProgress.weeklyPercent}% done`}
        />
      </div>

      {/* Goal progress */}
      <Card>
        <CardHeader title="Goal Progress" icon={<span>🎯</span>} />
        <div className="space-y-3">
          <ProgressBar
            value={goalProgress.dailyPercent}
            label={`Daily: ${goalProgress.todayCount}/${goalProgress.goals.daily}`}
            color="green"
            showPercent
          />
          <ProgressBar
            value={goalProgress.weeklyPercent}
            label={`Weekly: ${goalProgress.weekCount}/${goalProgress.goals.weekly}`}
            color="blue"
            showPercent
          />
          <ProgressBar
            value={goalProgress.monthlyPercent}
            label={`Monthly: ${goalProgress.monthCount}/${goalProgress.goals.monthly}`}
            color="yellow"
            showPercent
          />
        </div>
      </Card>

      {/* Heatmap */}
      <Card>
        <CardHeader title="Activity Heatmap" subtitle="Last 365 days" icon={<span>📅</span>} />
        <ActivityHeatmap heatmap={analytics.heatmap} />
      </Card>

      {/* Charts row */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Difficulty pie */}
        <Card>
          <CardHeader title="Difficulty" icon={<span>⚡</span>} />
          {diffData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={diffData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={75}
                  dataKey="value"
                  paddingAngle={2}
                >
                  {diffData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ background: '#1e1e2e', border: '1px solid #2d2d44', borderRadius: 8, fontSize: 12 }}
                  itemStyle={{ color: '#e2e8f0' }}
                  formatter={(value, name) => [value, name]}
                />
                <Legend
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: 11, color: '#94a3b8', paddingTop: 8 }}
                  formatter={(value, entry) => `${value}: ${(entry as { payload?: { value?: number } }).payload?.value ?? 0}`}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChart />
          )}
        </Card>

        {/* Platform pie */}
        <Card>
          <CardHeader title="Platforms" icon={<span>🌐</span>} />
          {platformData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={platformData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={75}
                  dataKey="value"
                  paddingAngle={2}
                >
                  {platformData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ background: '#1e1e2e', border: '1px solid #2d2d44', borderRadius: 8, fontSize: 12 }}
                  itemStyle={{ color: '#e2e8f0' }}
                />
                <Legend
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: 11, color: '#94a3b8', paddingTop: 8 }}
                  formatter={(value, entry) => `${value}: ${(entry as { payload?: { value?: number } }).payload?.value ?? 0}`}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChart />
          )}
        </Card>

        {/* Language bar */}
        <Card>
          <CardHeader title="Languages" icon={<span>💻</span>} />
          {langData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={langData} layout="vertical" margin={{ left: 4, right: 20, top: 4, bottom: 4 }}>
                <XAxis type="number" tick={{ fontSize: 10, fill: '#94a3b8' }} allowDecimals={false} />
                <YAxis type="category" dataKey="lang" tick={{ fontSize: 11, fill: '#94a3b8' }} width={72} />
                <Tooltip
                  contentStyle={{ background: '#1e1e2e', border: '1px solid #2d2d44', borderRadius: 8, fontSize: 12 }}
                  itemStyle={{ color: '#e2e8f0' }}
                  cursor={{ fill: '#2d2d44' }}
                />
                <Bar dataKey="count" fill="#00e676" radius={[0, 4, 4, 0]} label={{ position: 'right', fontSize: 10, fill: '#94a3b8' }} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChart />
          )}
        </Card>
      </div>

      {/* Daily activity chart */}
      {dailyChartData.length > 0 && (
        <Card>
          <CardHeader title="Daily Activity" subtitle="Last 30 days" icon={<span>📈</span>} />
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={dailyChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2d2d44" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} interval={4} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
              <Tooltip
                contentStyle={{ background: '#1a1a2e', border: 'none', borderRadius: 8 }}
                itemStyle={{ color: '#e2e8f0' }}
              />
              <Legend wrapperStyle={{ fontSize: 11, color: '#94a3b8' }} />
              <Bar dataKey="easy" stackId="a" fill={DIFFICULTY_COLORS.easy} name="Easy" />
              <Bar dataKey="medium" stackId="a" fill={DIFFICULTY_COLORS.medium} name="Medium" />
              <Bar dataKey="hard" stackId="a" fill={DIFFICULTY_COLORS.hard} name="Hard" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      )}

      {/* Top topics */}
      {topTopics.length > 0 && (
        <Card>
          <CardHeader title="Top Topics" subtitle="Most practiced" icon={<span>🏷️</span>} />
          <div className="flex flex-wrap gap-2">
            {topTopics.map(({ topic, count }) => (
              <div
                key={topic}
                className="flex items-center gap-1.5 rounded-full bg-surface-800 px-3 py-1"
              >
                <span className="text-xs text-surface-200">{topic}</span>
                <span className="rounded-full bg-green-primary/10 px-1.5 text-[10px] font-medium text-green-primary">
                  {count}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Streak milestones */}
      {analytics.streak.milestonesAchieved.length > 0 && (
        <Card>
          <CardHeader title="Achievements" icon={<span>🏆</span>} />
          <div className="flex flex-wrap gap-3">
            {analytics.streak.milestonesAchieved.map((m) => (
              <div
                key={m.days}
                className="flex flex-col items-center rounded-xl bg-surface-800 px-4 py-3"
              >
                <span className="text-xl">{m.label.split(' ')[0]}</span>
                <span className="mt-1 text-xs font-medium text-surface-200">{m.label.slice(2)}</span>
                <span className="text-[10px] text-surface-500">{m.days} days</span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};

// ── Problems Tab ────────────────────────────────────────────────────────────

/** Clean up title noise added by older parser versions */
function cleanTitle(title: string): string {
  return title
    .replace(/\s*[-–|]\s*LeetCode\s*$/i, '')
    .replace(/\s*[-–|]\s*GeeksForGeeks\s*$/i, '')
    .replace(/\s*[-–|]\s*HackerRank\s*$/i, '')
    .replace(/^\d+\.\s*/, '')   // strip leading "58. " from old parsed titles
    .trim();
}

/** Display language — hide 'unknown', show proper name */
function displayLanguage(lang: string): string {
  if (!lang || lang === 'unknown') return '—';
  return LANGUAGE_META[lang as keyof typeof LANGUAGE_META]?.name ?? lang;
}

/** Display runtime — hide "0 ms" (not a real result) */
function displayRuntime(runtime: string | undefined): string {
  if (!runtime || runtime === '0 ms' || runtime === '0ms') return '—';
  return runtime;
}

const ProblemsTab: React.FC = () => {
  const [problems, setProblems] = useState<Problem[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [syncing, setSyncing] = useState(false);

  const loadData = () => {
    setLoading(true);
    Promise.all([
      sendMessage<Problem[]>({ type: 'GET_PROBLEMS', payload: {} }),
      sendMessage<Submission[]>({ type: 'GET_SUBMISSIONS', payload: { limit: 1000 } }),
    ])
      .then(([probs, subs]) => {
        setProblems(probs.reverse());
        setSubmissions(subs);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  React.useEffect(loadData, []);

  // Build a map of problemId → whether any submission was pushed
  const pushedProblems = useMemo(() => {
    const set = new Set<string>();
    submissions.forEach((s) => { if (s.githubPushed) set.add(s.problemId); });
    return set;
  }, [submissions]);

  const filtered = useMemo(() => {
    let list = problems;
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(
        (p) =>
          cleanTitle(p.title).toLowerCase().includes(q) ||
          p.topics.some((t) => t.toLowerCase().includes(q)),
      );
    }
    if (filter) list = list.filter((p) => p.difficulty === filter);
    return list;
  }, [problems, search, filter]);

  const pendingCount = useMemo(
    () => filtered.filter((p) => !pushedProblems.has(p.id)).length,
    [filtered, pushedProblems],
  );

  if (loading) return <div className="flex justify-center py-12"><Spinner /></div>;

  return (
    <div className="space-y-4">
      <div className="flex gap-3">
        <input
          type="text"
          placeholder="Search problems…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 rounded-lg border border-surface-700 bg-surface-800 px-3 py-2 text-sm text-surface-100 placeholder-surface-500 focus:border-green-primary focus:outline-none"
        />
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="rounded-lg border border-surface-700 bg-surface-800 px-3 py-2 text-sm text-surface-100 focus:border-green-primary focus:outline-none"
        >
          <option value="">All Difficulties</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-xs text-surface-500">{filtered.length} problems</p>
        {pendingCount > 0 && (
          <Button
            variant="secondary"
            size="sm"
            loading={syncing}
            onClick={async () => {
              setSyncing(true);
              await sendMessage({ type: 'TRIGGER_SYNC' });
              setTimeout(() => { setSyncing(false); loadData(); }, 2000);
            }}
          >
            {syncing ? 'Syncing…' : `↑ Sync ${pendingCount} pending`}
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center py-16 text-center">
          <span className="text-4xl">📭</span>
          <p className="mt-3 text-sm text-surface-400">No problems found.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-surface-800">
          <table className="w-full text-sm">
            <thead className="bg-surface-900">
              <tr>
                <th className="px-3 py-3 text-left text-xs font-medium text-surface-400">#</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-surface-400">Problem</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-surface-400">Platform</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-surface-400">Difficulty</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-surface-400">Topics</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-surface-400">Solved</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-surface-400">GitHub</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-800">
              {filtered.map((p, idx) => {
                const isSynced = pushedProblems.has(p.id) || p.githubSynced;
                return (
                  <tr key={p.id} className="hover:bg-surface-800/50 transition-colors">
                    <td className="px-3 py-3 text-xs text-surface-500 font-mono">{filtered.length - idx}</td>
                    <td className="px-4 py-3">
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-surface-100 hover:text-green-primary"
                      >
                        {cleanTitle(p.title)}
                      </a>
                    </td>
                    <td className="px-4 py-3 text-surface-400">
                      {PLATFORM_NAMES[p.platform as keyof typeof PLATFORM_NAMES] || p.platform}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={p.difficulty as 'easy' | 'medium' | 'hard'}>
                        {capitalize(p.difficulty)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {p.topics.slice(0, 2).map((t) => (
                          <span key={t} className="rounded-full bg-surface-800 px-1.5 py-0.5 text-[10px] text-surface-400">
                            {t}
                          </span>
                        ))}
                        {p.topics.length > 2 && (
                          <span className="text-[10px] text-surface-500">+{p.topics.length - 2}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-surface-400">{timeAgo(p.lastSolvedAt)}</td>
                    <td className="px-4 py-3">
                      {isSynced ? (
                        <span className="text-green-primary text-xs font-medium">✓ Synced</span>
                      ) : (
                        <span className="text-xs text-amber-400">⏳ Pending</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

// ── Submissions Tab ─────────────────────────────────────────────────────────

const SubmissionsTab: React.FC = () => {
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);

  React.useEffect(() => {
    sendMessage<Submission[]>({ type: 'GET_SUBMISSIONS', payload: { limit: 100 } })
      .then((data) => {
        // Deduplicate: keep only the most recent submission per problem
        const seen = new Set<string>();
        const deduped = data.filter((s) => {
          const key = `${s.platform}:${s.problemSlug}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        setSubmissions(deduped);
      })
      .catch(() => setSubmissions([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex justify-center py-12"><Spinner /></div>;

  return (
    <div className="space-y-4">
      <p className="text-xs text-surface-500">{submissions.length} submissions</p>
      {submissions.length === 0 ? (
        <div className="flex flex-col items-center py-16 text-center">
          <span className="text-4xl">📭</span>
          <p className="mt-3 text-sm text-surface-400">No submissions yet.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-surface-800">
          <table className="w-full text-sm">
            <thead className="bg-surface-900">
              <tr>
                <th className="px-3 py-3 text-left text-xs font-medium text-surface-400">#</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-surface-400">Problem</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-surface-400">Language</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-surface-400">Runtime</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-surface-400">Memory</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-surface-400">Date</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-surface-400">GitHub</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-800">
              {submissions.map((s, idx) => (
                <tr key={s.id} className="hover:bg-surface-800/50 transition-colors">
                  <td className="px-3 py-3 text-xs text-surface-500 font-mono">{submissions.length - idx}</td>
                  <td className="px-4 py-3">
                    <a
                      href={s.problemUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-surface-100 hover:text-green-primary"
                    >
                      {cleanTitle(s.problemTitle)}
                    </a>
                    <p className="text-[10px] text-surface-500">
                      {PLATFORM_NAMES[s.platform as keyof typeof PLATFORM_NAMES] || s.platform}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`font-mono text-xs ${s.language === 'unknown' ? 'text-surface-600' : 'text-surface-300'}`}>
                      {displayLanguage(s.language)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-surface-400">{displayRuntime(s.runtime)}</td>
                  <td className="px-4 py-3 text-xs text-surface-400">{s.memory || '—'}</td>
                  <td className="px-4 py-3 text-xs text-surface-400">{timeAgo(s.submittedAt)}</td>
                  <td className="px-4 py-3">
                    {s.githubPushed ? (
                      <a
                        href={s.githubFileUrl ? s.githubFileUrl : s.githubFilePath ? `https://github.com/${s.githubFilePath}` : '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-green-primary hover:underline font-medium"
                      >
                        ✓ Pushed
                      </a>
                    ) : (
                      <span className="text-xs text-amber-400">
                        {s.pendingUpload ? '⏳ Pending' : '—'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

// ── Helpers ─────────────────────────────────────────────────────────────────

const StatCard: React.FC<{
  label: string;
  value: React.ReactNode;
  icon: string;
  color: string;
  sublabel?: string;
}> = ({ label, value, icon, sublabel }) => (
  <Card>
    <div className="flex items-start justify-between">
      <div>
        <p className="text-xs text-surface-400">{label}</p>
        <p className="mt-1 text-2xl font-bold text-surface-100">{value}</p>
        {sublabel && <p className="mt-0.5 text-xs text-surface-500">{sublabel}</p>}
      </div>
      <span className="text-xl">{icon}</span>
    </div>
  </Card>
);

const EmptyChart: React.FC = () => (
  <div className="flex h-[180px] items-center justify-center text-surface-500">
    <p className="text-xs">No data yet</p>
  </div>
);

/** Activity heatmap – GitHub-style contribution grid */
const ActivityHeatmap: React.FC<{ heatmap: Record<string, number> }> = ({ heatmap }) => {
  const today = new Date();

  // Build exactly 52 weeks × 7 days = 364 days back from today
  const cells = useMemo(() => {
    const result: Array<{ date: string; count: number; dayOfWeek: number }> = [];
    for (let i = 363; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().split('T')[0];
      result.push({ date: key, count: heatmap[key] ?? 0, dayOfWeek: d.getDay() });
    }
    return result;
  }, [heatmap]);

  const getColor = (count: number) => {
    if (count === 0) return 'bg-surface-800';
    if (count === 1) return 'bg-green-primary/30';
    if (count === 2) return 'bg-green-primary/55';
    if (count === 3) return 'bg-green-primary/75';
    return 'bg-green-primary';
  };

  // Group into columns of 7 (one column = one week, Sun→Sat)
  const weeks: Array<Array<{ date: string; count: number; dayOfWeek: number }>> = [];
  // Pad the first week so day 0 (Sun) is always row 0
  const firstDayOfWeek = cells[0]?.dayOfWeek ?? 0;
  const paddedCells = [
    ...Array.from({ length: firstDayOfWeek }, (_, i) => ({
      date: '',
      count: -1,
      dayOfWeek: i,
    })),
    ...cells,
  ];

  for (let i = 0; i < paddedCells.length; i += 7) {
    weeks.push(paddedCells.slice(i, i + 7));
  }

  const DAY_LABELS = ['Sun', '', 'Tue', '', 'Thu', '', 'Sat'];

  // Month labels: find where each month starts in the week grid
  const monthLabels: Array<{ label: string; weekIndex: number }> = [];
  let lastMonth = -1;
  weeks.forEach((week, wi) => {
    const first = week.find((c) => c.date);
    if (first) {
      const m = new Date(first.date).getMonth();
      if (m !== lastMonth) {
        lastMonth = m;
        monthLabels.push({
          label: new Date(first.date).toLocaleDateString('en-US', { month: 'short' }),
          weekIndex: wi,
        });
      }
    }
  });

  return (
    <div className="overflow-x-auto">
      {/* Month labels */}
      <div className="mb-1 flex gap-1" style={{ paddingLeft: 28 }}>
        {weeks.map((_, wi) => {
          const ml = monthLabels.find((m) => m.weekIndex === wi);
          return (
            <div key={wi} className="w-3 flex-shrink-0 text-[9px] text-surface-500 leading-none">
              {ml?.label ?? ''}
            </div>
          );
        })}
      </div>

      <div className="flex gap-1">
        {/* Day-of-week labels */}
        <div className="flex flex-col gap-1 mr-1">
          {DAY_LABELS.map((d, i) => (
            <div key={i} className="h-3 text-[9px] text-surface-500 leading-none flex items-center">
              {d}
            </div>
          ))}
        </div>

        {/* Grid */}
        {weeks.map((week, wi) => (
          <div key={wi} className="flex flex-col gap-1">
            {week.map((cell, di) => (
              <div
                key={di}
                title={cell.date ? `${cell.date}: ${cell.count} submission${cell.count !== 1 ? 's' : ''}` : ''}
                className={`h-3 w-3 rounded-sm flex-shrink-0 ${
                  cell.count < 0 ? 'bg-transparent' : getColor(cell.count)
                } transition-colors hover:opacity-80`}
              />
            ))}
          </div>
        ))}
      </div>

      <div className="mt-2 flex items-center justify-end gap-1 text-[10px] text-surface-500">
        <span>Less</span>
        <div className="h-3 w-3 rounded-sm bg-surface-800" />
        <div className="h-3 w-3 rounded-sm bg-green-primary/30" />
        <div className="h-3 w-3 rounded-sm bg-green-primary/55" />
        <div className="h-3 w-3 rounded-sm bg-green-primary/75" />
        <div className="h-3 w-3 rounded-sm bg-green-primary" />
        <span>More</span>
      </div>
    </div>
  );
};
