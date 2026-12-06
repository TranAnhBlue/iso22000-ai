import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, Building2, ArrowRight, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import api from "@/lib/api";
import { clearApiCache } from "@/lib/apiCache";
import { getSession, setSession } from "@/lib/auth";
import { useModuleAccess } from "@/lib/rbac";
import { Button } from "@/components/ui/button";

export interface TenantModuleStat {
  tenant_id: string;
  tenant_code: string;
  tenant_name: string;
  status: string;
  users_count: number;
  documents_count: number;
  prp_count: number;
  haccp_plans_count: number;
  ncs_count: number;
  capas_count: number;
  audits_count: number;
  objectives_count: number;
}

type ModuleStatKey =
  | "dashboard"
  | "documents"
  | "prp"
  | "haccp"
  | "capa"
  | "audits";

export function PlatformTenantGate({
  moduleKey,
  children,
}: {
  moduleKey: ModuleStatKey;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { isPlatformAdmin } = useModuleAccess();
  const [stats, setStats] = useState<TenantModuleStat[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTenant, setActiveTenant] = useState<{
    tenant_id: string;
    tenant_code: string;
    tenant_name: string;
  } | null>(() => {
    const s = getSession();
    if (!s?.isPlatformAdmin || !s.activeTenantId) return null;
    return {
      tenant_id: s.activeTenantId,
      tenant_code: s.activeTenantId,
      tenant_name: "",
    };
  });

  const loadStats = async () => {
    if (!isPlatformAdmin) return;
    setLoading(true);
    try {
      const res = await api.get("/organization/tenants/module-stats");
      const rows: TenantModuleStat[] = res.data || [];
      setStats(rows);
      if (activeTenant) {
        const matched = rows.find((r) => r.tenant_id === activeTenant.tenant_id);
        if (matched) {
          setActiveTenant({
            tenant_id: matched.tenant_id,
            tenant_code: matched.tenant_code,
            tenant_name: matched.tenant_name,
          });
        }
      }
    } catch {
      setStats([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, [isPlatformAdmin]);

  // Clear activeTenantId when leaving/switching modules so each module opens at its Enterprise Summary Table
  useEffect(() => {
    return () => {
      const s = getSession();
      if (s?.isPlatformAdmin && s.activeTenantId) {
        clearApiCache();
        setSession({ ...s, activeTenantId: null });
      }
    };
  }, []);

  if (!isPlatformAdmin) {
    return <>{children}</>;
  }

  const handleSelectTenant = (row: TenantModuleStat) => {
    const s = getSession();
    if (!s) return;
    clearApiCache();
    setSession({ ...s, activeTenantId: row.tenant_id });
    setActiveTenant({
      tenant_id: row.tenant_id,
      tenant_code: row.tenant_code,
      tenant_name: row.tenant_name,
    });
  };

  const handleBackToSummary = () => {
    const s = getSession();
    if (s) {
      clearApiCache();
      setSession({ ...s, activeTenantId: null });
    }
    setActiveTenant(null);
    loadStats();
  };

  if (activeTenant) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-purple-200 bg-purple-50/90 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-semibold text-purple-900">
            <Building2 className="h-4 w-4 text-purple-700 shrink-0" />
            <span>
              {t("shell_ext.managing_tenant_data")}{" "}
              <strong className="text-emerald-800">
                {activeTenant.tenant_code}
                {activeTenant.tenant_name ? ` — ${activeTenant.tenant_name}` : ""}
              </strong>
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={handleBackToSummary}
            className="h-7 gap-1.5 border-purple-300 bg-white text-xs font-semibold text-purple-800 hover:bg-purple-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("shell_ext.back_to_tenant_summary")}
          </Button>
        </div>
        <div key={activeTenant.tenant_id}>{children}</div>
      </div>
    );
  }

  const renderMetricCell = (row: TenantModuleStat) => {
    switch (moduleKey) {
      case "dashboard":
        return t("shell_ext.metric_dashboard", {
          objectives: row.objectives_count,
          haccp: row.haccp_plans_count,
          ncs: row.ncs_count,
        });
      case "documents":
        return t("shell_ext.metric_documents", { count: row.documents_count });
      case "prp":
        return t("shell_ext.metric_prp", { count: row.prp_count });
      case "haccp":
        return t("shell_ext.metric_haccp", { count: row.haccp_plans_count });
      case "capa":
        return t("shell_ext.metric_capa", {
          ncs: row.ncs_count,
          capas: row.capas_count,
        });
      case "audits":
        return t("shell_ext.metric_audits", { count: row.audits_count });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="h-5 w-5 text-emerald-600" />
            {t(`nav.${moduleKey}`)} — {t("shell_ext.tenant_stats_suffix")}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {t("shell_ext.tenant_stats_desc")}
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={loadStats} disabled={loading} className="gap-1.5 text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {t("common.refresh")}
        </Button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">{t("shell_ext.col_tenant_code")}</th>
              <th className="px-4 py-3">{t("shell_ext.col_tenant_name")}</th>
              <th className="px-4 py-3">{t("shell_ext.col_module_metrics")}</th>
              <th className="px-4 py-3">{t("shell_ext.col_staff")}</th>
              <th className="px-4 py-3">{t("shell_ext.col_status")}</th>
              <th className="px-4 py-3 text-right">{t("common.actions")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {stats.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-400">
                  {loading ? t("common.loading") : t("common.no_data")}
                </td>
              </tr>
            ) : (
              stats.map((row) => (
                <tr key={row.tenant_id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono font-bold text-emerald-700">{row.tenant_code}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{row.tenant_name}</td>
                  <td className="px-4 py-3 text-slate-700 font-medium">{renderMetricCell(row)}</td>
                  <td className="px-4 py-3 text-slate-600">{t("shell_ext.accounts_count", { count: row.users_count })}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        row.status === "ACTIVE"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {row.status === "ACTIVE" ? t("shell_ext.status_active") : t("shell_ext.status_locked")}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      size="sm"
                      onClick={() => handleSelectTenant(row)}
                      className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      {t("shell_ext.enter_edit")}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
