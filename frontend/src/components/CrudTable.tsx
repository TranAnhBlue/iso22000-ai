import React, { useState, useMemo } from "react";
import { Search, Plus, Pencil, Trash2, Eye, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useTranslation } from "react-i18next";
import { AutoText } from "@/lib/autoTranslate";

export interface CrudField {
  key: string;
  label: string;
  type?: "text" | "number" | "select" | "multiselect" | "date" | "textarea" | "password";
  options?: string[];
  optionLabels?: Record<string, string>;
  helperText?: string;
  required?: boolean;
  placeholder?: string;
  mono?: boolean;
  hideInTable?: boolean;
  hideInForm?: boolean;
  hideOnEdit?: boolean;
  readonly?: boolean;
  passwordChecklist?: boolean;
  validate?: (val: any, formData: Record<string, any>) => string | null;
  render?: (val: any, row: any) => React.ReactNode;
}

const ADMIN_PASSWORD_ROLES = new Set([
  "platform_admin",
  "tenant_admin",
  "management",
  "admin",
  "sys_admin",
]);

const isAdminPasswordRole = (roleVal: any) =>
  ADMIN_PASSWORD_ROLES.has(String(roleVal ?? "").trim().toLowerCase());

const ADMIN_PASSWORD_RULES = [
  { labelKey: "shell_ext.pw_min_length", test: (v: string) => v.length >= 10 },
  { labelKey: "shell_ext.pw_lowercase", test: (v: string) => /[a-z]/.test(v) },
  { labelKey: "shell_ext.pw_uppercase", test: (v: string) => /[A-Z]/.test(v) },
  { labelKey: "shell_ext.pw_digit", test: (v: string) => /[0-9]/.test(v) },
  { labelKey: "shell_ext.pw_special", test: (v: string) => /[^a-zA-Z0-9]/.test(v) },
];

const USER_PASSWORD_RULES = [
  { labelKey: "Tối thiểu 6 ký tự (dễ nhớ cho nhân sự vận hành)", test: (v: string) => v.length >= 6 },
];

export function Pill({ value, tone }: { value: string; tone?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone || "bg-primary/10 text-primary"}`}
    >
      {value}
    </span>
  );
}

interface CrudTableProps {
  title?: string;
  fields: CrudField[];
  rows: any[];
  onCreate: (row: Record<string, any>) => void;
  onUpdate: (id: string, patch: Record<string, any>) => void;
  onDelete: (id: string) => void;
  onReset?: () => void;
  idPrefix?: string;
  idLabel?: string;
  addLabel?: string;
  canEdit?: boolean;
  onView?: (row: any) => void;
}

export function CrudTable({
  title,
  fields,
  rows,
  onCreate,
  onUpdate,
  onDelete,
  addLabel,
  canEdit = true,
  onView,
}: CrudTableProps) {
  const { t } = useTranslation();
  const resolvedAddLabel = addLabel || t("shell_ext.add_record");
  const [searchTerm, setSearchTerm] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<any | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);

  const tableFields = useMemo(() => fields.filter((f) => !f.hideInTable), [fields]);

  // Lọc tìm kiếm
  const filteredRows = useMemo(() => {
    if (!searchTerm.trim()) return rows;
    const term = searchTerm.toLowerCase();
    return rows.filter((r) =>
      Object.values(r).some((val) => String(val).toLowerCase().includes(term)),
    );
  }, [rows, searchTerm]);

  const handleOpenCreate = () => {
    const initial: Record<string, any> = {};
    fields.forEach((f) => {
      if (f.type === "select" && f.options?.length) {
        initial[f.key] = f.options[0];
      } else {
        initial[f.key] = "";
      }
    });
    setFormData(initial);
    setTouched({});
    setSubmitted(false);
    setIsCreateOpen(true);
  };

  const handleOpenEdit = (row: any) => {
    setEditingRow(row);
    setFormData({ ...row });
    setTouched({});
    setSubmitted(false);
  };

  const getFieldError = (f: CrudField, data: Record<string, any>): string | null => {
    const val = data[f.key];
    if (f.required && !String(val ?? "").trim()) {
      return t("shell_ext.field_required", { field: f.label.toLowerCase() });
    }
    if (f.validate) {
      return f.validate(val, data);
    }
    if (f.passwordChecklist) {
      const str = String(val ?? "");
      const rules = isAdminPasswordRole(data.role_code) ? ADMIN_PASSWORD_RULES : USER_PASSWORD_RULES;
      if (str.length > 0 && rules.some((r) => !r.test(str))) {
        return isAdminPasswordRole(data.role_code)
          ? t("shell_ext.pw_requirements_not_met")
          : "Mật khẩu người dùng thường cần tối thiểu 6 ký tự.";
      }
    }
    return null;
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const activeFields = fields.filter((f) => !f.hideInForm && !(editingRow && f.hideOnEdit));
    const hasErrors = activeFields.some((f) => getFieldError(f, formData) !== null);
    if (hasErrors) return;

    if (editingRow) {
      onUpdate(editingRow.id, formData);
      setEditingRow(null);
    } else {
      onCreate(formData);
      setIsCreateOpen(false);
    }
  };

  return (
    <div className="rounded-2xl border bg-card shadow-sm">
      {/* Header Toolbar */}
      <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          {title && <h3 className="text-base font-bold tracking-tight">{title}</h3>}
          <div className="relative w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t("common.search")}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-9 pl-9 text-xs"
            />
          </div>
        </div>

        {canEdit && (
          <Button onClick={handleOpenCreate} size="sm" className="gap-1.5 text-xs">
            <Plus className="h-4 w-4" />
            {resolvedAddLabel}
          </Button>
        )}
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs min-w-[600px]">
          <thead className="border-b bg-muted/40 font-semibold text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-center w-12">{t("shell_ext.col_index")}</th>
              {tableFields.map((f) => (
                <th key={f.key} className="px-4 py-3">
                  {f.label}
                </th>
              ))}
              {canEdit && <th className="px-4 py-3 text-right">{t("common.actions", { defaultValue: "Thao tác" })}</th>}
            </tr>
          </thead>
          <tbody className="divide-y">
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={tableFields.length + 2} className="py-8 text-center text-muted-foreground">
                  {t("common.no_data", { defaultValue: "Không có dữ liệu" })}
                </td>
              </tr>
            ) : (
              filteredRows.map((r, index) => (
                <tr key={r.id || index} className="hover:bg-muted/30">
                  <td className="px-4 py-3 text-center font-medium text-muted-foreground">
                    {index + 1}
                  </td>
                  {tableFields.map((f) => (
                    <td key={f.key} className="px-4 py-3">
                      {f.render ? (
                        f.render(r[f.key], r)
                      ) : typeof r[f.key] === "string" && r[f.key] && !f.mono && f.key !== "username" ? (
                        <AutoText text={r[f.key]} />
                      ) : (
                        r[f.key] ?? "—"
                      )}
                    </td>
                  ))}
                  {(canEdit || onView) && (
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {onView && (
                          <button
                            type="button"
                            onClick={() => onView(r)}
                            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-primary"
                            title={t("common.view_detail", { defaultValue: "Xem chi tiết" })}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(r)}
                              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                              title={t("shell_ext.edit_record_title")}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingId(r.id)}
                              className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              title={t("shell_ext.delete_record")}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Xóa Bản ghi */}
      <ConfirmDialog
        isOpen={!!deletingId}
        onClose={() => setDeletingId(null)}
        onConfirm={() => {
          if (deletingId) {
            onDelete(deletingId);
            setDeletingId(null);
          }
        }}
        title={t("shell_ext.delete_confirm_title")}
        description={t("shell_ext.delete_confirm_desc")}
        confirmLabel={t("shell_ext.delete_record")}
        variant="destructive"
      />

      {/* Modal Thêm/Sửa Bản ghi */}
      <Dialog
        open={isCreateOpen || !!editingRow}
        onOpenChange={() => {
          setIsCreateOpen(false);
          setEditingRow(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg">
              {editingRow ? t("shell_ext.edit_record_title") : resolvedAddLabel}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleFormSubmit} noValidate className="space-y-4 pt-2">
            <div className="grid gap-3 sm:grid-cols-2">
              {fields
                .filter((f) => !f.hideInForm && !(editingRow && f.hideOnEdit))
                .map((f) => {
                  const err = getFieldError(f, formData);
                  const showErr = !!err && (touched[f.key] || submitted);
                  const strVal = String(formData[f.key] ?? "");

                  return (
                    <div
                      key={f.key}
                      className={`space-y-1.5 ${f.key === "name" || f.passwordChecklist || f.type === "multiselect" ? "sm:col-span-2" : ""}`}
                    >
                      <Label className="text-xs">
                        {f.label} {f.required && <span className="text-destructive">*</span>}
                      </Label>

                      {f.type === "multiselect" ? (
                        <div className="space-y-2 rounded-lg border border-border/70 bg-muted/20 p-3">
                          <div className="grid grid-cols-2 gap-2">
                            {f.options?.map((opt) => {
                              const currentArr: string[] = Array.isArray(formData[f.key]) ? formData[f.key] : [];
                              const checked = currentArr.includes(opt);
                              return (
                                <label
                                  key={opt}
                                  className="flex cursor-pointer items-center gap-2 rounded-md border border-border/50 bg-background px-2.5 py-1.5 text-xs hover:bg-muted/50"
                                >
                                  <input
                                    type="checkbox"
                                    className="h-3.5 w-3.5 rounded accent-primary"
                                    checked={checked}
                                    onChange={(e) => {
                                      const next = e.target.checked
                                        ? [...currentArr, opt]
                                        : currentArr.filter((x) => x !== opt);
                                      setTouched((prev) => ({ ...prev, [f.key]: true }));
                                      setFormData({ ...formData, [f.key]: next });
                                    }}
                                  />
                                  <span className="truncate">{f.optionLabels?.[opt] || opt}</span>
                                </label>
                              );
                            })}
                          </div>
                          {f.helperText && (
                            <p className="text-[11px] text-muted-foreground">{f.helperText}</p>
                          )}
                        </div>
                      ) : f.type === "select" ? (
                        <select
                          disabled={f.readonly}
                          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
                          value={formData[f.key] || ""}
                          onChange={(e) => {
                            setTouched((prev) => ({ ...prev, [f.key]: true }));
                            setFormData({ ...formData, [f.key]: e.target.value });
                          }}
                        >
                          {f.options?.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Input
                          type={f.type || "text"}
                          autoComplete={f.type === "password" ? "new-password" : "off"}
                          disabled={f.readonly}
                          placeholder={f.placeholder || f.label}
                          className={`h-9 text-xs disabled:opacity-50 ${showErr ? "border-rose-500 focus-visible:ring-rose-500" : ""}`}
                          value={formData[f.key] ?? ""}
                          onBlur={() => setTouched((prev) => ({ ...prev, [f.key]: true }))}
                          onChange={(e) => {
                            setTouched((prev) => ({ ...prev, [f.key]: true }));
                            setFormData({ ...formData, [f.key]: e.target.value });
                          }}
                        />
                      )}

                      {showErr && <p className="text-[11px] font-medium text-rose-600">{err}</p>}

                      {f.passwordChecklist && (
                        <div className="space-y-1.5 rounded-lg border bg-muted/30 p-2.5 text-[11px]">
                          {strVal.length === 0 && (
                            <p className="text-muted-foreground">
                              {t("shell_ext.pw_blank_hint")}
                            </p>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1">
                            {(isAdminPasswordRole(formData.role_code) ? ADMIN_PASSWORD_RULES : USER_PASSWORD_RULES).map((rule) => {
                              const ok = strVal.length > 0 && rule.test(strVal);
                              const label = rule.labelKey.startsWith("shell_ext.") ? t(rule.labelKey) : rule.labelKey;
                              return (
                                <div
                                  key={rule.labelKey}
                                  className={`flex items-center gap-1.5 ${
                                    strVal.length === 0
                                      ? "text-muted-foreground"
                                      : ok
                                        ? "text-emerald-600"
                                        : "text-rose-600"
                                  }`}
                                >
                                  {ok ? (
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                  ) : (
                                    <XCircle className="h-3.5 w-3.5 shrink-0 opacity-70" />
                                  )}
                                  <span>{label}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsCreateOpen(false);
                  setEditingRow(null);
                }}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" size="sm">
                {editingRow ? t("shell_ext.save_changes") : t("common.add")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
