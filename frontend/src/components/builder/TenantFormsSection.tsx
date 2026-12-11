import React, { useMemo, useState } from "react";
import {
  FileSpreadsheet,
  Plus,
  Edit3,
  Copy,
  Trash2,
  Printer,
  Play,
  History,
  Search,
  Eye,
  FileEdit,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getScopeKey } from "@/lib/auth";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { formService } from "@/services/formService";
import { DynamicFormRenderer } from "@/components/builder/DynamicFormRenderer";
import { FormBuilderEditor } from "@/components/builder/FormBuilderEditor";
import { printDynamicFormPdf } from "@/lib/formPrintHelper";
import { enqueueOfflineItem } from "@/lib/offlineQueue";
import type {
  TenantFormSubmission,
  TenantFormTemplate,
} from "@/components/builder/types";

interface TenantFormsSectionProps {
  moduleKey: "ALL" | "documents" | "prp" | "haccp" | "capa" | "audits" | "dashboard";
  title?: string;
  description?: string;
  canEdit?: boolean;
  onSubmissionSynced?: () => void;
}

const FORM_CATEGORY_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  haccp: { label: "HACCP & CCP", badgeClass: "bg-rose-50 text-rose-700 border-rose-200" },
  prp: { label: "PRP / GMP / SSOP", badgeClass: "bg-sky-50 text-sky-700 border-sky-200" },
  documents: { label: "Tài liệu & Hồ sơ", badgeClass: "bg-amber-50 text-amber-800 border-amber-200" },
  capa: { label: "NC & CAPA", badgeClass: "bg-purple-50 text-purple-700 border-purple-200" },
  audits: { label: "Đánh giá & Đào tạo", badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  dashboard: { label: "Xem xét Lãnh đạo", badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};

export const TenantFormsSection: React.FC<TenantFormsSectionProps> = ({
  moduleKey,
  title = "Thư viện Biểu mẫu Động (Form Builder)",
  description = "Tùy chỉnh, điền phiếu và xuất PDF chuẩn ISO 22000 theo cấu hình riêng của từng doanh nghiệp.",
  canEdit = true,
  onSubmissionSynced,
}) => {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [activeSubView, setActiveSubView] = useState<"TEMPLATES" | "DRAFTS" | "SUBMISSIONS">("TEMPLATES");
  const [draftTick, setDraftTick] = useState(0);
  const [editingTemplate, setEditingTemplate] = useState<Partial<TenantFormTemplate> | null>(null);
  const [fillingTemplate, setFillingTemplate] = useState<TenantFormTemplate | null>(null);
  const [viewingSubmission, setViewingSubmission] = useState<TenantFormSubmission | null>(null);

  const {
    data: templates,
    loading: loadingTpl,
    reload: reloadTemplates,
  } = useAsyncResource<TenantFormTemplate[]>(
    () =>
      formService.listTemplates({
        module_key: moduleKey === "ALL" ? undefined : moduleKey,
        forceRefresh: true,
      }),
    [moduleKey],
    [],
  );

  const {
    data: submissions,
    loading: loadingSub,
    reload: reloadSubmissions,
  } = useAsyncResource<TenantFormSubmission[]>(
    () =>
      formService.listSubmissions({
        module_key: moduleKey === "ALL" ? undefined : moduleKey,
        forceRefresh: true,
      }),
    [moduleKey],
    [],
  );

  const draftEntries = useMemo(() => {
    if (typeof window === "undefined") return [];
    const prefix = `wcert.form_draft.${getScopeKey()}.`;
    const list: Array<{ storageKey: string; template: TenantFormTemplate; values: Record<string, any> }> = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(prefix)) continue;
        const idOrCode = key.slice(prefix.length);
        const tpl = templates.find(
          (t) => t.template_id === idOrCode || t.form_code === idOrCode,
        );
        if (!tpl) continue;
        const raw = localStorage.getItem(key);
        const values = raw ? JSON.parse(raw) : {};
        list.push({ storageKey: key, template: tpl, values });
      }
    } catch {
      // Ignore storage error
    }
    return list;
  }, [templates, draftTick, activeSubView, fillingTemplate]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: templates.length };
    for (const t of templates) {
      const k = (t.module_key || "documents").toLowerCase();
      counts[k] = (counts[k] || 0) + 1;
    }
    return counts;
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((t) => {
      if (moduleKey === "ALL" && selectedCategory !== "ALL" && t.module_key !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        t.form_code.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        (t.process_step_code || "").toLowerCase().includes(q)
      );
    });
  }, [templates, search, moduleKey, selectedCategory]);

  const handleSaveTemplate = async (payload: any) => {
    try {
      if (editingTemplate?.template_id) {
        await formService.updateTemplate(editingTemplate.template_id, payload);
        toast.success(`Đã cập nhật biểu mẫu ${payload.form_code}`);
      } else {
        await formService.createTemplate(payload);
        toast.success(`Đã tạo biểu mẫu mới ${payload.form_code}`);
      }
      setEditingTemplate(null);
      await reloadTemplates();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Không thể lưu biểu mẫu.");
    }
  };

  const handleDuplicate = async (tpl: TenantFormTemplate) => {
    try {
      await formService.duplicateTemplate(tpl.template_id);
      toast.success(`Đã nhân bản ${tpl.form_code}`);
      await reloadTemplates();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Không thể nhân bản biểu mẫu.");
    }
  };

  const handleDeleteTemplate = async (tpl: TenantFormTemplate) => {
    if (!window.confirm(`Xóa biểu mẫu "${tpl.form_code} - ${tpl.title}"?`)) return;
    try {
      await formService.deleteTemplate(tpl.template_id);
      toast.success("Đã xóa biểu mẫu.");
      await reloadTemplates();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Không thể xóa biểu mẫu.");
    }
  };

  const handleSubmitForm = async (values: Record<string, any>) => {
    if (!fillingTemplate) return;
    const payload = {
      template_id: fillingTemplate.template_id,
      values_json: values,
    };
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      enqueueOfflineItem({
        endpoint: "/forms/submissions",
        method: "POST",
        payload,
        label: `Nộp phiếu ${fillingTemplate.form_code}`,
      });
      toast.info(`Đang ngoại tuyến: đã lưu tạm phiếu ${fillingTemplate.form_code} vào hàng đợi đồng bộ.`);
      setFillingTemplate(null);
      return;
    }
    try {
      const sub = await formService.submitRecord(payload);
      toast.success(
        sub.bridged_record_id
          ? `Đã nộp ${fillingTemplate.form_code} (${sub.overall_status}) & đồng bộ vào KPI/Cảnh báo!`
          : `Đã nộp phiếu ${fillingTemplate.form_code} (${sub.overall_status})`,
      );
      setFillingTemplate(null);
      await Promise.all([reloadTemplates(), reloadSubmissions()]);
      onSubmissionSynced?.();
    } catch (err: any) {
      if (!err?.response || err?.code === "ERR_NETWORK") {
        enqueueOfflineItem({
          endpoint: "/forms/submissions",
          method: "POST",
          payload,
          label: `Nộp phiếu ${fillingTemplate.form_code}`,
        });
        toast.info(`Mất kết nối máy chủ: đã lưu tạm ${fillingTemplate.form_code} để tự động đồng bộ sau.`);
        setFillingTemplate(null);
        return;
      }
      toast.error(err?.response?.data?.detail || "Không thể nộp phiếu.");
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
            {title}
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
              {templates.length} mẫu
            </span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">{description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveSubView("TEMPLATES")}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                activeSubView === "TEMPLATES" ? "bg-white text-emerald-700 shadow-2xs" : "text-slate-600"
              }`}
            >
              Mẫu biểu mẫu ({templates.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubView("DRAFTS")}
              className={`px-3 py-1.5 rounded-md font-semibold flex items-center gap-1 transition-colors ${
                activeSubView === "DRAFTS" ? "bg-white text-amber-700 shadow-2xs" : "text-slate-600"
              }`}
            >
              <FileEdit className="w-3.5 h-3.5" />
              Bản nháp ({draftEntries.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubView("SUBMISSIONS")}
              className={`px-3 py-1.5 rounded-md font-semibold flex items-center gap-1 transition-colors ${
                activeSubView === "SUBMISSIONS" ? "bg-white text-emerald-700 shadow-2xs" : "text-slate-600"
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Hồ sơ đã nộp ({submissions.length})
            </button>
          </div>

          {canEdit && (
            <Button
              size="sm"
              onClick={() =>
                setEditingTemplate({
                  module_key: moduleKey === "ALL" ? "haccp" : moduleKey,
                })
              }
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Tạo biểu mẫu mới
            </Button>
          )}
        </div>
      </div>

      {activeSubView === "TEMPLATES" ? (
        <>
          <div className="flex flex-col gap-3">
            {moduleKey === "ALL" && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategory("ALL")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold border transition-colors ${
                    selectedCategory === "ALL"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  Tất cả ({categoryCounts.ALL || 0})
                </button>
                {Object.entries(FORM_CATEGORY_META).map(([key, meta]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedCategory(key)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold border transition-colors ${
                      selectedCategory === key
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {meta.label} ({categoryCounts[key] || 0})
                  </button>
                ))}
              </div>
            )}

            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo mã BM-xx, tên biểu mẫu hoặc công đoạn..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {loadingTpl ? (
            <div className="py-8 text-center text-xs text-slate-400">Đang tải danh sách biểu mẫu...</div>
          ) : filteredTemplates.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 border border-dashed rounded-xl">
              Chưa có biểu mẫu nào trong mục này. Nhấn "Tạo biểu mẫu mới" để thiết kế bằng Form Builder.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredTemplates.map((tpl) => (
                <div
                  key={tpl.template_id}
                  className="rounded-xl border border-slate-200 p-4 hover:border-emerald-300 hover:shadow-xs transition-all flex flex-col justify-between gap-3 bg-white"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                        {tpl.form_code}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {tpl.bridge_target !== "NONE" && (
                          <span className="text-[10px] font-bold bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded">
                            {tpl.bridge_target === "CCP_LOG" ? "Tự động ghi sổ CCP" : "Tự động lập NC"}
                          </span>
                        )}
                        <span className="text-[10px] font-semibold text-slate-500">
                          v{tpl.version}
                        </span>
                      </div>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 whitespace-normal break-words">{tpl.title}</h4>
                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
                          FORM_CATEGORY_META[tpl.module_key]?.badgeClass ||
                          "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        Nhóm: {FORM_CATEGORY_META[tpl.module_key]?.label || tpl.module_key}
                      </span>
                      {tpl.process_step_code && (
                        <span>· Công đoạn: <b>{tpl.process_step_code}</b></span>
                      )}
                      <span>· Hồ sơ đã lưu: <b>{tpl.submission_count || 0}</b></span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                    <Button
                      size="sm"
                      onClick={() => setFillingTemplate(tpl)}
                      className="h-7 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white gap-1 px-2.5"
                    >
                      <Play className="w-3 h-3" /> Điền biểu mẫu
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => printDynamicFormPdf(tpl)}
                      className="h-7 text-[11px] gap-1 px-2"
                      title="In mẫu PDF trắng"
                    >
                      <Printer className="w-3 h-3" /> In mẫu
                    </Button>
                    {canEdit && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditingTemplate(tpl)}
                          className="h-7 text-[11px] gap-1 px-2"
                          title="Sửa cấu trúc bằng Form Builder"
                        >
                          <Edit3 className="w-3 h-3" /> Sửa form
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDuplicate(tpl)}
                          className="h-7 text-[11px] px-2"
                          title="Nhân bản"
                        >
                          <Copy className="w-3 h-3" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDeleteTemplate(tpl)}
                          className="h-7 text-[11px] px-2 text-rose-600 hover:bg-rose-50"
                          title="Xóa"
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : activeSubView === "DRAFTS" ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-amber-50/80 border-b text-slate-700 font-bold">
              <tr>
                <th className="px-3 py-2.5">Mã BM</th>
                <th className="px-3 py-2.5">Tên biểu mẫu</th>
                <th className="px-3 py-2.5">Trạng thái</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {draftEntries.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                    Chưa có bản nháp nào được lưu cục bộ.
                  </td>
                </tr>
              ) : (
                draftEntries.map((d) => (
                  <tr key={d.storageKey} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-mono font-bold text-amber-700">{d.template.form_code}</td>
                    <td className="px-3 py-2 font-semibold text-slate-900">{d.template.title}</td>
                    <td className="px-3 py-2">
                      <span className="inline-flex rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-bold">
                        Bản nháp (Chưa lưu CSDL)
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right space-x-1.5">
                      <Button
                        size="sm"
                        onClick={() => setFillingTemplate(d.template)}
                        className="h-7 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                      >
                        <Play className="w-3 h-3" /> Tiếp tục điền
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          localStorage.removeItem(d.storageKey);
                          setDraftTick((x) => x + 1);
                          toast.info(`Đã xóa bản nháp ${d.template.form_code}`);
                        }}
                        className="h-7 text-[11px] text-rose-600 hover:bg-rose-50 gap-1"
                      >
                        <Trash2 className="w-3 h-3" /> Xóa nháp
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b text-slate-600 font-bold">
              <tr>
                <th className="px-3 py-2.5">Mã BM</th>
                <th className="px-3 py-2.5">Tên biểu mẫu</th>
                <th className="px-3 py-2.5">Người nộp</th>
                <th className="px-3 py-2.5">Thời gian</th>
                <th className="px-3 py-2.5">Kết quả</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingSub ? (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                    Đang tải hồ sơ đã nộp...
                  </td>
                </tr>
              ) : submissions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                    Chưa có phiếu nào được nộp.
                  </td>
                </tr>
              ) : (
                submissions.map((sub) => (
                  <tr key={sub.submission_id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-mono font-bold text-emerald-700">{sub.form_code}</td>
                    <td className="px-3 py-2 font-semibold text-slate-900">{sub.template_title}</td>
                    <td className="px-3 py-2 text-slate-600">{sub.submitted_by_name || "-"}</td>
                    <td className="px-3 py-2 text-slate-500">
                      {sub.submitted_at ? new Date(sub.submitted_at).toLocaleString("vi-VN") : "-"}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          sub.overall_status === "FAIL"
                            ? "bg-rose-100 text-rose-800"
                            : sub.overall_status === "PASS"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {sub.overall_status === "FAIL"
                          ? "Không đạt"
                          : sub.overall_status === "WARNING"
                            ? "Cảnh báo"
                            : sub.overall_status === "PASS"
                              ? "Đạt"
                              : "Đã lưu"}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right space-x-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setViewingSubmission(sub)}
                        className="h-7 text-[11px] gap-1"
                      >
                        <Eye className="w-3 h-3" /> Xem chi tiết
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          printDynamicFormPdf(
                            {
                              form_code: sub.form_code,
                              title: sub.template_title,
                              version: sub.template_version,
                              issue_date: "2026",
                              schema_json: sub.schema_snapshot_json,
                            },
                            sub,
                          )
                        }
                        className="h-7 text-[11px] gap-1"
                      >
                        <Printer className="w-3 h-3" /> In PDF hồ sơ
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal: Form Builder Editor */}
      {editingTemplate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-4xl">
            <FormBuilderEditor
              initial={editingTemplate}
              defaultModuleKey={moduleKey === "ALL" ? "haccp" : moduleKey}
              onSave={handleSaveTemplate}
              onCancel={() => setEditingTemplate(null)}
            />
          </div>
        </div>
      )}

      {/* Modal: Fill Form with DynamicFormRenderer */}
      {fillingTemplate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-4xl">
            <DynamicFormRenderer
              template={{
                template_id: fillingTemplate.template_id,
                module: fillingTemplate.module_key,
                code: fillingTemplate.form_code,
                title: fillingTemplate.title,
                description: fillingTemplate.description || undefined,
                version: fillingTemplate.version,
                sections: fillingTemplate.schema_json?.sections,
                fields: fillingTemplate.schema_json?.fields,
                status: fillingTemplate.status,
              }}
              onSubmit={handleSubmitForm}
              onCancel={() => {
                setFillingTemplate(null);
                setDraftTick((x) => x + 1);
              }}
            />
          </div>
        </div>
      )}

      {/* Modal: View Submitted Form (Read-only) */}
      {viewingSubmission && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-4xl">
            <DynamicFormRenderer
              disabled={true}
              template={{
                template_id: viewingSubmission.template_id,
                module: moduleKey === "ALL" ? "forms" : moduleKey,
                code: viewingSubmission.form_code,
                title: `${viewingSubmission.template_title} (Đã lưu)`,
                version: viewingSubmission.template_version,
                sections: viewingSubmission.schema_snapshot_json?.sections,
                fields: viewingSubmission.schema_snapshot_json?.fields,
                status: "ACTIVE",
              }}
              initialValues={viewingSubmission.values_json || {}}
              onSubmit={() => setViewingSubmission(null)}
              onCancel={() => setViewingSubmission(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
