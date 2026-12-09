import { printHtml } from "@/lib/print";
import { getSession } from "@/lib/auth";
import type {
  FormSection,
  TenantFormSubmission,
  TenantFormTemplate,
} from "@/components/builder/types";

function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Auto-PDF generator for any dynamic Form Builder template or submitted record.
 */
export function printDynamicFormPdf(
  template: Pick<TenantFormTemplate, "form_code" | "title" | "version" | "issue_date" | "schema_json">,
  submission?: Partial<TenantFormSubmission> | null,
) {
  const session = getSession();
  const activeMembership =
    session?.memberships?.find((m) => m.tenant_id === session.activeTenantId) ||
    session?.memberships?.[0];
  const companyName =
    activeMembership?.tenant_name || "DOANH NGHIỆP ÁP DỤNG ISO 22000:2018";
  const schema = submission?.schema_snapshot_json || template.schema_json || {};
  const values = submission?.values_json || {};
  const sections: FormSection[] =
    schema.sections && schema.sections.length > 0
      ? schema.sections
      : [{ id: "default", title: "Nội dung ghi nhận", fields: schema.fields || [] }];

  const sectionsHtml = sections
    .map((sec) => {
      const blocks = (sec.fields || [])
        .map((field) => {
          const val = values[field.name];
          if (field.type === "TABLE") {
            const cols = field.columns || [];
            const rows: Record<string, any>[] =
              Array.isArray(val) && val.length > 0
                ? val
                : [{}, {}, {}];
            const headCells = cols
              .map(
                (c) =>
                  `<th style="border:1px solid #334155;padding:6px;background:#f1f5f9;font-size:11px;text-align:left;">${esc(c.label)}${c.unit ? ` (${esc(c.unit)})` : ""}</th>`,
              )
              .join("");
            const bodyRows = rows
              .map(
                (r, idx) =>
                  `<tr><td style="border:1px solid #cbd5e1;padding:6px;text-align:center;font-size:11px;">${idx + 1}</td>${cols
                    .map(
                      (c) =>
                        `<td style="border:1px solid #cbd5e1;padding:6px;font-size:11px;">${esc(r?.[c.name] ?? "")}</td>`,
                    )
                    .join("")}</tr>`,
              )
              .join("");
            return `
              <div style="margin-top:8px;">
                <div style="font-size:11px;font-weight:700;margin-bottom:4px;">${esc(field.label)}</div>
                <table style="width:100%;border-collapse:collapse;">
                  <thead><tr><th style="border:1px solid #334155;padding:6px;background:#f1f5f9;width:36px;text-align:center;font-size:11px;">TT</th>${headCells}</tr></thead>
                  <tbody>${bodyRows}</tbody>
                </table>
              </div>`;
          }

          if (field.type === "DAILY_MATRIX") {
            const items = field.options || ["Hạng mục kiểm tra"];
            const matrixObj = (val && typeof val === "object" ? val : {}) as Record<string, string>;
            const dayHeaders = Array.from({ length: 31 }, (_, i) => `<th style="border:1px solid #334155;padding:2px;font-size:9px;text-align:center;">${i + 1}</th>`).join("");
            const itemRows = items
              .map((lbl, idx) => {
                const cells = Array.from({ length: 31 }, (_, i) => {
                  const mark = matrixObj[`${idx}_d${i + 1}`] || "";
                  return `<td style="border:1px solid #cbd5e1;padding:2px;font-size:9px;text-align:center;">${esc(mark)}</td>`;
                }).join("");
                return `<tr><td style="border:1px solid #cbd5e1;padding:4px;font-size:10px;">${esc(lbl)}</td>${cells}</tr>`;
              })
              .join("");
            return `
              <div style="margin-top:8px;">
                <div style="font-size:11px;font-weight:700;margin-bottom:4px;">${esc(field.label)}</div>
                <table style="width:100%;border-collapse:collapse;">
                  <thead><tr><th style="border:1px solid #334155;padding:4px;background:#f1f5f9;font-size:10px;text-align:left;">Hạng mục</th>${dayHeaders}</tr></thead>
                  <tbody>${itemRows}</tbody>
                </table>
              </div>`;
          }

          if (field.type === "SIGNATURE") {
            return `<div style="display:inline-block;width:31%;vertical-align:top;text-align:center;margin-top:14px;">
              <div style="font-size:11px;font-weight:700;text-transform:uppercase;">${esc(field.label)}</div>
              <div style="font-size:10px;color:#64748b;margin-top:2px;">(Ký, ghi rõ họ tên)</div>
              <div style="margin-top:34px;font-size:11px;font-weight:700;">${esc(val || "")}</div>
            </div>`;
          }

          const displayVal =
            typeof val === "boolean" ? (val ? "Đạt" : "Không đạt") : val ?? "....................";
          return `<div style="display:flex;justify-content:space-between;border-bottom:1px dashed #cbd5e1;padding:5px 0;font-size:12px;">
            <span style="font-weight:600;color:#334155;">${esc(field.label)}:</span>
            <span style="font-weight:700;color:#0f172a;">${esc(displayVal)}${field.unit ? ` ${esc(field.unit)}` : ""}</span>
          </div>`;
        })
        .join("");

      return `
        <div style="margin-top:14px;">
          ${sec.title ? `<div style="font-size:12px;font-weight:800;color:#065f46;text-transform:uppercase;border-bottom:1.5px solid #059669;padding-bottom:3px;margin-bottom:6px;">${esc(sec.title)}</div>` : ""}
          ${blocks}
        </div>`;
    })
    .join("");

  const html = `
    <div style="font-family:Arial,sans-serif;color:#0f172a;padding:12px;">
      <table style="width:100%;border-collapse:collapse;margin-bottom:12px;">
        <tr>
          <td style="border:1px solid #334155;padding:8px;width:30%;font-weight:800;font-size:12px;">${esc(companyName)}</td>
          <td style="border:1px solid #334155;padding:8px;width:45%;text-align:center;font-weight:800;font-size:14px;text-transform:uppercase;">
            ${esc(template.form_code)} — ${esc(template.title)}
          </td>
          <td style="border:1px solid #334155;padding:8px;width:25%;font-size:11px;">
            <div><b>Mã hiệu:</b> ${esc(template.form_code)}</div>
            <div><b>Phiên bản:</b> ${esc(template.version || "1.0")}</div>
            <div><b>Ban hành:</b> ${esc(template.issue_date || "2026")}</div>
          </td>
        </tr>
      </table>
      ${submission?.submitted_at ? `<div style="font-size:11px;color:#475569;margin-bottom:8px;">Người nộp: <b>${esc(submission.submitted_by_name || "-")}</b> · Trạng thái: <b>${esc(submission.overall_status || "SUBMITTED")}</b> · Thời gian: ${esc(new Date(submission.submitted_at).toLocaleString("vi-VN"))}</div>` : ""}
      ${sectionsHtml}
    </div>`;

  const hasWideTable = sections.some((s) =>
    (s.fields || []).some(
      (f) => f.type === "DAILY_MATRIX" || (f.type === "TABLE" && (f.columns?.length || 0) >= 6),
    ),
  );
  printHtml(html, `${template.form_code}_${template.title}.pdf`, hasWideTable ? "landscape" : "portrait");
}
