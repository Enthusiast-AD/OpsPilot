import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { DocumentStatus, EscalationStatus, TaskStatus } from '@/types/api';

const TASK_STYLE: Record<TaskStatus, { label: string; className: string }> = {
  PENDING: {
    label: 'Pending',
    className: 'border-border bg-muted text-muted-foreground',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    className: 'border-status-info/30 bg-status-info/10 text-status-info',
  },
  COMPLETED: {
    label: 'Completed',
    className: 'border-status-success/30 bg-status-success/10 text-status-success',
  },
  ESCALATED: {
    label: 'Escalated',
    className: 'border-status-danger/30 bg-status-danger/10 text-status-danger',
  },
};

const ESCALATION_STYLE: Record<EscalationStatus, { label: string; className: string }> = {
  OPEN: {
    label: 'Open',
    className: 'border-status-danger/30 bg-status-danger/10 text-status-danger',
  },
  IN_REVIEW: {
    label: 'In Review',
    className: 'border-status-warning/30 bg-status-warning/10 text-status-warning',
  },
  RESOLVED: {
    label: 'Resolved',
    className: 'border-status-success/30 bg-status-success/10 text-status-success',
  },
};

const DOCUMENT_STYLE: Record<DocumentStatus, { label: string; className: string }> = {
  PENDING: {
    label: 'Queued',
    className: 'border-border bg-muted text-muted-foreground',
  },
  PROCESSING: {
    label: 'Indexing',
    className: 'border-status-info/30 bg-status-info/10 text-status-info',
  },
  READY: {
    label: 'Ready',
    className: 'border-status-success/30 bg-status-success/10 text-status-success',
  },
  FAILED: {
    label: 'Failed',
    className: 'border-status-danger/30 bg-status-danger/10 text-status-danger',
  },
};

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const cfg = TASK_STYLE[status];
  return (
    <Badge variant="outline" className={cn('font-medium', cfg.className)}>
      {cfg.label}
    </Badge>
  );
}

export function EscalationStatusBadge({ status }: { status: EscalationStatus }) {
  const cfg = ESCALATION_STYLE[status];
  return (
    <Badge variant="outline" className={cn('font-medium', cfg.className)}>
      {cfg.label}
    </Badge>
  );
}

export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  const cfg = DOCUMENT_STYLE[status];
  return (
    <Badge variant="outline" className={cn('font-medium', cfg.className)}>
      {cfg.label}
    </Badge>
  );
}

export function ConfidenceBadge({ confidence }: { confidence: number }) {
  const pct = Math.round(confidence * 100);
  const className =
    confidence >= 0.7
      ? 'border-status-success/30 bg-status-success/10 text-status-success'
      : confidence >= 0.5
        ? 'border-status-warning/30 bg-status-warning/10 text-status-warning'
        : 'border-status-danger/30 bg-status-danger/10 text-status-danger';

  return (
    <Badge variant="outline" className={cn('font-mono tabular-nums', className)}>
      {pct}% confidence
    </Badge>
  );
}
