import { useDbQuery } from './useDbQuery';
import { chatRepository } from '@/repositories/chatRepository';
import type { ChatRecord } from '@/types';

export function useChats(): { data: ChatRecord[] | null; refreshing: boolean } {
  return useDbQuery(['chats'], () => chatRepository.getRecent(100), []);
}
