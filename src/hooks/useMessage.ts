/**
 * GreenDots – useMessage hook
 * Typed wrapper for sending messages to the background worker.
 */

import type { ExtensionMessage, MessageResponse } from '../types/messages';

/**
 * Send a message to the background service worker.
 * Returns the typed response or throws on failure.
 */
export async function sendMessage<T = unknown>(
  message: ExtensionMessage,
): Promise<T> {
  const response: MessageResponse<T> = await chrome.runtime.sendMessage(message);
  if (!response?.success) {
    throw new Error(response?.error || 'Background returned an error');
  }
  return response.data as T;
}
