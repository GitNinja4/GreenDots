/**
 * GreenDots – useAnalytics hook
 * Fetches and manages analytics data.
 */

import { useState, useEffect, useCallback } from 'react';
import type { AnalyticsData, GoalProgress } from '../types/analytics';
import { sendMessage } from './useMessage';

interface AnalyticsResult {
  analytics: AnalyticsData;
  goalProgress: GoalProgress;
}

interface UseAnalyticsReturn {
  analytics: AnalyticsData | null;
  goalProgress: GoalProgress | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useAnalytics(): UseAnalyticsReturn {
  const [data, setData] = useState<AnalyticsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      // If force-refreshing, trigger sync first to flush any pending state,
      // then fetch fresh analytics (cache is invalidated on every submission save)
      if (forceRefresh) {
        await sendMessage({ type: 'TRIGGER_SYNC' }).catch(() => {});
      }
      const result = await sendMessage<AnalyticsResult>({ type: 'GET_ANALYTICS' });
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return {
    analytics: data?.analytics ?? null,
    goalProgress: data?.goalProgress ?? null,
    loading,
    error,
    reload: () => load(true),
  };
}
