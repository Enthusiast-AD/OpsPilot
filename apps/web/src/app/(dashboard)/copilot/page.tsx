'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ArrowUpIcon, SparklesIcon } from 'lucide-react';
import { toast } from 'sonner';
import { ConfidenceBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { webApi, WebApiError } from '@/lib/client-api';
import { formatDateTime } from '@/lib/format';
import type { ChatHistoryItemDto } from '@/types/api';

export default function CopilotPage() {
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState<ChatHistoryItemDto[]>([]);

  async function loadHistory() {
    setLoading(true);
    try {
      const logs = await webApi.getChatHistory({ limit: 30 });
      setHistory(logs);
    } catch (err) {
      toast.error(err instanceof WebApiError ? err.message : 'Failed to load chat history.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadHistory();
  }, []);

  async function handleAsk(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || asking) return;
    setAsking(true);
    try {
      const res = await webApi.askCopilot(trimmed);
      setHistory((prev) => [
        {
          id: res.id,
          question: trimmed,
          answer: res.answer,
          confidence: res.confidence,
          createdAt: new Date().toISOString(),
          escalation: null,
        },
        ...prev,
      ]);
      setQuestion('');
    } catch (err) {
      toast.error(err instanceof WebApiError ? err.message : 'Copilot query failed.');
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
          Copilot Sandbox
        </h1>
        <p className="text-sm text-muted-foreground">
          Test grounded answers and retrieval confidence scores against your organization&apos;s
          indexed manuals.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <SparklesIcon className="size-4 text-primary" />
            Query company manuals
          </CardTitle>
          <CardDescription>
            Answers with confidence below 50% trigger human escalation prompts on mobile.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAsk} className="flex flex-col gap-3">
            <Textarea
              rows={3}
              maxLength={2000}
              required
              placeholder="e.g. What is the lockout procedure before inspecting Conveyor Line 3?"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <div className="flex justify-end">
              <Button type="submit" disabled={asking || !question.trim()}>
                {asking ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <ArrowUpIcon data-icon="inline-start" />
                )}
                Ask Copilot
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-4">
        {loading ? (
          <>
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </>
        ) : history.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              No queries run yet. Ask a procedural question above to verify manual indexing.
            </CardContent>
          </Card>
        ) : (
          history.map((item) => (
            <Card key={item.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-4 pb-2">
                <div className="flex flex-col gap-1">
                  <CardTitle className="text-sm font-semibold">{item.question}</CardTitle>
                  <CardDescription>{formatDateTime(item.createdAt)}</CardDescription>
                </div>
                <ConfidenceBadge confidence={item.confidence} />
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                  {item.answer}
                </p>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
