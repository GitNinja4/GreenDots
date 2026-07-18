/**
 * GreenDots – Popup Application Root
 * The main popup displayed when clicking the extension icon.
 * Shows today's progress, streak, recent solves, and quick actions.
 */

import React, { useState } from 'react';
import { useAnalytics } from '../hooks/useAnalytics';
import { useAuth } from '../hooks/useAuth';
import { sendMessage } from '../hooks/useMessage';
import { ProgressBar } from '../components/ui/ProgressBar';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Spinner } from '../components/ui/Spinner';
import { timeAgo, capitalize } from '../utils/format';
import { PLATFORM_NAMES } from '../types/platform';
import type { Difficulty } from '../types/platform';

export const PopupApp: React.FC = () => {
  const { analytics, goalProgress, loading: analyticsLoading } = useAnalytics();
  const { auth, isAuthenticated, loading: authLoading } = useAuth();
  const [syncState, setSyncState] = useState<'idle' | 'checking' | 'syncing' | 'done' | 'all-synced'>('idle');
  const [pendingCount, setPendingCount] = useState<number | null>(null);

  const isLoading = analyticsLoading || authLoading;

  // On mount, check how many items are pending
  React.useEffect(() => {
    if (!isAuthenticated) return;
    sendMessage<Array<unknown>>({ type: 'GET_UPLOAD_QUEUE' })
      .then((q) => setPendingCount(q?.length ?? 0))
      .catch(() => setPendingCount(0));
  }, [isAuthenticated]);

  const handleSync = async () => {
    // 1. Check pending count
    setSyncState('checking');
    let pending: unknown[] = [];
    try {
      pending = await sendMessage<unknown[]>({ type: 'GET_UPLOAD_QUEUE' });
    } catch {
      pending = [];
    }

    if (!pending || pending.length === 0) {
      setSyncState('all-synced');
      setTimeout(() => setSyncState('idle'), 3000);
      return;
    }

    // 2. Trigger sync
    setSyncState('syncing');
    try {
      await sendMessage({ type: 'TRIGGER_SYNC' });
      // Wait a moment for the background to process then check again
      await new Promise((r) => setTimeout(r, 4000));
      const remaining = await sendMessage<unknown[]>({ type: 'GET_UPLOAD_QUEUE' }).catch(() => []);
      setPendingCount(remaining?.length ?? 0);
      setSyncState('done');
    } catch {
      setSyncState('idle');
    }
    setTimeout(() => setSyncState('idle'), 3000);
  };

  const syncLabel = () => {
    switch (syncState) {
      case 'checking':   return 'Checking…';
      case 'syncing':    return `Syncing ${pendingCount ?? ''}…`.trim();
      case 'done':       return '✓ Synced!';
      case 'all-synced': return '✓ All synced';
      default:
        return pendingCount != null && pendingCount > 0
          ? `Sync (${pendingCount})`
          : 'Sync GitHub';
    }
  };

  const syncIcon = () => {
    if (syncState === 'done' || syncState === 'all-synced') return null;
    if (syncState === 'checking' || syncState === 'syncing') return null;
    return (
      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M1 4v6h6M23 20v-6h-6" />
        <path d="M20.49 9A9 9 0 005.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 013.51 15" />
      </svg>
    );
  };

  const isSyncBusy = syncState === 'checking' || syncState === 'syncing';

  const openDashboard = () => {
    sendMessage({ type: 'OPEN_DASHBOARD' });
    window.close();
  };

  const openSettings = () => {
    chrome.runtime.openOptionsPage();
    window.close();
  };

  if (isLoading) {
    return (
      <div style={{ width: 380, height: 560 }} className="flex items-center justify-center bg-surface-950">
        <div className="flex flex-col items-center gap-3">
          <Spinner size="md" />
          <p className="text-xs text-slate-500">Loading…</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <SetupScreen onOpenSettings={openSettings} />;
  }

  const streak = analytics?.streak.current ?? 0;
  const totalSolved = analytics?.totalSolved ?? 0;
  const dailyProgress = goalProgress?.dailyPercent ?? 0;
  const weeklyProgress = goalProgress?.weeklyPercent ?? 0;
  const todayCount = goalProgress?.todayCount ?? 0;
  const dailyGoal = goalProgress?.goals.daily ?? 2;

  return (
    <div style={{ width: 380, height: 560 }} className="flex flex-col bg-surface-950 text-surface-100 overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-surface-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-lg">🟢</span>
          <span className="text-sm font-semibold text-surface-100">GreenDots</span>
        </div>
        <div className="flex items-center gap-2">
          {auth && (
            <div className="flex items-center gap-1.5">
              {auth.avatarUrl && (
                <img
                  src={auth.avatarUrl}
                  alt={auth.username}
                  className="h-6 w-6 rounded-full"
                />
              )}
              <span className="text-xs text-surface-400">{auth.username}</span>
            </div>
          )}
          <button
            onClick={openSettings}
            className="rounded-lg p-1.5 text-surface-400 hover:bg-surface-800 hover:text-surface-100"
            aria-label="Settings"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 15a3 3 0 100-6 3 3 0 000 6z" />
              <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
            </svg>
          </button>
        </div>
      </header>

      {/* Stats Row */}
      <div className="grid grid-cols-3 divide-x divide-surface-800 border-b border-surface-800">
        <StatCell label="Total Solved" value={totalSolved} />
        <StatCell
          label="Streak"
          value={
            <span className="flex items-center gap-1">
              <span className="text-sm">🔥</span>
              <span>{streak}d</span>
            </span>
          }
        />
        <StatCell label="Today" value={`${todayCount}/${dailyGoal}`} />
      </div>

      {/* Today's Goal */}
      <div className="border-b border-surface-800 px-4 py-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-medium text-surface-300">Daily Goal</span>
          <span className="text-xs text-surface-500">{todayCount}/{dailyGoal} solved</span>
        </div>
        <ProgressBar
          value={dailyProgress}
          color={dailyProgress >= 100 ? 'green' : dailyProgress >= 50 ? 'yellow' : 'red'}
          size="sm"
        />
        <div className="mt-1.5 flex items-center justify-between">
          <span className="text-xs text-surface-500">Weekly: {goalProgress?.weekCount ?? 0}/{goalProgress?.goals.weekly ?? 10}</span>
          <span className="text-xs text-surface-500">{weeklyProgress}%</span>
        </div>
      </div>

      {/* Recent Submissions */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        <RecentSubmissions />
      </div>

      {/* Footer Actions */}
      <footer className="border-t border-surface-800 p-3">
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="primary"
            size="sm"
            onClick={openDashboard}
            icon={
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <rect x="14" y="14" width="7" height="7" rx="1" />
              </svg>
            }
          >
            Dashboard
          </Button>
          <Button
            variant={syncState === 'done' || syncState === 'all-synced' ? 'primary' : 'secondary'}
            size="sm"
            onClick={handleSync}
            loading={isSyncBusy}
            icon={syncIcon() ?? undefined}
          >
            {syncLabel()}
          </Button>
        </div>
      </footer>
    </div>
  );
};

// ── Sub-components ─────────────────────────────────────────────────────────

const StatCell: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="flex flex-col items-center py-3 px-2">
    <span className="text-base font-bold text-surface-100">{value}</span>
    <span className="text-[10px] text-surface-500">{label}</span>
  </div>
);

const RecentSubmissions: React.FC = () => {
  const [submissions, setSubmissions] = useState<Array<{
    id: string;
    problemTitle: string;
    platform: string;
    difficulty: Difficulty;
    submittedAt: number;
    status: string;
  }>>([]);
  const [loading, setLoading] = useState(true);

  React.useEffect(() => {
    sendMessage<typeof submissions>({ type: 'GET_SUBMISSIONS', payload: { limit: 20 } })
      .then((data) => {
        // Deduplicate: keep only the most recent submission per problem title
        const seen = new Set<string>();
        const deduped = data.filter((s) => {
          const key = `${s.platform}:${s.problemTitle}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        setSubmissions(deduped.slice(0, 5));
      })
      .catch(() => setSubmissions([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-6">
        <Spinner size="sm" />
      </div>
    );
  }

  if (submissions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <span className="text-2xl">🎯</span>
        <p className="mt-2 text-xs text-surface-400">
          No solutions yet. Solve a problem on LeetCode, GFG, or HackerRank to get started!
        </p>
      </div>
    );
  }

  return (
    <div>
      <h4 className="mb-2 text-xs font-medium text-surface-400">Recent Submissions</h4>
      <ul className="space-y-1.5">
        {submissions.map((sub) => (
          <li
            key={sub.id}
            className="flex items-center justify-between rounded-lg bg-surface-900 px-3 py-2"
          >
            <div className="flex-1 min-w-0">
              <p className="truncate text-xs font-medium text-surface-100">{sub.problemTitle}</p>
              <p className="text-[10px] text-surface-500">
                {PLATFORM_NAMES[sub.platform as keyof typeof PLATFORM_NAMES] || sub.platform} · {timeAgo(sub.submittedAt)}
              </p>
            </div>
            <Badge variant={sub.difficulty === 'unknown' ? 'default' : sub.difficulty as 'easy' | 'medium' | 'hard'}>
              {capitalize(sub.difficulty)}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  );
};

const SetupScreen: React.FC<{ onOpenSettings: () => void }> = ({ onOpenSettings }) => (
  <div
    style={{ width: 380, height: 560 }}
    className="flex flex-col items-center justify-center bg-surface-950 px-8 text-center"
  >
    {/* Logo */}
    <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-green-primary/10 ring-2 ring-green-primary/30">
      <span className="text-4xl">🟢</span>
    </div>

    {/* Text */}
    <h1 className="mb-2 text-xl font-bold text-white">Welcome to GreenDots</h1>
    <p className="mb-8 text-sm leading-relaxed text-slate-400">
      Connect your GitHub account to automatically track and upload your coding solutions.
    </p>

    {/* Button — explicit styles so it's always visible */}
    <button
      onClick={onOpenSettings}
      style={{
        background: '#22c55e',
        color: '#000000',
        fontWeight: 600,
        fontSize: 14,
        padding: '10px 32px',
        borderRadius: 10,
        border: 'none',
        cursor: 'pointer',
        width: '100%',
        maxWidth: 240,
      }}
    >
      Get Started →
    </button>

    <p className="mt-4 text-xs text-slate-600">
      LeetCode · GeeksforGeeks · HackerRank
    </p>
  </div>
);
