'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertCircleIcon, CheckCircle2Icon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { webApi, WebApiError } from '@/lib/client-api';

function AcceptInviteForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [activatedEmail, setActivatedEmail] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (!token) {
      setError('Invite token is missing from this link.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await webApi.acceptInvite({
        token,
        password,
        ...(name.trim().length >= 2 ? { name: name.trim() } : {}),
      });
      setActivatedEmail(res.user.email);
    } catch (err) {
      setError(err instanceof WebApiError ? err.message : 'Unable to activate invite.');
    } finally {
      setSubmitting(false);
    }
  }

  if (activatedEmail) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Worker account activated</CardTitle>
          <CardDescription>Your field operator credentials are ready.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Alert>
            <CheckCircle2Icon />
            <AlertTitle>Ready for OpsPilot Mobile</AlertTitle>
            <AlertDescription>
              Signed up as <span className="font-medium text-foreground">{activatedEmail}</span>.
              Open the OpsPilot mobile app on your device and sign in with your email and new
              password.
            </AlertDescription>
          </Alert>
          <Button variant="outline" render={<Link href="/login" />} className="w-full">
            Return to sign in
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Accept team invitation</CardTitle>
        <CardDescription>
          Set your password to activate your OpsPilot field worker account.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!token ? (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertTitle>Missing invite token</AlertTitle>
            <AlertDescription>
              Ask your supervisor to generate a fresh invitation link.
            </AlertDescription>
          </Alert>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="invite-name">Display name (optional)</FieldLabel>
                <Input
                  id="invite-name"
                  placeholder="Keep invited name or update"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="invite-password">Password</FieldLabel>
                <Input
                  id="invite-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <FieldDescription>Minimum 8 characters.</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="invite-confirm">Confirm password</FieldLabel>
                <Input
                  id="invite-confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  placeholder="Repeat password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </Field>
            </FieldGroup>

            {error ? (
              <Alert variant="destructive">
                <AlertCircleIcon />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}

            <Button type="submit" disabled={submitting} className="w-full">
              {submitting ? <Spinner data-icon="inline-start" /> : null}
              Activate account
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense
      fallback={
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-64" />
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </CardContent>
        </Card>
      }
    >
      <AcceptInviteForm />
    </Suspense>
  );
}
