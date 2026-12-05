'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { SparklesIcon } from 'lucide-react';
import { toast } from 'sonner';
import {
  ConfidenceBadge,
  EscalationStatusBadge,
  TaskStatusBadge,
} from '@/components/status-badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { webApi, WebApiError } from '@/lib/client-api';
import { formatDateTime } from '@/lib/format';
import type { EscalationDto, EscalationStatus } from '@/types/api';

type EscalationFilter = 'ALL' | EscalationStatus;
type NextTaskStatus = '__unchanged__' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';

export default function EscalationsPage() {
  const [filter, setFilter] = useState<EscalationFilter>('ALL');
  const [items, setItems] = useState<EscalationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selected, setSelected] = useState<EscalationDto | null>(null);
  const [nextStatus, setNextStatus] = useState<EscalationStatus>('IN_REVIEW');
  const [notes, setNotes] = useState('');
  const [taskStatus, setTaskStatus] = useState<NextTaskStatus>('__unchanged__');
  const [saving, setSaving] = useState(false);

  const loadEscalations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await webApi.getEscalations({
        ...(filter !== 'ALL' ? { status: filter } : {}),
        limit: 100,
      });
      setItems(list);
    } catch (err) {
      setError(err instanceof WebApiError ? err.message : 'Failed to load escalations.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadEscalations();
  }, [loadEscalations]);

  function openReview(esc: EscalationDto) {
    setSelected(esc);
    setNextStatus(esc.status === 'OPEN' ? 'IN_REVIEW' : 'RESOLVED');
    setNotes(esc.supervisorNotes ?? '');
    setTaskStatus('__unchanged__');
  }

  async function handleSubmitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || saving) return;
    setSaving(true);
    try {
      await webApi.updateEscalation(selected.id, {
        status: nextStatus,
        ...(notes.trim().length > 0 ? { supervisorNotes: notes.trim() } : {}),
        ...(taskStatus !== '__unchanged__' ? { updateTaskStatus: taskStatus } : {}),
      });
      toast.success('Escalation updated.');
      setSelected(null);
      await loadEscalations();
    } catch (err) {
      toast.error(err instanceof WebApiError ? err.message : 'Failed to update escalation.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
          Escalation Queue
        </h1>
        <p className="text-sm text-muted-foreground">
          Review field blockers and low-confidence Copilot answers escalated by technicians.
        </p>
      </div>

      <Tabs
        value={filter}
        onValueChange={(val) => setFilter((val as EscalationFilter) ?? 'ALL')}
      >
        <TabsList>
          <TabsTrigger value="ALL">All</TabsTrigger>
          <TabsTrigger value="OPEN">Open</TabsTrigger>
          <TabsTrigger value="IN_REVIEW">In Review</TabsTrigger>
          <TabsTrigger value="RESOLVED">Resolved</TabsTrigger>
        </TabsList>
      </Tabs>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No escalations match this filter.
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          {items.map((esc) => (
            <Card key={esc.id}>
              <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-base">
                      <Link
                        href={`/tasks/${esc.task.id}`}
                        className="hover:text-primary hover:underline"
                      >
                        {esc.task.title}
                      </Link>
                    </CardTitle>
                    <EscalationStatusBadge status={esc.status} />
                    <TaskStatusBadge status={esc.task.status} />
                  </div>
                  <CardDescription>Reported {formatDateTime(esc.createdAt)}</CardDescription>
                </div>

                {esc.status !== 'RESOLVED' ? (
                  <Button size="sm" onClick={() => openReview(esc)}>
                    Review & resolve
                  </Button>
                ) : null}
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="rounded-lg border border-border bg-secondary/35 p-3.5">
                  <span className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                    Worker blocker reason
                  </span>
                  <p className="mt-1 text-sm text-foreground">{esc.reason}</p>
                </div>

                {esc.aiChat ? (
                  <div className="flex flex-col gap-2 rounded-lg border border-primary/25 bg-primary/5 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
                        <SparklesIcon className="size-3.5" />
                        Attached Copilot transcript
                      </span>
                      <ConfidenceBadge confidence={esc.aiChat.confidence} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">Q:</span>{' '}
                      {esc.aiChat.question}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">AI:</span>{' '}
                      {esc.aiChat.answer}
                    </p>
                  </div>
                ) : null}

                {esc.supervisorNotes ? (
                  <div className="rounded-lg border border-border bg-muted/40 p-3.5">
                    <span className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                      Supervisor notes
                    </span>
                    <p className="mt-1 text-sm text-foreground">{esc.supervisorNotes}</p>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Review escalation</DialogTitle>
            <DialogDescription>
              {selected ? `Task: ${selected.task.title}` : ''}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitReview} className="flex flex-col gap-4">
            <FieldGroup>
              <Field>
                <FieldLabel>Escalation status</FieldLabel>
                <Select
                  value={nextStatus}
                  onValueChange={(val) =>
                    setNextStatus((val as EscalationStatus) ?? 'IN_REVIEW')
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue>{nextStatus.replace(/_/g, ' ')}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="OPEN">OPEN</SelectItem>
                      <SelectItem value="IN_REVIEW">IN REVIEW</SelectItem>
                      <SelectItem value="RESOLVED">RESOLVED</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel>Parent task status override</FieldLabel>
                <Select
                  value={taskStatus}
                  onValueChange={(val) =>
                    setTaskStatus((val as NextTaskStatus) ?? '__unchanged__')
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {taskStatus === '__unchanged__'
                        ? 'Default (IN PROGRESS when resolved)'
                        : taskStatus.replace(/_/g, ' ')}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="__unchanged__">
                        Default (IN PROGRESS when resolved)
                      </SelectItem>
                      <SelectItem value="PENDING">PENDING</SelectItem>
                      <SelectItem value="IN_PROGRESS">IN PROGRESS</SelectItem>
                      <SelectItem value="COMPLETED">COMPLETED</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel htmlFor="supervisor-notes">Resolution notes</FieldLabel>
                <Textarea
                  id="supervisor-notes"
                  rows={4}
                  maxLength={5000}
                  placeholder="Provide instructions or corrective guidance for the technician..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </Field>
            </FieldGroup>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSelected(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner data-icon="inline-start" /> : null}
                Save decision
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
