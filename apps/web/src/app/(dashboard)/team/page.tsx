'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckIcon,
  CopyIcon,
  MailPlusIcon,
  ShieldBanIcon,
  Trash2Icon,
} from 'lucide-react';
import { toast } from 'sonner';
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
import { Badge } from '@/components/ui/badge';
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
  DialogTrigger,
} from '@/components/ui/dialog';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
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
import { webApi, WebApiError } from '@/lib/client-api';
import { formatDateTime } from '@/lib/format';
import type { InviteWorkerResultDto, PendingInviteDto, WorkerDto } from '@/types/api';

export default function TeamPage() {
  const [workers, setWorkers] = useState<WorkerDto[]>([]);
  const [invites, setInvites] = useState<PendingInviteDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const [latestInvite, setLatestInvite] = useState<InviteWorkerResultDto | null>(null);
  const [copied, setCopied] = useState(false);

  const loadTeam = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [workersRes, invitesRes] = await Promise.all([
        webApi.getWorkers({ limit: 100 }),
        webApi.getInvites({ limit: 100 }),
      ]);
      setWorkers(workersRes.workers);
      setInvites(invitesRes.invites);
    } catch (err) {
      setError(err instanceof WebApiError ? err.message : 'Failed to load team directory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTeam();
  }, [loadTeam]);

  async function handleInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inviting) return;
    setInviting(true);
    try {
      const result = await webApi.inviteWorker({
        name: name.trim(),
        email: email.trim(),
      });
      setLatestInvite(result);
      setCopied(false);
      setInviteOpen(false);
      setName('');
      setEmail('');
      toast.success(`Invitation generated for ${result.invite.email}`);
      await loadTeam();
    } catch (err) {
      toast.error(err instanceof WebApiError ? err.message : 'Could not send worker invite.');
    } finally {
      setInviting(false);
    }
  }

  async function handleCopyInviteLink() {
    if (!latestInvite) return;
    await navigator.clipboard.writeText(latestInvite.inviteUrl);
    setCopied(true);
    toast.success('Invite link copied to clipboard.');
  }

  async function handleDeactivateWorker(workerId: string) {
    try {
      await webApi.deactivateWorker(workerId);
      toast.success('Worker deactivated and all active sessions revoked.');
      await loadTeam();
    } catch (err) {
      toast.error(err instanceof WebApiError ? err.message : 'Failed to deactivate worker.');
    }
  }

  async function handleRevokeInvite(inviteId: string) {
    try {
      await webApi.revokeInvite(inviteId);
      toast.success('Pending invite revoked.');
      await loadTeam();
    } catch (err) {
      toast.error(err instanceof WebApiError ? err.message : 'Failed to revoke invite.');
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
            Field Team
          </h1>
          <p className="text-sm text-muted-foreground">
            Invite technicians with one-time onboarding links and revoke access instantly when
            needed.
          </p>
        </div>

        <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
          <DialogTrigger render={<Button />}>
            <MailPlusIcon data-icon="inline-start" />
            Invite worker
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Invite field worker</DialogTitle>
              <DialogDescription>
                Generates a single-use 48-hour onboarding link for the technician to set their own
                password.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleInvite} className="flex flex-col gap-4">
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="worker-name">Full name</FieldLabel>
                  <Input
                    id="worker-name"
                    required
                    minLength={2}
                    maxLength={100}
                    placeholder="Maya Patel"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="worker-email">Work email</FieldLabel>
                  <Input
                    id="worker-email"
                    type="email"
                    required
                    placeholder="maya@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </Field>
              </FieldGroup>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={inviting}>
                  {inviting ? <Spinner data-icon="inline-start" /> : null}
                  Create invite link
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {latestInvite ? (
        <Alert>
          <CheckIcon />
          <AlertTitle>One-time invite link ready for {latestInvite.invite.name}</AlertTitle>
          <AlertDescription className="mt-2 flex flex-col gap-3">
            <span className="text-xs text-muted-foreground">
              Expires {formatDateTime(latestInvite.invite.expiresAt)}. Share this link directly with{' '}
              {latestInvite.invite.email}:
            </span>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input
                readOnly
                value={latestInvite.inviteUrl}
                className="font-mono text-xs"
                onClick={(e) => e.currentTarget.select()}
              />
              <Button size="sm" variant="secondary" onClick={() => void handleCopyInviteLink()}>
                {copied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
                {copied ? 'Copied' : 'Copy link'}
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Workers</CardTitle>
          <CardDescription>Technicians registered in your organization.</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : workers.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">
              No field workers have accepted invitations yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="text-right">Access</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {workers.map((w) => (
                  <TableRow key={w.id}>
                    <TableCell className="font-medium text-foreground">{w.name}</TableCell>
                    <TableCell className="text-muted-foreground">{w.email}</TableCell>
                    <TableCell>
                      {w.isActive ? (
                        <Badge
                          variant="outline"
                          className="border-status-success/30 bg-status-success/10 text-status-success"
                        >
                          Active
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="border-border bg-muted text-muted-foreground"
                        >
                          Deactivated
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(w.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      {w.isActive ? (
                        <AlertDialog>
                          <AlertDialogTrigger
                            render={
                              <Button variant="ghost" size="sm" className="text-destructive" />
                            }
                          >
                            <ShieldBanIcon data-icon="inline-start" />
                            Deactivate
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Deactivate {w.name}?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Immediately invalidates all mobile access and refresh tokens for{' '}
                                {w.email}.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                variant="destructive"
                                onClick={() => void handleDeactivateWorker(w.id)}
                              >
                                Deactivate worker
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      ) : (
                        <span className="text-xs text-muted-foreground">Revoked</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pending Invitations</CardTitle>
          <CardDescription>Unused worker invite links awaiting activation.</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-10 w-full" />
          ) : invites.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">No pending invitations.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Expires</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invites.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell className="font-medium text-foreground">{inv.name}</TableCell>
                    <TableCell className="text-muted-foreground">{inv.email}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(inv.expiresAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <AlertDialog>
                        <AlertDialogTrigger
                          render={
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Revoke invite for ${inv.email}`}
                            />
                          }
                        >
                          <Trash2Icon className="text-destructive" />
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Revoke invitation?</AlertDialogTitle>
                            <AlertDialogDescription>
                              The invite link sent to {inv.email} will stop working immediately.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              variant="destructive"
                              onClick={() => void handleRevokeInvite(inv.id)}
                            >
                              Revoke invite
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
