import React, { useState } from "react";
import { Plus, Trash2, Save, X, Columns, Layers, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type {
  FormField,
  FormFieldType,
  FormSection,
  FormTableColumn,
  TenantFormTemplate,
} from "./types";

interface FormBuilderEditorProps {
  initial?: Partial<TenantFormTemplate> | null;
  defaultModuleKey?: string;
  onSave: (payload: {
    module_key: string;
    process_step_code?: string | null;
    form_code: string;
    title: string;
    description?: string | null;
    version: string;
    issue_date?: string | null;
    bridge_target: string;
    status: string;
    schema_json: { sections: FormSection[] };
  }) => Promise<void>;
  onCancel: () => void;
}

const FIELD_TYPES: { value: FormFieldType; label: string }[] = [
  { value: "TEXT", label: "Văn bản ngắn (TEXT)" },
  { value: "NUMBER", label: "Số đo / Giới hạn (NUMBER)" },
  { value: "DATE", label: "Ngày (DATE)" },
  { value: "TIME", label: "Giờ (TIME)" },
  { value: "SELECT", label: "Danh sách chọn (SELECT)" },
  { value: "YESNO", label: "Đạt / Không đạt (YESNO)" },
  { value: "TEXTAREA", label: "Đoạn văn bản (TEXTAREA)" },
  { value: "TABLE", label: "Bảng nhiều dòng / mẻ (TABLE)" },
  { value: "DAILY_MATRIX", label: "Ma trận 31 ngày (DAILY_MATRIX)" },
  { value: "SIGNATURE", label: "Chữ ký xác nhận (SIGNATURE)" },
];

const MODULE_OPTIONS = [
  { value: "haccp", label: "HACCP & Giám sát CCP" },
  { value: "prp", label: "PRP / GMP / SSOP" },
  { value: "documents", label: "Tài liệu & Hồ sơ" },
  { value: "capa", label: "NC & CAPA" },
  { value: "audits", label: "Đánh giá & Đào tạo" },
  { value: "dashboard", label: "Xem xét Lãnh đạo" },
];

export const FormBuilderEditor: React.FC<FormBuilderEditorProps> = ({
  initial,
  defaultModuleKey = "haccp",
  onSave,
  onCancel,
}) => {
  const [formCode, setFormCode] = useState(initial?.form_code || "BM-NEW");
  const [title, setTitle] = useState(initial?.title || "");
  const [moduleKey, setModuleKey] = useState(initial?.module_key || defaultModuleKey);
  const [processStepCode, setProcessStepCode] = useState(initial?.process_step_code || "");
  const [version, setVersion] = useState(initial?.version || "1.0");
  const [issueDate, setIssueDate] = useState(initial?.issue_date || "2026");
  const [bridgeTarget, setBridgeTarget] = useState(initial?.bridge_target || "NONE");
  const [status, setStatus] = useState(initial?.status || "ACTIVE");
  const [description, setDescription] = useState(initial?.description || "");
  const [saving, setSaving] = useState(false);

  const [sections, setSections] = useState<FormSection[]>(() => {
    const s = initial?.schema_json?.sections;
    if (s && s.length > 0) return JSON.parse(JSON.stringify(s));
    const f = initial?.schema_json?.fields;
    if (f && f.length > 0) return [{ id: "sec_1", title: "1. Nội dung kiểm tra", fields: JSON.parse(JSON.stringify(f)) }];
    return [
      {
        id: "sec_1",
        title: "1. Thông tin chung",
        fields: [
          { id: "f_1", name: "batch_number", label: "Mã lô sản xuất", type: "TEXT", required: true },
          { id: "f_2", name: "record_date", label: "Ngày kiểm tra", type: "DATE", required: true },
        ],
      },
    ];
  });

  const focusAndScroll = (domId: string) => {
    setTimeout(() => {
      const el = document.getElementById(domId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        const input = el.querySelector("input") as HTMLInputElement | null;
        if (input) {
          input.focus();
          input.select();
        }
      }
    }, 60);
  };

  const addSection = () => {
    const newId = `sec_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    setSections((prev) => [
      ...prev,
      { id: newId, title: `${prev.length + 1}. Phần mới`, fields: [] },
    ]);
    toast.success("Đã thêm Phần (Section) mới — đã cuộn tới vị trí mới.");
    focusAndScroll(`fb-sec-${newId}`);
  };

  const updateSectionTitle = (sIdx: number, nextTitle: string) => {
    setSections((prev) => prev.map((s, i) => (i === sIdx ? { ...s, title: nextTitle } : s)));
  };

  const updateSectionRecordCode = (sIdx: number, nextCode: string) => {
    setSections((prev) => prev.map((s, i) => (i === sIdx ? { ...s, record_code: nextCode } : s)));
  };

  const removeSection = (sIdx: number) => {
    setSections((prev) => prev.filter((_, i) => i !== sIdx));
  };

  const addField = (sIdx: number) => {
    const id = `f_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const newField: FormField = {
      id,
      name: id,
      label: "Trường dữ liệu mới",
      type: "TEXT",
      required: true,
    };
    setSections((prev) =>
      prev.map((s, i) => (i === sIdx ? { ...s, fields: [...s.fields, newField] } : s)),
    );
    toast.success("Đã thêm trường dữ liệu mới.");
    focusAndScroll(`fb-field-${id}`);
  };

  const updateField = (sIdx: number, fIdx: number, patch: Partial<FormField>) => {
    setSections((prev) =>
      prev.map((s, si) => {
        if (si !== sIdx) return s;
        return {
          ...s,
          fields: s.fields.map((f, fi) => {
            if (fi !== fIdx) return f;
            const updated = { ...f, ...patch };
            if (patch.type === "TABLE" && (!updated.columns || updated.columns.length === 0)) {
              updated.columns = [
                { id: `c_${Date.now()}`, name: "chi_tieu", label: "Chỉ tiêu", type: "TEXT" },
                { id: `c_${Date.now() + 1}`, name: "ket_qua", label: "Kết quả", type: "SELECT", options: ["Đạt", "Không đạt"] },
              ];
            }
            if (patch.type === "DAILY_MATRIX" && (!updated.options || updated.options.length === 0)) {
              updated.options = ["Vệ sinh khu vực sản xuất", "Vệ sinh thiết bị"];
            }
            return updated;
          }),
        };
      }),
    );
  };

  const removeField = (sIdx: number, fIdx: number) => {
    setSections((prev) =>
      prev.map((s, si) =>
        si === sIdx ? { ...s, fields: s.fields.filter((_, fi) => fi !== fIdx) } : s,
      ),
    );
  };

  const addTableColumn = (sIdx: number, fIdx: number) => {
    const unique = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const col: FormTableColumn = {
      id: `col_${unique}`,
      name: `col_${unique}`,
      label: "Cột mới",
      type: "TEXT",
    };
    setSections((prev) =>
      prev.map((s, si) => {
        if (si !== sIdx) return s;
        return {
          ...s,
          fields: s.fields.map((f, fi) =>
            fi === fIdx ? { ...f, columns: [...(f.columns || []), col] } : f,
          ),
        };
      }),
    );
    toast.success("Đã thêm cột mới vào bảng.");
    focusAndScroll(`fb-col-${col.id}`);
  };

  const updateTableColumn = (
    sIdx: number,
    fIdx: number,
    cIdx: number,
    patch: Partial<FormTableColumn>,
  ) => {
    setSections((prev) =>
      prev.map((s, si) => {
        if (si !== sIdx) return s;
        return {
          ...s,
          fields: s.fields.map((f, fi) => {
            if (fi !== fIdx) return f;
            const nextCols = (f.columns || []).map((c, ci) =>
              ci === cIdx ? { ...c, ...patch } : c,
            );
            return { ...f, columns: nextCols };
          }),
        };
      }),
    );
  };

  const removeTableColumn = (sIdx: number, fIdx: number, cIdx: number) => {
    setSections((prev) =>
      prev.map((s, si) => {
        if (si !== sIdx) return s;
        return {
          ...s,
          fields: s.fields.map((f, fi) => {
            if (fi !== fIdx) return f;
            const nextCols = (f.columns || []).filter((_, ci) => ci !== cIdx);
            return { ...f, columns: nextCols };
          }),
        };
      }),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCode.trim() || !title.trim()) return;
    setSaving(true);
    try {
      await onSave({
        module_key: moduleKey,
        process_step_code: processStepCode.trim() || null,
        form_code: formCode.trim(),
        title: title.trim(),
        description: description.trim() || null,
        version: version.trim() || "1.0",
        issue_date: issueDate.trim() || null,
        bridge_target: bridgeTarget,
        status,
        schema_json: { sections },
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-h-[90vh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
    >
      <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            {initial?.template_id ? `Chỉnh sửa Biểu mẫu ${initial.form_code}` : "Tạo Biểu mẫu Form Builder Mới"}
          </h3>
          <p className="text-xs text-slate-500">
            Tùy chỉnh tự do các phần, trường dữ liệu, bảng lặp dòng và ngưỡng cảnh báo theo chuẩn ISO 22000.
          </p>
        </div>
        <button type="button" onClick={onCancel} className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-6 space-y-5 overflow-y-auto flex-1">
        {/* Metadata */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-slate-50/70 p-4 rounded-xl border border-slate-200">
          <div>
            <label className="text-[11px] font-bold text-slate-700">Mã biểu mẫu *</label>
            <input
              required
              value={formCode}
              onChange={(e) => setFormCode(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold"
            />
          </div>
          <div className="md:col-span-2">
            <label className="text-[11px] font-bold text-slate-700">Tên biểu mẫu *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-700">Phiên bản</label>
            <input
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-700">Phân hệ áp dụng</label>
            <select
              value={moduleKey}
              onChange={(e) => setModuleKey(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {MODULE_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-700">Công đoạn gắn kết (tùy chọn)</label>
            <input
              value={processStepCode}
              onChange={(e) => setProcessStepCode(e.target.value)}
              placeholder="VD: Luộc, CCP-01, Sấy..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-700">Đồng bộ KPI / Cảnh báo</label>
            <select
              value={bridgeTarget}
              onChange={(e) => setBridgeTarget(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="NONE">Chỉ lưu hồ sơ biểu mẫu</option>
              <option value="CCP_LOG">Đồng bộ Nhật ký CCP & Cảnh báo</option>
              <option value="NC_CAPA">Tự động tạo NC/CAPA khi lỗi</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-700">Trạng thái</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="ACTIVE">Đang hiệu lực (ACTIVE)</option>
              <option value="DRAFT">Bản nháp (DRAFT)</option>
              <option value="ARCHIVED">Lưu trữ (ARCHIVED)</option>
            </select>
          </div>
        </div>

        {/* Sections */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-emerald-600" />
              Cấu trúc các phần & trường dữ liệu ({sections.length} phần)
            </h4>
            <Button type="button" size="sm" variant="outline" onClick={addSection} className="h-7 text-xs gap-1">
              <Plus className="w-3.5 h-3.5" /> Thêm Phần (Section)
            </Button>
          </div>

          {sections.map((sec, sIdx) => (
            <div key={sec.id} id={`fb-sec-${sec.id}`} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <input
                  value={sec.title}
                  onChange={(e) => updateSectionTitle(sIdx, e.target.value)}
                  placeholder="Tên biểu mẫu / Phần"
                  className="font-bold text-xs text-emerald-900 bg-emerald-50/60 border border-emerald-200 rounded-lg px-2.5 py-1 flex-1 min-w-[200px]"
                />
                <input
                  value={sec.record_code || ""}
                  onChange={(e) => updateSectionRecordCode(sIdx, e.target.value)}
                  placeholder="Mã hồ sơ (VD: YT1)"
                  title="Mã hồ sơ riêng cho phần/biểu mẫu này (VD: YT1, YT2...)"
                  className="font-mono font-bold text-xs text-slate-800 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1 w-36"
                />
                <Button type="button" size="sm" variant="outline" onClick={() => addField(sIdx)} className="h-7 text-xs gap-1">
                  <Plus className="w-3.5 h-3.5" /> Thêm trường
                </Button>
                {sections.length > 1 && (
                  <button type="button" onClick={() => removeSection(sIdx)} className="p-1 text-slate-400 hover:text-rose-600">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {sec.fields.map((field, fIdx) => (
                  <div key={field.id} id={`fb-field-${field.id}`} className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 space-y-2">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                      <div className="md:col-span-4">
                        <input
                          value={field.label}
                          onChange={(e) => updateField(sIdx, fIdx, { label: e.target.value })}
                          placeholder="Nhãn hiển thị"
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <select
                          value={field.type}
                          onChange={(e) => updateField(sIdx, fIdx, { type: e.target.value })}
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                        >
                          {FIELD_TYPES.map((ft) => (
                            <option key={ft.value} value={ft.value}>
                              {ft.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-2">
                        <input
                          value={field.unit || ""}
                          onChange={(e) => updateField(sIdx, fIdx, { unit: e.target.value })}
                          placeholder="Đơn vị (°C...)"
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                        />
                      </div>
                      <div className="md:col-span-2 flex items-center gap-1.5 text-xs">
                        <input
                          type="checkbox"
                          checked={!!field.required}
                          onChange={(e) => updateField(sIdx, fIdx, { required: e.target.checked })}
                        />
                        <span>Bắt buộc</span>
                      </div>
                      <div className="md:col-span-1 text-right">
                        <button type="button" onClick={() => removeField(sIdx, fIdx)} className="p-1 text-slate-400 hover:text-rose-600">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {field.type === "NUMBER" && (
                      <div className="flex flex-wrap gap-2 text-xs">
                        <input
                          type="number"
                          step="any"
                          value={field.min_val ?? ""}
                          onChange={(e) =>
                            updateField(sIdx, fIdx, {
                              min_val: e.target.value === "" ? undefined : Number(e.target.value),
                            })
                          }
                          placeholder="Ngưỡng Min"
                          className="w-32 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                        />
                        <input
                          type="number"
                          step="any"
                          value={field.max_val ?? ""}
                          onChange={(e) =>
                            updateField(sIdx, fIdx, {
                              max_val: e.target.value === "" ? undefined : Number(e.target.value),
                            })
                          }
                          placeholder="Ngưỡng Max"
                          className="w-32 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                        />
                      </div>
                    )}

                    {(field.type === "SELECT" || field.type === "DAILY_MATRIX") && (
                      <input
                        value={(field.options || []).join(", ")}
                        onChange={(e) =>
                          updateField(sIdx, fIdx, {
                            options: e.target.value.split(",").map((x) => x.trim()).filter(Boolean),
                          })
                        }
                        placeholder={
                          field.type === "DAILY_MATRIX"
                            ? "Danh sách hạng mục (phân cách bằng dấu phẩy)"
                            : "Các lựa chọn (phân cách bằng dấu phẩy)"
                        }
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    )}

                    {field.type === "TABLE" && (
                      <div className="pl-3 border-l-2 border-emerald-300 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-emerald-800 flex items-center gap-1">
                            <Columns className="w-3.5 h-3.5" /> Các cột trong bảng ({(field.columns || []).length} cột)
                          </span>
                          <Button type="button" size="sm" variant="outline" onClick={() => addTableColumn(sIdx, fIdx)} className="h-6 text-[11px] px-2">
                            + Thêm cột
                          </Button>
                        </div>
                        {(field.columns || []).map((col, cIdx) => (
                          <div key={col.id || cIdx} id={`fb-col-${col.id || cIdx}`} className="grid grid-cols-12 gap-1.5 items-center">
                            <input
                              value={col.label}
                              onChange={(e) => updateTableColumn(sIdx, fIdx, cIdx, { label: e.target.value })}
                              placeholder="Tên cột"
                              className="col-span-4 rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                            />
                            <select
                              value={col.type}
                              onChange={(e) => updateTableColumn(sIdx, fIdx, cIdx, { type: e.target.value })}
                              className="col-span-3 rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                            >
                              <option value="TEXT">Văn bản</option>
                              <option value="NUMBER">Số đo</option>
                              <option value="SELECT">Đạt / KĐ</option>
                              <option value="DATE">Ngày</option>
                              <option value="TIME">Giờ</option>
                            </select>
                            <input
                              value={col.unit || ""}
                              onChange={(e) => updateTableColumn(sIdx, fIdx, cIdx, { unit: e.target.value })}
                              placeholder="Đơn vị"
                              className="col-span-2 rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                            />
                            <input
                              type="number"
                              step="any"
                              value={col.min_val ?? ""}
                              onChange={(e) =>
                                updateTableColumn(sIdx, fIdx, cIdx, {
                                  min_val: e.target.value === "" ? undefined : Number(e.target.value),
                                })
                              }
                              placeholder="Min"
                              className="col-span-1 rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                            />
                            <input
                              type="number"
                              step="any"
                              value={col.max_val ?? ""}
                              onChange={(e) =>
                                updateTableColumn(sIdx, fIdx, cIdx, {
                                  max_val: e.target.value === "" ? undefined : Number(e.target.value),
                                })
                              }
                              placeholder="Max"
                              className="col-span-1 rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => removeTableColumn(sIdx, fIdx, cIdx)}
                              className="col-span-1 text-center text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel} className="text-xs">
          Hủy
        </Button>
        <Button type="submit" disabled={saving} className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5">
          <Save className="w-3.5 h-3.5" />
          {saving ? "Đang lưu..." : "Lưu Cấu Hình Biểu Mẫu"}
        </Button>
      </div>
    </form>
  );
};
