import { prisma } from '@opspilot/database';
import { getOpenAI } from './client.js';

export interface SemanticSearchResult {
  id: string;
  content: string;
  similarity: number;
}

interface RawChunkRow {
  id: string;
  content: string;
  similarity: number;
}

export async function retrieveGroundedContext(
  organizationId: string,
  userQuestion: string,
  limit: number = 4,
  minSimilarity: number = 0.35,
): Promise<SemanticSearchResult[]> {
  const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 20);
  const safeMinSimilarity = Math.min(Math.max(minSimilarity, 0), 1);

  const embeddingResponse = await getOpenAI().embeddings.create({
    model: 'text-embedding-3-small',
    input: userQuestion,
  });

  const firstEmbedding = embeddingResponse.data[0];
  if (!firstEmbedding) {
    return [];
  }

  const queryVector = `[${firstEmbedding.embedding.join(',')}]`;

  const matchedChunks = await prisma.$queryRaw<RawChunkRow[]>`
    SELECT
      dc.id,
      dc.content,
      1 - (dc.embedding <=> ${queryVector}::vector) AS similarity
    FROM
      "DocumentChunk" dc
    JOIN
      "Document" d ON dc."documentId" = d.id
    WHERE
      d."organizationId" = ${organizationId}
      AND 1 - (dc.embedding <=> ${queryVector}::vector) >= ${safeMinSimilarity}
    ORDER BY
      similarity DESC
    LIMIT
      ${safeLimit}
  `;

  return matchedChunks.map((chunk) => ({
    id: chunk.id,
    content: chunk.content,
    similarity: Number(chunk.similarity),
  }));
}
