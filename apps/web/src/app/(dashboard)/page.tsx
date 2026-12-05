'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BookOpenIcon,
  ClipboardListIcon,
  PlusIcon,
  UsersIcon,
} from 'lucide-react';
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
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { webApi, WebApiError } from '@/lib/client-api';
import { formatRelativeTime } from '@/lib/format';
import type { DocumentDto, EscalationDto, TaskDto, WorkerDto } from '@/types/api';

interface OverviewData {
  tasks: TaskDto[];
  escalations: EscalationDto[];
  documents: DocumentDto[];
  workers: WorkerDto[];
}

export default function OverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [tasks, escalations, documents, workersRes] = await Promise.all([
          webApi.getTasks({ limit: 100 }),
          webApi.getEscalations({ limit: 100 }),
          webApi.getDocuments({ limit: 100 }),
          webApi.getWorkers({ limit: 100 }),
        ]);
        if (!cancelled) {
          setData({
            tasks,
            escalations,
            documents,
            workers: workersRes.workers,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof WebApiError ? err.message : 'Failed to load workspace overview.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeTasks = data?.tasks.filter((t) => t.status !== 'COMPLETED') ?? [];
  const openEscalations =
    data?.escalations.filter((e) => e.status === 'OPEN' || e.status === 'IN_REVIEW') ?? [];
  const activeWorkers = data?.workers.filter((w) => w.isActive) ?? [];
  const readyDocs = data?.documents.filter((d) => d.status === 'READY') ?? [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
            Operations Overview
          </h1>
          <p className="text-sm text-muted-foreground">
            Live status across field tasks, escalated blockers, manuals, and technicians.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" render={<Link href="/documents" />}>
            <BookOpenIcon data-icon="inline-start" />
            Upload manual
          </Button>
          <Button render={<Link href="/tasks?new=1" />}>
            <PlusIcon data-icon="inline-start" />
            New task
          </Button>
        </div>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/tasks" className="block">
          <Card className="transition-colors hover:border-primary/40">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Active Tasks</CardDescription>
              <ClipboardListIcon className="size-4 text-status-info" />
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                <div className="font-heading text-3xl font-bold tabular-nums">
                  {activeTasks.length}
                </div>
              )}
            </CardContent>
          </Card>
        </Link>

        <Link href="/escalations" className="block">
          <Card className="transition-colors hover:border-primary/40">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Active Escalations</CardDescription>
              <AlertTriangleIcon className="size-4 text-status-danger" />
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                <div className="font-heading text-3xl font-bold tabular-nums">
                  {openEscalations.length}
                </div>
              )}
            </CardContent>
          </Card>
        </Link>

        <Link href="/team" className="block">
          <Card className="transition-colors hover:border-primary/40">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Active Workers</CardDescription>
              <UsersIcon className="size-4 text-primary" />
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                <div className="font-heading text-3xl font-bold tabular-nums">
                  {activeWorkers.length}
                </div>
              )}
            </CardContent>
          </Card>
        </Link>

        <Link href="/documents" className="block">
          <Card className="transition-colors hover:border-primary/40">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Indexed Manuals</CardDescription>
              <BookOpenIcon className="size-4 text-status-success" />
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                <div className="font-heading text-3xl font-bold tabular-nums">
                  {readyDocs.length}
                </div>
              )}
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Escalation Queue Strip */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Escalation Attention Queue</CardTitle>
            <CardDescription>
              Field blockers and low-confidence Copilot queries awaiting supervisor review.
            </CardDescription>
          </div>
          <Button variant="ghost" size="sm" render={<Link href="/escalations" />}>
            View queue
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : openEscalations.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              No open escalations right now. Field teams are operating within manual coverage.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {openEscalations.slice(0, 4).map((esc) => (
                <div
                  key={esc.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-secondary/40 p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/tasks/${esc.task.id}`}
                        className="truncate font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {esc.task.title}
                      </Link>
                      <EscalationStatusBadge status={esc.status} />
                      {esc.aiChat ? (
                        <ConfidenceBadge confidence={esc.aiChat.confidence} />
                      ) : null}
                    </div>
                    <p className="line-clamp-1 text-xs text-muted-foreground">{esc.reason}</p>
                  </div>
                  <Button size="sm" variant="outline" render={<Link href="/escalations" />}>
                    Review
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Tasks Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent Field Tasks</CardTitle>
            <CardDescription>Most recently updated assignments across your organization.</CardDescription>
          </div>
          <Button variant="ghost" size="sm" render={<Link href="/tasks" />}>
            All tasks
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : !data || data.tasks.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">
              No tasks created yet. Create your first field task to dispatch work to your team.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Task</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Assignee</TableHead>
                  <TableHead>Checklist</TableHead>
                  <TableHead className="text-right">Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.tasks.slice(0, 8).map((task) => {
                  const done = task.checkListItems.filter((c) => c.isCompleted).length;
                  const total = task.checkListItems.length;
                  return (
                    <TableRow key={task.id}>
                      <TableCell className="font-medium">
                        <Link
                          href={`/tasks/${task.id}`}
                          className="text-foreground hover:text-primary hover:underline"
                        >
                          {task.title}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <TaskStatusBadge status={task.status} />
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {task.user?.name ?? 'Unassigned'}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                        {total > 0 ? `${done}/${total}` : '—'}
                      </TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground">
                        {formatRelativeTime(task.updatedAt)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
