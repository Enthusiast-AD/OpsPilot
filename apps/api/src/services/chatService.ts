import { prisma } from '@opspilot/database';
import { generateCopilotAnswer } from '@opspilot/ai';

async function archiveChatInteraction(
  userId: string,
  question: string,
  answer: string,
  confidence: number,
) {
  return prisma.aiChat.create({
    data: {
      userId,
      question,
      answer,
      confidence,
    },
  });
}

// Generates a grounded Copilot answer for the worker's question, archives the
// interaction, and returns the answer plus its retrieval confidence.
export async function answerWorkerQuestion(
  organizationId: string,
  userId: string,
  question: string,
) {
  const { answer, confidence } = await generateCopilotAnswer(organizationId, question);
  const saved = await archiveChatInteraction(userId, question, answer, confidence);
  return { id: saved.id, answer, confidence };
}

// Retrieves paginated chat history for a specific operator from the database.
export async function getOperatorChatHistory(
  userId: string,
  limit: number = 50,
  offset: number = 0,
) {
  return prisma.aiChat.findMany({
    where: {
      userId,
    },
    include: {
      escalation: {
        select: {
          id: true,
          status: true,
          createdAt: true,
        },
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
    take: limit,
    skip: offset,
  });
}
