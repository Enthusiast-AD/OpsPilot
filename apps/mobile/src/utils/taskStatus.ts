import type { ColorRole } from '@/theme';
import type { EscalationStatus, TaskStatus } from '@/types';

export const TASK_STATUS_ROLE: Record<TaskStatus, ColorRole> = {
  PENDING: 'pending',
  IN_PROGRESS: 'info',
  COMPLETED: 'success',
  ESCALATED: 'danger',
};

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  PENDING: 'Pending',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  ESCALATED: 'Escalated',
};

export const ESCALATION_STATUS_ROLE: Record<EscalationStatus, ColorRole> = {
  OPEN: 'danger',
  IN_REVIEW: 'accent',
  RESOLVED: 'success',
};

export const ESCALATION_STATUS_LABEL: Record<EscalationStatus, string> = {
  OPEN: 'Open',
  IN_REVIEW: 'In review',
  RESOLVED: 'Resolved',
};
