/**
 * GreenDots – useAuth hook
 * GitHub authentication state management.
 */

import { useState, useEffect, useCallback } from 'react';
import type { GitHubAuth, GitHubRepo } from '../types/github';
import { sendMessage } from './useMessage';

interface AuthStatus {
  auth: GitHubAuth | null;
  repo: GitHubRepo | null;
  isAuthenticated: boolean;
}

interface UseAuthReturn {
  auth: GitHubAuth | null;
  repo: GitHubRepo | null;
  isAuthenticated: boolean;
  loading: boolean;
  error: string | null;
  startAuth: () => Promise<void>;
  logout: () => Promise<void>;
  reload: () => void;
}

export function useAuth(): UseAuthReturn {
  const [state, setState] = useState<AuthStatus>({ auth: null, repo: null, isAuthenticated: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await sendMessage<AuthStatus>({ type: 'GET_AUTH_STATUS' });
      setState(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to check auth');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const startAuth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const auth = await sendMessage<GitHubAuth>({ type: 'START_GITHUB_AUTH' });
      setState((prev) => ({ ...prev, auth, isAuthenticated: true }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await sendMessage({ type: 'LOGOUT' });
    setState({ auth: null, repo: null, isAuthenticated: false });
  }, []);

  return {
    auth: state.auth,
    repo: state.repo,
    isAuthenticated: state.isAuthenticated,
    loading,
    error,
    startAuth,
    logout,
    reload: load,
  };
}
