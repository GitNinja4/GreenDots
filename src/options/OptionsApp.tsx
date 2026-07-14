/**
 * GreenDots – Options / Settings Page
 * Full settings management: GitHub, reminders, goals, AI, and more.
 */

import React, { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useSettings } from '../hooks/useSettings';
import { sendMessage } from '../hooks/useMessage';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { Input, Select, Toggle } from '../components/ui/Input';
import { Spinner } from '../components/ui/Spinner';
import type { GitHubRepo } from '../types/github';
import type { AppSettings } from '../types/settings';

type Tab = 'github' | 'reminders' | 'goals' | 'ai' | 'notifications' | 'about';

export const OptionsApp: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('github');
  const { auth, isAuthenticated, loading: authLoading, startAuth, logout } = useAuth();
  const { settings, loading: settingsLoading, updateSettings } = useSettings();
  const [saved, setSaved] = useState(false);

  const isLoading = authLoading || settingsLoading;

  const handleSave = async (partial: Partial<AppSettings>) => {
    await updateSettings(partial);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-950">
        <Spinner size="lg" />
      </div>
    );
  }

  const tabs: { id: Tab; label: string; icon: string }[] = [
    { id: 'github', label: 'GitHub', icon: '🐙' },
    { id: 'reminders', label: 'Reminders', icon: '🔔' },
    { id: 'goals', label: 'Goals', icon: '🎯' },
    { id: 'ai', label: 'AI Features', icon: '🤖' },
    { id: 'notifications', label: 'Notifications', icon: '📢' },
    { id: 'about', label: 'About', icon: 'ℹ️' },
  ];

  return (
    <div className="min-h-screen bg-surface-950 text-surface-100">
      <div className="mx-auto max-w-4xl px-6 py-8">
        {/* Header */}
        <div className="mb-8 flex items-center gap-3">
          <span className="text-3xl">🟢</span>
          <div>
            <h1 className="text-2xl font-bold text-surface-100">GreenDots Settings</h1>
            <p className="text-sm text-surface-400">Manage your coding tracker preferences</p>
          </div>
          {saved && (
            <div className="ml-auto rounded-lg bg-green-primary/10 px-3 py-1.5 text-xs text-green-primary">
              ✓ Saved
            </div>
          )}
        </div>

        <div className="flex gap-6">
          {/* Sidebar tabs */}
          <nav className="w-48 shrink-0">
            <ul className="space-y-1">
              {tabs.map((tab) => (
                <li key={tab.id}>
                  <button
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      activeTab === tab.id
                        ? 'bg-green-primary/10 text-green-primary'
                        : 'text-surface-400 hover:bg-surface-800 hover:text-surface-100'
                    }`}
                  >
                    <span>{tab.icon}</span>
                    <span>{tab.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          {/* Content */}
          <div className="flex-1">
            {activeTab === 'github' && (
              <GitHubTab
                auth={auth}
                isAuthenticated={isAuthenticated}
                settings={settings}
                onStartAuth={startAuth}
                onLogout={logout}
                onSave={handleSave}
              />
            )}
            {activeTab === 'reminders' && settings && (
              <RemindersTab settings={settings} onSave={handleSave} />
            )}
            {activeTab === 'goals' && settings && (
              <GoalsTab settings={settings} onSave={handleSave} />
            )}
            {activeTab === 'ai' && settings && (
              <AITab settings={settings} onSave={handleSave} />
            )}
            {activeTab === 'notifications' && settings && (
              <NotificationsTab settings={settings} onSave={handleSave} />
            )}
            {activeTab === 'about' && <AboutTab />}
          </div>
        </div>
      </div>
    </div>
  );
};

// ── GitHub Tab ──────────────────────────────────────────────────────────────

interface GitHubTabProps {
  auth: ReturnType<typeof useAuth>['auth'];
  isAuthenticated: boolean;
  settings: AppSettings | null;
  onStartAuth: () => Promise<void>;
  onLogout: () => Promise<void>;
  onSave: (p: Partial<AppSettings>) => Promise<void>;
}

const GitHubTab: React.FC<GitHubTabProps> = ({
  auth, isAuthenticated, settings, onLogout, onSave,
}) => {
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [rootFolder, setRootFolder] = useState(settings?.github.rootFolder ?? 'DSA-Solutions');
  const [autoPush, setAutoPush] = useState(settings?.github.autoPush ?? true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  useEffect(() => {
    setRootFolder(settings?.github.rootFolder ?? 'DSA-Solutions');
    setAutoPush(settings?.github.autoPush ?? true);
  }, [settings]);

  const loadRepos = async () => {
    if (!auth) return;
    setLoadingRepos(true);
    try {
      const { fetchUserRepos } = await import('../services/github/auth');
      const data = await fetchUserRepos(auth.accessToken);
      setRepos(data);
    } finally {
      setLoadingRepos(false);
    }
  };

  const handleAuth = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      // Call startGitHubAuth directly — chrome.identity works in extension pages
      const { startGitHubAuth } = await import('../services/github/auth');
      await startGitHubAuth();
      // Reload auth state after success
      window.location.reload();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
      setAuthLoading(false);
    }
  };

  const handleSave = () => {
    const base = settings?.github ?? { rootFolder: 'DSA-Solutions', autoPush: true, syncIntervalMinutes: 0 };
    onSave({ github: { ...base, rootFolder, autoPush } });
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="GitHub Account" icon={<span>🐙</span>} />
        {isAuthenticated && auth ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3 rounded-lg bg-surface-800 px-4 py-3">
              {auth.avatarUrl && (
                <img src={auth.avatarUrl} alt={auth.username} className="h-10 w-10 rounded-full" />
              )}
              <div>
                <p className="text-sm font-medium text-surface-100">{auth.displayName}</p>
                <p className="text-xs text-surface-400">@{auth.username}</p>
              </div>
              <div className="ml-auto">
                <div className="rounded-full bg-green-primary/10 px-2 py-0.5 text-xs text-green-primary">
                  ✓ Connected
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="danger" size="sm" onClick={onLogout}>
                Disconnect GitHub
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  // Disconnect first, then immediately open OAuth with account picker
                  await onLogout();
                  await handleAuth();
                }}
                loading={authLoading}
              >
                Switch Account
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-surface-400">
              Connect your GitHub account to automatically push solutions to your repository.
            </p>

            {authError && (
              <div className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400">
                ❌ {authError}
              </div>
            )}

            <Button variant="primary" onClick={handleAuth} loading={authLoading}>
              {authLoading ? 'Opening GitHub…' : '🐙 Connect GitHub'}
            </Button>
          </div>
        )}
      </Card>

      {isAuthenticated && (
        <Card>
          <CardHeader title="Repository" icon={<span>📁</span>} />
          <div className="space-y-3">
            <Button variant="secondary" size="sm" onClick={loadRepos} loading={loadingRepos}>
              {repos.length > 0 ? 'Refresh Repos' : 'Load Repositories'}
            </Button>
            {repos.length > 0 && (
              <Select
                label="Repository"
                value={settings?.github.repoFullName ?? ''}
                onChange={(e) => {
                  const base = settings?.github ?? { rootFolder: 'DSA-Solutions', autoPush: true, syncIntervalMinutes: 0 };
                  void onSave({ github: { ...base, repoFullName: e.target.value } });
                }}
              >
                <option value="">Select a repository…</option>
                {repos.map((r) => (
                  <option key={r.fullName} value={r.fullName}>
                    {r.fullName} {r.isPrivate ? '🔒' : ''}
                  </option>
                ))}
              </Select>
            )}
            <Input
              label="Root Folder"
              value={rootFolder}
              onChange={(e) => setRootFolder(e.target.value)}
              hint="Solutions will be placed under this folder in your repo"
            />
            <Toggle
              checked={autoPush}
              onChange={setAutoPush}
              label="Auto-push on accepted submission"
            />
            <Button variant="primary" size="sm" onClick={handleSave}>
              Save GitHub Settings
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
};

// ── Reminders Tab ───────────────────────────────────────────────────────────

const RemindersTab: React.FC<{ settings: AppSettings; onSave: (p: Partial<AppSettings>) => Promise<void> }> = ({
  settings, onSave,
}) => {
  const [enabled, setEnabled] = useState(settings.reminders.enabled);
  const [time, setTime] = useState(settings.reminders.time);
  const [weekendEnabled, setWeekendEnabled] = useState(settings.reminders.weekendEnabled);
  const [snooze, setSnooze] = useState(settings.reminders.snoozeDurationMinutes);

  const handleSave = () => {
    onSave({ reminders: { enabled, time, weekendEnabled, snoozeDurationMinutes: snooze } });
  };

  return (
    <Card>
      <CardHeader title="Daily Reminders" subtitle="Get notified if you haven't solved today" icon={<span>🔔</span>} />
      <div className="space-y-4">
        <Toggle checked={enabled} onChange={setEnabled} label="Enable daily reminders" />
        <div className={!enabled ? 'pointer-events-none opacity-50' : ''}>
          <Input
            label="Reminder Time"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
          <div className="mt-3">
            <Toggle
              checked={weekendEnabled}
              onChange={setWeekendEnabled}
              label="Send reminders on weekends"
            />
          </div>
          <div className="mt-3">
            <Select
              label="Snooze Duration"
              value={snooze}
              onChange={(e) => setSnooze(Number(e.target.value))}
            >
              <option value={15}>15 minutes</option>
              <option value={30}>30 minutes</option>
              <option value={60}>1 hour</option>
              <option value={120}>2 hours</option>
            </Select>
          </div>
        </div>
        <Button variant="primary" size="sm" onClick={handleSave}>
          Save Reminder Settings
        </Button>
      </div>
    </Card>
  );
};

// ── Goals Tab ───────────────────────────────────────────────────────────────

const GoalsTab: React.FC<{ settings: AppSettings; onSave: (p: Partial<AppSettings>) => Promise<void> }> = ({
  settings, onSave,
}) => {
  const [daily, setDaily] = useState(settings.goals.daily);
  const [weekly, setWeekly] = useState(settings.goals.weekly);
  const [monthly, setMonthly] = useState(settings.goals.monthly);

  const handleSave = () => {
    onSave({ goals: { daily, weekly, monthly } });
  };

  return (
    <Card>
      <CardHeader title="Coding Goals" subtitle="Set targets to stay consistent" icon={<span>🎯</span>} />
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-surface-300">Daily</label>
            <input
              type="number"
              min={1}
              max={20}
              value={daily}
              onChange={(e) => setDaily(Number(e.target.value))}
              className="w-full rounded-lg border border-surface-700 bg-surface-800 px-3 py-2 text-center text-sm text-surface-100 focus:border-green-primary focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-surface-300">Weekly</label>
            <input
              type="number"
              min={1}
              max={100}
              value={weekly}
              onChange={(e) => setWeekly(Number(e.target.value))}
              className="w-full rounded-lg border border-surface-700 bg-surface-800 px-3 py-2 text-center text-sm text-surface-100 focus:border-green-primary focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-surface-300">Monthly</label>
            <input
              type="number"
              min={1}
              max={365}
              value={monthly}
              onChange={(e) => setMonthly(Number(e.target.value))}
              className="w-full rounded-lg border border-surface-700 bg-surface-800 px-3 py-2 text-center text-sm text-surface-100 focus:border-green-primary focus:outline-none"
            />
          </div>
        </div>
        <Button variant="primary" size="sm" onClick={handleSave}>
          Save Goals
        </Button>
      </div>
    </Card>
  );
};

// ── AI Tab ──────────────────────────────────────────────────────────────────

const AITab: React.FC<{ settings: AppSettings; onSave: (p: Partial<AppSettings>) => Promise<void> }> = ({
  settings, onSave,
}) => {
  const [provider, setProvider] = useState(settings.ai.provider);
  const [apiKey, setApiKey] = useState(settings.ai.apiKey ?? '');
  const [model, setModel] = useState(settings.ai.model ?? '');
  const [endpoint, setEndpoint] = useState(settings.ai.endpoint ?? 'http://localhost:11434');

  const handleSave = () => {
    onSave({ ai: { provider, apiKey: apiKey || undefined, model: model || undefined, endpoint: endpoint || undefined } });
  };

  return (
    <Card>
      <CardHeader title="AI Features" subtitle="Explain code, find mistakes, generate flashcards" icon={<span>🤖</span>} />
      <div className="space-y-4">
        <Select
          label="AI Provider"
          value={provider}
          onChange={(e) => setProvider(e.target.value as typeof provider)}
        >
          <option value="none">None (disable AI)</option>
          <option value="openai">OpenAI (GPT-4o)</option>
          <option value="anthropic">Anthropic (Claude)</option>
          <option value="gemini">Google Gemini</option>
          <option value="ollama">Ollama (local)</option>
        </Select>

        {provider !== 'none' && provider !== 'ollama' && (
          <Input
            label="API Key"
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            hint="Your API key is stored locally and never shared"
            placeholder="sk-..."
          />
        )}

        {provider !== 'none' && (
          <Input
            label="Model (optional)"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            hint={
              provider === 'openai' ? 'Default: gpt-4o-mini' :
              provider === 'anthropic' ? 'Default: claude-3-haiku-20240307' :
              provider === 'gemini' ? 'Default: gemini-1.5-flash' :
              'Default: llama3'
            }
            placeholder="Leave blank for default"
          />
        )}

        {provider === 'ollama' && (
          <Input
            label="Ollama Endpoint"
            value={endpoint}
            onChange={(e) => setEndpoint(e.target.value)}
            hint="Your local Ollama server URL"
          />
        )}

        <Button variant="primary" size="sm" onClick={handleSave}>
          Save AI Settings
        </Button>

        <p className="text-xs text-surface-500">
          ⚠️ API keys are stored in local Chrome storage. Never share your keys.
        </p>
      </div>
    </Card>
  );
};

// ── Notifications Tab ───────────────────────────────────────────────────────

const NotificationsTab: React.FC<{ settings: AppSettings; onSave: (p: Partial<AppSettings>) => Promise<void> }> = ({
  settings, onSave,
}) => {
  const [notifs, setNotifs] = useState({ ...settings.notifications });

  const update = (key: keyof typeof notifs, value: boolean) => {
    const updated = { ...notifs, [key]: value };
    setNotifs(updated);
    onSave({ notifications: updated });
  };

  return (
    <Card>
      <CardHeader title="Notifications" icon={<span>📢</span>} />
      <div className="space-y-3">
        <Toggle checked={notifs.enabled} onChange={(v) => update('enabled', v)} label="Enable all notifications" />
        <div className={!notifs.enabled ? 'pointer-events-none opacity-50' : 'space-y-3'}>
          <Toggle checked={notifs.onAcceptance} onChange={(v) => update('onAcceptance', v)} label="On solution upload" />
          <Toggle checked={notifs.onStreak} onChange={(v) => update('onStreak', v)} label="Streak at risk" />
          <Toggle checked={notifs.onRevisionDue} onChange={(v) => update('onRevisionDue', v)} label="Revision due" />
          <Toggle checked={notifs.onMilestone} onChange={(v) => update('onMilestone', v)} label="Streak milestones" />
        </div>
      </div>
    </Card>
  );
};

// ── About Tab ───────────────────────────────────────────────────────────────

const AboutTab: React.FC = () => {
  const [clearState, setClearState] = useState<'idle' | 'confirm' | 'clearing' | 'done'>('idle');
  const [keepAuth, setKeepAuth] = useState(true);

  const handleClear = async () => {
    if (clearState !== 'confirm') { setClearState('confirm'); return; }
    setClearState('clearing');
    try {
      await sendMessage({ type: 'CLEAR_HISTORY', payload: { keepAuth } });
      setClearState('done');
      // Reload after a moment so all UI state resets
      setTimeout(() => window.location.reload(), 1500);
    } catch {
      setClearState('idle');
    }
  };

  return (
    <div className="space-y-4">
      {/* App info */}
      <Card>
        <div className="flex items-center gap-4">
          <span className="text-4xl">🟢</span>
          <div>
            <h2 className="text-base font-bold text-surface-100">GreenDots</h2>
            <p className="text-xs text-surface-400">Version 1.0.0 · Chrome MV3</p>
          </div>
        </div>
        <p className="mt-3 text-sm text-surface-400">
          Automatically track and upload your competitive programming solutions to GitHub.
        </p>
        <div className="mt-4 flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              const data = await sendMessage<unknown>({ type: 'EXPORT_DATA', payload: { format: 'json' } });
              const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `greendots-backup-${new Date().toISOString().slice(0, 10)}.json`;
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            📥 Export Backup
          </Button>
        </div>
      </Card>

      {/* Danger zone */}
      <Card>
        <div className="flex items-center gap-2 mb-3">
          <span className="text-base">⚠️</span>
          <h3 className="text-sm font-semibold text-red-400">Danger Zone</h3>
        </div>

        <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-4 space-y-4">
          <div>
            <p className="text-sm font-medium text-surface-100">Clear all local history</p>
            <p className="mt-1 text-xs text-surface-400">
              Permanently deletes all problems, submissions, analytics, and streak data stored
              locally in this browser. Your GitHub repo and its commits are not affected.
            </p>
          </div>

          {/* Keep auth toggle */}
          <label className="flex items-center gap-3 cursor-pointer select-none">
            <div
              onClick={() => setKeepAuth(!keepAuth)}
              className={`relative h-5 w-9 rounded-full transition-colors ${
                keepAuth ? 'bg-green-primary' : 'bg-surface-600'
              }`}
            >
              <div className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${
                keepAuth ? 'translate-x-4' : 'translate-x-0.5'
              }`} />
            </div>
            <span className="text-xs text-surface-300">
              Keep GitHub connection (recommended)
            </span>
          </label>

          {clearState === 'confirm' && (
            <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-3 py-2">
              <p className="text-xs text-red-400 font-medium">
                ⚠️ This cannot be undone. Are you sure?
              </p>
              <p className="text-xs text-surface-400 mt-0.5">
                {keepAuth
                  ? 'Your GitHub connection will be preserved.'
                  : 'Your GitHub connection will also be removed.'}
              </p>
            </div>
          )}

          {clearState === 'done' && (
            <div className="rounded-lg bg-green-primary/10 border border-green-primary/30 px-3 py-2">
              <p className="text-xs text-green-primary font-medium">
                ✓ History cleared. Reloading…
              </p>
            </div>
          )}

          <div className="flex gap-2">
            <Button
              variant="danger"
              size="sm"
              loading={clearState === 'clearing'}
              onClick={handleClear}
            >
              {clearState === 'idle' && '🗑 Clear All History'}
              {clearState === 'confirm' && 'Yes, Delete Everything'}
              {clearState === 'clearing' && 'Clearing…'}
              {clearState === 'done' && '✓ Cleared'}
            </Button>
            {clearState === 'confirm' && (
              <Button variant="secondary" size="sm" onClick={() => setClearState('idle')}>
                Cancel
              </Button>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
};
