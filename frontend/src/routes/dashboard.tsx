import { createFileRoute } from "@tanstack/react-router";
import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { getActiveTenantBranding } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { PlatformTenantGate } from "@/components/PlatformTenantGate";
import { AlertsControlCenterTab, PilotReportTab } from "@/components/dashboard/AlertsAndPilotTabs";
import { useTranslation } from "react-i18next";
import {
  ShieldCheck,
  ClipboardCheck,
  AlertTriangle,
  FileText,
  TrendingUp,
  Calendar,
  Sparkles,
  RefreshCw,
  Plus,
  Printer,
  FileDown,
  Award,
  Layers,
  Search,
  Send,
  Workflow,
  Flame,
  Truck,
  Sliders,
  X,
  Bot,
  Target,
  Users,
  BellRing,
  BarChart3,
  Activity,
  AlertCircle,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/EmptyState";
import { ModuleGuideModal } from "@/components/ModuleGuideModal";
import api from "@/lib/api";
import { initCached, isCached, getCachedApi } from "@/lib/apiCache";
import { printHtml } from "@/lib/print";
import { useOrgData } from "@/lib/departments";
import { toast } from "sonner";

export const Route = createFileRoute("/dashboard")({
  head: () => ({ meta: [{ title: "Trung Tâm Điều Hành FSMS – WCERT ISO 22000" }] }),
  component: () => (
    <AppShell module="dashboard">
      <PlatformTenantGate moduleKey="dashboard">
        <ExecutiveDashboard />
      </PlatformTenantGate>
    </AppShell>
  ),
});

// ==================== ĐỊNH NGHĨA DỮ LIỆU NGHIỆP VỤ ATTP ====================
interface RadarPillars {
  context_leadership: number;
  planning_haccp: number;
  support_training: number;
  operation_prp: number;
  performance_audit: number;
  improvement_capa: number;
  supply_traceability: number;
}

const RADAR_PILLAR_META: Array<{
  key: keyof RadarPillars;
  labelKey: string;
  point: [number, number];
}> = [
  { key: "context_leadership", labelKey: "dashboard_ext.pillar_context_leadership", point: [120, 20] },
  { key: "planning_haccp", labelKey: "dashboard_ext.pillar_planning_haccp", point: [198, 58] },
  { key: "support_training", labelKey: "dashboard_ext.pillar_support_training", point: [217, 142] },
  { key: "operation_prp", labelKey: "dashboard_ext.pillar_operation_prp", point: [163, 210] },
  { key: "performance_audit", labelKey: "dashboard_ext.pillar_performance_audit", point: [77, 210] },
  { key: "improvement_capa", labelKey: "dashboard_ext.pillar_improvement_capa", point: [23, 142] },
  { key: "supply_traceability", labelKey: "dashboard_ext.pillar_supply_traceability", point: [42, 58] },
];

const radarPoint = ([x, y]: [number, number], percentage: number) => {
  const ratio = Math.max(0, Math.min(100, percentage)) / 100;
  return `${120 + (x - 120) * ratio},${120 + (y - 120) * ratio}`;
};

interface ExecutiveOverviewStats {
  overall_health_score: number;
  health_level: string;
  documents: {
    total_documents: number;
    approved_documents: number;
    pending_documents: number;
    approval_rate: number;
  };
  purchasing_iqc: {
    total_suppliers: number;
    high_risk_suppliers: number;
    total_lots: number;
    approved_lots: number;
    lot_pass_rate: number;
  };
  haccp_ccp: {
    total_ccps: number;
    total_monitoring_logs: number;
    critical_deviations: number;
    warning_logs: number;
    in_control_rate: number;
  };
  prp_hygiene: {
    total_prps: number;
    total_inspections: number;
    compliance_rate: number;
  };
  equipment_calibration: {
    total_equipment: number;
    calibrated_count: number;
    calibration_pass_rate: number;
    maintenance_due_count: number;
  };
  inventory_traceability: {
    total_batches: number;
    quarantined_batches: number;
    retained_samples: number;
  };
  capa_nc: {
    total_ncs: number;
    open_ncs: number;
    critical_ncs: number;
    major_ncs: number;
    total_capas: number;
    verified_effective_capas: number;
    effectiveness_rate: number;
  };
  audit_training_health: {
    total_audits: number;
    total_findings: number;
    audit_conformity_rate: number;
    total_learners: number;
    training_pass_rate: number;
    today_suspended: number;
    today_cleared: number;
  };
  radar_pillars: RadarPillars;
  hazard_trends: {
    biological_pct: number;
    chemical_pct: number;
    physical_pct: number;
    allergen_pct: number;
    monthly_points: number[];
  };
  objectives_summary: {
    total_objectives: number;
    on_track: number;
    achieved: number;
    at_risk: number;
    completion_rate: number;
  };
  total_active_alerts: number;
  critical_alerts_count: number;
}

interface ExecutiveAlertItem {
  alert_id: string;
  category: string;
  severity: string;
  title: string;
  description: string;
  action_url: string;
  timestamp: string;
}

interface QualityObjective {
  objective_id: string;
  objective_code: string;
  metric_name: string;
  clause_reference: string;
  department: string;
  target_year: number;
  target_value: number;
  actual_value: number;
  unit: string;
  status: string;
  action_plan?: string;
  responsible_person: string;
}

interface ManagementReview {
  review_id: string;
  review_code: string;
  title: string;
  meeting_date: string;
  chairperson_name: string;
  secretary_name: string;
  participants: Array<{ name: string; role: string; dept: string; attendance: string }>;
  scope_and_inputs: Record<string, string>;
  meeting_minutes: string;
  decisions_and_actions: Array<{
    action_id: string;
    decision_text: string;
    assigned_to: string;
    deadline: string;
    resources_allocated: string;
    status: string;
  }>;
  status: string;
}

function ExecutiveDashboard() {
  const { t } = useTranslation();
  const { departments, users, userNames } = useOrgData();
  const [activeTab, setActiveTab] = useState<
    "overview" | "objectives" | "reviews" | "alerts" | "pilot" | "ai_studio"
  >("overview");
  const [stats, setStats] = useState<ExecutiveOverviewStats | null>(() =>
    initCached("/dashboard/overview-stats", null),
  );
  const [hoveredRadarPillar, setHoveredRadarPillar] = useState<{
    label: string;
    value: number;
  } | null>(null);
  const [alerts, setAlerts] = useState<ExecutiveAlertItem[]>(() =>
    initCached("/dashboard/executive-alerts", []),
  );
  const [objectives, setObjectives] = useState<QualityObjective[]>(() =>
    initCached("/dashboard/quality-objectives", []),
  );
  const [reviews, setReviews] = useState<ManagementReview[]>(() =>
    initCached("/dashboard/management-reviews", []),
  );
  const [selectedReview, setSelectedReview] = useState<ManagementReview | null>(() => {
    const cached = getCachedApi<ManagementReview[]>("/dashboard/management-reviews");
    return cached && cached.length > 0 ? cached[0] : null;
  });
  const [loading, setLoading] = useState(() => !isCached("/dashboard/overview-stats"));

  const radarValues = RADAR_PILLAR_META.map((pillar) => ({
    ...pillar,
    label: t(pillar.labelKey),
    value: stats?.radar_pillars[pillar.key] ?? 0,
  }));
  const radarDataPoints = radarValues
    .map((pillar) => radarPoint(pillar.point, pillar.value))
    .join(" ");

  // Cửa sổ biểu mẫu & lưu đồ
  const [showAddObjectiveModal, setShowAddObjectiveModal] = useState(false);
  const [showAddReviewModal, setShowAddReviewModal] = useState(false);
  const [showWorkflowModal, setShowWorkflowModal] = useState(false);

  // Trợ lý trí tuệ nhân tạo chuyên ngành ATTP
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastResult, setForecastResult] = useState<any>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportResult, setReportResult] = useState<any>(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatQuestion, setChatQuestion] = useState("");
  const [chatHistory, setChatHistory] = useState<
    Array<{ role: "user" | "ai"; text: string; citations?: any[] }>
  >([]);

  // Biểu mẫu tạo mới mục tiêu chất lượng
  const [newObjCode, setNewObjCode] = useState("");
  const [newObjMetric, setNewObjMetric] = useState("");
  const [newObjClause, setNewObjClause] = useState("Mục tiêu ATTP & Vận hành");
  const [newObjDept, setNewObjDept] = useState("Phòng Sản xuất & Chế biến");
  const [newObjTarget, setNewObjTarget] = useState(100.0);
  const [newObjActual, setNewObjActual] = useState(0.0);
  const [newObjUnit, setNewObjUnit] = useState("%");
  const [newObjStatus, setNewObjStatus] = useState("ON_TRACK");
  const [newObjAction, setNewObjAction] = useState("");
  const [newObjPerson, setNewObjPerson] = useState("Trưởng Ban ISO");

  // Biểu mẫu tạo mới biên bản xem xét lãnh đạo
  const [newRevCode, setNewRevCode] = useState("");
  const [newRevTitle, setNewRevTitle] = useState("");
  const [newRevDate, setNewRevDate] = useState(new Date().toISOString().split("T")[0]);
  const [newRevChair, setNewRevChair] = useState("Tổng Giám Đốc Trần Văn Hùng");
  const [newRevSec, setNewRevSec] = useState("Trưởng Ban ISO Nguyễn Văn An");
  const [newRevMinutes, setNewRevMinutes] = useState("");

  const loadData = async () => {
    setLoading(true);
    try {
      const [statsRes, alertsRes, objsRes, revsRes] = await Promise.all([
        api.get<ExecutiveOverviewStats>("/dashboard/overview-stats"),
        api.get<ExecutiveAlertItem[]>("/dashboard/executive-alerts"),
        api.get<QualityObjective[]>("/dashboard/quality-objectives"),
        api.get<ManagementReview[]>("/dashboard/management-reviews"),
      ]);
      setStats(statsRes.data);
      setAlerts(alertsRes.data);
      setObjectives(objsRes.data);
      setReviews(revsRes.data);
      if (revsRes.data.length > 0 && !selectedReview) {
        setSelectedReview(revsRes.data[0]);
      }
    } catch (err) {
      console.error("Lỗi khi tải dữ liệu trung tâm điều hành:", err);
    } finally {
      setLoading(false);
    }
  };

  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateObjective = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post("/dashboard/quality-objectives", {
        objective_code: newObjCode,
        metric_name: newObjMetric,
        clause_reference: newObjClause,
        department: newObjDept,
        target_year: 2026,
        target_value: Number(newObjTarget),
        actual_value: Number(newObjActual),
        unit: newObjUnit,
        status: newObjStatus,
        action_plan: newObjAction,
        responsible_person: newObjPerson,
      });
      setShowAddObjectiveModal(false);
      await loadData();
      toast.success(t("dashboard_ext.toast_obj_created"));
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("dashboard_ext.toast_obj_error"));
    }
  };

  const handleCreateReview = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post<ManagementReview>("/dashboard/management-reviews", {
        review_code: newRevCode,
        title: newRevTitle,
        meeting_date: newRevDate,
        chairperson_name: newRevChair,
        secretary_name: newRevSec,
        participants: [
          { name: newRevChair, role: "Tổng Giám Đốc", dept: "Ban Giám Đốc", attendance: "CÓ MẶT" },
          { name: newRevSec, role: "Trưởng Ban ISO", dept: "Phòng QA", attendance: "CÓ MẶT" },
        ],
        scope_and_inputs: {
          audit_summary: "Đánh giá nội bộ đạt 92% tuân thủ, không có sai lỗi nghiêm trọng.",
          customer_feedback: "Không ghi nhận khiếu nại về an toàn thực phẩm.",
          ccp_prp_status: "100% điểm kiểm soát tới hạn CCP trong ngưỡng an toàn.",
        },
        meeting_minutes:
          newRevMinutes ||
          "Cuộc họp diễn ra nghiêm túc, hệ thống FSMS duy trì tính phù hợp và hiệu lực cao.",
        decisions_and_actions: [
          {
            action_id: "ACT-01",
            decision_text: "Tiếp tục duy trì hệ thống kiểm soát theo tiêu chuẩn ISO 22000:2018.",
            assigned_to: "Ban ISO",
            deadline: "2026-12-31",
            resources_allocated: "Ngân sách thường niên",
            status: "IN_PROGRESS",
          },
        ],
        status: "APPROVED",
      });
      setShowAddReviewModal(false);
      await loadData();
      setSelectedReview(res.data);
      toast.success(t("dashboard_ext.toast_rev_created"));
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("dashboard_ext.toast_rev_error"));
    }
  };

  // ==================== TRỢ LÝ TRÍ TUỆ NHÂN TẠO ATTP ====================
  const runAuditForecast = async () => {
    setForecastLoading(true);
    try {
      const res = await api.post("/dashboard/ai/audit-readiness-forecast", {
        target_standard: "ISO 22000:2018",
      });
      setForecastResult(res.data);
      toast.success(t("dashboard_ext.toast_forecast_success"));
    } catch (err) {
      console.error(err);
      toast.error(t("dashboard_ext.toast_forecast_error"));
    } finally {
      setForecastLoading(false);
    }
  };

  const runGenerateReport = async () => {
    setReportLoading(true);
    try {
      const res = await api.post("/dashboard/ai/generate-management-review-report", {
        review_period: "Quý 1/2026",
      });
      setReportResult(res.data);
      toast.success(t("dashboard_ext.toast_report_success"));
    } catch (err) {
      console.error(err);
      toast.error(t("dashboard_ext.toast_report_error"));
    } finally {
      setReportLoading(false);
    }
  };

  const runChatAdvisor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatQuestion.trim()) return;
    const q = chatQuestion;
    setChatHistory((prev) => [...prev, { role: "user", text: q }]);
    setChatQuestion("");
    setChatLoading(true);
    try {
      const res = await api.post("/dashboard/ai/query-fsms-insights", {
        question: q,
      });
      setChatHistory((prev) => [
        ...prev,
        { role: "ai", text: res.data.answer, citations: res.data.data_citations },
      ]);
    } catch (err) {
      console.error(err);
      setChatHistory((prev) => [
        ...prev,
        { role: "ai", text: t("dashboard_ext.chat_error") },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  // ==================== IN ẤN BIỂU MẪU CHUẨN ISO (BM-MR-01) ====================
  const triggerPrintManagementReview = (review: ManagementReview) => {
    const html = `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <title>${t("dashboard_ext.print_title")} – ${review.review_code}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm 15mm; }
    body { font-family: 'Times New Roman', Times, serif; font-size: 11pt; line-height: 1.4; color: #111; margin: 0; padding: 0; }
    .header-table { width: 100%; border-collapse: collapse; margin-bottom: 15px; border: 2px solid #000; }
    .header-table td { padding: 6px 10px; border: 1px solid #000; vertical-align: middle; }
    .logo-cell { width: 90px; text-align: center; }
    .company-title { font-size: 10.5pt; font-weight: bold; text-transform: uppercase; margin: 0; }
    .company-sub { font-size: 9pt; color: #333; margin: 2px 0 0 0; }
    .doc-title { font-size: 13pt; font-weight: bold; text-align: center; text-transform: uppercase; margin: 0; color: #004d40; }
    .doc-meta { font-size: 9pt; text-align: right; }
    .info-grid { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    .info-grid td { padding: 4px 6px; font-size: 10.5pt; }
    .info-label { font-weight: bold; width: 25%; }
    .section-title { font-size: 11.5pt; font-weight: bold; text-transform: uppercase; background: #e0f2f1; padding: 5px 8px; border-left: 4px solid #00695c; margin: 12px 0 6px 0; }
    .data-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    .data-table th, .data-table td { border: 1px solid #000; padding: 5px 8px; font-size: 10pt; text-align: left; }
    .data-table th { background-color: #f2f2f2; font-weight: bold; text-align: center; }
    .sign-table { width: 100%; margin-top: 25px; border-collapse: collapse; page-break-inside: avoid; }
    .sign-table td { text-align: center; vertical-align: top; width: 50%; padding: 0 10px; font-size: 10.5pt; }
    .sign-role { font-weight: bold; text-transform: uppercase; margin-bottom: 50px; }
    .sign-name { font-weight: bold; }
    .footer-note { margin-top: 20px; font-size: 8.5pt; color: #666; text-align: center; border-top: 1px dashed #aaa; padding-top: 5px; }
  </style>
</head>
<body>
  <table class="header-table">
    <tr>
      <td class="logo-cell" rowspan="2">
        <img src="/logo.png" alt="${getActiveTenantBranding().code}" style="height: 48px; object-fit: contain;" onerror="this.style.display='none'" />
        <div style="font-weight: bold; font-size: 11pt; color: #00695c; margin-top: 2px;">${getActiveTenantBranding().code}</div>
      </td>
      <td>
        <div class="company-title">${getActiveTenantBranding().name.toUpperCase()}</div>
        <div class="company-sub">${t("dashboard_ext.print_company_sub")}</div>
      </td>
      <td class="doc-meta" style="width: 140px;">
        <div><b>${t("dashboard_ext.print_form_code")}</b> BM-MR-01</div>
        <div><b>${t("dashboard_ext.print_issue_no")}</b> 02</div>
        <div><b>${t("dashboard_ext.print_page")}</b> 1/1</div>
      </td>
    </tr>
    <tr>
      <td colspan="2">
        <div class="doc-title">${t("dashboard_ext.print_doc_title")}</div>
        <div style="text-align: center; font-size: 9.5pt; font-style: italic;">${t("dashboard_ext.print_doc_sub")}</div>
      </td>
    </tr>
  </table>

  <table class="info-grid">
    <tr>
      <td class="info-label">${t("dashboard_ext.print_meeting_code")}</td>
      <td><b>${review.review_code}</b></td>
      <td class="info-label">${t("dashboard_ext.print_meeting_date")}</td>
      <td><b>${review.meeting_date}</b></td>
    </tr>
    <tr>
      <td class="info-label">${t("dashboard_ext.print_chairperson")}</td>
      <td>${review.chairperson_name}</td>
      <td class="info-label">${t("dashboard_ext.print_secretary")}</td>
      <td>${review.secretary_name}</td>
    </tr>
    <tr>
      <td class="info-label">${t("dashboard_ext.print_scope_title")}</td>
      <td colspan="3">${review.title}</td>
    </tr>
    <tr>
      <td class="info-label">${t("dashboard_ext.print_participants")}</td>
      <td colspan="3">${review.participants?.map((p) => `${p.name} (${p.role})`).join("; ") || t("dashboard_ext.print_participants_default")}</td>
    </tr>
  </table>

  <div class="section-title">${t("dashboard_ext.print_sec1_title")}</div>
  <table class="data-table">
    <thead>
      <tr>
        <th style="width: 5%;">${t("dashboard_ext.print_col_no")}</th>
        <th style="width: 30%;">${t("dashboard_ext.print_col_input")}</th>
        <th>${t("dashboard_ext.print_col_summary")}</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td style="text-align: center;">1</td>
        <td><b>${t("dashboard_ext.print_in1_label")}</b></td>
        <td>${review.scope_and_inputs?.audit_summary || review.scope_and_inputs?.audit_results || t("dashboard_ext.print_in1_default")}</td>
      </tr>
      <tr>
        <td style="text-align: center;">2</td>
        <td><b>${t("dashboard_ext.print_in2_label")}</b></td>
        <td>${review.scope_and_inputs?.customer_feedback || t("dashboard_ext.print_in2_default")}</td>
      </tr>
      <tr>
        <td style="text-align: center;">3</td>
        <td><b>${t("dashboard_ext.print_in3_label")}</b></td>
        <td>${review.scope_and_inputs?.ccp_prp_status || review.scope_and_inputs?.ccp_prp_performance || t("dashboard_ext.print_in3_default")}</td>
      </tr>
      <tr>
        <td style="text-align: center;">4</td>
        <td><b>${t("dashboard_ext.print_in4_label")}</b></td>
        <td>${review.scope_and_inputs?.capa_effectiveness || t("dashboard_ext.print_in4_default")}</td>
      </tr>
      <tr>
        <td style="text-align: center;">5</td>
        <td><b>${t("dashboard_ext.print_in5_label")}</b></td>
        <td>${review.scope_and_inputs?.supplier_performance || review.scope_and_inputs?.supplier_status || t("dashboard_ext.print_in5_default")}</td>
      </tr>
      <tr>
        <td style="text-align: center;">6</td>
        <td><b>${t("dashboard_ext.print_in6_label")}</b></td>
        <td>${review.scope_and_inputs?.resource_needs || review.scope_and_inputs?.resource_adequacy || t("dashboard_ext.print_in6_default")}</td>
      </tr>
    </tbody>
  </table>

  <div class="section-title">${t("dashboard_ext.print_sec2_title")}</div>
  <div style="font-size: 10pt; line-height: 1.5; white-space: pre-line; border: 1px solid #ccc; padding: 8px; margin-bottom: 12px; background: #fafafa;">
    ${review.meeting_minutes}
  </div>

  <div class="section-title">${t("dashboard_ext.print_sec3_title")}</div>
  <table class="data-table">
    <thead>
      <tr>
        <th style="width: 5%;">${t("dashboard_ext.print_col_no")}</th>
        <th>${t("dashboard_ext.print_col_dec_text")}</th>
        <th style="width: 20%;">${t("dashboard_ext.print_col_dec_person")}</th>
        <th style="width: 15%;">${t("dashboard_ext.print_col_dec_deadline")}</th>
        <th style="width: 15%;">${t("dashboard_ext.print_col_dec_resources")}</th>
      </tr>
    </thead>
    <tbody>
      ${
        review.decisions_and_actions?.length
          ? review.decisions_and_actions
              .map(
                (d, idx) => `
        <tr>
          <td style="text-align: center;">${idx + 1}</td>
          <td>${d.decision_text}</td>
          <td>${d.assigned_to}</td>
          <td style="text-align: center;">${d.deadline}</td>
          <td style="text-align: center;">${d.resources_allocated || t("dashboard_ext.print_budget_default")}</td>
        </tr>`,
              )
              .join("")
          : `<tr><td colspan="5" style="text-align: center; color: #666;">${t("dashboard_ext.print_no_decisions")}</td></tr>`
      }
    </tbody>
  </table>

  <table class="sign-table">
    <tr>
      <td>
        <div class="sign-role">${t("dashboard_ext.print_sign_secretary")}</div>
        <div class="sign-name">${review.secretary_name}</div>
      </td>
      <td>
        <div class="sign-role">${t("dashboard_ext.print_sign_chair")}</div>
        <div class="sign-name">${review.chairperson_name}</div>
      </td>
    </tr>
  </table>

  <div class="footer-note">
    ${t("dashboard_ext.print_footer_note")}
  </div>
</body>
</html>
    `;
    printHtml(html);
  };

  return (
    <div className="space-y-4 sm:space-y-6 max-w-full overflow-x-hidden">
      {/* Header & Main Actions */}
      <div className="flex flex-col gap-3 sm:gap-4 md:flex-row md:items-center md:justify-between">
        <PageHeader
          title={t("pages.dashboard.title")}
          description={t("pages.dashboard.description")}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowGuide(true)}
            className="gap-1.5 text-xs w-full sm:w-auto border border-emerald-400/80 bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 font-bold shadow-sm transition-all duration-150"
          >
            <BookOpen className="h-3.5 w-3.5 transition-colors" /> {t("dashboard.guide_btn")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowWorkflowModal(true)}
            className="gap-1.5 text-xs w-full sm:w-auto border border-purple-400/80 bg-purple-50 text-purple-800 hover:bg-purple-600 hover:text-white hover:border-purple-600 font-bold shadow-sm transition-all duration-150"
          >
            <Workflow className="h-3.5 w-3.5 transition-colors" /> {t("dashboard.workflow_btn")}
          </Button>
          <Button
            size="sm"
            onClick={() => setShowAddObjectiveModal(true)}
            className="gap-1.5 text-xs w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm"
          >
            <Target className="h-3.5 w-3.5" /> {t("dashboard.new_objective_btn")}
          </Button>
          {selectedReview && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => triggerPrintManagementReview(selectedReview)}
              className="gap-1.5 text-xs border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white font-semibold shadow-sm transition-all duration-150 w-full sm:w-auto"
            >
              <FileDown className="h-3.5 w-3.5 transition-colors" /> {t("dashboard.export_pdf_btn")}
            </Button>
          )}
        </div>
      </div>

      {/* 5 Hero KPI Scorecards */}
      <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-5">
        {/* Card 1: FSMS Health Score */}
        <div className="rounded-2xl border border-slate-200 bg-card/90 p-4 shadow-sm backdrop-blur transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-bold text-slate-800 uppercase tracking-wider">
              {t("dashboard.kpi_fsms")}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] sm:text-[11px] font-bold ${
                stats?.health_level === "EXCELLENT"
                  ? "bg-emerald-500/10 text-emerald-700"
                  : stats?.health_level === "GOOD"
                    ? "bg-emerald-500/10 text-emerald-700"
                    : stats?.health_level === "PENDING_DATA" ||
                        (stats?.overall_health_score ?? 0) === 0
                      ? "bg-slate-200 text-slate-800"
                      : "bg-amber-500/10 text-amber-700"
              }`}
            >
              {stats?.health_level === "EXCELLENT"
                ? t("dashboard.kpi_excellent")
                : stats?.health_level === "GOOD"
                  ? t("dashboard.kpi_good")
                  : stats?.health_level === "PENDING_DATA" ||
                      (stats?.overall_health_score ?? 0) === 0
                    ? t("dashboard.kpi_pending")
                    : t("dashboard.kpi_attention")}
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {stats?.overall_health_score ?? 0}%
            </span>
            {(stats?.overall_health_score ?? 0) > 0 ? (
              <span className="text-xs text-emerald-700 font-bold flex items-center">
                <TrendingUp className="h-3 w-3 mr-0.5" /> {t("dashboard.kpi_operating")}
              </span>
            ) : (
              <span className="text-xs text-slate-600 font-semibold">{t("dashboard.kpi_no_data")}</span>
            )}
          </div>
          <div className="mt-1.5 text-[11px] sm:text-xs text-slate-700 font-medium">
            {t("dashboard.kpi_integrated")}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full bg-gradient-to-r from-emerald-600 to-teal-500"
              style={{ width: `${stats?.overall_health_score ?? 0}%` }}
            />
          </div>
        </div>

        {/* Card 2: HACCP & CCP Control */}
        <div className="rounded-2xl border border-slate-200 bg-card/90 p-4 shadow-sm backdrop-blur transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-bold text-slate-800 uppercase tracking-wider">
              {t("dashboard.kpi_ccp")}
            </span>
            <div className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-500/10 text-emerald-700">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {stats?.haccp_ccp.in_control_rate ?? 0}%
            </span>
            <span className="text-xs text-slate-700 font-bold">{t("dashboard.kpi_safe")}</span>
          </div>
          <div className="mt-1.5 text-[11px] sm:text-xs text-slate-700 font-medium">
            {t("dashboard.kpi_ccp_sub", {
              ccps: stats?.haccp_ccp.total_ccps ?? 0,
              devs: stats?.haccp_ccp.critical_deviations ?? 0,
            })}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full bg-emerald-600"
              style={{ width: `${stats?.haccp_ccp.in_control_rate ?? 0}%` }}
            />
          </div>
        </div>

        {/* Card 3: CAPA & NC Effectiveness */}
        <div className="rounded-2xl border border-slate-200 bg-card/90 p-4 shadow-sm backdrop-blur transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-bold text-slate-800 uppercase tracking-wider">
              {t("dashboard.kpi_capa")}
            </span>
            <div className="grid h-7 w-7 place-items-center rounded-lg bg-amber-500/10 text-amber-700">
              <Award className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {stats?.capa_nc.effectiveness_rate ?? 0}%
            </span>
            <span className="text-xs text-slate-700 font-bold">{t("dashboard.kpi_verified")}</span>
          </div>
          <div className="mt-1.5 text-[11px] sm:text-xs text-slate-700 font-medium">
            {t("dashboard.kpi_capa_sub", { count: stats?.capa_nc.total_capas ?? 0 })}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full bg-amber-600"
              style={{ width: `${stats?.capa_nc.effectiveness_rate ?? 0}%` }}
            />
          </div>
        </div>

        {/* Card 4: PRP Hygiene Compliance */}
        <div className="rounded-2xl border border-slate-200 bg-card/90 p-4 shadow-sm backdrop-blur transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-bold text-slate-800 uppercase tracking-wider">
              {t("dashboard.kpi_prp")}
            </span>
            <div className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-500/10 text-emerald-700">
              <ClipboardCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {stats?.prp_hygiene.compliance_rate ?? 0}%
            </span>
            <span className="text-xs text-slate-700 font-bold">GMP/SSOP</span>
          </div>
          <div className="mt-1.5 text-[11px] sm:text-xs text-slate-700 font-medium">
            {t("dashboard.kpi_prp_sub", { count: stats?.prp_hygiene.total_prps ?? 0 })}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full bg-emerald-600"
              style={{ width: `${stats?.prp_hygiene.compliance_rate ?? 0}%` }}
            />
          </div>
        </div>

        {/* Card 5: Training & Health Compliance */}
        <div className="rounded-2xl border border-slate-200 bg-card/90 p-4 shadow-sm backdrop-blur transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-bold text-slate-800 uppercase tracking-wider">
              {t("dashboard.kpi_training")}
            </span>
            <div className="grid h-7 w-7 place-items-center rounded-lg bg-sky-500/10 text-sky-700">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {stats?.audit_training_health.training_pass_rate ?? 0}%
            </span>
            <span className="text-xs text-slate-700 font-bold">{t("dashboard.kpi_exam")}</span>
          </div>
          <div className="mt-1.5 text-[11px] sm:text-xs text-slate-700 font-medium">
            {t("dashboard.kpi_training_sub", {
              count: stats?.audit_training_health.total_learners ?? 0,
            })}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full bg-sky-600"
              style={{ width: `${stats?.audit_training_health.training_pass_rate ?? 0}%` }}
            />
          </div>
        </div>
      </div>

      {/* Interactive Tabs Header - Responsive Scrollable on Mobile */}
      <div className="flex border-b border-border/80 text-xs sm:text-sm font-medium overflow-x-auto whitespace-nowrap scrollbar-none gap-1 sm:gap-2">
        <button
          onClick={() => setActiveTab("overview")}
          className={`flex items-center gap-1.5 sm:gap-2 border-b-2 px-3 sm:px-4 py-2.5 sm:py-3 transition shrink-0 ${
            activeTab === "overview"
              ? "border-emerald-600 text-emerald-800 font-black"
              : "border-transparent text-slate-700 font-bold hover:text-slate-900"
          }`}
        >
          <Activity className="h-4 w-4" /> {t("dashboard.tab_overview")}
        </button>
        <button
          onClick={() => setActiveTab("objectives")}
          className={`flex items-center gap-1.5 sm:gap-2 border-b-2 px-3 sm:px-4 py-2.5 sm:py-3 transition shrink-0 ${
            activeTab === "objectives"
              ? "border-emerald-600 text-emerald-800 font-black"
              : "border-transparent text-slate-700 font-bold hover:text-slate-900"
          }`}
        >
          <Target className="h-4 w-4" /> {t("dashboard_ext.tab_objectives")}
          <span className="rounded-full bg-slate-200 text-slate-800 font-bold px-1.5 py-0.5 text-[10px] sm:text-xs">
            {objectives.length}
          </span>
        </button>
        <button
          onClick={() => setActiveTab("reviews")}
          className={`flex items-center gap-1.5 sm:gap-2 border-b-2 px-3 sm:px-4 py-2.5 sm:py-3 transition shrink-0 ${
            activeTab === "reviews"
              ? "border-emerald-600 text-emerald-800 font-black"
              : "border-transparent text-slate-700 font-bold hover:text-slate-900"
          }`}
        >
          <Calendar className="h-4 w-4" /> {t("dashboard_ext.tab_reviews")}
          <span className="rounded-full bg-slate-200 text-slate-800 font-bold px-1.5 py-0.5 text-[10px] sm:text-xs">
            {reviews.length}
          </span>
        </button>
        <button
          onClick={() => setActiveTab("alerts")}
          className={`flex items-center gap-1.5 sm:gap-2 border-b-2 px-3 sm:px-4 py-2.5 sm:py-3 transition shrink-0 ${
            activeTab === "alerts"
              ? "border-emerald-600 text-emerald-800 font-black"
              : "border-transparent text-slate-700 font-bold hover:text-slate-900"
          }`}
        >
          <BellRing className="h-4 w-4 text-rose-500" /> {t("dashboard_ext.tab_alerts")}
        </button>
        <button
          onClick={() => setActiveTab("pilot")}
          className={`flex items-center gap-1.5 sm:gap-2 border-b-2 px-3 sm:px-4 py-2.5 sm:py-3 transition shrink-0 ${
            activeTab === "pilot"
              ? "border-emerald-600 text-emerald-800 font-black"
              : "border-transparent text-slate-700 font-bold hover:text-slate-900"
          }`}
        >
          <BarChart3 className="h-4 w-4 text-blue-600" /> {t("dashboard_ext.tab_pilot")}
        </button>
        <button
          onClick={() => setActiveTab("ai_studio")}
          className={`flex items-center gap-1.5 sm:gap-2 border-b-2 px-3 sm:px-4 py-2.5 sm:py-3 transition shrink-0 ${
            activeTab === "ai_studio"
              ? "border-emerald-600 text-emerald-800 font-black"
              : "border-transparent text-slate-700 font-bold hover:text-slate-900"
          }`}
        >
          <Sparkles className="h-4 w-4 text-amber-500" /> {t("dashboard_ext.tab_ai_studio")}
        </button>
      </div>

      {/* ==================== TAB 1: TỔNG QUAN ĐIỀU HÀNH & MA TRẬN ATTP ==================== */}
      {activeTab === "overview" && (
        <div className="space-y-4 sm:space-y-6">
          <div className="grid gap-4 sm:gap-6 grid-cols-1 lg:grid-cols-3">
            {/* Trái: Ma trận 7 trụ cột tuân thủ */}
            <div className="rounded-2xl border bg-card p-4 sm:p-5 lg:col-span-2 shadow-sm">
              <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h3 className="font-bold text-foreground text-sm sm:text-base">
                    {t("dashboard_ext.pillars_title")}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t("dashboard_ext.pillars_subtitle")}
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className="text-xs bg-primary/5 text-primary border-primary/30 w-fit"
                >
                  {t("dashboard_ext.pillars_badge")}
                </Badge>
              </div>

              {/* Sơ đồ đa giác Radar */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 items-center">
                <div className="relative flex items-center justify-center p-2">
                  <svg
                    viewBox="0 0 240 240"
                    className="w-full max-w-[220px] sm:max-w-[240px] h-auto overflow-visible"
                  >
                    {[100, 75, 50, 25].map((percentage) => (
                      <polygon
                        key={percentage}
                        points={RADAR_PILLAR_META.map((pillar) =>
                          radarPoint(pillar.point, percentage),
                        ).join(" ")}
                        fill="none"
                        stroke="currentColor"
                        strokeOpacity={percentage === 100 ? 0.14 : 0.08}
                        strokeWidth="1"
                      />
                    ))}
                    {RADAR_PILLAR_META.map((pillar) => (
                      <line
                        key={pillar.key}
                        x1="120"
                        y1="120"
                        x2={pillar.point[0]}
                        y2={pillar.point[1]}
                        stroke="currentColor"
                        strokeOpacity="0.12"
                      />
                    ))}
                    <polygon
                      points={radarDataPoints}
                      fill="oklch(0.62 0.16 152 / 0.35)"
                      stroke="oklch(0.62 0.16 152)"
                      strokeWidth="2"
                    />
                    {radarValues.map((pillar) => {
                      const [x, y] = radarPoint(pillar.point, pillar.value).split(",");
                      return (
                        <circle
                          key={pillar.key}
                          cx={x}
                          cy={y}
                          r="5"
                          fill="oklch(0.62 0.16 152)"
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredRadarPillar(pillar)}
                          onMouseLeave={() => setHoveredRadarPillar(null)}
                        >
                          <title>{`${pillar.label}: ${pillar.value}%`}</title>
                        </circle>
                      );
                    })}
                  </svg>
                  {hoveredRadarPillar && (
                    <div className="pointer-events-none absolute bottom-1 rounded-md bg-slate-900 px-2 py-1 text-xs font-semibold text-white shadow">
                      {hoveredRadarPillar.label}: {hoveredRadarPillar.value}%
                    </div>
                  )}
                </div>

                {/* Chi tiết từng trụ cột */}
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between border-b pb-1">
                    <span className="font-medium text-muted-foreground">
                      1. {t("dashboard_ext.pillar_context_leadership")}
                    </span>
                    <span className="font-bold text-emerald-600">
                      {stats?.radar_pillars.context_leadership ?? 0}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b pb-1">
                    <span className="font-medium text-muted-foreground">
                      2. {t("dashboard_ext.pillar_planning_haccp")}
                    </span>
                    <span className="font-bold text-emerald-600">
                      {stats?.radar_pillars.planning_haccp ?? 0}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b pb-1">
                    <span className="font-medium text-muted-foreground">
                      3. {t("dashboard_ext.pillar_support_training")}
                    </span>
                    <span className="font-bold text-emerald-600">
                      {stats?.radar_pillars.support_training ?? 0}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b pb-1">
                    <span className="font-medium text-muted-foreground">
                      4. {t("dashboard_ext.pillar_operation_prp")}
                    </span>
                    <span className="font-bold text-emerald-600">
                      {stats?.radar_pillars.operation_prp ?? 0}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b pb-1">
                    <span className="font-medium text-muted-foreground">
                      5. {t("dashboard_ext.pillar_performance_audit")}
                    </span>
                    <span className="font-bold text-amber-600">
                      {stats?.radar_pillars.performance_audit ?? 0}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b pb-1">
                    <span className="font-medium text-muted-foreground">
                      6. {t("dashboard_ext.pillar_improvement_capa")}
                    </span>
                    <span className="font-bold text-amber-600">
                      {stats?.radar_pillars.improvement_capa ?? 0}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between pb-1">
                    <span className="font-medium text-muted-foreground">
                      7. {t("dashboard_ext.pillar_supply_traceability")}
                    </span>
                    <span className="font-bold text-emerald-600">
                      {stats?.radar_pillars.supply_traceability ?? 0}%
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Phải: Trung tâm cảnh báo sự cố khẩn cấp */}
            <div className="rounded-2xl border bg-card p-4 sm:p-5 shadow-sm flex flex-col justify-between">
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-bold text-foreground flex items-center gap-2 text-sm sm:text-base">
                    <AlertCircle className="h-4 w-4 text-destructive" />{" "}
                    {t("dashboard_ext.alerts_title")}
                  </h3>
                  <Badge variant="destructive" className="text-xs">
                    {t("dashboard_ext.alerts_count", { count: alerts.length })}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mb-3">
                  {t("dashboard_ext.alerts_subtitle")}
                </p>

                <div className="space-y-2.5 overflow-y-auto max-h-[260px] pr-1">
                  {alerts.map((al) => (
                    <div
                      key={al.alert_id}
                      className={`rounded-xl border p-2.5 sm:p-3 text-xs transition ${
                        al.severity === "CRITICAL"
                          ? "border-destructive/30 bg-destructive/5 text-destructive"
                          : "border-amber-500/30 bg-amber-500/5 text-amber-800 dark:text-amber-300"
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span>{al.title}</span>
                        <span className="text-[10px] opacity-75">{al.timestamp}</span>
                      </div>
                      <p className="mt-1 text-[11px] opacity-90 leading-relaxed">
                        {al.description}
                      </p>
                    </div>
                  ))}
                  {alerts.length === 0 && (
                    <div className="text-center py-8 text-xs text-muted-foreground">
                      {t("dashboard_ext.alerts_empty")}
                    </div>
                  )}
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                className="mt-3 w-full text-xs gap-1.5 border border-emerald-400/80 bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 font-bold shadow-sm transition-all duration-150 group"
                onClick={() => setActiveTab("ai_studio")}
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-600 group-hover:text-white transition-colors" />{" "}
                {t("dashboard_ext.alerts_ai_btn")}
              </Button>
            </div>
          </div>

          {/* Lưới 8 phân hệ nghiệp vụ kết nối */}
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 mb-3 flex items-center gap-2">
              <Layers className="h-4 w-4 text-emerald-700" /> {t("dashboard_ext.modules_title")}
            </h3>
            <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-4">
              <div className="rounded-xl border border-slate-300 bg-white p-3 shadow-sm hover:border-emerald-500 transition-all">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>{t("dashboard_ext.mod_1_title")}</span>
                  <FileText className="h-4 w-4 text-emerald-700" />
                </div>
                <div className="mt-2 text-xl font-black text-slate-900">
                  {stats?.documents.approved_documents ?? 0} /{" "}
                  {stats?.documents.total_documents ?? 0}
                </div>
                <div className="text-[11px] font-semibold text-slate-700">
                  {t("dashboard_ext.mod_1_sub")}
                </div>
              </div>

              <div className="rounded-xl border border-slate-300 bg-white p-3 shadow-sm hover:border-sky-500 transition-all">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>{t("dashboard_ext.mod_2_title")}</span>
                  <Truck className="h-4 w-4 text-sky-700" />
                </div>
                <div className="mt-2 text-xl font-black text-slate-900">
                  {stats?.purchasing_iqc.lot_pass_rate ?? 0}%
                </div>
                <div className="text-[11px] font-semibold text-slate-700">
                  {t("dashboard_ext.mod_2_sub", {
                    count: stats?.purchasing_iqc.total_suppliers ?? 0,
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-300 bg-white p-3 shadow-sm hover:border-rose-500 transition-all">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>{t("dashboard_ext.mod_3_title")}</span>
                  <Flame className="h-4 w-4 text-rose-700" />
                </div>
                <div className="mt-2 text-xl font-black text-slate-900">
                  {stats?.haccp_ccp.in_control_rate ?? 0}%
                </div>
                <div className="text-[11px] font-semibold text-slate-700">
                  {t("dashboard_ext.mod_3_sub", { count: stats?.haccp_ccp.total_ccps ?? 0 })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-300 bg-white p-3 shadow-sm hover:border-emerald-500 transition-all">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>{t("dashboard_ext.mod_4_title")}</span>
                  <ClipboardCheck className="h-4 w-4 text-emerald-700" />
                </div>
                <div className="mt-2 text-xl font-black text-slate-900">
                  {stats?.prp_hygiene.compliance_rate ?? 0}%
                </div>
                <div className="text-[11px] font-semibold text-slate-700">
                  {t("dashboard_ext.mod_4_sub", { count: stats?.prp_hygiene.total_prps ?? 0 })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-300 bg-white p-3 shadow-sm hover:border-indigo-500 transition-all">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>{t("dashboard_ext.mod_5_title")}</span>
                  <Sliders className="h-4 w-4 text-indigo-700" />
                </div>
                <div className="mt-2 text-xl font-black text-slate-900">
                  {stats?.equipment_calibration.calibration_pass_rate ?? 0}%
                </div>
                <div className="text-[11px] font-semibold text-slate-700">
                  {t("dashboard_ext.mod_5_sub", {
                    count: stats?.equipment_calibration.total_equipment ?? 0,
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-300 bg-white p-3 shadow-sm hover:border-amber-500 transition-all">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>{t("dashboard_ext.mod_6_title")}</span>
                  <Search className="h-4 w-4 text-amber-700" />
                </div>
                <div className="mt-2 text-xl font-black text-slate-900">
                  {t("dashboard_ext.mod_6_val", {
                    count: stats?.inventory_traceability.total_batches ?? 0,
                  })}
                </div>
                <div className="text-[11px] font-semibold text-slate-700">
                  {t("dashboard_ext.mod_6_sub")}
                </div>
              </div>

              <div className="rounded-xl border border-slate-300 bg-white p-3 shadow-sm hover:border-amber-500 transition-all">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>{t("dashboard_ext.mod_7_title")}</span>
                  <AlertTriangle className="h-4 w-4 text-amber-700" />
                </div>
                <div className="mt-2 text-xl font-black text-slate-900">
                  {stats?.capa_nc.effectiveness_rate ?? 0}%
                </div>
                <div className="text-[11px] font-semibold text-slate-700">
                  {t("dashboard_ext.mod_7_sub", { count: stats?.capa_nc.total_capas ?? 0 })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-300 bg-white p-3 shadow-sm hover:border-teal-500 transition-all">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>{t("dashboard_ext.mod_8_title")}</span>
                  <Users className="h-4 w-4 text-teal-700" />
                </div>
                <div className="mt-2 text-xl font-black text-slate-900">
                  {stats?.audit_training_health.training_pass_rate ?? 0}%
                </div>
                <div className="text-[11px] font-semibold text-slate-700">
                  {t("dashboard_ext.mod_8_sub", {
                    count: stats?.audit_training_health.total_audits ?? 0,
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: MỤC TIÊU CHẤT LƯỢNG & ATTP ==================== */}
      {activeTab === "objectives" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-muted/40 p-4 rounded-xl border">
            <div>
              <h3 className="font-bold text-foreground text-sm">
                {t("dashboard_ext.obj_title")}
              </h3>
              <p className="text-xs text-muted-foreground">
                {t("dashboard_ext.obj_subtitle")}
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => setShowAddObjectiveModal(true)}
              className="gap-1.5 text-xs w-full sm:w-auto"
            >
              <Plus className="h-3.5 w-3.5" /> {t("dashboard_ext.obj_add_btn")}
            </Button>
          </div>

          {objectives.length === 0 ? (
            <EmptyState
              loading={loading && objectives.length === 0}
              icon={Target}
              title={t("dashboard_ext.obj_empty_title")}
              description={t("dashboard_ext.obj_empty_desc")}
              actionLabel={t("dashboard_ext.obj_empty_action")}
              onAction={() => setShowAddObjectiveModal(true)}
              onOpenGuide={() => setShowGuide(true)}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border bg-card shadow-sm -mx-3 sm:mx-0">
              <table className="w-full text-left text-xs min-w-[700px]">
                <thead className="bg-slate-100/90 text-slate-800 font-bold border-b">
                  <tr>
                    <th className="py-3 px-4">{t("dashboard_ext.obj_col_code")}</th>
                    <th className="py-3 px-4">{t("dashboard_ext.obj_col_name")}</th>
                    <th className="py-3 px-4">{t("dashboard_ext.obj_col_clause")}</th>
                    <th className="py-3 px-4">{t("dashboard_ext.obj_col_dept")}</th>
                    <th className="py-3 px-4 text-center">{t("dashboard_ext.obj_col_target")}</th>
                    <th className="py-3 px-4 text-center">{t("dashboard_ext.obj_col_actual")}</th>
                    <th className="py-3 px-4 text-center">{t("dashboard_ext.obj_col_progress")}</th>
                    <th className="py-3 px-4 text-center">{t("dashboard_ext.obj_col_status")}</th>
                    <th className="py-3 px-4">{t("dashboard_ext.obj_col_person")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {objectives.map((obj) => {
                    const progressPct =
                      obj.target_value > 0
                        ? Math.min(100, Math.round((obj.actual_value / obj.target_value) * 100))
                        : 100;
                    return (
                      <tr key={obj.objective_id} className="hover:bg-muted/20 transition">
                        <td className="py-3 px-4 font-bold text-primary">{obj.objective_code}</td>
                        <td className="py-3 px-4 font-medium max-w-xs">
                          <div>{obj.metric_name}</div>
                          {obj.action_plan && (
                            <div className="text-[11px] text-muted-foreground mt-0.5 italic">
                              {t("dashboard_ext.obj_action_prefix")} {obj.action_plan}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-muted-foreground font-mono">
                          {obj.clause_reference}
                        </td>
                        <td className="py-3 px-4">{obj.department}</td>
                        <td className="py-3 px-4 text-center font-bold">
                          {obj.target_value} {obj.unit}
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-emerald-600">
                          {obj.actual_value} {obj.unit}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="w-20 mx-auto">
                            <div className="text-[10px] text-muted-foreground font-semibold mb-1">
                              {progressPct}%
                            </div>
                            <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                              <div
                                className={`h-full ${
                                  progressPct >= 100
                                    ? "bg-emerald-500"
                                    : progressPct >= 75
                                      ? "bg-primary"
                                      : "bg-amber-500"
                                }`}
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              obj.status === "ACHIEVED"
                                ? "bg-emerald-500/10 text-emerald-600"
                                : obj.status === "ON_TRACK"
                                  ? "bg-primary/10 text-primary"
                                  : "bg-amber-500/10 text-amber-600"
                            }`}
                          >
                            {obj.status === "ACHIEVED"
                              ? t("dashboard_ext.obj_status_achieved")
                              : obj.status === "ON_TRACK"
                                ? t("dashboard_ext.obj_status_on_track")
                                : t("dashboard_ext.obj_status_attention")}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-muted-foreground">
                          {obj.responsible_person}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: XEM XÉT CỦA LÃNH ĐẠO ==================== */}
      {activeTab === "reviews" &&
        (reviews.length === 0 ? (
          <EmptyState
            loading={loading && reviews.length === 0}
            icon={Calendar}
            title={t("dashboard_ext.rev_empty_title")}
            description={t("dashboard_ext.rev_empty_desc")}
            actionLabel={t("dashboard_ext.rev_empty_action")}
            onAction={() => setShowAddReviewModal(true)}
            onOpenGuide={() => setShowGuide(true)}
          />
        ) : (
          <div className="grid gap-4 sm:gap-6 grid-cols-1 lg:grid-cols-3">
            {/* Trái: Danh sách các kỳ họp */}
            <div className="rounded-2xl border bg-card p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-foreground text-sm">
                  {t("dashboard_ext.rev_list_title")}
                </h3>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowAddReviewModal(true)}
                  className="gap-1 text-xs border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white shadow-sm transition-all duration-150 font-semibold"
                >
                  <Plus className="h-3 w-3" /> {t("dashboard_ext.rev_create_btn")}
                </Button>
              </div>

              <div className="space-y-2">
                {reviews.map((rev) => (
                  <div
                    key={rev.review_id}
                    onClick={() => setSelectedReview(rev)}
                    className={`cursor-pointer rounded-xl border p-3 text-xs transition ${
                      selectedReview?.review_id === rev.review_id
                        ? "border-primary bg-primary/5 shadow-sm"
                        : "hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span className="text-primary">{rev.review_code}</span>
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-emerald-500/10 text-emerald-600"
                      >
                        {rev.status === "APPROVED"
                          ? t("dashboard_ext.rev_status_approved")
                          : rev.status}
                      </Badge>
                    </div>
                    <div className="mt-1 font-semibold text-foreground">{rev.title}</div>
                    <div className="mt-1 text-[11px] text-muted-foreground">
                      {t("dashboard_ext.rev_meeting_date")} {rev.meeting_date}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Phải: Chi tiết biên bản và 6 đầu vào */}
            {selectedReview && (
              <div className="rounded-2xl border bg-card p-4 sm:p-5 lg:col-span-2 shadow-sm space-y-4 sm:space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge className="bg-primary">{selectedReview.review_code}</Badge>
                      <h3 className="font-bold text-foreground text-sm sm:text-base">
                        {selectedReview.title}
                      </h3>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {t("dashboard_ext.rev_chair")} <b>{selectedReview.chairperson_name}</b> ·{" "}
                      {t("dashboard_ext.rev_sec")} <b>{selectedReview.secretary_name}</b> ·{" "}
                      {t("dashboard_ext.rev_date")} <b>{selectedReview.meeting_date}</b>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => triggerPrintManagementReview(selectedReview)}
                    className="gap-1.5 text-xs shadow-sm w-full sm:w-auto"
                  >
                    <FileDown className="h-3.5 w-3.5" /> {t("dashboard_ext.rev_export_pdf")}
                  </Button>
                </div>

                {/* 6 Nhóm đầu vào xem xét */}
                <div>
                  <h4 className="text-xs font-bold uppercase text-primary tracking-wider mb-2">
                    {t("dashboard_ext.rev_inputs_title")}
                  </h4>
                  <div className="grid gap-2 grid-cols-1 sm:grid-cols-2 text-xs">
                    <div className="rounded-lg border p-2.5 bg-muted/20">
                      <div className="font-semibold text-foreground">
                        {t("dashboard_ext.rev_input_1")}
                      </div>
                      <div className="text-muted-foreground mt-0.5">
                        {selectedReview.scope_and_inputs?.audit_results ||
                          selectedReview.scope_and_inputs?.audit_summary}
                      </div>
                    </div>
                    <div className="rounded-lg border p-2.5 bg-muted/20">
                      <div className="font-semibold text-foreground">
                        {t("dashboard_ext.rev_input_2")}
                      </div>
                      <div className="text-muted-foreground mt-0.5">
                        {selectedReview.scope_and_inputs?.customer_feedback}
                      </div>
                    </div>
                    <div className="rounded-lg border p-2.5 bg-muted/20">
                      <div className="font-semibold text-foreground">
                        {t("dashboard_ext.rev_input_3")}
                      </div>
                      <div className="text-muted-foreground mt-0.5">
                        {selectedReview.scope_and_inputs?.ccp_prp_status ||
                          selectedReview.scope_and_inputs?.ccp_prp_performance}
                      </div>
                    </div>
                    <div className="rounded-lg border p-2.5 bg-muted/20">
                      <div className="font-semibold text-foreground">
                        {t("dashboard_ext.rev_input_4")}
                      </div>
                      <div className="text-muted-foreground mt-0.5">
                        {selectedReview.scope_and_inputs?.capa_effectiveness}
                      </div>
                    </div>
                    <div className="rounded-lg border p-2.5 bg-muted/20">
                      <div className="font-semibold text-foreground">
                        {t("dashboard_ext.rev_input_5")}
                      </div>
                      <div className="text-muted-foreground mt-0.5">
                        {selectedReview.scope_and_inputs?.supplier_performance ||
                          selectedReview.scope_and_inputs?.supplier_status}
                      </div>
                    </div>
                    <div className="rounded-lg border p-2.5 bg-muted/20">
                      <div className="font-semibold text-foreground">
                        {t("dashboard_ext.rev_input_6")}
                      </div>
                      <div className="text-muted-foreground mt-0.5">
                        {selectedReview.scope_and_inputs?.resource_needs ||
                          selectedReview.scope_and_inputs?.resource_adequacy}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Nội dung biên bản */}
                <div>
                  <h4 className="text-xs font-bold uppercase text-primary tracking-wider mb-2">
                    {t("dashboard_ext.rev_minutes_title")}
                  </h4>
                  <div className="rounded-xl border p-3 text-xs leading-relaxed text-foreground bg-muted/10 whitespace-pre-line">
                    {selectedReview.meeting_minutes}
                  </div>
                </div>

                {/* Nghị quyết & Quyết định đầu ra */}
                <div>
                  <h4 className="text-xs font-bold uppercase text-primary tracking-wider mb-2">
                    {t("dashboard_ext.rev_decisions_title")}
                  </h4>
                  <div className="overflow-x-auto rounded-xl border -mx-3 sm:mx-0">
                    <table className="w-full text-left text-xs min-w-[500px]">
                      <thead className="bg-slate-100/90 text-slate-800 font-bold border-b">
                        <tr>
                          <th className="py-2.5 px-3">{t("dashboard_ext.rev_col_decision")}</th>
                          <th className="py-2.5 px-3">{t("dashboard_ext.rev_col_assigned")}</th>
                          <th className="py-2.5 px-3">{t("dashboard_ext.rev_col_deadline")}</th>
                          <th className="py-2.5 px-3">{t("dashboard_ext.rev_col_resources")}</th>
                          <th className="py-2.5 px-3 text-center">
                            {t("dashboard_ext.rev_col_status")}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {selectedReview.decisions_and_actions?.map((dec, i) => (
                          <tr key={i}>
                            <td className="py-2.5 px-3 font-medium">{dec.decision_text}</td>
                            <td className="py-2.5 px-3">{dec.assigned_to}</td>
                            <td className="py-2.5 px-3 font-mono">{dec.deadline}</td>
                            <td className="py-2.5 px-3">{dec.resources_allocated}</td>
                            <td className="py-2.5 px-3 text-center">
                              <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600">
                                {dec.status === "COMPLETED"
                                  ? t("dashboard_ext.rev_dec_completed")
                                  : t("dashboard_ext.rev_dec_in_progress")}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}

      {/* ==================== TAB: CẢNH BÁO 3 CẤP (AG-10) ==================== */}
      {activeTab === "alerts" && <AlertsControlCenterTab />}

      {/* ==================== TAB: BÁO CÁO THÍ ĐIỂM TRƯỚC – SAU (AG-15) ==================== */}
      {activeTab === "pilot" && <PilotReportTab />}

      {/* ==================== TAB 4: TRỢ LÝ TRÍ TUỆ NHÂN TẠO ATTP ==================== */}
      {activeTab === "ai_studio" && (
        <div className="grid gap-4 sm:gap-6 grid-cols-1 lg:grid-cols-2">
          {/* AI Công cụ 1: Tự động lập biên bản xem xét lãnh đạo */}
          <div className="rounded-2xl border bg-card p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 shrink-0">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-bold text-foreground text-sm">
                    {t("dashboard_ext.ai_report_title")}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t("dashboard_ext.ai_report_sub")}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={runGenerateReport}
                disabled={reportLoading}
                className="gap-1.5 text-xs w-full sm:w-auto border border-emerald-400/80 bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 font-bold shadow-sm transition-all duration-150 group"
              >
                {reportLoading ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600 group-hover:text-white transition-colors" />
                )}
                {t("dashboard_ext.ai_report_btn")}
              </Button>
            </div>

            {reportResult ? (
              <div className="space-y-3 rounded-xl border bg-emerald-500/5 p-4 text-xs">
                <div className="font-bold text-foreground">{reportResult.report_title}</div>
                <p className="text-muted-foreground leading-relaxed">
                  {reportResult.executive_summary}
                </p>
                <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                  {t("dashboard_ext.ai_resource_advice")} {reportResult.resource_allocation_advice}
                </div>
                <Button
                  size="sm"
                  className="w-full text-xs"
                  onClick={() => {
                    const sampleReview: ManagementReview = {
                      review_id: "preview-ai",
                      review_code: "MR-AI-2026",
                      title: reportResult.report_title,
                      meeting_date: new Date().toISOString().split("T")[0],
                      chairperson_name: "Tổng Giám Đốc Trần Văn Hùng",
                      secretary_name: "Trưởng Ban ISO Nguyễn Văn An",
                      participants: [
                        {
                          name: "Trần Văn Hùng",
                          role: "Tổng Giám Đốc",
                          dept: "Ban Giám Đốc",
                          attendance: "CÓ MẶT",
                        },
                        {
                          name: "Nguyễn Văn An",
                          role: "Trưởng Ban ISO",
                          dept: "Phòng QA",
                          attendance: "CÓ MẶT",
                        },
                      ],
                      scope_and_inputs: reportResult.inputs_review_synthesis,
                      meeting_minutes: reportResult.full_markdown_report,
                      decisions_and_actions: reportResult.outputs_decisions_recommendations?.map(
                        (d: any, i: number) => ({
                          action_id: `ACT-AI-${i}`,
                          decision_text: d.decision,
                          assigned_to: d.responsible,
                          deadline: "2026-12-31",
                          resources_allocated: "Phê duyệt nguồn lực",
                          status: "IN_PROGRESS",
                        }),
                      ),
                      status: "APPROVED",
                    };
                    triggerPrintManagementReview(sampleReview);
                  }}
                >
                  <FileDown className="h-3.5 w-3.5 mr-1.5" /> {t("dashboard_ext.ai_export_pdf")}
                </Button>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
                {t("dashboard_ext.ai_report_empty")}
              </div>
            )}
          </div>

          {/* AI Công cụ 3: Khung trao đổi cố vấn ATTP */}
          <div className="rounded-2xl border bg-card p-4 sm:p-5 shadow-sm space-y-4 lg:col-span-2">
            <div className="flex items-center gap-2">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary shrink-0">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-bold text-foreground text-sm">
                  {t("dashboard_ext.ai_chat_title")}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t("dashboard_ext.ai_chat_sub")}
                </p>
              </div>
            </div>

            {/* Khung tin nhắn */}
            <div className="rounded-xl border bg-muted/20 p-3 sm:p-4 space-y-3 max-h-[280px] overflow-y-auto">
              {chatHistory.length === 0 ? (
                <div className="text-center py-6 text-xs text-muted-foreground">
                  {t("dashboard_ext.ai_chat_empty_prefix")}{" "}
                  <i>{t("dashboard_ext.ai_chat_example_1")}</i> {t("dashboard_ext.ai_chat_or")}{" "}
                  <i>{t("dashboard_ext.ai_chat_example_2")}</i>
                </div>
              ) : (
                chatHistory.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[90%] sm:max-w-[80%] rounded-xl p-3 text-xs leading-relaxed ${
                        msg.role === "user"
                          ? "bg-primary text-primary-foreground font-medium"
                          : "bg-card border shadow-sm text-foreground"
                      }`}
                    >
                      {msg.text}
                      {msg.citations && msg.citations.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-border/50 text-[10px] opacity-80">
                          <b>{t("dashboard_ext.ai_chat_citations")}</b>{" "}
                          {msg.citations.map((c: any) => `${c.module} (${c.standard})`).join(", ")}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Ô nhập câu hỏi */}
            <form onSubmit={runChatAdvisor} className="flex gap-2">
              <Input
                placeholder={t("dashboard_ext.ai_chat_placeholder")}
                value={chatQuestion}
                onChange={(e) => setChatQuestion(e.target.value)}
                className="text-xs"
              />
              <Button
                type="submit"
                size="sm"
                disabled={chatLoading}
                className="gap-1 text-xs shrink-0"
              >
                {chatLoading ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {t("dashboard_ext.ai_chat_send")}
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* ==================== CỬA SỔ MODAL: LẬP MỤC TIÊU CHẤT LƯỢNG ==================== */}
      {showAddObjectiveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border bg-card p-4 sm:p-6 shadow-xl animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 mb-4">
              <h3 className="font-bold text-foreground text-sm flex items-center gap-2">
                <Target className="h-4 w-4 text-primary" /> {t("dashboard_ext.modal_obj_title")}
              </h3>
              <button
                onClick={() => setShowAddObjectiveModal(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateObjective} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold">{t("dashboard_ext.modal_obj_code")}</label>
                <Input
                  required
                  placeholder="OBJ-2026-06"
                  value={newObjCode}
                  onChange={(e) => setNewObjCode(e.target.value)}
                  className="mt-1 text-xs"
                />
              </div>
              <div>
                <label className="font-semibold">{t("dashboard_ext.modal_obj_metric")}</label>
                <Input
                  required
                  placeholder={t("dashboard_ext.modal_obj_metric_ph")}
                  value={newObjMetric}
                  onChange={(e) => setNewObjMetric(e.target.value)}
                  className="mt-1 text-xs"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold">{t("dashboard_ext.modal_obj_clause")}</label>
                  <Input
                    placeholder={t("dashboard_ext.modal_obj_clause_ph")}
                    value={newObjClause}
                    onChange={(e) => setNewObjClause(e.target.value)}
                    className="mt-1 text-xs"
                  />
                </div>
                <div>
                  <label className="font-semibold">{t("dashboard_ext.modal_obj_dept")}</label>
                  <select
                    value={newObjDept}
                    onChange={(e) => setNewObjDept(e.target.value)}
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-semibold shadow-sm focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-semibold">{t("dashboard_ext.modal_obj_target")}</label>
                  <Input
                    type="number"
                    step="0.1"
                    value={newObjTarget}
                    onChange={(e) => setNewObjTarget(Number(e.target.value))}
                    className="mt-1 text-xs"
                  />
                </div>
                <div>
                  <label className="font-semibold">{t("dashboard_ext.modal_obj_actual")}</label>
                  <Input
                    type="number"
                    step="0.1"
                    value={newObjActual}
                    onChange={(e) => setNewObjActual(Number(e.target.value))}
                    className="mt-1 text-xs"
                  />
                </div>
                <div>
                  <label className="font-semibold">{t("dashboard_ext.modal_obj_unit")}</label>
                  <Input
                    value={newObjUnit}
                    onChange={(e) => setNewObjUnit(e.target.value)}
                    className="mt-1 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="font-semibold">{t("dashboard_ext.modal_obj_action")}</label>
                <Input
                  placeholder={t("dashboard_ext.modal_obj_action_ph")}
                  value={newObjAction}
                  onChange={(e) => setNewObjAction(e.target.value)}
                  className="mt-1 text-xs"
                />
              </div>
              <div>
                <label className="font-semibold">{t("dashboard_ext.modal_obj_person")}</label>
                <select
                  value={newObjPerson}
                  onChange={(e) => setNewObjPerson(e.target.value)}
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-semibold shadow-sm focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="">{t("dashboard_ext.modal_obj_person_ph")}</option>
                  {users.map((u) => (
                    <option key={u.id} value={`${u.name} (${u.role})`}>
                      {u.name} — {u.role} [{u.dept}]
                    </option>
                  ))}
                  {newObjPerson &&
                    !users.some(
                      (u) => `${u.name} (${u.role})` === newObjPerson || u.name === newObjPerson,
                    ) && <option value={newObjPerson}>{newObjPerson}</option>}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowAddObjectiveModal(false)}
                >
                  {t("dashboard_ext.btn_cancel")}
                </Button>
                <Button type="submit" size="sm">
                  {t("dashboard_ext.modal_obj_save")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== CỬA SỔ MODAL: LẬP BIÊN BẢN HỌP LÃNH ĐẠO ==================== */}
      {showAddReviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border bg-card p-4 sm:p-6 shadow-xl animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 mb-4">
              <h3 className="font-bold text-foreground text-sm flex items-center gap-2">
                <Calendar className="h-4 w-4 text-primary" /> {t("dashboard_ext.modal_rev_title")}
              </h3>
              <button
                onClick={() => setShowAddReviewModal(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateReview} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold">{t("dashboard_ext.modal_rev_code")}</label>
                  <Input
                    required
                    placeholder="MR-2026-Q2"
                    value={newRevCode}
                    onChange={(e) => setNewRevCode(e.target.value)}
                    className="mt-1 text-xs"
                  />
                </div>
                <div>
                  <label className="font-semibold">{t("dashboard_ext.modal_rev_date")}</label>
                  <Input
                    type="date"
                    value={newRevDate}
                    onChange={(e) => setNewRevDate(e.target.value)}
                    className="mt-1 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="font-semibold">{t("dashboard_ext.modal_rev_name")}</label>
                <Input
                  required
                  placeholder={t("dashboard_ext.modal_rev_name_ph")}
                  value={newRevTitle}
                  onChange={(e) => setNewRevTitle(e.target.value)}
                  className="mt-1 text-xs"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold">{t("dashboard_ext.modal_rev_chair")}</label>
                  <select
                    value={newRevChair}
                    onChange={(e) => setNewRevChair(e.target.value)}
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-semibold shadow-sm focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="">{t("dashboard_ext.modal_rev_chair_ph")}</option>
                    {users.map((u) => (
                      <option key={u.id} value={`${u.name} (${u.role})`}>
                        {u.name} — {u.role} [{u.dept}]
                      </option>
                    ))}
                    {newRevChair &&
                      !users.some(
                        (u) => `${u.name} (${u.role})` === newRevChair || u.name === newRevChair,
                      ) && <option value={newRevChair}>{newRevChair}</option>}
                  </select>
                </div>
                <div>
                  <label className="font-semibold">{t("dashboard_ext.modal_rev_sec")}</label>
                  <select
                    value={newRevSec}
                    onChange={(e) => setNewRevSec(e.target.value)}
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-semibold shadow-sm focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="">{t("dashboard_ext.modal_rev_sec_ph")}</option>
                    {users.map((u) => (
                      <option key={u.id} value={`${u.name} (${u.role})`}>
                        {u.name} — {u.role} [{u.dept}]
                      </option>
                    ))}
                    {newRevSec &&
                      !users.some(
                        (u) => `${u.name} (${u.role})` === newRevSec || u.name === newRevSec,
                      ) && <option value={newRevSec}>{newRevSec}</option>}
                  </select>
                </div>
              </div>
              <div>
                <label className="font-semibold">{t("dashboard_ext.modal_rev_minutes")}</label>
                <textarea
                  rows={4}
                  className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-xs shadow-sm"
                  placeholder={t("dashboard_ext.modal_rev_minutes_ph")}
                  value={newRevMinutes}
                  onChange={(e) => setNewRevMinutes(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowAddReviewModal(false)}
                >
                  {t("dashboard_ext.btn_cancel")}
                </Button>
                <Button type="submit" size="sm">
                  {t("dashboard_ext.modal_rev_save")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== CỬA SỔ MODAL: LƯU ĐỒ QUY TRÌNH XEM XÉT LÃNH ĐẠO ==================== */}
      {showWorkflowModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border bg-card p-4 sm:p-6 shadow-xl animate-in fade-in zoom-in-95 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <Workflow className="h-5 w-5 text-primary shrink-0" />
                <h3 className="font-bold text-foreground text-sm">
                  {t("dashboard_ext.modal_wf_title")}
                </h3>
              </div>
              <button
                onClick={() => setShowWorkflowModal(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 text-xs">
              <div className="rounded-xl border p-3 bg-muted/20 space-y-1">
                <div className="flex items-center justify-between font-bold text-primary">
                  <span>{t("dashboard_ext.wf_step1_title")}</span>
                  <Badge variant="outline" className="text-[10px]">
                    {t("dashboard_ext.wf_step1_badge")}
                  </Badge>
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  {t("dashboard_ext.wf_step1_desc")}
                </p>
              </div>

              <div className="rounded-xl border p-3 bg-muted/20 space-y-1">
                <div className="flex items-center justify-between font-bold text-primary">
                  <span>{t("dashboard_ext.wf_step2_title")}</span>
                  <Badge variant="outline" className="text-[10px]">
                    {t("dashboard_ext.wf_step2_badge")}
                  </Badge>
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  {t("dashboard_ext.wf_step2_desc")}
                </p>
              </div>

              <div className="rounded-xl border p-3 bg-muted/20 space-y-1">
                <div className="flex items-center justify-between font-bold text-primary">
                  <span>{t("dashboard_ext.wf_step3_title")}</span>
                  <Badge variant="outline" className="text-[10px]">
                    {t("dashboard_ext.wf_step3_badge")}
                  </Badge>
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  {t("dashboard_ext.wf_step3_desc")}
                </p>
              </div>

              <div className="rounded-xl border p-3 bg-muted/20 space-y-1">
                <div className="flex items-center justify-between font-bold text-primary">
                  <span>{t("dashboard_ext.wf_step4_title")}</span>
                  <Badge variant="outline" className="text-[10px]">
                    {t("dashboard_ext.wf_step4_badge")}
                  </Badge>
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  {t("dashboard_ext.wf_step4_desc")}
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t">
              <Button size="sm" onClick={() => setShowWorkflowModal(false)}>
                {t("dashboard_ext.btn_close")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Cửa sổ hướng dẫn nghiệp vụ chuẩn mực */}
      <ModuleGuideModal module="dashboard" isOpen={showGuide} onClose={() => setShowGuide(false)} />
    </div>
  );
}
