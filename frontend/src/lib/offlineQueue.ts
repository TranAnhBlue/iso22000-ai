/**
 * Offline Draft & Idempotent Sync Queue (scoped by userId + tenantId).
 * Supports PRP checklists, CCP measurements, and field photos when offline.
 */

import api from "./api";
import { getScopeKey } from "./auth";

export type OfflineItemStatus =
  | "saved_local"
  | "syncing"
  | "synced"
  | "conflict"
  | "auth_expired"
  | "error";

export interface OfflineQueueItem {
  idempotencyKey: string;
  scopeKey: string;
  endpoint: string;
  method: "POST" | "PUT";
  payload: Record<string, any>;
  label: string;
  status: OfflineItemStatus;
  errorMessage?: string;
  createdAt: string;
  syncedAt?: string;
  serverResult?: any;
}

const STORAGE_PREFIX = "wcert.offlineQueue.";

function storageKey(scopeKey = getScopeKey()): string {
  return `${STORAGE_PREFIX}${scopeKey}`;
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `offline-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getOfflineQueue(scopeKey = getScopeKey()): OfflineQueueItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(storageKey(scopeKey));
    return raw ? (JSON.parse(raw) as OfflineQueueItem[]) : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(items: OfflineQueueItem[], scopeKey = getScopeKey()): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(storageKey(scopeKey), JSON.stringify(items));
  window.dispatchEvent(new CustomEvent("wcert-offline-queue-changed", { detail: { scopeKey, items } }));
}

export function enqueueOfflineItem(params: {
  endpoint: string;
  method?: "POST" | "PUT";
  payload: Record<string, any>;
  label: string;
  idempotencyKey?: string;
}): OfflineQueueItem {
  const scopeKey = getScopeKey();
  const item: OfflineQueueItem = {
    idempotencyKey: params.idempotencyKey || generateIdempotencyKey(),
    scopeKey,
    endpoint: params.endpoint,
    method: params.method || "POST",
    payload: params.payload,
    label: params.label,
    status: "saved_local",
    createdAt: new Date().toISOString(),
  };
  const current = getOfflineQueue(scopeKey);
  current.unshift(item);
  saveOfflineQueue(current, scopeKey);
  return item;
}

export function removeOfflineItem(idempotencyKey: string, scopeKey = getScopeKey()): void {
  const next = getOfflineQueue(scopeKey).filter((i) => i.idempotencyKey !== idempotencyKey);
  saveOfflineQueue(next, scopeKey);
}

export async function syncOfflineItem(idempotencyKey: string): Promise<OfflineQueueItem | null> {
  const scopeKey = getScopeKey();
  const items = getOfflineQueue(scopeKey);
  const idx = items.findIndex((i) => i.idempotencyKey === idempotencyKey);
  if (idx === -1) return null;

  items[idx] = { ...items[idx], status: "syncing", errorMessage: undefined };
  saveOfflineQueue(items, scopeKey);

  try {
    const target = items[idx];
    const res = await api.request({
      url: target.endpoint,
      method: target.method,
      data: target.payload,
      headers: {
        "Idempotency-Key": target.idempotencyKey,
      },
    });
    items[idx] = {
      ...target,
      status: "synced",
      syncedAt: new Date().toISOString(),
      serverResult: res.data,
    };
    saveOfflineQueue(items, scopeKey);
    return items[idx];
  } catch (err: any) {
    const status = err?.response?.status;
    let nextStatus: OfflineItemStatus = "error";
    let msg = err?.response?.data?.detail || "Không thể đồng bộ, vui lòng thử lại.";
    if (status === 401) {
      nextStatus = "auth_expired";
      msg = "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục đồng bộ.";
    } else if (status === 409) {
      nextStatus = "conflict";
      msg = "Bản ghi cần đối chiếu trước khi gửi lại.";
    } else if (status === 403) {
      nextStatus = "error";
      msg = "Bạn chưa có quyền thực hiện thao tác này.";
    }
    items[idx] = {
      ...items[idx],
      status: nextStatus,
      errorMessage: msg,
    };
    saveOfflineQueue(items, scopeKey);
    return items[idx];
  }
}

export async function flushOfflineQueue(): Promise<OfflineQueueItem[]> {
  const scopeKey = getScopeKey();
  const pending = getOfflineQueue(scopeKey).filter(
    (i) => i.status === "saved_local" || i.status === "error" || i.status === "auth_expired",
  );
  for (const item of pending) {
    await syncOfflineItem(item.idempotencyKey);
  }
  return getOfflineQueue(scopeKey);
}
