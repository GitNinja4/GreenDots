/**
 * GreenDots – ProgressBar Component
 */

import React from 'react';
import { clsx } from 'clsx';

interface ProgressBarProps {
  value: number; // 0-100
  label?: string;
  sublabel?: string;
  color?: 'green' | 'yellow' | 'red' | 'blue';
  size?: 'sm' | 'md';
  showPercent?: boolean;
  className?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  label,
  sublabel,
  color = 'green',
  size = 'md',
  showPercent = false,
  className,
}) => {
  const colors = {
    green: 'bg-green-primary',
    yellow: 'bg-yellow-400',
    red: 'bg-red-400',
    blue: 'bg-blue-400',
  };

  const heights = { sm: 'h-1', md: 'h-2' };

  const clampedValue = Math.min(100, Math.max(0, value));

  return (
    <div className={clsx('w-full', className)}>
      {(label || showPercent) && (
        <div className="mb-1.5 flex items-center justify-between">
          {label && <span className="text-xs text-surface-300">{label}</span>}
          {sublabel && <span className="text-xs text-surface-500">{sublabel}</span>}
          {showPercent && (
            <span className="text-xs font-medium text-surface-200">{clampedValue}%</span>
          )}
        </div>
      )}
      <div className={clsx('w-full overflow-hidden rounded-full bg-surface-800', heights[size])}>
        <div
          className={clsx('h-full rounded-full transition-all duration-500', colors[color])}
          style={{ width: `${clampedValue}%` }}
          role="progressbar"
          aria-valuenow={clampedValue}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
    </div>
  );
};
