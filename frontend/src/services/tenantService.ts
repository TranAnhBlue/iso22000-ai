import { cachedGet } from "@/lib/api";

export interface TenantModuleStat {
  tenant_id: string;
  tenant_code: string;
  tenant_name: string;
  sector_id?: string | null;
  sector_name?: string | null;
  status: string;
  users_count: number;
  documents_count: number;
  prp_count: number;
  haccp_plans_count: number;
  ncs_count: number;
  capas_count: number;
  audits_count: number;
  objectives_count: number;
  forms_count?: number;
}

/**
 * Service Facade for platform-wide tenant operations.
 */
export const tenantService = {
  getModuleStats(forceRefresh = false): Promise<TenantModuleStat[]> {
    return cachedGet<TenantModuleStat[]>("/organization/tenants/module-stats", undefined, {
      forceRefresh,
    });
  },
};
