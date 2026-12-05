import crypto from 'node:crypto';
import { prisma } from '@opspilot/database';
import { PDFParse } from 'pdf-parse';
import { getOpenAI } from './client.js';

interface TextChunk {
  content: string;
}

const EMBEDDING_BATCH_SIZE = 50;

function chunkRawText(
  text: string,
  chunkSize: number = 500,
  overlap: number = 100,
): TextChunk[] {
  const chunks: TextChunk[] = [];
  let startIndex = 0;

  const cleanText = text.replace(/\s+/g, ' ').trim();

  while (startIndex < cleanText.length) {
    const endIndex = startIndex + chunkSize;
    const content = cleanText.substring(startIndex, endIndex);
    chunks.push({ content });
    startIndex += chunkSize - overlap;
  }

  return chunks;
}

export async function processDocumentToVectors(
  documentId: string,
  fileBuffer: Buffer,
  fileType: string,
): Promise<number> {
  let rawText = '';

  if (fileType === 'application/pdf') {
    const parsedPdf = new PDFParse({ data: fileBuffer });
    const parsedResult = await parsedPdf.getText();
    rawText = parsedResult.text;
  } else if (fileType === 'text/plain') {
    rawText = fileBuffer.toString('utf-8');
  } else {
    throw new Error(`Unsupported file type: ${fileType}`);
  }

  if (!rawText.trim()) {
    throw new Error('The document is empty or contains only whitespace.');
  }

  const textChunks = chunkRawText(rawText);
  if (textChunks.length === 0) {
    return 0;
  }

  const recordsToInsert: Array<{ id: string; content: string; vectorString: string }> = [];

  for (let i = 0; i < textChunks.length; i += EMBEDDING_BATCH_SIZE) {
    const batch = textChunks.slice(i, i + EMBEDDING_BATCH_SIZE);
    const embeddingResponse = await getOpenAI().embeddings.create({
      model: 'text-embedding-3-small',
      input: batch.map((c) => c.content),
    });

    const sortedEmbeddings = [...embeddingResponse.data].sort((a, b) => a.index - b.index);

    for (let j = 0; j < batch.length; j++) {
      const chunk = batch[j];
      const embeddingItem = sortedEmbeddings[j];
      if (!chunk || !embeddingItem) {
        throw new Error('Mismatch between chunk batch and returned embedding vectors.');
      }
      recordsToInsert.push({
        id: crypto.randomUUID(),
        content: chunk.content,
        vectorString: `[${embeddingItem.embedding.join(',')}]`,
      });
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.documentChunk.deleteMany({
      where: { documentId },
    });

    for (const record of recordsToInsert) {
      await tx.$executeRaw`
        INSERT INTO "DocumentChunk" (id, "documentId", content, embedding)
        VALUES (${record.id}, ${documentId}, ${record.content}, ${record.vectorString}::vector)
      `;
    }
  });

  return recordsToInsert.length;
}
