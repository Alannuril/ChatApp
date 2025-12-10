import { getItem, removeItem, setItem } from "./mmkv";

const MESSAGES_KEY = "messages_cache_v1";
const OUTBOX_KEY = "outbox_v1";
const AUTH_KEY = "auth_user_v1";

// ██████ MESSAGE CACHE ██████

export const saveMessages = (messages: unknown[]): void => {
  setItem(MESSAGES_KEY, messages);
};

export const getMessages = (): unknown[] => {
  return (getItem(MESSAGES_KEY) as unknown[]) || [];
};

// ██████ OUTBOX OFFLINE QUEUE ██████

export const pushOutbox = (item: unknown): void => {
  const existing = (getItem(OUTBOX_KEY) as unknown[]) || [];
  existing.push(item);
  setItem(OUTBOX_KEY, existing);
};

export const getOutbox = (): unknown[] => (getItem(OUTBOX_KEY) as unknown[]) || [];

export const clearOutbox = (): void => removeItem(OUTBOX_KEY);

// ██████ AUTO-LOGIN ██████

export const saveAuth = (data: unknown): void => {
  setItem(AUTH_KEY, data);
};

export const getAuth = (): unknown => getItem(AUTH_KEY);

export const clearAuth = (): void => removeItem(AUTH_KEY);
