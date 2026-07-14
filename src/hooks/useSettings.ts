/**
 * GreenDots – useSettings hook
 * Reactive settings state with update support.
 */

import { useState, useEffect, useCallback } from 'react';
import type { AppSettings } from '../types/settings';
import { sendMessage } from './useMessage';

interface UseSettingsReturn {
  settings: AppSettings | null;
  loading: boolean;
  error: string | null;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  reload: () => void;
}

export function useSettings(): UseSettingsReturn {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await sendMessage<AppSettings>({ type: 'GET_SETTINGS' });
      setSettings(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const updateSettings = useCallback(async (partial: Partial<AppSettings>) => {
    const updated = await sendMessage<AppSettings>({
      type: 'UPDATE_SETTINGS',
      payload: partial,
    });
    setSettings(updated);
  }, []);

  return { settings, loading, error, updateSettings, reload: load };
}
