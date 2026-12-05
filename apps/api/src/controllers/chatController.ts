import type { Request, Response } from 'express';
import * as ChatService from '../services/chatService.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { askCopilotSchema, paginationQuerySchema } from '@opspilot/validation';

export const handleAskCopilot = asyncHandler(async (req: Request, res: Response) => {
  const { question } = askCopilotSchema.parse(req.body);
  const { id: userId, organizationId } = req.user!;

  const result = await ChatService.answerWorkerQuestion(organizationId, userId, question);

  return res.status(200).json(new ApiResponse(200, 'Copilot response generated', result));
});

export const handleGetMyChatHistory = asyncHandler(async (req: Request, res: Response) => {
  const { id: userId } = req.user!;
  const { limit, offset } = paginationQuerySchema.parse(req.query);

  const historicalLogs = await ChatService.getOperatorChatHistory(userId, limit, offset);

  return res.status(200).json(new ApiResponse(200, 'AI conversation history retrieved', historicalLogs));
});
