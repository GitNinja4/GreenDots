/**
 * Notification type definitions.
 */

/** Notification types */
export type NotificationType =
  | 'daily_reminder'
  | 'streak_at_risk'
  | 'streak_milestone'
  | 'revision_due'
  | 'upload_success'
  | 'upload_failed'
  | 'goal_reached'
  | 'welcome';

/** Notification record stored in DB */
export interface NotificationRecord {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  createdAt: number;
  readAt?: number;
  actionUrl?: string;
}
