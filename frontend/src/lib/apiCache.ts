/**
 * Global In-Memory API Cache & Pre-warmer for FSMS (Tenant + User isolated)
 */

import { getScopeKey } from "./auth";

interface CacheItem<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

const memoryCache = new Map<string, CacheItem<any>>();
const inflightRequests = new Map<string, Promise<any>>();

export function getCacheKey(url: string, params?: Record<string, any>): string {
  const scope = getScopeKey();
  const cleanUrl = url.trim();
  if (!params || Object.keys(params).length === 0) {
    return `${scope}::${cleanUrl}`;
  }
  const cleanParams: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      cleanParams[k] = String(v);
    }
  }
  if (Object.keys(cleanParams).length === 0) return `${scope}::${cleanUrl}`;
  const search = new URLSearchParams(cleanParams).toString();
  return `${scope}::${cleanUrl}?${search}`;
}

export function getCachedApi<T>(url: string, params?: Record<string, any>): T | undefined {
  const key = getCacheKey(url, params);
  const item = memoryCache.get(key);
  if (!item) return undefined;
  if (Date.now() - item.timestamp > item.ttl) {
    memoryCache.delete(key);
    return undefined;
  }
  return item.data as T;
}

export function hasCachedApi(url: string, params?: Record<string, any>): boolean {
  return getCachedApi(url, params) !== undefined;
}

/**
 * Deduplicate concurrent identical GET requests (In-Flight Request Coalescing).
 */
export function coalesceRequest<T>(
  key: string,
  factory: () => Promise<T>,
): Promise<T> {
  const existing = inflightRequests.get(key);
  if (existing) return existing as Promise<T>;
  const promise = factory().finally(() => {
    inflightRequests.delete(key);
  });
  inflightRequests.set(key, promise);
  return promise;
}

export function setCachedApi<T>(
  url: string,
  data: T,
  params?: Record<string, any>,
  ttl = 300_000,
): void {
  if (data === undefined || data === null) return;
  const key = getCacheKey(url, params);
  memoryCache.set(key, {
    data,
    timestamp: Date.now(),
    ttl,
  });
}

export function initCached<T>(url: string, defaultValue: T, params?: Record<string, any>): T {
  const cached = getCachedApi<T>(url, params);
  return cached !== undefined ? cached : defaultValue;
}

export function isCached(url: string, params?: Record<string, any>): boolean {
  return hasCachedApi(url, params);
}

export function invalidateApiCache(prefix?: string): void {
  if (!prefix) {
    memoryCache.clear();
    return;
  }
  const scopePrefix = `${getScopeKey()}::${prefix.trim()}`;
  for (const key of memoryCache.keys()) {
    if (key.startsWith(scopePrefix)) {
      memoryCache.delete(key);
    }
  }
}

export function clearApiCache(): void {
  memoryCache.clear();
}

let warmPromise: Promise<void> | null = null;

/**
 * Làm ấm bộ nhớ đệm cho 8 module được giữ lại.
 */
export async function warmFSMSCache(apiInstance: any): Promise<void> {
  if (warmPromise) return warmPromise;

  warmPromise = (async () => {
    try {
      const token =
        typeof window !== "undefined" ? localStorage.getItem("wcert.token") : null;
      if (!token) return;

      const priorityEndpoints = [
        "/dashboard/overview-stats",
        "/dashboard/executive-alerts",
        "/documents",
        "/organization/food-safety-team",
        "/haccp/plans",
        "/haccp/process-steps",
        "/haccp/ccp-definitions",
        "/haccp/ccp-logs",
        "/haccp/prp-programs",
        "/audits/audits",
        "/capa/ncs",
      ];

      const batchSize = 2;
      for (let i = 0; i < priorityEndpoints.length; i += batchSize) {
        const batch = priorityEndpoints.slice(i, i + batchSize);
        await Promise.allSettled(
          batch.map(async (url) => {
            if (!hasCachedApi(url)) {
              try {
                const res = await apiInstance.get(url);
                if (res && res.data) {
                  setCachedApi(url, res.data);
                }
              } catch {
                // Ignore endpoints requiring specific permissions
              }
            }
          }),
        );
      }
    } catch {
      // Non-blocking
    } finally {
      warmPromise = null;
    }
  })();

  return warmPromise;
}
