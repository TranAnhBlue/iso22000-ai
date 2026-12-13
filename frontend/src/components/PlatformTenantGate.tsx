import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, Building2, ArrowRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { clearApiCache } from "@/lib/apiCache";
import { getSession, setSession } from "@/lib/auth";
import { useModuleAccess } from "@/lib/rbac";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { tenantService, type TenantModuleStat } from "@/services/tenantService";
import { Button } from "@/components/ui/button";
import { AutoText } from "@/lib/autoTranslate";

export type { TenantModuleStat };

type ModuleStatKey =
  | "dashboard"
  | "documents"
  | "forms"
  | "prp"
  | "haccp"
  | "capa"
  | "audits";

const MODULE_METRIC_STRATEGIES: Record<
  ModuleStatKey,
  (row: TenantModuleStat, t: TFunction) => string
> = {
  dashboard: (row, t) =>
    t("shell_ext.metric_dashboard", {
      objectives: row.objectives_count,
      haccp: row.haccp_plans_count,
      ncs: row.ncs_count,
    }),
  documents: (row, t) => t("shell_ext.metric_documents", { count: row.documents_count }),
  forms: (row, t) => t("shell_ext.metric_forms", { count: row.forms_count ?? 0 }),
  prp: (row, t) => t("shell_ext.metric_prp", { count: row.prp_count }),
  haccp: (row, t) => t("shell_ext.metric_haccp", { count: row.haccp_plans_count }),
  capa: (row, t) => t("shell_ext.metric_capa", { ncs: row.ncs_count, capas: row.capas_count }),
  audits: (row, t) => t("shell_ext.metric_audits", { count: row.audits_count }),
};

function getUrlTenantId(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("tenant");
}

export function PlatformTenantGate({
  moduleKey,
  children,
}: {
  moduleKey: ModuleStatKey;
  children: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith("en");
  const { isPlatformAdmin } = useModuleAccess();
  const [switchNonce, setSwitchNonce] = useState(0);
  const [activeTenant, setActiveTenant] = useState<{
    tenant_id: string;
    tenant_code: string;
    tenant_name: string;
  } | null>(() => {
    const s = getSession();
    if (!s?.isPlatformAdmin) return null;
    const urlTenant = getUrlTenantId();
    if (urlTenant) {
      if (s.activeTenantId !== urlTenant) {
        clearApiCache();
        setSession({ ...s, activeTenantId: urlTenant });
      }
      return { tenant_id: urlTenant, tenant_code: "", tenant_name: "" };
    }
    if (s.activeTenantId) {
      clearApiCache();
      setSession({ ...s, activeTenantId: null });
    }
    return null;
  });

  const { data: stats, loading, reload: reloadStats } = useAsyncResource<TenantModuleStat[]>(
    () => tenantService.getModuleStats(),
    [isPlatformAdmin],
    [],
    isPlatformAdmin,
  );

  useEffect(() => {
    const urlTenant = getUrlTenantId();
    if (!urlTenant || stats.length === 0) return;
    const matched = stats.find((r) => r.tenant_id === urlTenant);
    if (matched) {
      setActiveTenant({
        tenant_id: matched.tenant_id,
        tenant_code: matched.tenant_code,
        tenant_name: matched.tenant_name,
      });
    }
  }, [stats]);

  useEffect(() => {
    const s = getSession();
    if (s?.isPlatformAdmin) {
      const urlTenant = getUrlTenantId();
      if (urlTenant) {
        if (s.activeTenantId !== urlTenant) {
          clearApiCache();
          setSession({ ...s, activeTenantId: urlTenant });
        }
        setActiveTenant((prev) =>
          prev?.tenant_id === urlTenant
            ? prev
            : { tenant_id: urlTenant, tenant_code: "", tenant_name: "" },
        );
      } else {
        if (s.activeTenantId) {
          clearApiCache();
          setSession({ ...s, activeTenantId: null });
        }
        setActiveTenant(null);
      }
    }
  }, [isPlatformAdmin, moduleKey]);

  if (!isPlatformAdmin) {
    return <>{children}</>;
  }

  const handleSelectTenant = (row: TenantModuleStat) => {
    const s = getSession();
    if (!s) return;
    clearApiCache();
    setSession({ ...s, activeTenantId: row.tenant_id });
    if (typeof window !== "undefined") {
      window.history.replaceState({}, "", `${window.location.pathname}?tenant=${row.tenant_id}`);
    }
    setSwitchNonce((n) => n + 1);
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
    if (typeof window !== "undefined") {
      window.history.replaceState({}, "", window.location.pathname);
    }
    setActiveTenant(null);
    void reloadStats();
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
                {activeTenant.tenant_code || activeTenant.tenant_id}
                {activeTenant.tenant_name ? (
                  <>
                    {" — "}
                    <AutoText text={activeTenant.tenant_name} />
                  </>
                ) : null}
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
        <div key={`${activeTenant.tenant_id}-${switchNonce}`}>{children}</div>
      </div>
    );
  }

  const renderMetricCell = (row: TenantModuleStat) =>
    MODULE_METRIC_STRATEGIES[moduleKey](row, t);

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
      </div>

      {moduleKey === "dashboard" && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-[11px] font-semibold uppercase text-slate-500">
              {isEn ? "Total Enterprises" : "Tổng Doanh nghiệp"}
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900">{stats.length}</div>
            <div className="mt-1 text-xs text-emerald-600 font-medium">
              {stats.filter((s) => s.status === "ACTIVE").length}{" "}
              {isEn ? "active" : "đang hoạt động"}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-[11px] font-semibold uppercase text-slate-500">
              {isEn ? "Total Staff" : "Tổng Nhân sự"}
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900">
              {stats.reduce((sum, s) => sum + (s.users_count || 0), 0)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {isEn ? "Accounts across all enterprises" : "Tài khoản thuộc các doanh nghiệp"}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-[11px] font-semibold uppercase text-slate-500">
              {isEn ? "HACCP & PRP Plans" : "Kế hoạch HACCP & PRP"}
            </div>
            <div className="mt-1 text-2xl font-bold text-emerald-700">
              {stats.reduce((sum, s) => sum + (s.haccp_plans_count || 0), 0)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {stats.reduce((sum, s) => sum + (s.prp_count || 0), 0)}{" "}
              {isEn ? "PRP programs" : "chương trình PRP"}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-[11px] font-semibold uppercase text-slate-500">
              {isEn ? "System-wide NC & CAPA" : "NC & CAPA toàn hệ thống"}
            </div>
            <div className="mt-1 text-2xl font-bold text-rose-600">
              {stats.reduce((sum, s) => sum + (s.ncs_count || 0), 0)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {stats.reduce((sum, s) => sum + (s.capas_count || 0), 0)}{" "}
              {isEn ? "CAPA records" : "phiếu CAPA"}
            </div>
          </div>
        </div>
      )}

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
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    <div>
                      <AutoText text={row.tenant_name} />
                    </div>
                    {row.sector_name && (
                      <div className="mt-0.5 text-[11px] font-medium text-emerald-700">
                        <AutoText text={row.sector_name} />
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-700 font-medium">{renderMetricCell(row)}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {t("shell_ext.accounts_count", { count: row.users_count })}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        row.status === "ACTIVE"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {row.status === "ACTIVE"
                        ? t("shell_ext.status_active")
                        : t("shell_ext.status_locked")}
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
