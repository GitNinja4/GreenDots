/**
 * GreenDots – Logger Utility
 * Structured logging with context tags and log levels.
 * Respects production build to minimize noise.
 */

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const IS_DEV = process.env.NODE_ENV !== 'production';

function log(level: LogLevel, tag: string, message: string, data?: unknown): void {
  const prefix = `[GreenDots:${tag}]`;
  if (data !== undefined) {
    console[level](prefix, message, data);
  } else {
    console[level](prefix, message);
  }
}

export const logger = {
  debug: (tag: string, message: string, data?: unknown) => {
    if (IS_DEV) log('debug', tag, message, data);
  },
  info: (tag: string, message: string, data?: unknown) => {
    log('info', tag, message, data);
  },
  warn: (tag: string, message: string, data?: unknown) => {
    log('warn', tag, message, data);
  },
  error: (tag: string, message: string, data?: unknown) => {
    log('error', tag, message, data);
  },
};
