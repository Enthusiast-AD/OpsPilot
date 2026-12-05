'use client';

import { use, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ExternalLinkIcon,
  FileTextIcon,
  RefreshCwIcon,
  SaveIcon,
  Trash2Icon,
} from 'lucide-react';
import { toast } from 'sonner';
import { TaskStatusBadge } from '@/components/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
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
import { Textarea } from '@/components/ui/textarea';
import { webApi, WebApiError } from '@/lib/client-api';
import { formatDateTime, formatFileSize } from '@/lib/format';
import type { AttachmentDto, TaskDto, TaskStatus, WorkerDto } from '@/types/api';

const UNASSIGNED_VALUE = '__unassigned__';

function AttachmentCard({
  attachment,
  onDelete,
}: {
  attachment: AttachmentDto;
  onDelete: (id: string) => Promise<void>;
}) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isImage = attachment.fileType.startsWith('image/');

  useEffect(() => {
    let cancelled = false;
    void webApi
      .getAttachmentDownloadUrl(attachment.id)
      .then((res) => {
        if (!cancelled) setSignedUrl(res.url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [attachment.id]);

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-secondary/40 p-3">
      {isImage ? (
        signedUrl ? (
          <a href={signedUrl} target="_blank" rel="noopener noreferrer" className="block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={signedUrl}
              alt={attachment.fileName}
              className="h-44 w-full rounded-md object-cover"
            />
          </a>
        ) : (
          <Skeleton className="h-44 w-full rounded-md" />
        )
      ) : (
        <div className="flex h-28 items-center justify-center rounded-md border border-border bg-background/60">
          <FileTextIcon className="size-8 text-muted-foreground" />
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium text-foreground">
            {attachment.fileName}
          </span>
          <span className="font-mono text-xs text-muted-foreground">
            {formatFileSize(attachment.fileSize)}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {signedUrl ? (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Open evidence"
              render={<a href={signedUrl} target="_blank" rel="noopener noreferrer" />}
            >
              <ExternalLinkIcon />
            </Button>
          ) : null}

          <AlertDialog>
            <AlertDialogTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Delete attachment"
                  disabled={deleting}
                />
              }
            >
              <Trash2Icon className="text-destructive" />
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete attachment?</AlertDialogTitle>
                <AlertDialogDescription>
                  This permanently removes {attachment.fileName} from Azure Blob Storage and this
                  task.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  onClick={async () => {
                    setDeleting(true);
                    try {
                      await onDelete(attachment.id);
                    } finally {
                      setDeleting(false);
                    }
                  }}
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </div>
  );
}

export default function TaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [task, setTask] = useState<TaskDto | null>(null);
  const [workers, setWorkers] = useState<WorkerDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [conflictBanner, setConflictBanner] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('PENDING');
  const [assignedUserId, setAssignedUserId] = useState<string>(UNASSIGNED_VALUE);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadTask = useCallback(async () => {
    setLoading(true);
    setError(null);
    setConflictBanner(false);
    try {
      const [taskRes, workersRes] = await Promise.all([
        webApi.getTask(id),
        webApi.getWorkers({ limit: 100 }),
      ]);
      setTask(taskRes);
      setTitle(taskRes.title);
      setDescription(taskRes.description);
      setStatus(taskRes.status);
      setAssignedUserId(taskRes.userId ?? UNASSIGNED_VALUE);
      setWorkers(workersRes.workers.filter((w) => w.isActive || w.id === taskRes.userId));
    } catch (err) {
      setError(err instanceof WebApiError ? err.message : 'Unable to load task.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadTask();
  }, [loadTask]);

  const assigneeLabel = useMemo(() => {
    if (assignedUserId === UNASSIGNED_VALUE) return 'Unassigned';
    return (
      workers.find((w) => w.id === assignedUserId)?.name ??
      task?.user?.name ??
      'Assigned worker'
    );
  }, [assignedUserId, workers, task]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!task || saving) return;
    setSaving(true);
    setConflictBanner(false);
    try {
      await webApi.updateTask(task.id, {
        title: title.trim(),
        description: description.trim(),
        status,
        assignedUserId: assignedUserId === UNASSIGNED_VALUE ? null : assignedUserId,
        version: task.version,
      });
      toast.success('Task saved.');
      await loadTask();
    } catch (err) {
      if (err instanceof WebApiError && err.status === 409) {
        setConflictBanner(true);
        toast.error('Task was updated on another device while you were editing.');
      } else {
        toast.error(err instanceof WebApiError ? err.message : 'Failed to save task.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleChecklist(itemId: string, nextChecked: boolean) {
    try {
      await webApi.toggleChecklistItem(itemId, nextChecked);
      await loadTask();
    } catch (err) {
      toast.error(err instanceof WebApiError ? err.message : 'Could not update checklist.');
    }
  }

  async function handleDeleteAttachment(attachmentId: string) {
    try {
      await webApi.deleteAttachment(attachmentId);
      toast.success('Attachment deleted.');
      await loadTask();
    } catch (err) {
      toast.error(err instanceof WebApiError ? err.message : 'Failed to delete attachment.');
    }
  }

  async function handleDeleteTask() {
    if (!task || deleting) return;
    setDeleting(true);
    try {
      await webApi.deleteTask(task.id);
      toast.success('Task deleted.');
      router.push('/tasks');
    } catch (err) {
      toast.error(err instanceof WebApiError ? err.message : 'Failed to delete task.');
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !task) {
    return (
      <div className="flex flex-col gap-4">
        <Button variant="ghost" render={<Link href="/tasks" />} className="w-fit">
          <ArrowLeftIcon data-icon="inline-start" />
          Back to tasks
        </Button>
        <Alert variant="destructive">
          <AlertDescription>{error ?? 'Task not found.'}</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-2">
          <Button variant="ghost" size="sm" render={<Link href="/tasks" />} className="w-fit px-2">
            <ArrowLeftIcon data-icon="inline-start" />
            All tasks
          </Button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
              {task.title}
            </h1>
            <TaskStatusBadge status={task.status} />
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              v{task.version}
            </span>
          </div>
        </div>

        <AlertDialog>
          <AlertDialogTrigger
            render={<Button variant="destructive" size="sm" disabled={deleting} />}
          >
            <Trash2Icon data-icon="inline-start" />
            Delete task
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this task?</AlertDialogTitle>
              <AlertDialogDescription>
                This soft-deletes the task across supervisor and mobile sync queues.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={() => void handleDeleteTask()}>
                Delete task
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      {conflictBanner ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>Version conflict detected</AlertTitle>
          <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>
              A technician updated this task while you were editing. Reload the latest version
              before saving.
            </span>
            <Button size="sm" variant="outline" onClick={() => void loadTask()}>
              <RefreshCwIcon data-icon="inline-start" />
              Reload latest
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Task Details</CardTitle>
            <CardDescription>
              Created {formatDateTime(task.createdAt)} · Updated {formatDateTime(task.updatedAt)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="flex flex-col gap-5">
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="edit-title">Title</FieldLabel>
                  <Input
                    id="edit-title"
                    required
                    minLength={4}
                    maxLength={200}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="edit-desc">Instructions</FieldLabel>
                  <Textarea
                    id="edit-desc"
                    required
                    minLength={10}
                    maxLength={5000}
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel>Status</FieldLabel>
                    <Select
                      value={status}
                      onValueChange={(val) => setStatus((val as TaskStatus) ?? task.status)}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue>{status.replace(/_/g, ' ')}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="PENDING">PENDING</SelectItem>
                          <SelectItem value="IN_PROGRESS">IN PROGRESS</SelectItem>
                          <SelectItem value="COMPLETED">COMPLETED</SelectItem>
                          <SelectItem value="ESCALATED">ESCALATED</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <FieldLabel>Assigned technician</FieldLabel>
                    <Select
                      value={assignedUserId}
                      onValueChange={(val) => setAssignedUserId(val ?? UNASSIGNED_VALUE)}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue>{assigneeLabel}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value={UNASSIGNED_VALUE}>Unassigned</SelectItem>
                          {workers.map((w) => (
                            <SelectItem key={w.id} value={w.id}>
                              {w.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
              </FieldGroup>

              <div className="flex justify-end">
                <Button type="submit" disabled={saving}>
                  {saving ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <SaveIcon data-icon="inline-start" />
                  )}
                  Save changes
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Checklist</CardTitle>
            <CardDescription>
              {task.checkListItems.filter((c) => c.isCompleted).length} of{' '}
              {task.checkListItems.length} completed
            </CardDescription>
          </CardHeader>
          <CardContent>
            {task.checkListItems.length === 0 ? (
              <p className="text-sm text-muted-foreground">No checklist items on this task.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {task.checkListItems.map((item) => (
                  <label
                    key={item.id}
                    className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-secondary/30 p-3"
                  >
                    <Checkbox
                      checked={item.isCompleted}
                      onCheckedChange={(checked) =>
                        void handleToggleChecklist(item.id, Boolean(checked))
                      }
                      className="mt-0.5"
                    />
                    <span
                      className={
                        item.isCompleted
                          ? 'text-sm text-muted-foreground line-through'
                          : 'text-sm text-foreground'
                      }
                    >
                      {item.content}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Field Evidence</CardTitle>
          <CardDescription>
            Photos and PDFs captured by field technicians, served via short-lived Azure read SAS
            signatures.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {task.attachments.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              No evidence uploaded for this task yet.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {task.attachments.map((att) => (
                <AttachmentCard
                  key={att.id}
                  attachment={att}
                  onDelete={handleDeleteAttachment}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
