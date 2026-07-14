/**
 * GreenDots – Card Component
 * Glassmorphism-style card for UI sections.
 */

import React from 'react';
import { clsx } from 'clsx';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  glass?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export const Card: React.FC<CardProps> = ({
  children,
  className,
  glass = false,
  padding = 'md',
}) => {
  const paddings = {
    none: '',
    sm: 'p-3',
    md: 'p-4',
    lg: 'p-6',
  };

  return (
    <div
      className={clsx(
        'rounded-xl border border-surface-800',
        glass
          ? 'bg-white/5 backdrop-blur-md shadow-glass'
          : 'bg-surface-900',
        paddings[padding],
        className,
      )}
    >
      {children}
    </div>
  );
};

interface CardHeaderProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

export const CardHeader: React.FC<CardHeaderProps> = ({ title, subtitle, icon, action }) => (
  <div className="mb-4 flex items-start justify-between">
    <div className="flex items-center gap-3">
      {icon && (
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-primary/10 text-green-primary">
          {icon}
        </div>
      )}
      <div>
        <h3 className="text-sm font-semibold text-surface-100">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-surface-400">{subtitle}</p>}
      </div>
    </div>
    {action && <div>{action}</div>}
  </div>
);
