import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  CheckCircle2,
  AlertTriangle,
  Send,
  Star,
  Calendar,
  Clock,
  PenTool,
  Camera,
  Info,
  ShieldCheck,
  FileCheck,
  X,
  Plus,
  Trash2,
  Pencil,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { getScopeKey } from "@/lib/auth";
import type { FormField, FormSection, FormTemplateData } from "./types";

interface DynamicFormRendererProps {
  template: FormTemplateData;
  onSubmit: (values: Record<string, any>) => void;
  onCancel?: () => void;
  onEditTemplate?: () => void;
  disabled?: boolean;
  initialValues?: Record<string, any>;
}

export const DynamicFormRenderer: React.FC<DynamicFormRendererProps> = ({
  template,
  onSubmit,
  onCancel,
  onEditTemplate,
  disabled = false,
  initialValues = {},
}) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith("en");
  const normalizedSections: FormSection[] =
    template.sections && template.sections.length > 0
      ? template.sections
      : [{ id: "default", title: "", fields: template.fields || [] }];
  const allFields: FormField[] = normalizedSections.flatMap((s) => s.fields || []);

  const draftStorageKey = `wcert.form_draft.${getScopeKey()}.${template.template_id || template.code || "default"}`;
  const [hasLocalDraft, setHasLocalDraft] = useState<boolean>(() => {
    try {
      return typeof window !== "undefined" && !!localStorage.getItem(draftStorageKey);
    } catch {
      return false;
    }
  });

  const [formValues, setFormValues] = useState<Record<string, any>>(() => {
    const initial: Record<string, any> = { ...initialValues };
    try {
      if (typeof window !== "undefined") {
        const rawDraft = localStorage.getItem(draftStorageKey);
        if (rawDraft) {
          const parsedDraft = JSON.parse(rawDraft);
          if (parsedDraft && typeof parsedDraft === "object") {
            Object.assign(initial, parsedDraft);
          }
        }
      }
    } catch {
      // Ignore malformed draft
    }
    allFields.forEach((f) => {
      if (initial[f.name] === undefined) {
        if (f.default_value !== undefined) {
          initial[f.name] = f.default_value;
        } else if (f.type === "YESNO") {
          initial[f.name] = true;
        } else if (f.type === "RATING") {
          initial[f.name] = 5;
        } else if (f.type === "SELECT" && f.options && f.options.length > 0) {
          initial[f.name] = f.options[0];
        } else if (f.type === "TABLE") {
          const emptyRow: Record<string, any> = {};
          (f.columns || []).forEach((c) => {
            emptyRow[c.name] = c.type === "SELECT" && c.options?.length ? c.options[0] : "";
          });
          initial[f.name] = [emptyRow];
        } else if (f.type === "DAILY_MATRIX") {
          initial[f.name] = {};
        } else {
          initial[f.name] = "";
        }
      }
    });
    return initial;
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (name: string, value: any) => {
    setFormValues((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    allFields.forEach((f) => {
      const val = formValues[f.name];
      if (f.required) {
        if (f.type === "TABLE") {
          const hasFilledRow =
            Array.isArray(val) &&
            val.some(
              (row: any) =>
                row &&
                typeof row === "object" &&
                Object.values(row).some((v) => v !== "" && v !== null && v !== undefined),
            );
          if (!hasFilledRow) {
            newErrors[f.name] = `Vui lòng nhập ít nhất 1 dòng dữ liệu cho "${f.label}"`;
            return;
          }
        } else if (val === undefined || val === null || val === "") {
          newErrors[f.name] = `Vui lòng nhập "${f.label}"`;
          return;
        }
      }

      if (f.type === "NUMBER" && val !== "" && val !== undefined) {
        const num = parseFloat(val);
        if (isNaN(num)) {
          newErrors[f.name] = `"${f.label}" phải là giá trị số`;
        } else {
          if (f.min_val !== undefined && num < f.min_val) {
            newErrors[f.name] = `Giá trị tối thiểu cho phép là ${f.min_val} ${f.unit || ""}`;
          }
          if (f.max_val !== undefined && num > f.max_val) {
            newErrors[f.name] = `Giá trị tối đa cho phép là ${f.max_val} ${f.unit || ""}`;
          }
        }
      }
    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      toast.error("Vui lòng hoàn thiện các trường dữ liệu còn thiếu hoặc sai định dạng!");
      return;
    }

    setSubmitting(true);
    try {
      onSubmit(formValues);
      try {
        localStorage.removeItem(draftStorageKey);
        setHasLocalDraft(false);
      } catch {
        // Ignore storage error
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveDraft = () => {
    try {
      localStorage.setItem(draftStorageKey, JSON.stringify(formValues));
      setHasLocalDraft(true);
      toast.info(
        isEn
          ? "Saved local draft (not saved to database yet)."
          : "Đã lưu bản nháp cục bộ (chưa lưu vào CSDL — bấm Xác nhận để lưu chính thức).",
      );
    } catch {
      toast.error(isEn ? "Could not save local draft." : "Không thể lưu bản nháp cục bộ.");
    }
  };

  const handleClearDraft = () => {
    try {
      localStorage.removeItem(draftStorageKey);
      setHasLocalDraft(false);
      toast.info(isEn ? "Draft cleared." : "Đã xóa bản nháp.");
    } catch {
      // Ignore
    }
  };

  // Tính điểm tuân thủ (%) dựa trên các trường Yes/No và Rating
  const complianceScore = (() => {
    let totalChecks = 0;
    let passedChecks = 0;

    allFields.forEach((f) => {
      if (f.type === "YESNO") {
        totalChecks++;
        if (formValues[f.name] === true) passedChecks++;
      } else if (f.type === "RATING") {
        totalChecks++;
        const rating = Number(formValues[f.name] || 0);
        passedChecks += rating / 5;
      }
    });

    if (totalChecks === 0) return 100;
    return Math.round((passedChecks / totalChecks) * 100);
  })();

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-h-[90vh] flex flex-col bg-white text-slate-800 rounded-2xl border border-slate-200 shadow-2xl overflow-hidden font-sans"
    >
      {/* Header Info - Always visible at top */}
      <div className="bg-slate-50 border-b border-slate-200 p-5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                {template.code}
              </span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-200 text-slate-700">
                Phiên bản: {template.version}
              </span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 border border-blue-200">
                Phân hệ: {template.module}
              </span>
            </div>
            <h2 className="text-xl font-black text-slate-900">{template.title}</h2>
            {template.description && (
              <p className="text-xs text-slate-700 font-medium mt-1">{template.description}</p>
            )}
          </div>

          {/* Compliance Badge & Close Action */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-3 bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-right">
                <div className="text-[10px] uppercase font-black text-slate-700 tracking-wider">
                  Điểm Tuân Thủ Dự Kiến
                </div>
                <div
                  className={`text-base font-black ${
                    complianceScore >= 90
                      ? "text-emerald-700"
                      : complianceScore >= 70
                        ? "text-amber-700"
                        : "text-rose-700"
                  }`}
                >
                  {complianceScore}%
                </div>
              </div>
              <div
                className={`p-1.5 rounded-lg border ${
                  complianceScore >= 90
                    ? "bg-emerald-100 text-emerald-700 border-emerald-300"
                    : complianceScore >= 70
                      ? "bg-amber-100 text-amber-700 border-amber-300"
                      : "bg-rose-100 text-rose-700 border-rose-300"
                }`}
              >
                <ShieldCheck className="w-5 h-5" />
              </div>
            </div>

            {onEditTemplate && (
              <button
                type="button"
                onClick={onEditTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-600 hover:text-white hover:border-amber-600 text-xs font-bold shadow-xs transition-colors"
                title={isEn ? "Edit form structure" : "Chỉnh sửa cấu hình biểu mẫu"}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{isEn ? "Edit form" : "Sửa biểu mẫu"}</span>
              </button>
            )}

            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="p-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:text-slate-900 hover:bg-slate-100 shadow-xs transition-colors"
                title="Đóng phiếu"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Fields List - Scrollable Body */}
      <div className="p-6 space-y-6 overflow-y-auto flex-1">
        {normalizedSections.map((section, sIdx) => (
          <div key={section.id || sIdx} className="space-y-4">
            {(section.title || section.record_code) && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b-2 border-emerald-500/20">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-600" />
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-900">
                    {section.title}
                  </h4>
                </div>
                {section.record_code && (
                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                    Mã hồ sơ: {section.record_code}
                  </span>
                )}
              </div>
            )}
            <div className="space-y-4 divide-y divide-slate-100">
              {(section.fields || []).map((field, idx) => {
                const value = formValues[field.name];
                const hasError = !!errors[field.name];

                return (
                  <div key={field.id} className="pt-4 first:pt-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <label className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <span className="text-slate-700 font-black">{idx + 1}.</span>
                        <span>{field.label}</span>
                        {field.required && <span className="text-rose-600 font-bold">*</span>}
                      </label>
                      {field.unit && (
                        <span className="text-[10px] font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-300">
                          Đơn vị: {field.unit}
                        </span>
                      )}
                    </div>

                    {field.type === "TABLE" && (
                      <div className="space-y-2">
                        <div className="overflow-x-auto rounded-xl border border-slate-200">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-700">
                              <tr>
                                <th className="px-2.5 py-2 w-10 text-center">TT</th>
                                {(field.columns || []).map((col) => (
                                  <th key={col.id || col.name} className="px-2.5 py-2 min-w-[110px]">
                                    <div>{col.label}</div>
                                    {(col.unit || col.min_val !== undefined || col.max_val !== undefined) && (
                                      <div className="text-[10px] font-normal text-slate-500">
                                        {col.unit ? `(${col.unit}) ` : ""}
                                        {col.min_val !== undefined || col.max_val !== undefined
                                          ? `[${col.min_val ?? "-∞"}..${col.max_val ?? "+∞"}]`
                                          : ""}
                                      </div>
                                    )}
                                  </th>
                                ))}
                                {!disabled && <th className="px-2 py-2 w-10" />}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {(Array.isArray(value) ? value : []).map((row: Record<string, any>, rIdx: number) => (
                                <tr key={rIdx} className="hover:bg-slate-50/50">
                                  <td className="px-2.5 py-1.5 text-center font-mono text-slate-500">
                                    {rIdx + 1}
                                  </td>
                                  {(field.columns || []).map((col) => {
                                    const cellVal = row?.[col.name] ?? "";
                                    const numVal = col.type === "NUMBER" && cellVal !== "" ? Number(cellVal) : NaN;
                                    const isOutOfRange =
                                      col.type === "NUMBER" &&
                                      !isNaN(numVal) &&
                                      ((col.min_val !== undefined && numVal < col.min_val) ||
                                        (col.max_val !== undefined && numVal > col.max_val));
                                    const updateCell = (nextVal: any) => {
                                      const rows = Array.isArray(value) ? [...value] : [];
                                      rows[rIdx] = { ...(rows[rIdx] || {}), [col.name]: nextVal };
                                      handleChange(field.name, rows);
                                    };
                                    return (
                                      <td key={col.id || col.name} className="px-1.5 py-1.5">
                                        {col.type === "SELECT" ? (
                                          <select
                                            disabled={disabled}
                                            value={cellVal}
                                            onChange={(e) => updateCell(e.target.value)}
                                            className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                                          >
                                            {(col.options || ["Đạt", "Không đạt"]).map((opt) => (
                                              <option key={opt} value={opt}>
                                                {opt}
                                              </option>
                                            ))}
                                          </select>
                                        ) : (
                                          <input
                                            type={
                                              col.type === "NUMBER"
                                                ? "number"
                                                : col.type === "DATE"
                                                  ? "date"
                                                  : col.type === "TIME"
                                                    ? "time"
                                                    : "text"
                                            }
                                            step="any"
                                            disabled={disabled}
                                            value={cellVal}
                                            onChange={(e) => updateCell(e.target.value)}
                                            className={`w-full rounded-md border px-2 py-1 text-xs ${
                                              isOutOfRange
                                                ? "border-rose-500 bg-rose-50 text-rose-800 font-bold"
                                                : "border-slate-300 bg-white"
                                            }`}
                                          />
                                        )}
                                      </td>
                                    );
                                  })}
                                  {!disabled && (
                                    <td className="px-1.5 py-1.5 text-center">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const rows = (Array.isArray(value) ? value : []).filter(
                                            (_: any, i: number) => i !== rIdx,
                                          );
                                          handleChange(field.name, rows);
                                        }}
                                        className="p-1 text-slate-400 hover:text-rose-600"
                                        title="Xóa dòng"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        {!disabled && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              const newRow: Record<string, any> = {};
                              (field.columns || []).forEach((c) => {
                                newRow[c.name] = c.type === "SELECT" && c.options?.length ? c.options[0] : "";
                              });
                              handleChange(field.name, [...(Array.isArray(value) ? value : []), newRow]);
                            }}
                            className="h-7 text-xs gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Thêm dòng / mẻ
                          </Button>
                        )}
                      </div>
                    )}

                    {field.type === "DAILY_MATRIX" && (
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-[11px] border-collapse">
                          <thead className="bg-slate-50 border-b border-slate-200">
                            <tr>
                              <th className="px-2.5 py-2 text-left min-w-[180px] sticky left-0 bg-slate-50 z-10 border-r">
                                Hạng mục kiểm tra
                              </th>
                              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                                <th key={d} className="px-1 py-1.5 text-center min-w-[26px] border-l font-mono">
                                  {d}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {(field.options || ["Vệ sinh khu vực sản xuất"]).map((itemLabel, itemIdx) => {
                              const matrixObj = (value && typeof value === "object" ? value : {}) as Record<string, string>;
                              return (
                                <tr key={itemIdx} className="hover:bg-slate-50/50">
                                  <td className="px-2.5 py-1.5 font-medium text-slate-800 sticky left-0 bg-white z-10 border-r">
                                    {itemLabel}
                                  </td>
                                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => {
                                    const cellKey = `${itemIdx}_d${d}`;
                                    const mark = matrixObj[cellKey] || "";
                                    return (
                                      <td key={d} className="p-0.5 text-center border-l">
                                        <button
                                          type="button"
                                          disabled={disabled}
                                          onClick={() => {
                                            const next = mark === "" ? "Đ" : mark === "Đ" ? "K" : "";
                                            handleChange(field.name, { ...matrixObj, [cellKey]: next });
                                          }}
                                          className={`w-6 h-6 rounded text-[10px] font-bold transition-colors ${
                                            mark === "Đ"
                                              ? "bg-emerald-100 text-emerald-800"
                                              : mark === "K"
                                                ? "bg-rose-100 text-rose-800"
                                                : "bg-slate-50 text-slate-400 hover:bg-slate-100"
                                          }`}
                                        >
                                          {mark || "·"}
                                        </button>
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* RENDER FIELD INPUT ACCORDING TO TYPE */}
                    {field.type === "TEXT" && (
                <input
                  type="text"
                  disabled={disabled}
                  value={value || ""}
                  placeholder={field.placeholder || "Nhập thông tin..."}
                  onChange={(e) => handleChange(field.name, e.target.value)}
                  className={`w-full bg-white border rounded-xl px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-500 font-medium focus:outline-none transition-all ${
                    hasError
                      ? "border-rose-400 focus:border-rose-500 ring-1 ring-rose-300"
                      : "border-slate-300 focus:border-emerald-600"
                  }`}
                />
              )}

              {field.type === "NUMBER" && (
                <div className="relative">
                  <input
                    type="number"
                    step="any"
                    disabled={disabled}
                    value={value !== undefined ? value : ""}
                    placeholder={field.placeholder || "Nhập giá trị số..."}
                    onChange={(e) => handleChange(field.name, e.target.value)}
                    className={`w-full bg-white border rounded-xl px-3.5 py-2 text-xs font-mono font-bold text-slate-900 placeholder:text-slate-500 focus:outline-none transition-all ${
                      hasError
                        ? "border-rose-400 focus:border-rose-500 ring-1 ring-rose-300"
                        : "border-slate-300 focus:border-emerald-600"
                    }`}
                  />
                  {field.unit && (
                    <span className="absolute right-3.5 top-2.5 text-xs text-slate-700 font-bold">
                      {field.unit}
                    </span>
                  )}
                </div>
              )}

              {field.type === "SELECT" && (
                <select
                  disabled={disabled}
                  value={value || ""}
                  onChange={(e) => handleChange(field.name, e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="">-- Vui lòng chọn một mục --</option>
                  {(field.options || []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              )}

              {field.type === "YESNO" && (
                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleChange(field.name, true)}
                    className={`flex-1 py-2 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 border-2 transition-all ${
                      value === true
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                        : "bg-emerald-50/50 text-emerald-900 border-emerald-300 hover:bg-emerald-100"
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    ĐẠT TIÊU CHUẨN (PASS)
                  </button>

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleChange(field.name, false)}
                    className={`flex-1 py-2 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 border-2 transition-all ${
                      value === false
                        ? "bg-rose-600 text-white border-rose-600 shadow-sm"
                        : "bg-rose-50/50 text-rose-900 border-rose-300 hover:bg-rose-100"
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4" />
                    KHÔNG ĐẠT (FAIL / CẢNH BÁO)
                  </button>
                </div>
              )}

              {field.type === "RATING" && (
                <div className="flex items-center gap-2 pt-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleChange(field.name, star)}
                      className={`p-2 rounded-xl border transition-all ${
                        Number(value || 0) >= star
                          ? "bg-amber-100 border-amber-400 text-amber-600"
                          : "bg-slate-50 border-slate-300 text-slate-300 hover:text-amber-500"
                      }`}
                    >
                      <Star className="w-5 h-5 fill-current" />
                    </button>
                  ))}
                  <span className="text-xs font-bold text-slate-700 ml-2">{value || 0}/5 Sao</span>
                </div>
              )}

              {field.type === "DATE" && (
                <div className="relative">
                  <input
                    type="date"
                    disabled={disabled}
                    value={value || ""}
                    onChange={(e) => handleChange(field.name, e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              )}

              {field.type === "TIME" && (
                <div className="relative">
                  <input
                    type="time"
                    disabled={disabled}
                    value={value || ""}
                    onChange={(e) => handleChange(field.name, e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              )}

              {field.type === "SIGNATURE" && (
                <div className="p-3 bg-slate-50 border border-slate-300 rounded-xl space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-800">
                    <span className="font-bold flex items-center gap-1.5">
                      <PenTool className="w-3.5 h-3.5 text-blue-600" /> Ký tên điện tử xác nhận
                    </span>
                    <span className="text-[10px] text-slate-700 font-bold">
                      Ký họ tên hoặc mã KCS
                    </span>
                  </div>
                  <input
                    type="text"
                    disabled={disabled}
                    value={value || ""}
                    placeholder="Nhập chữ ký điện tử hoặc họ tên người phụ trách..."
                    onChange={(e) => handleChange(field.name, e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-500 font-mono focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              )}

              {field.type === "PHOTO" && (
                <div className="p-4 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 text-center space-y-2.5">
                  {typeof value === "string" && (value.startsWith("data:image/") || value.startsWith("http")) ? (
                    <div className="relative inline-block">
                      <img
                        src={value}
                        alt={field.label}
                        className="max-h-40 rounded-lg border border-slate-200 shadow-sm mx-auto object-contain bg-white"
                      />
                      {!disabled && (
                        <button
                          type="button"
                          onClick={() => handleChange(field.name, "")}
                          className="mt-2 px-2.5 py-1 text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md"
                        >
                          {isEn ? "Remove photo" : "Xóa ảnh"}
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      <Camera className="w-6 h-6 text-slate-600 mx-auto" />
                      <div className="text-xs text-slate-900 font-bold">
                        {isEn
                          ? "Take a photo or upload field evidence image"
                          : "Chụp ảnh hoặc tải lên hình ảnh bằng chứng hiện trường"}
                      </div>
                    </>
                  )}
                  {!disabled && (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors">
                        <Camera className="w-3.5 h-3.5" />
                        {isEn ? "Capture / Choose Photo" : "Chụp / Chọn ảnh"}
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () => {
                              const img = new Image();
                              img.onload = () => {
                                const maxDim = 1024;
                                const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
                                const canvas = document.createElement("canvas");
                                canvas.width = Math.round(img.width * scale);
                                canvas.height = Math.round(img.height * scale);
                                const ctx = canvas.getContext("2d");
                                if (ctx) {
                                  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                                  handleChange(field.name, canvas.toDataURL("image/jpeg", 0.78));
                                } else {
                                  handleChange(field.name, String(reader.result || ""));
                                }
                              };
                              img.src = String(reader.result || "");
                            };
                            reader.readAsDataURL(file);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </div>
                  )}
                  <input
                    type="text"
                    disabled={disabled}
                    value={
                      typeof value === "string" && value.startsWith("data:image/")
                        ? isEn
                          ? "[Photo attached]"
                          : "[Đã đính kèm ảnh chụp]"
                        : value || ""
                    }
                    placeholder={
                      isEn
                        ? "Or enter photo URL / field evidence note..."
                        : "Hoặc nhập đường dẫn URL ảnh / ghi chú ảnh hiện trường..."
                    }
                    onChange={(e) => handleChange(field.name, e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-500 font-medium focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              )}

              {/* Helper text or validation error message */}
              {hasError ? (
                <div className="text-xs text-rose-600 font-semibold flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {errors[field.name]}
                </div>
              ) : field.help_text ? (
                <div className="text-[11px] text-slate-700 font-medium flex items-center gap-1">
                  <Info className="w-3.5 h-3.5 text-blue-600" />
                  {field.help_text}
                </div>
              ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Footer Submit Bar */}
      {!disabled && (
        <div className="bg-slate-50 border-t border-slate-200 p-4 space-y-2.5">
          {hasLocalDraft && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <span className="font-semibold">
                {isEn
                  ? "Loaded local draft (not saved to database yet)."
                  : "Đang mở bản nháp lưu cục bộ (chưa ghi vào CSDL)."}
              </span>
              <button
                type="button"
                onClick={handleClearDraft}
                className="font-bold text-rose-700 hover:underline"
              >
                {isEn ? "Discard draft" : "Xóa nháp"}
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-800 font-bold flex items-center gap-1.5">
              <FileCheck className="w-4 h-4 text-emerald-600" />
              <span>Xác nhận thông tin đo đạc chính xác theo tiêu chuẩn ISO 22000:2018</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onEditTemplate && (
              <button
                type="button"
                onClick={onEditTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-600 hover:text-white hover:border-amber-600 text-xs font-bold shadow-xs transition-colors"
                title={isEn ? "Edit form structure" : "Chỉnh sửa cấu hình biểu mẫu"}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{isEn ? "Edit form" : "Sửa biểu mẫu"}</span>
              </button>
            )}

            {onCancel && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={onCancel}
                  className="text-xs font-bold border-2 border-slate-300 text-slate-800 bg-white hover:bg-slate-100 px-4 py-2.5 rounded-xl shadow-2xs"
                >
                  Hủy / Đóng
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={handleSaveDraft}
                className="text-xs font-bold border-2 border-amber-300 text-amber-900 bg-amber-50 hover:bg-amber-100 px-4 py-2.5 rounded-xl shadow-2xs"
              >
                {isEn ? "Save Draft" : "Lưu nháp"}
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-6 py-2.5 rounded-xl shadow-sm flex items-center gap-2"
              >
                <Send className="w-4 h-4" />
                {submitting
                  ? isEn
                    ? "Saving..."
                    : "Đang lưu..."
                  : isEn
                    ? "Confirm & Save Record"
                    : "Xác Nhận & Lưu Hồ Sơ"}
              </Button>
            </div>
          </div>
        </div>
      )}
      {disabled && onCancel && (
        <div className="bg-slate-50 border-t border-slate-200 p-4 flex justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            className="text-xs font-bold border-2 border-slate-300 text-slate-800 bg-white hover:bg-slate-100 px-5 py-2 rounded-xl"
          >
            {isEn ? "Close" : "Đóng"}
          </Button>
        </div>
      )}
    </form>
  );
};

export default DynamicFormRenderer;
