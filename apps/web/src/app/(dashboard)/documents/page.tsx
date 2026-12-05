'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircleIcon,
  FileTextIcon,
  PlusIcon,
  RefreshCwIcon,
  Trash2Icon,
  UploadIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { DocumentStatusBadge } from '@/components/status-badge';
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
import { formatDateTime, formatFileSize } from '@/lib/format';
import type { DocumentDto } from '@/types/api';

const MAX_DOC_SIZE = 50 * 1024 * 1024;

function resolveDocumentMimeType(file: File): 'application/pdf' | 'text/plain' | null {
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    return 'application/pdf';
  }
  if (file.type === 'text/plain' || file.name.toLowerCase().endsWith('.txt')) {
    return 'text/plain';
  }
  return null;
}

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<DocumentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadStage, setUploadStage] = useState<string | null>(null);

  const loadDocuments = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const list = await webApi.getDocuments({ limit: 100 });
      setDocuments(list);
    } catch (err) {
      setError(err instanceof WebApiError ? err.message : 'Failed to load knowledge manuals.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDocuments(false);
  }, [loadDocuments]);

  const hasInFlight = documents.some(
    (d) => d.status === 'PENDING' || d.status === 'PROCESSING',
  );

  useEffect(() => {
    if (!hasInFlight) return;
    const timer = setInterval(() => {
      void loadDocuments(true);
    }, 5000);
    return () => clearInterval(timer);
  }, [hasInFlight, loadDocuments]);

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedFile || uploadStage) return;

    const mimeType = resolveDocumentMimeType(selectedFile);
    if (!mimeType) {
      toast.error('Only PDF (.pdf) and plain text (.txt) manuals are supported.');
      return;
    }
    if (selectedFile.size <= 0 || selectedFile.size > MAX_DOC_SIZE) {
      toast.error('Manual must be larger than 0 bytes and under 50 MB.');
      return;
    }

    try {
      setUploadStage('Requesting secure Azure upload lease...');
      const lease = await webApi.presignDocumentUpload({
        fileName: selectedFile.name,
        fileType: mimeType,
        fileSize: selectedFile.size,
      });

      setUploadStage('Uploading binary directly to Azure Blob Storage...');
      await webApi.uploadDocumentBinary(lease.uploadUrl, selectedFile, mimeType);

      setUploadStage('Queueing document for vector indexing...');
      await webApi.confirmDocumentUpload({
        storageKey: lease.storageKey,
        title: title.trim(),
        fileType: mimeType,
        fileSize: selectedFile.size,
      });

      toast.success('Manual uploaded and queued for AI indexing.');
      setUploadOpen(false);
      setTitle('');
      setSelectedFile(null);
      await loadDocuments(false);
    } catch (err) {
      toast.error(err instanceof WebApiError ? err.message : 'Document upload failed.');
    } finally {
      setUploadStage(null);
    }
  }

  async function handleDelete(docId: string) {
    try {
      await webApi.deleteDocument(docId);
      toast.success('Manual removed from knowledge base.');
      await loadDocuments(true);
    } catch (err) {
      toast.error(err instanceof WebApiError ? err.message : 'Failed to delete manual.');
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
            Knowledge Base
          </h1>
          <p className="text-sm text-muted-foreground">
            Upload SOP manuals and schematics indexed into pgvector for the mobile AI Copilot.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadDocuments(false)}>
            <RefreshCwIcon data-icon="inline-start" />
            Refresh
          </Button>

          <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
            <DialogTrigger render={<Button />}>
              <PlusIcon data-icon="inline-start" />
              Upload manual
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Upload SOP manual</DialogTitle>
                <DialogDescription>
                  Uploads directly to Azure Blob Storage and queues background vector embedding.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleUpload} className="flex flex-col gap-4">
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="doc-title">Manual title</FieldLabel>
                    <Input
                      id="doc-title"
                      required
                      minLength={3}
                      maxLength={255}
                      placeholder="Conveyor Lockout & Tagout SOP v4"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="doc-file">File (.pdf or .txt, max 50 MB)</FieldLabel>
                    <Input
                      id="doc-file"
                      type="file"
                      accept=".pdf,.txt,application/pdf,text/plain"
                      required
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        setSelectedFile(file);
                        if (file && !title.trim()) {
                          setTitle(file.name.replace(/\.[^.]+$/, ''));
                        }
                      }}
                    />
                    {selectedFile ? (
                      <FieldDescription>
                        {selectedFile.name} · {formatFileSize(selectedFile.size)}
                      </FieldDescription>
                    ) : null}
                  </Field>
                </FieldGroup>

                {uploadStage ? (
                  <Alert>
                    <Spinner />
                    <AlertTitle>Uploading manual</AlertTitle>
                    <AlertDescription>{uploadStage}</AlertDescription>
                  </Alert>
                ) : null}

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={uploadStage !== null}
                    onClick={() => setUploadOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={!selectedFile || uploadStage !== null}>
                    {uploadStage ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <UploadIcon data-icon="inline-start" />
                    )}
                    Upload & index
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Indexed Manuals</CardTitle>
          <CardDescription>
            {hasInFlight
              ? 'Auto-refreshing every 5 seconds while background indexing finishes.'
              : 'All uploaded documents and their vector indexing status.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : documents.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No manuals uploaded yet. Upload a PDF or text procedure to power OpsPilot Copilot.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Vector Chunks</TableHead>
                  <TableHead>Uploaded</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {documents.map((doc) => (
                  <TableRow key={doc.id}>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <span className="inline-flex items-center gap-2 font-medium text-foreground">
                          <FileTextIcon className="size-4 text-muted-foreground" />
                          {doc.title}
                        </span>
                        {doc.status === 'FAILED' && doc.errorMessage ? (
                          <span className="text-xs text-destructive">{doc.errorMessage}</span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <DocumentStatusBadge status={doc.status} />
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                      {doc.chunkCount > 0 ? doc.chunkCount : '—'}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(doc.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <AlertDialog>
                        <AlertDialogTrigger
                          render={
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Delete ${doc.title}`}
                            />
                          }
                        >
                          <Trash2Icon className="text-destructive" />
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete manual?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Removes {doc.title} from Azure Blob Storage and deletes all associated
                              vector embeddings.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              variant="destructive"
                              onClick={() => void handleDelete(doc.id)}
                            >
                              Delete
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
