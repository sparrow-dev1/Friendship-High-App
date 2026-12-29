import { teacherHodApi } from '../api/endpoints';
import { LogExerciseRequest, SaveRegisterRequest } from '../api/types';
import { getStoredItem, setStoredItem } from './storage';

const QUEUE_STORAGE_KEY = 'fhs_offline_sync_queue_v1';

export type OfflineActionType = 'REGISTER' | 'EXERCISE' | 'BEHAVIOUR' | 'STAFF_CHECKIN';

export interface OfflineQueueItem {
  id: string;
  type: OfflineActionType;
  label: string;
  createdAt: string;
  payload: unknown;
}

async function readQueue(): Promise<OfflineQueueItem[]> {
  try {
    const raw = await getStoredItem(QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueueItem[]) : [];
  } catch {
    return [];
  }
}

async function writeQueue(items: OfflineQueueItem[]): Promise<void> {
  await setStoredItem(QUEUE_STORAGE_KEY, JSON.stringify(items));
}

export async function getOfflineQueueCount(): Promise<number> {
  const items = await readQueue();
  return items.length;
}

export async function enqueueOfflineAction(
  type: OfflineActionType,
  label: string,
  payload: unknown
): Promise<number> {
  const items = await readQueue();
  items.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    label,
    createdAt: new Date().toISOString(),
    payload,
  });
  await writeQueue(items);
  return items.length;
}

/**
 * Attempts to flush all queued offline actions to the backend.
 * Stops early on network failure and keeps unsynced items intact for the next retry.
 */
export async function flushOfflineQueue(): Promise<{ synced: number; remaining: number }> {
  const items = await readQueue();
  if (items.length === 0) {
    return { synced: 0, remaining: 0 };
  }

  const remaining: OfflineQueueItem[] = [];
  let synced = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    try {
      if (item.type === 'REGISTER') {
        await teacherHodApi.saveRegister(item.payload as SaveRegisterRequest);
      } else if (item.type === 'EXERCISE' || item.type === 'BEHAVIOUR') {
        await teacherHodApi.logExercise(item.payload as LogExerciseRequest);
      }
      synced++;
    } catch {
      // Keep this item and any subsequent items in order for the next sync attempt
      remaining.push(...items.slice(i));
      break;
    }
  }

  await writeQueue(remaining);
  return { synced, remaining: remaining.length };
}
