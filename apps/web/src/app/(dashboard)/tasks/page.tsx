'use client';

import { Suspense, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  PaperclipIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
} from 'lucide-react';
import { toast } from 'sonner';
import { TaskStatusBadge } from '@/components/status-badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { webApi, WebApiError } from '@/lib/client-api';
import { formatRelativeTime } from '@/lib/format';
import type { TaskDto, TaskStatus, WorkerDto } from '@/types/api';

type StatusFilter = 'ALL' | TaskStatus;

const UNASSIGNED_VALUE = '__unassigned__';
const ALL_WORKERS_VALUE = '__all__';

function TasksContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [tasks, setTasks] = useState<TaskDto[]>([]);
  const [workers, setWorkers] = useState<WorkerDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [workerFilter, setWorkerFilter] = useState<string>(ALL_WORKERS_VALUE);
  const [search, setSearch] = useState('');

  // Create modal state
  const [createOpen, setCreateOpen] = useState(searchParams.get('new') === '1');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignedUserId, setAssignedUserId] = useState<string>(UNASSIGNED_VALUE);
  const [checklistDrafts, setChecklistDrafts] = useState<string[]>(['']);
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tasksRes, workersRes] = await Promise.all([
        webApi.getTasks({ limit: 100 }),
        webApi.getWorkers({ limit: 100 }),
      ]);
      setTasks(tasksRes);
      setWorkers(workersRes.workers.filter((w) => w.isActive));
    } catch (err) {
      setError(err instanceof WebApiError ? err.message : 'Failed to load tasks.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((task) => {
      if (statusFilter !== 'ALL' && task.status !== statusFilter) return false;
      if (workerFilter === UNASSIGNED_VALUE && task.userId !== null) return false;
      if (
        workerFilter !== ALL_WORKERS_VALUE &&
        workerFilter !== UNASSIGNED_VALUE &&
        task.userId !== workerFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${task.title} ${task.description} ${task.user?.name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, statusFilter, workerFilter, search]);

  const workerFilterLabel = useMemo(() => {
    if (workerFilter === ALL_WORKERS_VALUE) return 'All workers';
    if (workerFilter === UNASSIGNED_VALUE) return 'Unassigned';
    return workers.find((w) => w.id === workerFilter)?.name ?? 'Worker';
  }, [workerFilter, workers]);

  const createAssigneeLabel = useMemo(() => {
    if (assignedUserId === UNASSIGNED_VALUE) return 'Unassigned';
    return workers.find((w) => w.id === assignedUserId)?.name ?? 'Select worker';
  }, [assignedUserId, workers]);

  async function handleCreateTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) return;
    setCreating(true);
    try {
      const items = checklistDrafts
        .map((c) => c.trim())
        .filter((c) => c.length > 0)
        .map((content) => ({ content }));

      const created = await webApi.createTask({
        title: title.trim(),
        description: description.trim(),
        assignedUserId: assignedUserId === UNASSIGNED_VALUE ? null : assignedUserId,
        checkListItems: items,
      });

      toast.success('Field task dispatched.');
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      setAssignedUserId(UNASSIGNED_VALUE);
      setChecklistDrafts(['']);
      router.push(`/tasks/${created.id}`);
    } catch (err) {
      toast.error(err instanceof WebApiError ? err.message : 'Failed to create task.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
            Field Tasks
          </h1>
          <p className="text-sm text-muted-foreground">
            Dispatch assignments, track checklist completion, and inspect captured evidence.
          </p>
        </div>

        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger render={<Button />}>
            <PlusIcon data-icon="inline-start" />
            New task
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Create field task</DialogTitle>
              <DialogDescription>
                Assign work and checklist steps to a technician. Tasks sync automatically to mobile.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateTask} className="flex flex-col gap-4">
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="task-title">Title</FieldLabel>
                  <Input
                    id="task-title"
                    required
                    minLength={4}
                    maxLength={200}
                    placeholder="Inspect Conveyor Line 3 Lockout"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="task-desc">Instructions</FieldLabel>
                  <Textarea
                    id="task-desc"
                    required
                    minLength={10}
                    maxLength={5000}
                    rows={3}
                    placeholder="Describe scope, safety notes, and acceptance criteria..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel>Assign technician</FieldLabel>
                  <Select
                    value={assignedUserId}
                    onValueChange={(val) => setAssignedUserId(val ?? UNASSIGNED_VALUE)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue>{createAssigneeLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value={UNASSIGNED_VALUE}>Unassigned</SelectItem>
                        {workers.map((w) => (
                          <SelectItem key={w.id} value={w.id}>
                            {w.name} ({w.email})
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <div className="flex items-center justify-between">
                    <FieldLabel>Checklist steps</FieldLabel>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setChecklistDrafts((prev) => [...prev, ''])}
                    >
                      <PlusIcon data-icon="inline-start" />
                      Add step
                    </Button>
                  </div>
                  <div className="flex max-h-44 flex-col gap-2 overflow-y-auto pr-1">
                    {checklistDrafts.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <Input
                          placeholder={`Step ${idx + 1}`}
                          value={item}
                          onChange={(e) => {
                            const next = [...checklistDrafts];
                            next[idx] = e.target.value;
                            setChecklistDrafts(next);
                          }}
                        />
                        {checklistDrafts.length > 1 ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Remove step"
                            onClick={() =>
                              setChecklistDrafts((prev) => prev.filter((_, i) => i !== idx))
                            }
                          >
                            <Trash2Icon />
                          </Button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                  <FieldDescription>Empty rows are ignored.</FieldDescription>
                </Field>
              </FieldGroup>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? <Spinner data-icon="inline-start" /> : null}
                  Dispatch task
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader className="flex flex-col gap-4 border-b border-border pb-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <Tabs
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as StatusFilter)}
            >
              <TabsList className="flex-wrap">
                <TabsTrigger value="ALL">All</TabsTrigger>
                <TabsTrigger value="PENDING">Pending</TabsTrigger>
                <TabsTrigger value="IN_PROGRESS">In Progress</TabsTrigger>
                <TabsTrigger value="ESCALATED">Escalated</TabsTrigger>
                <TabsTrigger value="COMPLETED">Completed</TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative w-full sm:w-64">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tasks..."
                  className="pl-8"
                />
              </div>

              <Select
                value={workerFilter}
                onValueChange={(val) => setWorkerFilter(val ?? ALL_WORKERS_VALUE)}
              >
                <SelectTrigger className="w-full sm:w-48">
                  <SelectValue>{workerFilterLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value={ALL_WORKERS_VALUE}>All workers</SelectItem>
                    <SelectItem value={UNASSIGNED_VALUE}>Unassigned</SelectItem>
                    {workers.map((w) => (
                      <SelectItem key={w.id} value={w.id}>
                        {w.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-4">
          {loading ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : filteredTasks.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No tasks match the current filters.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Assignee</TableHead>
                  <TableHead>Checklist</TableHead>
                  <TableHead>Evidence</TableHead>
                  <TableHead className="text-right">Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTasks.map((task) => {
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
                      <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                        {task.attachments.length > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            <PaperclipIcon className="size-3.5" />
                            {task.attachments.length}
                          </span>
                        ) : (
                          '—'
                        )}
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

export default function TasksPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <TasksContent />
    </Suspense>
  );
}
