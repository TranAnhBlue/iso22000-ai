import { cachedGet } from "@/lib/api";

export interface HaccpDataBundle {
  stats: any;
  plans: any[];
  steps: any[];
  hazards: any[];
  ccps: any[];
  logs: any[];
  reviews: any[];
  metalDetectorLogs: any[];
  inProcessLogs: any[];
}

/**
 * Service Facade for HACCP module endpoints (coalesced & tenant-scoped).
 */
export const haccpService = {
  async fetchAllBundle(forceRefresh = false): Promise<HaccpDataBundle> {
    const opts = { forceRefresh };
    const [
      stats,
      plans,
      steps,
      hazards,
      ccps,
      logs,
      reviews,
      metalDetectorLogs,
      inProcessLogs,
    ] = await Promise.all([
      cachedGet<any>("/haccp/stats", undefined, opts),
      cachedGet<any[]>("/haccp/plans", undefined, opts),
      cachedGet<any[]>("/haccp/process-steps", undefined, opts),
      cachedGet<any[]>("/haccp/hazards", undefined, opts),
      cachedGet<any[]>("/haccp/ccp-definitions", undefined, opts),
      cachedGet<any[]>("/haccp/ccp-logs", undefined, opts),
      cachedGet<any[]>("/haccp/reviews", undefined, opts),
      cachedGet<any[]>("/haccp/metal-detector-logs", undefined, opts),
      cachedGet<any[]>("/haccp/in-process-qc-logs", undefined, opts),
    ]);

    return {
      stats,
      plans,
      steps,
      hazards,
      ccps,
      logs,
      reviews,
      metalDetectorLogs,
      inProcessLogs,
    };
  },
};
