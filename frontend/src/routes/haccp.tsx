import { createFileRoute } from "@tanstack/react-router";
import React, { useEffect, useState, useMemo } from "react";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { PlatformTenantGate } from "@/components/PlatformTenantGate";
import { TenantFormsSection } from "@/components/builder/TenantFormsSection";
import { OcrPaperLogModal } from "@/components/haccp/OcrPaperLogModal";
import { useTranslation } from "react-i18next";
import i18n from "@/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  Flame,
  Thermometer,
  ShieldCheck,
  ShieldAlert,
  Search,
  Plus,
  RefreshCw,
  Sparkles,
  FileScan,
  Printer,
  FileDown,
  FileSpreadsheet,
  Layers,
  FileText,
  AlertOctagon,
  Clock,
  ChevronRight,
  TrendingUp,
  Percent,
  Check,
  XCircle,
  Copy,
  ScanLine,
  Sliders,
  Cpu,
  ArrowRight,
  ShieldX,
  Lock,
  Boxes,
  HelpCircle,
  Pencil,
  Trash2,
  Workflow,
  Eye,
  GitBranch,
  Save,
  BookOpen,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  Table,
  ClipboardCheck,
  Database,
  Link2,
} from "lucide-react";
import api from "@/lib/api";
import { haccpService } from "@/services/haccpService";
import { formService } from "@/services/formService";
import { initCached, isCached } from "@/lib/apiCache";
import { normalizeWorkflowForSave, workflowErrorMessage } from "@/lib/workflow";
import { toast } from "sonner";
import logoImg from "@/assets/logo.png";
import { LOGO_BASE64 } from "@/assets/logoBase64";
import { WorkflowBuilder, type WorkflowTemplateData } from "@/components/builder/WorkflowBuilder";
import { useModuleAccess } from "@/lib/rbac";
import { DynamicFormRenderer } from "@/components/builder/DynamicFormRenderer";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { FormTemplateData, TenantFormTemplate } from "@/components/builder/types";
import { printHtml } from "@/lib/print";
import { EmptyState } from "@/components/EmptyState";
import { ModuleGuideModal } from "@/components/ModuleGuideModal";
import { WorkflowGuideModal } from "@/components/WorkflowGuideModal";
import { useOrgData } from "@/lib/departments";
import { enqueueOfflineItem, generateIdempotencyKey } from "@/lib/offlineQueue";

export const Route = createFileRoute("/haccp")({
  head: () => ({
    meta: [
      { title: i18n.t("haccp_ext.meta_title") },
      {
        name: "description",
        content:
          i18n.t("haccp_ext.meta_description"),
      },
    ],
  }),
  component: () => (
    <AppShell module="haccp">
      <PlatformTenantGate moduleKey="haccp">
        <div className="space-y-6">
          <HACCPModule />
          <TenantFormsSection
            moduleKey="haccp"
            title="Biểu Mẫu Giám Sát Công Đoạn, GMP & CCP (Form Builder)"
            description="Điền phiếu kiểm soát công đoạn, GMP, OPRP/CCP theo đúng quy trình doanh nghiệp; tự động đồng bộ KPI & cảnh báo khi có sai lệch."
          />
        </div>
      </PlatformTenantGate>
    </AppShell>
  ),
});

// ==================== INTERFACES ====================
interface HACCPPlanReview {
  id: number;
  review_code: string;
  plan_id: string;
  review_date: string;
  review_type: "PERIODIC" | "POST_CHANGE" | "INCIDENT_TRIGGERED" | "ANNUAL";
  change_request_id?: number;
  scope_and_objective: string;
  reviewers: string;
  ccp_audit_summary?: string;
  prp_audit_summary?: string;
  hazard_analysis_validity: boolean;
  monitoring_records_adequate: boolean;
  corrective_actions_effective: boolean;
  findings?: string;
  required_actions?: string;
  conclusion: "COMPLIANT" | "NEEDS_UPDATE" | "CRITICAL_DEFICIENCY";
  approved_by?: string;
  approval_date?: string;
  status: "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";
  notes?: string;
  plan_name?: string;
  change_request_code?: string;
  created_at?: string;
}

interface HACCPPlan {
  id?: string;
  plan_id: string;
  plan_code: string;
  plan_name: string;
  product_line: string;
  version: string;
  team_leader: string;
  approved_by?: string;
  effective_date?: string;
  scope_description?: string;
  status: string; // ACTIVE, DRAFT, ARCHIVED
  step_count?: number;
  ccp_count?: number;
  created_at?: string;
}

interface ProcessStep {
  step_id: string;
  plan_id?: string;
  step_number: number;
  step_name: string;
  product_line: string;
  description?: string;
  role?: string;
  is_ccp_or_oprp: boolean;
  hazard_count: number;
  plan_name?: string;
  plan_code?: string;
  created_at?: string;
}

interface HazardAnalysis {
  hazard_id: string;
  step_id: string;
  hazard_type: string; // BIOLOGICAL, CHEMICAL, PHYSICAL, ALLERGEN
  hazard_name: string;
  potential_consequence?: string;
  likelihood: number; // 1, 2, 3
  severity: number; // 1, 2, 3
  risk_score: number; // 1 - 9
  is_significant: boolean;
  control_measure: string;
  q1?: string;
  q2?: string;
  q3?: string;
  q4?: string;
  classification: string; // CCP, OPRP, PRP, NOT_SIGNIFICANT
  notes?: string;
  step_name?: string;
  step_number?: number;
  created_at?: string;
}

interface CCPDefinition {
  ccp_id: string;
  ccp_code: string;
  name: string;
  process_step_id?: string;
  plan_id?: string;
  plan_code?: string;
  hazard_description: string;
  critical_limit: {
    param?: string;
    min_val?: number;
    max_val?: number;
    unit?: string;
    time_min_sec?: number;
    histamine_max_ppm?: number;
    condition_text?: string;
  };
  monitoring_frequency: string;
  monitoring_method: string;
  corrective_action_plan: string;
  responsible_role: string;
  status: string; // ACTIVE, INACTIVE, REVIEWING
  step_name?: string;
  last_measured_value?: string;
  last_log_status?: string;
  created_at?: string;
}

interface CCPMonitoringLog {
  log_id: string;
  ccp_id: string;
  batch_number: string;
  test_time?: string;
  measured_value: number;
  unit: string;
  hazard_group?: string; // PHYSICAL, CHEMICAL, BIOLOGICAL
  parameter_name?: string;
  measured_details?: any;
  is_critical_limit_exceeded: boolean;
  status: string; // NORMAL, WARNING, CRITICAL
  deviation_action?: string;
  verification_status: string; // PENDING, VERIFIED, REJECTED
  notes?: string;
  ccp_code?: string;
  ccp_name?: string;
  critical_limit_text?: string;
  inspector_name?: string;
  verifier_name?: string;
  created_at?: string;
}

interface HACCPStats {
  total_steps: number;
  total_hazards: number;
  total_ccps: number;
  active_ccps: number;
  total_logs_today: number;
  normal_logs_count: number;
  warning_logs_count: number;
  critical_breaches_count: number;
  in_limit_percentage: number;
  total_prp_programs: number;
  prp_compliance_rate_avg: number;
}

interface AIHazardItem {
  hazard_type: string;
  hazard_name: string;
  potential_consequence: string;
  likelihood: number;
  severity: number;
  risk_score: number;
  is_significant: boolean;
  control_measure: string;
  q1: string;
  q2: string;
  q3: string;
  q4: string;
  recommended_classification: string;
}

export interface MetalDetectorLog {
  log_id: string;
  machine_code: string;
  machine_name: string;
  log_date: string;
  check_time: string;
  shift_name: string;
  batch_number: string;
  product_name: string;
  fe_standard_mm: number;
  fe_detected: boolean;
  sus_standard_mm: number;
  sus_detected: boolean;
  rejection_mechanism_working: boolean;
  metal_detected_count: number;
  test_result: string;
  corrective_action?: string;
  checked_by_name: string;
  verified_by_name?: string;
  notes?: string;
  created_at?: string;
}

export interface InProcessQCLog {
  log_id: string;
  inspection_code: string;
  stage_code: string;
  stage_name: string;
  log_date: string;
  check_time: string;
  shift_name: string;
  batch_number: string;
  product_name: string;
  criteria_data: Record<string, any>;
  overall_status: string;
  deviations?: string;
  corrective_actions?: string;
  inspector_name: string;
  supervisor_name?: string;
  notes?: string;
  created_at?: string;
}

// Preset samples for AI tools
const getAiStepPresets = (t: (k: string) => string) => [
  {
    title: t("haccp_ext.ai_preset_1_title"),
    step_name: t("haccp_ext.ai_preset_1_step"),
    product_line: t("haccp_ext.ai_preset_1_line"),
    description: t("haccp_ext.ai_preset_1_desc"),
  },
  {
    title: t("haccp_ext.ai_preset_2_title"),
    step_name: t("haccp_ext.ai_preset_2_step"),
    product_line: t("haccp_ext.ai_preset_2_line"),
    description: t("haccp_ext.ai_preset_2_desc"),
  },
  {
    title: t("haccp_ext.ai_preset_3_title"),
    step_name: t("haccp_ext.ai_preset_3_step"),
    product_line: t("haccp_ext.ai_preset_3_line"),
    description: t("haccp_ext.ai_preset_3_desc"),
  },
  {
    title: t("haccp_ext.ai_preset_4_title"),
    step_name: t("haccp_ext.ai_preset_4_step"),
    product_line: t("haccp_ext.ai_preset_4_line"),
    description: t("haccp_ext.ai_preset_4_desc"),
  },
];

const getAiDeviationPresets = (t: (k: string) => string) => [
  {
    title: t("haccp_ext.ai_dev_1_title"),
    ccp_code: "CCP 2",
    measured_value: 71.5,
    unit: "°C",
    batch_number: "LOT-2026-DEV01",
    critical_limit_text: t("haccp_ext.ai_dev_1_limit"),
    description: t("haccp_ext.ai_dev_1_desc"),
  },
  {
    title: t("haccp_ext.ai_dev_2_title"),
    ccp_code: "CCP 3",
    measured_value: 2.2,
    unit: "mm",
    batch_number: "LOT-2026-DEV02",
    critical_limit_text: "Fe <= 1.5mm; Non-Fe <= 2.0mm; SUS <= 2.5mm",
    description: t("haccp_ext.ai_dev_2_desc"),
  },
  {
    title: t("haccp_ext.ai_dev_3_title"),
    ccp_code: "oPRP 1",
    measured_value: -14.2,
    unit: "°C",
    batch_number: "LOT-2026-DEV03",
    critical_limit_text: t("haccp_ext.ai_dev_3_limit"),
    description: t("haccp_ext.ai_dev_3_desc"),
  },
];

// ==================== MAIN COMPONENT ====================
function HACCPModule() {
  const { t } = useTranslation();
  const { canEdit } = useModuleAccess();
  const AI_STEP_PRESETS = useMemo(() => getAiStepPresets(t), [t]);
  const AI_DEVIATION_PRESETS = useMemo(() => getAiDeviationPresets(t), [t]);
  const [activeTab, setActiveTab] = useState<
    "flowchart" | "ccp_plan" | "hazards" | "logs" | "reviews" | "ipqc" | "ai" | "workflow_builder"
  >("flowchart");
  const [flowTemplates, setFlowTemplates] = useState<any[]>([]);
  const [editingFlowTemplate, setEditingFlowTemplate] = useState<any | null>(null);
  const [templateBuilderOpen, setTemplateBuilderOpen] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showWfGuide, setShowWfGuide] = useState(false);
  const { departments, users, userNames, productLines } = useOrgData();

  // Data states
  const [stats, setStats] = useState<HACCPStats | null>(() => initCached("/haccp/stats", null));
  const [plans, setPlans] = useState<HACCPPlan[]>(() => initCached("/haccp/plans", []));
  const [selectedPlanId, setSelectedPlanId] = useState<string>("ALL");
  const [steps, setSteps] = useState<ProcessStep[]>(() => initCached("/haccp/process-steps", []));
  const [hazards, setHazards] = useState<HazardAnalysis[]>(() => initCached("/haccp/hazards", []));
  const [ccps, setCcps] = useState<CCPDefinition[]>(() => initCached("/haccp/ccp-definitions", []));
  const [logs, setLogs] = useState<CCPMonitoringLog[]>(() => initCached("/haccp/ccp-logs", []));
  const [reviews, setReviews] = useState<HACCPPlanReview[]>(() => initCached("/haccp/reviews", []));
  const [changeRequests, setChangeRequests] = useState<any[]>([]);
  const [metalDetectorLogs, setMetalDetectorLogs] = useState<MetalDetectorLog[]>(() =>
    initCached("/haccp/metal-detector-logs", []),
  );
  const [inProcessLogs, setInProcessLogs] = useState<InProcessQCLog[]>(() =>
    initCached("/haccp/in-process-qc-logs", []),
  );
  const [loading, setLoading] = useState<boolean>(() => !isCached("/haccp/plans"));

  // IPQC Filters & Modals
  const [ipqcSubTab, setIpqcSubTab] = useState<"metal_detector" | "process_stages">(
    "metal_detector",
  );
  const [mdSearch, setMdSearch] = useState("");
  const [mdResultFilter, setMdResultFilter] = useState("ALL");
  const [stageSearch, setStageSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("ALL");
  const [stageStatusFilter, setStageStatusFilter] = useState("ALL");

  const [showMDModal, setShowMDModal] = useState(false);
  const [editingMDLog, setEditingMDLog] = useState<MetalDetectorLog | null>(null);
  const [mdForm, setMdForm] = useState({
    machine_code: "MD-01",
    machine_name: t("haccp_ext.default_md_machine_name"),
    log_date: new Date().toISOString().split("T")[0],
    check_time: "08:00",
    shift_name: "Ca 1",
    batch_number: "",
    product_name: t("haccp_ext.default_md_product_name"),
    fe_standard_mm: 0.5,
    fe_detected: true,
    sus_standard_mm: 0.8,
    sus_detected: true,
    rejection_mechanism_working: true,
    metal_detected_count: 0,
    corrective_action: "",
    checked_by_name: t("haccp_ext.default_checker_name"),
    verified_by_name: t("haccp_ext.default_verifier_name"),
    notes: "",
  });

  const [showStageModal, setShowStageModal] = useState(false);
  const [editingStageLog, setEditingStageLog] = useState<InProcessQCLog | null>(null);
  const [stageForm, setStageForm] = useState({
    inspection_code: "",
    stage_code: "DRYING_COOLING",
    stage_name: t("haccp_ext.default_stage_name"),
    log_date: new Date().toISOString().split("T")[0],
    check_time: "09:30",
    shift_name: "Ca 1",
    batch_number: "",
    product_name: t("haccp_ext.default_stage_product"),
    criteria_data_str: JSON.stringify(
      {
        drying_temp_c: 85,
        drying_time_min: 45,
        moisture_percent: 11.5,
        cooling_temp_c: 28,
        appearance: t("haccp_ext.default_stage_appearance"),
      },
      null,
      2,
    ),
    overall_status: "PASSED",
    deviations: "",
    corrective_actions: "",
    inspector_name: t("haccp_ext.default_checker_name"),
    supervisor_name: t("haccp_ext.default_verifier_name"),
    notes: "",
  });

  // Reviews Filters & Modal
  const [reviewSearch, setReviewSearch] = useState("");
  const [reviewFilterType, setReviewFilterType] = useState<string>("ALL");
  const [reviewFilterConclusion, setReviewFilterConclusion] = useState<string>("ALL");
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [editingReview, setEditingReview] = useState<HACCPPlanReview | null>(null);
  const [reviewForm, setReviewForm] = useState<any>({
    review_code: "",
    plan_id: "",
    review_date: new Date().toISOString().split("T")[0],
    review_type: "PERIODIC",
    change_request_id: "",
    scope_and_objective:
      t("haccp_ext.default_review_scope"),
    reviewers: t("haccp_ext.default_reviewers"),
    ccp_audit_summary: t("haccp_ext.default_ccp_audit_summary"),
    prp_audit_summary: t("haccp_ext.default_prp_audit_summary"),
    hazard_analysis_validity: true,
    monitoring_records_adequate: true,
    corrective_actions_effective: true,
    findings: t("haccp_ext.default_review_findings"),
    required_actions: t("haccp_ext.default_review_actions"),
    conclusion: "COMPLIANT",
    approved_by: t("haccp_ext.default_approved_by"),
    approval_date: new Date().toISOString().split("T")[0],
    status: "APPROVED",
    notes: "",
  });

  // Filters
  const [ccpSearch, setCcpSearch] = useState("");
  const [ccpStatusFilter, setCcpStatusFilter] = useState("ALL");
  const [hzTypeFilter, setHzTypeFilter] = useState("ALL");
  const [hzClassFilter, setHzClassFilter] = useState("ALL");
  const [logCcpFilter, setLogCcpFilter] = useState("ALL");
  const [logStatusFilter, setLogStatusFilter] = useState("ALL");
  const [logHazardGroupFilter, setLogHazardGroupFilter] = useState("ALL");

  // HACCP Plan Modal
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState<HACCPPlan | null>(null);
  const [planForm, setPlanForm] = useState({
    plan_code: "",
    plan_name: "",
    product_line: t("haccp_ext.default_product_line"),
    version: "1.0",
    team_leader: t("haccp_ext.default_team_leader"),
    approved_by: t("haccp_ext.default_approved_by"),
    scope_description: "",
    status: "ACTIVE",
  });

  // Step Modal
  const [showStepModal, setShowStepModal] = useState(false);
  const [editingStep, setEditingStep] = useState<ProcessStep | null>(null);
  const [stepForm, setStepForm] = useState({
    plan_id: "",
    step_number: 1,
    step_name: "",
    product_line: t("haccp_ext.default_product_line"),
    description: "",
    role: "",
    is_ccp_or_oprp: false,
  });

  // Workflow Studio Modal
  const [showWorkflowStudio, setShowWorkflowStudio] = useState(false);

  // CCP Modal
  const [showCCPModal, setShowCCPModal] = useState(false);
  const [editingCCP, setEditingCCP] = useState<CCPDefinition | null>(null);
  const [ccpModalPlanId, setCcpModalPlanId] = useState<string>("");
  const [ccpForm, setCcpForm] = useState({
    ccp_code: "",
    name: "",
    process_step_id: "",
    hazard_description: "",
    param_name: t("haccp_ext.default_param_core_temp"),
    min_val: "",
    max_val: "",
    unit: "°C",
    time_min_sec: "",
    condition_text: "",
    monitoring_frequency: t("haccp_ext.default_freq_per_batch"),
    monitoring_method: "",
    corrective_action_plan: "",
    responsible_role: t("haccp_ext.default_role_qc_shift"),
    status: "ACTIVE",
  });

  // Hazard Modal
  const [showHazardModal, setShowHazardModal] = useState(false);
  const [editingHazard, setEditingHazard] = useState<HazardAnalysis | null>(null);
  const [hazardModalPlanId, setHazardModalPlanId] = useState<string>("");
  const [hazardForm, setHazardForm] = useState({
    step_id: "",
    hazard_type: "BIOLOGICAL",
    hazard_name: "",
    potential_consequence: "",
    likelihood: 2,
    severity: 2,
    is_significant: true,
    control_measure: "",
    q1: "YES",
    q2: "NO",
    q3: "YES",
    q4: "NO",
    classification: "PRP",
    notes: "",
  });

  // Log Modal
  const [showLogModal, setShowLogModal] = useState(false);
  const [showOcrModal, setShowOcrModal] = useState(false);
  const [selectedCCPForLog, setSelectedCCPForLog] = useState<CCPDefinition | null>(null);
  const [logForm, setLogForm] = useState({
    ccp_id: "",
    batch_number: "LOT-2026-B0" + Math.floor(Math.random() * 8 + 1),
    hazard_group: "PHYSICAL",
    parameter_name: t("haccp_ext.default_param_freezing_temp"),
    measured_value: "",
    unit: "°C",
    deviation_action: "",
    notes: "",
  });

  // Dynamic Form Monitor Modal
  const [showDynamicFormLog, setShowDynamicFormLog] = useState(false);
  const [formTemplateCCP, setFormTemplateCCP] = useState<FormTemplateData | null>(null);

  const [showPrintPlanModal, setShowPrintPlanModal] = useState(false);
  const [showPrintLogModal, setShowPrintLogModal] = useState(false);
  const [selectedPrintPlan, setSelectedPrintPlan] = useState<HACCPPlan | null>(null);
  const [printPlanType, setPrintPlanType] = useState<"MASTER_SUMMARY" | "SINGLE_PLAN">(
    "MASTER_SUMMARY",
  );
  const [logFilterPlanId, setLogFilterPlanId] = useState<string>("ALL");

  // Deleting Confirmation States
  const [deletingPlan, setDeletingPlan] = useState<HACCPPlan | null>(null);
  const [deletingStep, setDeletingStep] = useState<ProcessStep | null>(null);
  const [deletingCCP, setDeletingCCP] = useState<CCPDefinition | null>(null);
  const [deletingHazard, setDeletingHazard] = useState<HazardAnalysis | null>(null);

  // Plans directory filters, view mode & flowchart accordion states
  const [planSearch, setPlanSearch] = useState("");
  const [planStatusFilter, setPlanStatusFilter] = useState("ALL");
  const [planViewMode, setPlanViewMode] = useState<"grid" | "table">("grid");
  const [collapsedPlanIds, setCollapsedPlanIds] = useState<Set<string>>(new Set());

  const toggleCollapsePlan = (planId: string) => {
    setCollapsedPlanIds((prev) => {
      const next = new Set(prev);
      if (next.has(planId)) {
        next.delete(planId);
      } else {
        next.add(planId);
      }
      return next;
    });
  };

  const collapseAllPlans = () => {
    setCollapsedPlanIds(new Set(plans.map((p) => p.plan_id)));
  };

  const expandAllPlans = () => {
    setCollapsedPlanIds(new Set());
  };

  // AI states
  const [aiStepName, setAiStepName] = useState(AI_STEP_PRESETS[0].step_name);
  const [aiProductLine, setAiProductLine] = useState(AI_STEP_PRESETS[0].product_line);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiHazardResults, setAiHazardResults] = useState<any | null>(null);

  const [aiDevPreset, setAiDevPreset] = useState(AI_DEVIATION_PRESETS[0]);
  const [aiDevLoading, setAiDevLoading] = useState(false);
  const [aiDevResults, setAiDevResults] = useState<any | null>(null);

  // Dynamic Forms attached to process steps
  const [tenantForms, setTenantForms] = useState<TenantFormTemplate[]>([]);
  const [fillingStepForm, setFillingStepForm] = useState<{
    stepName: string;
    template: TenantFormTemplate;
  } | null>(null);
  const [linkingStep, setLinkingStep] = useState<ProcessStep | null>(null);

  const getFormsForStep = (step: ProcessStep): TenantFormTemplate[] => {
    const sName = (step.step_name || "").toLowerCase();
    const explicit = tenantForms.filter(
      (f) =>
        f.process_step_code &&
        (f.process_step_code.toLowerCase() === sName ||
          sName.includes(f.process_step_code.toLowerCase()) ||
          f.process_step_code.toLowerCase().includes(sName)),
    );
    if (explicit.length > 0) return explicit;

    return tenantForms.filter((f) => {
      const code = (f.form_code || "").toUpperCase();
      const title = (f.title || "").toLowerCase();
      if (sName.includes("tiếp nhận") || sName.includes("nguyên liệu")) {
        return code === "BM-04" || title.includes("tiếp nhận") || title.includes("nguyên liệu đầu vào");
      }
      if (sName.includes("luộc")) {
        return code === "BM-13" || title.includes("luộc");
      }
      if (sName.includes("làm nguội") || sName.includes("làm lạnh")) {
        return code === "BM-14" || title.includes("làm nguội");
      }
      if (sName.includes("sấy") || sName.includes("rang")) {
        return code === "BM-12" || title.includes("sấy");
      }
      if (sName.includes("đóng gói") || sName.includes("định lượng") || sName.includes("nhãn")) {
        return code === "BM-13" || code === "BM-17" || title.includes("đóng gói");
      }
      if (sName.includes("bảo quản") || sName.includes("kho") || sName.includes("thành phẩm")) {
        return code === "BM-16" || code === "BM-18" || code === "BM-19" || title.includes("thành phẩm");
      }
      if (step.is_ccp_or_oprp) {
        return code === "BM-14" || code === "BM-15" || f.bridge_target === "CCP_LOG";
      }
      return false;
    });
  };

  const renderStepFormsBar = (step: ProcessStep) => {
    const matched = getFormsForStep(step);
    return (
      <div className="mt-2 pt-2 border-t border-slate-200/80 flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1 mr-0.5">
          <FileSpreadsheet className="w-3 h-3 text-emerald-600" />
          Biểu mẫu công đoạn:
        </span>
        {matched.map((tpl) => (
          <button
            key={tpl.template_id}
            type="button"
            onClick={() => setFillingStepForm({ stepName: step.step_name, template: tpl })}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 transition-colors"
            title={`Mở biểu mẫu ${tpl.form_code} để cập nhật số liệu cho công đoạn này`}
          >
            <span className="font-mono">{tpl.form_code}</span>
            <span className="max-w-[160px] truncate font-medium">{tpl.title}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setLinkingStep(step)}
          className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:border-emerald-400 hover:text-emerald-700 transition-colors"
          title="Gắn thêm biểu mẫu từ Form Builder vào công đoạn này"
        >
          <Link2 className="w-3 h-3" />
          {matched.length === 0 ? "Gắn biểu mẫu" : "+ Gắn"}
        </button>
      </div>
    );
  };

  // Fetch all data via HACCP Service Facade
  const fetchData = async () => {
    try {
      setLoading(true);
      const [bundle, formsList] = await Promise.all([
        haccpService.fetchAllBundle(),
        formService.listTemplates().catch(() => [] as TenantFormTemplate[]),
      ]);
      setStats(bundle.stats);
      setPlans(bundle.plans);
      setSteps(bundle.steps);
      setHazards(bundle.hazards);
      setCcps(bundle.ccps);
      setLogs(bundle.logs);
      setReviews(bundle.reviews);
      setChangeRequests([]);
      setMetalDetectorLogs(bundle.metalDetectorLogs);
      setInProcessLogs(bundle.inProcessLogs);
      setTenantForms(formsList);
    } catch (err: any) {
      console.error(err);
      toast.error(t("haccp_ext.toast_load_error") + (err.response?.data?.detail || err.message));
    } finally {
      setLoading(false);
    }
  };

  // HANDLERS THẨM TRA ĐỊNH KỲ KẾ HOẠCH HACCP & OPRP
  const openNewReview = () => {
    setEditingReview(null);
    const codeNum = reviews.length + 1;
    const defaultPlan = plans[0]?.plan_id || "";
    setReviewForm({
      review_code: `HACCP-REV-2026-${String(codeNum).padStart(3, "0")}`,
      plan_id: selectedPlanId !== "ALL" ? selectedPlanId : defaultPlan,
      review_date: new Date().toISOString().split("T")[0],
      review_type: "PERIODIC",
      change_request_id: "",
      scope_and_objective:
        t("haccp_ext.default_review_scope"),
      reviewers: t("haccp_ext.default_reviewers"),
      ccp_audit_summary: t("haccp_ext.default_ccp_audit_summary"),
      prp_audit_summary: t("haccp_ext.default_prp_audit_summary"),
      hazard_analysis_validity: true,
      monitoring_records_adequate: true,
      corrective_actions_effective: true,
      findings: t("haccp_ext.default_review_findings"),
      required_actions: t("haccp_ext.default_review_actions"),
      conclusion: "COMPLIANT",
      approved_by: t("haccp_ext.default_approved_by"),
      approval_date: new Date().toISOString().split("T")[0],
      status: "APPROVED",
      notes: "",
    });
    setReviewModalOpen(true);
  };

  const openEditReview = (r: HACCPPlanReview) => {
    setEditingReview(r);
    setReviewForm({
      review_code: r.review_code,
      plan_id: r.plan_id,
      review_date: r.review_date,
      review_type: r.review_type,
      change_request_id: r.change_request_id ? String(r.change_request_id) : "",
      scope_and_objective: r.scope_and_objective,
      reviewers: r.reviewers,
      ccp_audit_summary: r.ccp_audit_summary || "",
      prp_audit_summary: r.prp_audit_summary || "",
      hazard_analysis_validity: r.hazard_analysis_validity,
      monitoring_records_adequate: r.monitoring_records_adequate,
      corrective_actions_effective: r.corrective_actions_effective,
      findings: r.findings || "",
      required_actions: r.required_actions || "",
      conclusion: r.conclusion,
      approved_by: r.approved_by || "",
      approval_date: r.approval_date || "",
      status: r.status,
      notes: r.notes || "",
    });
    setReviewModalOpen(true);
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...reviewForm,
        change_request_id: reviewForm.change_request_id
          ? Number(reviewForm.change_request_id)
          : null,
        approval_date: reviewForm.approval_date || null,
      };
      if (editingReview) {
        await api.put(`/haccp/reviews/${editingReview.id}`, payload);
        toast.success(t("haccp_ext.toast_review_updated"));
      } else {
        await api.post("/haccp/reviews", payload);
        toast.success(t("haccp_ext.toast_review_created"));
      }
      setReviewModalOpen(false);
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("haccp_ext.toast_review_save_error"));
    }
  };

  const handleDeleteReview = async (id: number) => {
    if (!confirm(t("haccp_ext.confirm_delete_review"))) return;
    try {
      await api.delete(`/haccp/reviews/${id}`);
      toast.success(t("haccp_ext.toast_review_deleted"));
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("haccp_ext.toast_delete_error"));
    }
  };

  // IN BIÊN BẢN THẨM TRA KẾ HOẠCH HACCP & OPRP (BM-HACCP-REV-01)
  const handlePrintHACCPReview = (rev: HACCPPlanReview) => {
    const p = plans.find((pl) => pl.plan_id === rev.plan_id);
    const cr = changeRequests.find((c) => c.id === rev.change_request_id);
    const html = `
      <div style="font-family: 'Times New Roman', serif; font-size: 11pt; line-height: 1.45; color: #111; padding: 25px 30px;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
          <tr>
            <td style="width: 25%; text-align: center; border: 1px solid #333; padding: 6px;">
              <strong style="font-size: 13pt; color: #047857;">WCERT FOOD</strong><br/>
              <span style="font-size: 9pt;">${t("haccp_ext.print_fsms_system")}</span>
            </td>
            <td style="width: 50%; text-align: center; border: 1px solid #333; padding: 6px;">
              <strong style="font-size: 13pt; text-transform: uppercase;">${t("haccp_ext.print_rev_title")}</strong><br/>
              <span style="font-size: 10pt; font-weight: bold;">${t("haccp_ext.print_rev_basis")}</span>
            </td>
            <td style="width: 25%; border: 1px solid #333; padding: 6px; font-size: 9pt;">
              ${t("haccp_ext.print_form_label")} <strong>BM-HACCP-REV-01</strong><br/>
              ${t("haccp_ext.print_rev_code")} <strong>${rev.review_code}</strong><br/>
              ${t("haccp_ext.print_rev_date")} <strong>${rev.review_date}</strong>
            </td>
          </tr>
        </table>

        <div style="border: 1px solid #333; padding: 10px; margin-bottom: 15px; font-size: 10.5pt; background-color: #f8fafc;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="width: 50%; padding: 3px 0;"><strong>${t("haccp_ext.print_haccp_plan")}</strong> ${p ? `${p.plan_name} (${p.plan_code})` : rev.plan_id}</td>
              <td style="width: 50%; padding: 3px 0;"><strong>${t("haccp_ext.print_rev_type")}</strong> ${
                rev.review_type === "PERIODIC"
                  ? t("haccp_ext.print_rev_type_periodic")
                  : rev.review_type === "POST_CHANGE"
                    ? t("haccp_ext.print_rev_type_post_change")
                    : rev.review_type === "INCIDENT_TRIGGERED"
                      ? t("haccp_ext.print_rev_type_incident")
                      : t("haccp_ext.print_rev_type_annual")
              }</td>
            </tr>
            <tr>
              <td style="padding: 3px 0;"><strong>${t("haccp_ext.print_rev_team")}</strong> ${rev.reviewers}</td>
              <td style="padding: 3px 0;"><strong>${t("haccp_ext.print_rev_mcr")}</strong> ${
                cr ? `${cr.change_code} - ${cr.title}` : rev.change_request_code || t("haccp_ext.print_none")
              }</td>
            </tr>
            <tr>
              <td colspan="2" style="padding: 3px 0;"><strong>${t("haccp_ext.print_rev_scope")}</strong> ${rev.scope_and_objective}</td>
            </tr>
          </table>
        </div>

        <h4 style="margin: 10px 0 6px 0; font-size: 11pt; text-transform: uppercase;">${t("haccp_ext.print_rev_sec1")}</h4>
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 15px; font-size: 10.5pt;" border="1" cellpadding="6">
          <tr style="background-color: #f1f5f9; font-weight: bold; text-align: center;">
            <th style="width: 10%;">STT</th>
            <th style="width: 60%;">${t("haccp_ext.print_rev_col_criteria")}</th>
            <th style="width: 30%;">${t("haccp_ext.print_rev_col_result")}</th>
          </tr>
          <tr>
            <td style="text-align: center;">1.1</td>
            <td><strong>${t("haccp_ext.print_rev_crit_1_title")}</strong><br/><span style="font-size: 9.5pt; color: #475569;">${t("haccp_ext.print_rev_crit_1_desc")}</span></td>
            <td style="text-align: center; font-weight: bold; color: ${rev.hazard_analysis_validity ? "#047857" : "#b91c1c"};">
              ${rev.hazard_analysis_validity ? t("haccp_ext.print_rev_valid") : t("haccp_ext.print_rev_invalid")}
            </td>
          </tr>
          <tr>
            <td style="text-align: center;">1.2</td>
            <td><strong>${t("haccp_ext.print_rev_crit_2_title")}</strong><br/><span style="font-size: 9.5pt; color: #475569;">${t("haccp_ext.print_rev_crit_2_desc")}</span></td>
            <td style="text-align: center; font-weight: bold; color: ${rev.monitoring_records_adequate ? "#047857" : "#b91c1c"};">
              ${rev.monitoring_records_adequate ? t("haccp_ext.print_rev_adequate") : t("haccp_ext.print_rev_inadequate")}
            </td>
          </tr>
          <tr>
            <td style="text-align: center;">1.3</td>
            <td><strong>${t("haccp_ext.print_rev_crit_3_title")}</strong><br/><span style="font-size: 9.5pt; color: #475569;">${t("haccp_ext.print_rev_crit_3_desc")}</span></td>
            <td style="text-align: center; font-weight: bold; color: ${rev.corrective_actions_effective ? "#047857" : "#b91c1c"};">
              ${rev.corrective_actions_effective ? t("haccp_ext.print_rev_effective") : t("haccp_ext.print_rev_ineffective")}
            </td>
          </tr>
        </table>

        <h4 style="margin: 10px 0 6px 0; font-size: 11pt; text-transform: uppercase;">${t("haccp_ext.print_rev_sec2")}</h4>
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 15px; font-size: 10.5pt;" border="1" cellpadding="6">
          <tr>
            <td style="width: 35%; vertical-align: top; background-color: #f8fafc;"><strong>${t("haccp_ext.print_rev_ccp_audit")}</strong></td>
            <td>${rev.ccp_audit_summary || t("haccp_ext.default_ccp_audit_summary")}</td>
          </tr>
          <tr>
            <td style="vertical-align: top; background-color: #f8fafc;"><strong>${t("haccp_ext.print_rev_prp_audit")}</strong></td>
            <td>${rev.prp_audit_summary || t("haccp_ext.default_prp_audit_summary")}</td>
          </tr>
          <tr>
            <td style="vertical-align: top; background-color: #f8fafc;"><strong>${t("haccp_ext.print_rev_findings")}</strong></td>
            <td>${rev.findings || t("haccp_ext.default_review_findings")}</td>
          </tr>
          <tr>
            <td style="vertical-align: top; background-color: #f8fafc;"><strong>${t("haccp_ext.print_rev_actions")}</strong></td>
            <td>${rev.required_actions || t("haccp_ext.default_review_actions")}</td>
          </tr>
        </table>

        <div style="border: 2px solid ${
          rev.conclusion === "COMPLIANT"
            ? "#047857"
            : rev.conclusion === "NEEDS_UPDATE"
              ? "#d97706"
              : "#b91c1c"
        }; padding: 12px; border-radius: 4px; margin-bottom: 20px; text-align: center;">
          <strong style="font-size: 12pt; text-transform: uppercase;">${t("haccp_ext.print_rev_conclusion")}</strong>
          <span style="font-size: 12pt; font-weight: bold; color: ${
            rev.conclusion === "COMPLIANT"
              ? "#047857"
              : rev.conclusion === "NEEDS_UPDATE"
                ? "#d97706"
                : "#b91c1c"
          };">
            ${
              rev.conclusion === "COMPLIANT"
                ? t("haccp_ext.print_rev_conc_compliant")
                : rev.conclusion === "NEEDS_UPDATE"
                  ? t("haccp_ext.print_rev_conc_update")
                  : t("haccp_ext.print_rev_conc_deficiency")
            }
          </span>
        </div>

        <table style="width: 100%; border-collapse: collapse; margin-top: 30px; text-align: center; font-size: 11pt;">
          <tr>
            <td style="width: 50%; vertical-align: top;">
              <strong>${t("haccp_ext.print_rev_sig_lead")}</strong><br/>
              <span style="font-size: 10pt; font-style: italic;">${t("haccp_ext.print_sig_sign_name")}</span>
              <div style="height: 60px;"></div>
              <strong>${rev.reviewers.split(",")[0] || t("haccp_ext.print_role_haccp_lead")}</strong>
            </td>
            <td style="width: 50%; vertical-align: top;">
              <strong>${t("haccp_ext.print_rev_sig_mgmt")}</strong><br/>
              <span style="font-size: 10pt; font-style: italic;">${t("haccp_ext.print_sig_sign_stamp")}</span>
              <div style="height: 60px;"></div>
              <strong>${rev.approved_by || t("haccp_ext.default_approved_by")}</strong>
            </td>
          </tr>
        </table>
      </div>
    `;
    printHtml(html);
  };

  const handlePrintHaccpPlan = () => {
    if (printPlanType === "MASTER_SUMMARY") {
      // BÁO CÁO TỔNG HỢP TOÀN NHÀ MÁY (BM-HACCP-MASTER-01)
      const reportDate = new Date().toLocaleDateString("vi-VN");
      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>${t("haccp_ext.print_master_doc_title")}</title>
          <meta charset="utf-8" />
          <style>
            @page { size: A4 landscape; margin: 10mm 12mm; }
            * { box-sizing: border-box; }
            body { font-family: "Times New Roman", Times, serif; font-size: 10pt; line-height: 1.35; color: #0f172a; background: #fff; margin: 0; padding: 10px; }
            .header-tbl { width: 100%; border-collapse: collapse; margin-bottom: 12px; border: 1.5px solid #1e293b; }
            .header-tbl td { padding: 6px 10px; vertical-align: middle; border: 1px solid #1e293b; }
            .title { text-align: center; font-size: 13.5pt; font-weight: 900; text-transform: uppercase; margin: 0; color: #0f172a; }
            .sub { text-align: center; font-size: 8.5pt; font-style: italic; margin-top: 2px; color: #475569; }
            .meta-tbl { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 9pt; border: 1px solid #1e293b; }
            .meta-tbl td { padding: 5px 8px; border: 1px solid #cbd5e1; }
            .plan-tbl { width: 100%; max-width: 100%; table-layout: fixed; border-collapse: collapse; margin-bottom: 14px; font-size: 8.5pt; }
            .plan-tbl th, .plan-tbl td { border: 1px solid #334155; padding: 5px 6px; word-break: break-word; overflow-wrap: break-word; }
            .plan-tbl th { background-color: #f1f5f9; text-align: center; font-weight: bold; color: #0f172a; }
            .sig-tbl { width: 100%; border-collapse: collapse; margin-top: 20px; text-align: center; font-size: 9.5pt; page-break-inside: avoid; }
            .sig-tbl td { width: 50%; vertical-align: top; padding: 6px 12px; }
            .footer-note { margin-top: 15px; font-size: 8pt; text-align: center; color: #64748b; border-top: 1px solid #cbd5e1; padding-top: 6px; }
          </style>
        </head>
        <body>
          <table class="header-tbl">
            <tr>
              <td style="width: 28%; text-align: left; padding: 6px 10px;">
                <div style="display: flex; align-items: center; gap: 8px;">
                  <img src="${LOGO_BASE64}" style="height: 46px; width: auto; object-fit: contain;" alt="Logo" />
                  <div>
                    <div style="font-weight: 800; font-size: 11px; text-transform: uppercase; color: #0f172a; line-height: 1.25;">${t("haccp_ext.print_company_name")}</div>
                    <div style="font-size: 8.5pt; color: #475569; margin-top: 2px;">${t("haccp_ext.print_dept_fsms")}</div>
                  </div>
                </div>
              </td>
              <td style="width: 48%; text-align: center;">
                <h1 class="title">${t("haccp_ext.print_master_title")}</h1>
                <div class="sub">${t("haccp_ext.print_master_sub")}</div>
              </td>
              <td style="width: 24%; font-size: 8.5pt;">
                ${t("haccp_ext.print_form_label")} <strong>BM-HACCP-MASTER-01</strong><br/>
                ${t("haccp_ext.print_standard_label")} <strong>ISO 22000:2018</strong><br/>
                ${t("haccp_ext.print_export_date")} <strong>${reportDate}</strong><br/>
                ${t("haccp_ext.print_total_label")} <strong>${plans.length} ${t("haccp_ext.print_plans_unit")}</strong>
              </td>
            </tr>
          </table>

          <table class="meta-tbl">
            <tr>
              <td style="width: 50%;"><strong>${t("haccp_ext.print_reporting_unit")}</strong> ${t("haccp_ext.print_fsms_board")}</td>
              <td style="width: 50%;"><strong>${t("haccp_ext.print_scope_label")}</strong> ${t("haccp_ext.print_scope_all_plants")}</td>
            </tr>
            <tr>
              <td><strong>${t("haccp_ext.print_mgmt_sys")}</strong> ISO 22000:2018 / HACCP</td>
              <td><strong>${t("haccp_ext.print_ctrl_scale")}</strong> ${steps.length} ${t("haccp_ext.print_steps_seq")} • ${steps.filter((s) => s.is_ccp_or_oprp).length + ccps.length} ${t("haccp_ext.print_ccp_oprp_pts")}</td>
            </tr>
          </table>

          <!-- Bảng kế hoạch: các cột cộng lại đúng 100% (4+13+25+15+13+12+6+6+6 = 100%) -->
          <table class="plan-tbl">
            <thead>
              <tr>
                <th style="width: 4%;">STT</th>
                <th style="width: 13%;">${t("haccp_ext.print_col_plan_code")}</th>
                <th style="width: 25%;">${t("haccp_ext.print_col_plan_name")}</th>
                <th style="width: 15%;">${t("haccp_ext.print_col_line")}</th>
                <th style="width: 13%;">${t("haccp_ext.print_col_lead")}</th>
                <th style="width: 12%;">${t("haccp_ext.print_col_scale")}</th>
                <th style="width: 6%;">${t("haccp_ext.print_col_version")}</th>
                <th style="width: 6%;">${t("haccp_ext.print_col_eff_date")}</th>
                <th style="width: 6%;">${t("haccp_ext.print_col_status")}</th>
              </tr>
            </thead>
            <tbody>
              ${
                plans.length === 0
                  ? `
                <tr>
                  <td colspan="9" style="text-align: center; padding: 18px; color: #64748b; font-style: italic; background: #f8fafc;">
                    ${t("haccp_ext.print_no_plans_sys")}
                  </td>
                </tr>
              `
                  : plans
                      .map((p, idx) => {
                        const pSteps = steps.filter((s) => s.plan_id === p.plan_id);
                        const pCcps = pSteps.filter(
                          (s) =>
                            s.is_ccp_or_oprp ||
                            ccps.some(
                              (c) => c.process_step_id === s.step_id || c.plan_id === p.plan_id,
                            ),
                        );
                        return `
                  <tr>
                    <td style="text-align: center;">${idx + 1}</td>
                    <td style="font-family: monospace; font-weight: bold; color: #047857; text-align: center;">${p.plan_code}</td>
                    <td><strong>${p.plan_name}</strong><br/><span style="font-size: 7.5pt; color: #64748b;">${p.scope_description || t("haccp_ext.print_default_scope_short")}</span></td>
                    <td>${p.product_line}</td>
                    <td>${p.team_leader}</td>
                    <td style="text-align: center; font-weight: bold;">${pSteps.length} ${t("haccp_ext.print_steps_unit")} • <span style="color: #b91c1c;">${pCcps.length} CCP</span></td>
                    <td style="text-align: center;">Ver ${p.version}</td>
                    <td style="text-align: center;">${p.effective_date || "15/01/2026"}</td>
                    <td style="text-align: center; font-weight: bold; color: ${p.status === "APPROVED" || p.status === "ACTIVE" ? "#047857" : "#d97706"};">${p.status}</td>
                  </tr>
                `;
                      })
                      .join("")
              }
            </tbody>
          </table>

          <div style="border: 1px solid #047857; background: #f0fdf4; padding: 7px 12px; border-radius: 4px; font-size: 8.5pt; color: #166534; margin-bottom: 12px;">
            <strong>${t("haccp_ext.print_master_commit_title")}</strong> ${t("haccp_ext.print_master_commit_body")}
          </div>

          <table class="sig-tbl">
            <tr>
              <td>
                <strong>${t("haccp_ext.print_sig_haccp_lead")}</strong><br/>
                <i>${t("haccp_ext.print_sig_sign_name")}</i><br/><br/><br/><br/>
                <strong>${plans[0]?.team_leader || t("haccp_ext.print_role_fs_lead")}</strong>
              </td>
              <td>
                <strong>${t("haccp_ext.print_sig_director")}</strong><br/>
                <i>${t("haccp_ext.print_sig_sign_stamp")}</i><br/><br/><br/><br/>
                <strong>${plans[0]?.approved_by || "Lê Hoàng Quân"}</strong>
              </td>
            </tr>
          </table>

          <div class="footer-note">
            ${t("haccp_ext.print_footer_master")}
          </div>
        </body>
        </html>
      `;
      printHtml(html, `Bao_Cao_Tong_Hop_Ke_Hoach_HACCP_Master.pdf`, "landscape");
    } else {
      // KẾ HOẠCH CHI TIẾT TỪNG DÂY CHUYỀN (BM-HACCP-01)
      const p = selectedPrintPlan || currentPlan || plans[0];
      if (!p) {
        toast.error(t("haccp_ext.toast_select_plan_export"));
        return;
      }
      const planSteps = steps
        .filter((s) => s.plan_id === p.plan_id)
        .sort((a, b) => a.step_number - b.step_number);

      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>${t("haccp_ext.print_single_doc_title", { code: p.plan_code })}</title>
          <meta charset="utf-8" />
          <style>
            @page { size: A4 landscape; margin: 10mm 12mm; }
            * { box-sizing: border-box; }
            body { font-family: "Times New Roman", Times, serif; font-size: 9.5pt; line-height: 1.35; color: #0f172a; background: #fff; margin: 0; padding: 10px; }
            .header-tbl { width: 100%; border-collapse: collapse; margin-bottom: 12px; border: 1.5px solid #1e293b; }
            .header-tbl td { padding: 6px 10px; vertical-align: middle; border: 1px solid #1e293b; }
            .title { text-align: center; font-size: 13.5pt; font-weight: 900; text-transform: uppercase; margin: 0; color: #0f172a; }
            .sub { text-align: center; font-size: 8.5pt; font-style: italic; margin-top: 2px; color: #475569; }
            .meta-tbl { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 9pt; border: 1px solid #1e293b; }
            .meta-tbl td { padding: 5px 8px; border: 1px solid #cbd5e1; }
            .plan-tbl { width: 100%; max-width: 100%; table-layout: fixed; border-collapse: collapse; margin-bottom: 12px; font-size: 8.5pt; }
            .plan-tbl th, .plan-tbl td { border: 1px solid #334155; padding: 5px 6px; word-break: break-word; overflow-wrap: break-word; }
            .plan-tbl th { background-color: #f1f5f9; text-align: center; font-weight: bold; color: #0f172a; }
            .badge-ccp { display: inline-block; padding: 2px 6px; font-weight: bold; border-radius: 3px; background-color: #fee2e2; color: #991b1b; border: 1px solid #f87171; font-size: 7.5pt; }
            .badge-prp { display: inline-block; padding: 2px 6px; font-weight: bold; border-radius: 3px; background-color: #ecfdf5; color: #065f46; border: 1px solid #6ee7b7; font-size: 7.5pt; }
            .sig-tbl { width: 100%; border-collapse: collapse; margin-top: 20px; text-align: center; font-size: 9.5pt; page-break-inside: avoid; }
            .sig-tbl td { width: 50%; vertical-align: top; padding: 6px 12px; }
            .validation-box { border: 1px solid #0f766e; background: #f0fdf4; padding: 7px 12px; border-radius: 4px; font-size: 8.5pt; color: #115e59; margin-bottom: 12px; }
            .footer-note { margin-top: 15px; font-size: 8pt; text-align: center; color: #64748b; border-top: 1px solid #cbd5e1; padding-top: 6px; }
          </style>
        </head>
        <body>
          <table class="header-tbl">
            <tr>
              <td style="width: 28%; text-align: left; padding: 6px 10px;">
                <div style="display: flex; align-items: center; gap: 8px;">
                  <img src="${LOGO_BASE64}" style="height: 46px; width: auto; object-fit: contain;" alt="Logo" />
                  <div>
                    <div style="font-weight: 800; font-size: 11px; text-transform: uppercase; color: #0f172a; line-height: 1.25;">${t("haccp_ext.print_company_name")}</div>
                    <div style="font-size: 8.5pt; color: #475569; margin-top: 2px;">${t("haccp_ext.print_dept_fsms")}</div>
                  </div>
                </div>
              </td>
              <td style="width: 48%; text-align: center;">
                <h1 class="title">${t("haccp_ext.print_single_title")}</h1>
                <div class="sub">${t("haccp_ext.print_single_sub")}</div>
              </td>
              <td style="width: 24%; font-size: 8.5pt;">
                ${t("haccp_ext.print_form_label")} <strong>BM-HACCP-01</strong><br/>
                ${t("haccp_ext.print_plan_code_label")} <strong>${p.plan_code}</strong><br/>
                ${t("haccp_ext.print_version_label")} <strong>Ver ${p.version}</strong>
              </td>
            </tr>
          </table>

          <table class="meta-tbl">
            <tr>
              <td style="width: 50%;"><strong>${t("haccp_ext.print_plan_name_label")}</strong> ${p.plan_name}</td>
              <td style="width: 50%;"><strong>${t("haccp_ext.print_line_label")}</strong> ${p.product_line}</td>
            </tr>
            <tr>
              <td><strong>${t("haccp_ext.print_lead_label")}</strong> ${p.team_leader}</td>
              <td><strong>${t("haccp_ext.print_approver_label")}</strong> ${p.approved_by || t("haccp_ext.default_approved_by")}</td>
            </tr>
            <tr>
              <td><strong>${t("haccp_ext.print_eff_date_label")}</strong> ${p.effective_date || "15/01/2026"}</td>
              <td><strong>${t("haccp_ext.print_ctrl_scope_label")}</strong> ${p.scope_description || t("haccp_ext.print_default_full_scope")}</td>
            </tr>
          </table>

          <!-- Bảng chi tiết: các cột cộng lại đúng 100% (8+15+6+18+17+15+13+8 = 100%) -->
          <table class="plan-tbl">
            <thead>
              <tr>
                <th style="width: 8%;">${t("haccp_ext.print_col_ccp_code")}</th>
                <th style="width: 15%;">${t("haccp_ext.print_col_flow_step")}</th>
                <th style="width: 6%;">${t("haccp_ext.print_col_class")}</th>
                <th style="width: 18%;">${t("haccp_ext.print_col_hazard")}</th>
                <th style="width: 17%;">${t("haccp_ext.print_col_cl")}</th>
                <th style="width: 15%;">${t("haccp_ext.print_col_mon")}</th>
                <th style="width: 13%;">${t("haccp_ext.print_col_capa")}</th>
                <th style="width: 8%;">${t("haccp_ext.print_col_resp")}</th>
              </tr>
            </thead>
            <tbody>
              ${
                planSteps.length === 0
                  ? `
                <tr>
                  <td colspan="8" style="text-align: center; padding: 22px; color: #475569; background: #f8fafc; font-size: 9.5pt;">
                    <strong>${t("haccp_ext.print_no_steps_in_plan", { code: p.plan_code })}</strong><br/>
                    <span style="font-size: 8.5pt; color: #64748b;">${t("haccp_ext.print_no_steps_hint")}</span>
                  </td>
                </tr>
              `
                  : planSteps
                      .map((s) => {
                        const ccpDef = ccps.find(
                          (c) =>
                            c.process_step_id === s.step_id ||
                            (c.plan_id === p.plan_id &&
                              c.name?.toLowerCase().includes(s.step_name.toLowerCase())),
                        );
                        const stepHazards = hazards.filter((h) => h.step_id === s.step_id);
                        const isCCP = s.is_ccp_or_oprp || !!ccpDef;
                        const classification = isCCP
                          ? "CCP"
                          : stepHazards.some((h) => h.classification === "OPRP")
                            ? "oPRP"
                            : "PRP";
                        const code = ccpDef
                          ? ccpDef.ccp_code
                          : isCCP
                            ? `CCP-${String(s.step_number).padStart(2, "0")}`
                            : `PRP-${String(s.step_number).padStart(2, "0")}`;
                        const hazardText =
                          stepHazards.length > 0
                            ? stepHazards
                                .map((h) => `[${h.hazard_type || t("haccp_ext.print_hazard_default_type")}] ${h.hazard_name}`)
                                .join("<br/>")
                            : isCCP
                              ? t("haccp_ext.print_hazard_ccp_fallback")
                              : t("haccp_ext.print_hazard_prp_fallback");
                        const limitText =
                          ccpDef?.critical_limit?.condition_text ||
                          (isCCP
                            ? s.description || t("haccp_ext.print_cl_ccp_fallback")
                            : t("haccp_ext.print_cl_prp_fallback"));
                        const monitoringText = ccpDef?.monitoring_frequency
                          ? `${ccpDef.monitoring_frequency} • ${ccpDef.monitoring_method}`
                          : isCCP
                            ? t("haccp_ext.print_mon_ccp_fallback")
                            : t("haccp_ext.print_mon_prp_fallback");
                        const correctiveText =
                          ccpDef?.corrective_action_plan ||
                          (isCCP
                            ? t("haccp_ext.print_capa_ccp_fallback")
                            : t("haccp_ext.print_capa_prp_fallback"));
                        const responsibleText =
                          ccpDef?.responsible_role ||
                          s.role ||
                          (isCCP ? t("haccp_ext.print_resp_ccp_fallback") : t("haccp_ext.print_resp_prp_fallback"));

                        return `
                  <tr style="${isCCP ? "background-color: #fff1f2;" : ""}">
                    <td style="text-align: center; font-weight: bold; font-family: monospace; color: ${isCCP ? "#b91c1c" : "#047857"};">${code}</td>
                    <td><strong>${t("haccp_ext.print_step_prefix")} ${s.step_number}: ${s.step_name}</strong></td>
                    <td style="text-align: center;"><span class="${isCCP ? "badge-ccp" : "badge-prp"}">${classification}</span></td>
                    <td>${hazardText}</td>
                    <td><strong>${limitText}</strong></td>
                    <td>${monitoringText}</td>
                    <td>${correctiveText}</td>
                    <td style="text-align: center;">${responsibleText}</td>
                  </tr>
                `;
                      })
                      .join("")
              }
            </tbody>
          </table>

          <div class="validation-box">
            <strong>${t("haccp_ext.print_validation_title")}</strong> ${t("haccp_ext.print_validation_body")}
          </div>

          <table class="sig-tbl">
            <tr>
              <td>
                <strong>${t("haccp_ext.print_sig_haccp_lead")}</strong><br/>
                <i>${t("haccp_ext.print_sig_sign_name")}</i><br/><br/><br/><br/>
                <strong>${p.team_leader}</strong>
              </td>
              <td>
                <strong>${t("haccp_ext.print_sig_director")}</strong><br/>
                <i>${t("haccp_ext.print_sig_sign_stamp")}</i><br/><br/><br/><br/>
                <strong>${p.approved_by || "Lê Hoàng Quân"}</strong>
              </td>
            </tr>
          </table>

          <div class="footer-note">
            ${t("haccp_ext.print_footer_single")}
          </div>
        </body>
        </html>
      `;
      printHtml(html, `Ke_Hoach_HACCP_${p.plan_code}.pdf`, "landscape");
    }
  };

  const handlePrintCCPLogs = () => {
    let targetLogs = logs;
    let scopeText = t("haccp_ext.print_logs_scope_all");
    if (logFilterPlanId !== "ALL") {
      const p = plans.find((x) => x.plan_id === logFilterPlanId);
      if (p) {
        scopeText = t("haccp_ext.print_logs_scope_plan", { code: p.plan_code, name: p.plan_name, line: p.product_line });
        const pStepIds = new Set(
          steps.filter((s) => s.plan_id === p.plan_id).map((s) => s.step_id),
        );
        const pCcpCodes = new Set(
          ccps
            .filter(
              (c) =>
                c.plan_id === p.plan_id || (c.process_step_id && pStepIds.has(c.process_step_id)),
            )
            .map((c) => c.ccp_code),
        );
        targetLogs = logs.filter((l) => Boolean(l.ccp_code && pCcpCodes.has(l.ccp_code)));
      }
    }

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>${t("haccp_ext.print_logs_doc_title")}</title>
        <meta charset="utf-8" />
        <style>
          @page { size: A4 landscape; margin: 10mm 12mm; }
          * { box-sizing: border-box; }
          body { font-family: "Times New Roman", Times, serif; font-size: 10pt; line-height: 1.35; color: #0f172a; background: #fff; margin: 0; padding: 10px; }
          .header-tbl { width: 100%; border-collapse: collapse; margin-bottom: 12px; border: 1.5px solid #1e293b; }
          .header-tbl td { padding: 6px 10px; vertical-align: middle; border: 1px solid #1e293b; }
          .title { text-align: center; font-size: 13.5pt; font-weight: 900; text-transform: uppercase; margin: 0; color: #0f172a; }
          .sub { text-align: center; font-size: 8.5pt; font-style: italic; margin-top: 2px; color: #475569; }
          .log-tbl { width: 100%; max-width: 100%; table-layout: fixed; border-collapse: collapse; margin-bottom: 14px; font-size: 9pt; }
          .log-tbl th, .log-tbl td { border: 1px solid #334155; padding: 5px 6px; word-break: break-word; overflow-wrap: break-word; }
          .log-tbl th { background-color: #f1f5f9; text-align: center; font-weight: bold; color: #0f172a; }
          .sig-tbl { width: 100%; border-collapse: collapse; margin-top: 20px; text-align: center; font-size: 9.5pt; page-break-inside: avoid; }
          .sig-tbl td { width: 50%; vertical-align: top; padding: 6px 12px; }
          .footer-note { margin-top: 15px; font-size: 8pt; text-align: center; color: #64748b; border-top: 1px solid #cbd5e1; padding-top: 6px; }
        </style>
      </head>
      <body>
        <table class="header-tbl">
          <tr>
            <td style="width: 28%; text-align: left; padding: 6px 10px;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <img src="${LOGO_BASE64}" style="height: 46px; width: auto; object-fit: contain;" alt="Logo" />
                <div>
                  <div style="font-weight: 800; font-size: 11px; text-transform: uppercase; color: #0f172a; line-height: 1.25;">${t("haccp_ext.print_company_name")}</div>
                  <div style="font-size: 8.5pt; color: #475569; margin-top: 2px;">${t("haccp_ext.print_dept_fsms")}</div>
                </div>
              </div>
            </td>
            <td style="width: 48%; text-align: center;">
              <h1 class="title">${t("haccp_ext.print_logs_title")}</h1>
              <div class="sub">${t("haccp_ext.print_logs_sub")}</div>
            </td>
            <td style="width: 24%; font-size: 8.5pt;">
              ${t("haccp_ext.print_form_label")} <strong>BM-CCP-LOG-01</strong><br/>
              ${t("haccp_ext.print_standard_label")} <strong>ISO 22000:2018</strong><br/>
              ${t("haccp_ext.print_export_date")} <strong>${new Date().toLocaleDateString("vi-VN")}</strong><br/>
              ${t("haccp_ext.print_logs_count")} <strong>${targetLogs.length} ${t("haccp_ext.print_records_unit")}</strong>
            </td>
          </tr>
        </table>

        <div style="margin-bottom: 10px; font-size: 9.5pt;">
          <strong>${t("haccp_ext.print_logs_scope_label")}</strong> ${scopeText}
        </div>

        <!-- Bảng nhật ký: các cột cộng lại đúng 100% (10+15+15+15+18+12+15 = 100%) -->
        <table class="log-tbl">
          <thead>
            <tr>
              <th style="width: 10%;">${t("haccp_ext.print_col_ccp_code")}</th>
              <th style="width: 15%;">${t("haccp_ext.print_col_lot")}</th>
              <th style="width: 15%;">${t("haccp_ext.print_col_meas_time")}</th>
              <th style="width: 15%;">${t("haccp_ext.print_col_actual_val")}</th>
              <th style="width: 18%;">${t("haccp_ext.print_col_cl_short")}</th>
              <th style="width: 12%;">${t("haccp_ext.print_col_conclusion")}</th>
              <th style="width: 15%;">${t("haccp_ext.print_col_monitor_person")}</th>
            </tr>
          </thead>
          <tbody>
            ${
              targetLogs.length === 0
                ? `
              <tr>
                <td colspan="7" style="text-align: center; padding: 22px; color: #475569; background: #f8fafc; font-size: 9.5pt;">
                  <strong>${t("haccp_ext.print_no_logs_period")}</strong><br/>
                  <span style="font-size: 8.5pt; color: #64748b;">${t("haccp_ext.print_no_logs_hint")}</span>
                </td>
              </tr>
            `
                : targetLogs
                    .map(
                      (l) => `
              <tr>
                <td style="text-align: center; font-weight: bold; color: #b91c1c;">${l.ccp_code}</td>
                <td style="font-family: monospace; font-weight: bold;">${l.batch_number}</td>
                <td style="text-align: center;">${l.test_time || t("haccp_ext.print_today")}</td>
                <td style="text-align: center; font-weight: bold;">${l.measured_value} ${l.unit}</td>
                <td>${l.critical_limit_text || t("haccp_ext.print_standard_val")}</td>
                <td style="text-align: center; font-weight: bold; color: ${l.status === "PASS" || l.status === "PASSED" || l.status === "NORMAL" ? "#047857" : "#b91c1c"};">
                  ${l.status === "PASS" || l.status === "PASSED" || l.status === "NORMAL" ? t("haccp_ext.print_pass_mark") : t("haccp_ext.print_fail_mark")}
                </td>
                <td>${l.inspector_name || "QC Ca"}</td>
              </tr>
            `,
                    )
                    .join("")
            }
          </tbody>
        </table>

        <table class="sig-tbl">
          <tr>
            <td>
              <strong>${t("haccp_ext.print_sig_qc_monitor")}</strong><br/>
              <i>${t("haccp_ext.print_sig_sign_name")}</i><br/><br/><br/><br/>
              <strong>${t("haccp_ext.print_role_qc_shift_prod")}</strong>
            </td>
            <td>
              <strong>${t("haccp_ext.print_sig_haccp_foreman")}</strong><br/>
              <i>${t("haccp_ext.print_sig_end_shift")}</i><br/><br/><br/><br/>
              <strong>${plans[0]?.team_leader || t("haccp_ext.print_role_haccp_lead")}</strong>
            </td>
          </tr>
        </table>

        <div class="footer-note">
          ${t("haccp_ext.print_footer_logs")}
        </div>
      </body>
      </html>
    `;
    printHtml(html, "Nhat_Ky_Do_Dac_CCP_BM-CCP-LOG-01.pdf", "landscape");
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Filtered Plans for Directory
  const filteredPlans = useMemo(() => {
    return plans.filter((p) => {
      const matchQ =
        !planSearch ||
        p.plan_code.toLowerCase().includes(planSearch.toLowerCase()) ||
        p.plan_name.toLowerCase().includes(planSearch.toLowerCase()) ||
        p.product_line.toLowerCase().includes(planSearch.toLowerCase()) ||
        p.team_leader.toLowerCase().includes(planSearch.toLowerCase());
      const matchStat = planStatusFilter === "ALL" || p.status === planStatusFilter;
      return matchQ && matchStat;
    });
  }, [plans, planSearch, planStatusFilter]);

  // Filtered steps by selected plan
  const filteredSteps = useMemo(() => {
    const list =
      selectedPlanId === "ALL" ? steps : steps.filter((s) => s.plan_id === selectedPlanId);
    return [...list].sort((a, b) => (a.step_number || 0) - (b.step_number || 0));
  }, [steps, selectedPlanId]);

  // Selected Plan Object (null if viewing ALL plans)
  const currentPlan = useMemo(() => {
    if (selectedPlanId === "ALL") return null;
    return plans.find((p) => p.plan_id === selectedPlanId) || null;
  }, [plans, selectedPlanId]);

  // Filtered CCPs
  const filteredCCPs = useMemo(() => {
    const planStepIds =
      selectedPlanId !== "ALL"
        ? new Set(steps.filter((s) => s.plan_id === selectedPlanId).map((s) => s.step_id))
        : null;

    return ccps.filter((c) => {
      if (selectedPlanId !== "ALL") {
        const matchesDirect = c.plan_id === selectedPlanId;
        const matchesStep = c.process_step_id ? planStepIds?.has(c.process_step_id) : false;
        if (!matchesDirect && !matchesStep) return false;
      }
      const matchQ =
        !ccpSearch ||
        c.ccp_code.toLowerCase().includes(ccpSearch.toLowerCase()) ||
        c.name.toLowerCase().includes(ccpSearch.toLowerCase()) ||
        (c.step_name && c.step_name.toLowerCase().includes(ccpSearch.toLowerCase()));
      const matchStat = ccpStatusFilter === "ALL" || c.status === ccpStatusFilter;
      return matchQ && matchStat;
    });
  }, [ccps, ccpSearch, ccpStatusFilter, selectedPlanId, steps]);

  // Filtered Hazards
  const filteredHazards = useMemo(() => {
    const planStepIds =
      selectedPlanId !== "ALL"
        ? new Set(steps.filter((s) => s.plan_id === selectedPlanId).map((s) => s.step_id))
        : null;

    return hazards.filter((h) => {
      if (selectedPlanId !== "ALL" && !planStepIds?.has(h.step_id)) return false;
      const matchType = hzTypeFilter === "ALL" || h.hazard_type === hzTypeFilter;
      const matchClass = hzClassFilter === "ALL" || h.classification === hzClassFilter;
      return matchType && matchClass;
    });
  }, [hazards, hzTypeFilter, hzClassFilter, selectedPlanId, steps]);

  // Filtered Logs
  const filteredLogs = useMemo(() => {
    return logs.filter((l) => {
      const matchCcp = logCcpFilter === "ALL" || l.ccp_id === logCcpFilter;
      const matchStat = logStatusFilter === "ALL" || l.status === logStatusFilter;
      const hGroup = l.hazard_group || (l.measured_details && l.measured_details.hazard_group) || "PHYSICAL";
      const matchGroup = logHazardGroupFilter === "ALL" || hGroup === logHazardGroupFilter;
      return matchCcp && matchStat && matchGroup;
    });
  }, [logs, logCcpFilter, logStatusFilter, logHazardGroupFilter]);

  // Filtered Reviews
  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      const matchType = reviewFilterType === "ALL" || r.review_type === reviewFilterType;
      const matchConclusion =
        reviewFilterConclusion === "ALL" || r.conclusion === reviewFilterConclusion;
      const matchSearch =
        !reviewSearch.trim() ||
        r.review_code.toLowerCase().includes(reviewSearch.toLowerCase()) ||
        (r.scope_and_objective || "").toLowerCase().includes(reviewSearch.toLowerCase()) ||
        (r.reviewers || "").toLowerCase().includes(reviewSearch.toLowerCase()) ||
        (r.findings || "").toLowerCase().includes(reviewSearch.toLowerCase());
      return matchType && matchConclusion && matchSearch;
    });
  }, [reviews, reviewFilterType, reviewFilterConclusion, reviewSearch]);

  // Filtered Metal Detector Logs
  const filteredMDLogs = useMemo(() => {
    return metalDetectorLogs.filter((l) => {
      const matchSearch =
        !mdSearch.trim() ||
        l.machine_code.toLowerCase().includes(mdSearch.toLowerCase()) ||
        l.machine_name.toLowerCase().includes(mdSearch.toLowerCase()) ||
        l.batch_number.toLowerCase().includes(mdSearch.toLowerCase()) ||
        l.product_name.toLowerCase().includes(mdSearch.toLowerCase()) ||
        l.checked_by_name.toLowerCase().includes(mdSearch.toLowerCase());
      const matchResult = mdResultFilter === "ALL" || l.test_result === mdResultFilter;
      return matchSearch && matchResult;
    });
  }, [metalDetectorLogs, mdSearch, mdResultFilter]);

  // Filtered Stage QC Logs
  const filteredStageLogs = useMemo(() => {
    return inProcessLogs.filter((l) => {
      const matchSearch =
        !stageSearch.trim() ||
        l.inspection_code.toLowerCase().includes(stageSearch.toLowerCase()) ||
        l.stage_name.toLowerCase().includes(stageSearch.toLowerCase()) ||
        l.batch_number.toLowerCase().includes(stageSearch.toLowerCase()) ||
        l.product_name.toLowerCase().includes(stageSearch.toLowerCase()) ||
        l.inspector_name.toLowerCase().includes(stageSearch.toLowerCase());
      const matchStage = stageFilter === "ALL" || l.stage_code === stageFilter;
      const matchStatus = stageStatusFilter === "ALL" || l.overall_status === stageStatusFilter;
      return matchSearch && matchStage && matchStatus;
    });
  }, [inProcessLogs, stageSearch, stageFilter, stageStatusFilter]);

  // ==================== ACTIONS: IPQC - METAL DETECTOR LOGS ====================
  const handleOpenCreateMDLog = () => {
    setEditingMDLog(null);
    setMdForm({
      machine_code: "MD-01",
      machine_name: t("haccp_ext.default_md_machine_name"),
      log_date: new Date().toISOString().split("T")[0],
      check_time: new Date().toTimeString().slice(0, 5),
      shift_name: "Ca 1",
      batch_number: `LOT-2026-B0${Math.floor(Math.random() * 8 + 1)}`,
      product_name: t("haccp_ext.default_md_product_name"),
      fe_standard_mm: 0.5,
      fe_detected: true,
      sus_standard_mm: 0.8,
      sus_detected: true,
      rejection_mechanism_working: true,
      metal_detected_count: 0,
      corrective_action: "",
      checked_by_name: t("haccp_ext.default_checker_name"),
      verified_by_name: t("haccp_ext.default_verifier_name"),
      notes: t("haccp_ext.default_md_notes"),
    });
    setShowMDModal(true);
  };

  const handleOpenEditMDLog = (log: MetalDetectorLog) => {
    setEditingMDLog(log);
    setMdForm({
      machine_code: log.machine_code,
      machine_name: log.machine_name,
      log_date: log.log_date,
      check_time: log.check_time,
      shift_name: log.shift_name,
      batch_number: log.batch_number,
      product_name: log.product_name,
      fe_standard_mm: log.fe_standard_mm,
      fe_detected: log.fe_detected,
      sus_standard_mm: log.sus_standard_mm,
      sus_detected: log.sus_detected,
      rejection_mechanism_working: log.rejection_mechanism_working,
      metal_detected_count: log.metal_detected_count,
      corrective_action: log.corrective_action || "",
      checked_by_name: log.checked_by_name,
      verified_by_name: log.verified_by_name || "",
      notes: log.notes || "",
    });
    setShowMDModal(true);
  };

  const handleSaveMDLog = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingMDLog) {
        await api.put(`/haccp/metal-detector-logs/${editingMDLog.log_id}`, mdForm);
        toast.success(t("haccp_ext.toast_md_updated"));
      } else {
        await api.post("/haccp/metal-detector-logs", mdForm);
        toast.success(t("haccp_ext.toast_md_created"));
      }
      setShowMDModal(false);
      fetchData();
    } catch (err: any) {
      console.error(err);
      toast.error(t("haccp_ext.toast_md_save_error") + (err.response?.data?.detail || err.message));
    }
  };

  const handleDeleteMDLog = async (logId: string) => {
    if (!confirm(t("haccp_ext.confirm_delete_md"))) return;
    try {
      await api.delete(`/haccp/metal-detector-logs/${logId}`);
      toast.success(t("haccp_ext.toast_md_deleted"));
      fetchData();
    } catch (err: any) {
      console.error(err);
      toast.error(t("haccp_ext.toast_log_delete_error") + (err.response?.data?.detail || err.message));
    }
  };

  const handlePrintMDLog = (log: MetalDetectorLog) => {
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>${t("haccp_ext.print_md_doc_title", { batch: log.batch_number })}</title>
        <style>
          @page { size: A4 landscape; margin: 15mm; }
          body { font-family: 'Times New Roman', serif; font-size: 13px; color: #1e293b; line-height: 1.4; margin: 0; }
          .header-table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
          .header-table td { border: 1px solid #334155; padding: 8px; vertical-align: middle; }
          .logo-box { width: 90px; text-align: center; }
          .title-box { text-align: center; font-weight: bold; }
          .title-box h2 { margin: 0; font-size: 16px; text-transform: uppercase; color: #0f172a; }
          .title-box p { margin: 4px 0 0 0; font-size: 11px; font-weight: normal; color: #475569; }
          .code-box { width: 170px; font-size: 11px; }
          .info-grid { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
          .info-grid td { padding: 5px 8px; font-size: 12px; }
          .data-table { width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 20px; }
          .data-table th, .data-table td { border: 1px solid #334155; padding: 8px; text-align: center; font-size: 12px; }
          .data-table th { background-color: #f1f5f9; font-weight: bold; }
          .status-pass { color: #047857; font-weight: bold; }
          .status-fail { color: #b91c1c; font-weight: bold; }
          .sig-table { width: 100%; border-collapse: collapse; margin-top: 25px; }
          .sig-table td { text-align: center; width: 50%; vertical-align: top; }
          .footer-note { margin-top: 20px; font-size: 10px; text-align: center; color: #64748b; font-style: italic; border-top: 1px dashed #cbd5e1; padding-top: 6px; }
        </style>
      </head>
      <body>
        <table class="header-table">
          <tr>
            <td class="logo-box">
              <img src="${logoImg}" alt="Logo" style="height: 50px; object-fit: contain;" />
            </td>
            <td class="title-box">
              <h2>${t("haccp_ext.print_md_sys_title")}</h2>
              <p>${t("haccp_ext.print_md_proc_title")}</p>
              <h3 style="margin: 6px 0 0 0; font-size: 14px; color: #1e3a8a;">${t("haccp_ext.print_md_title")}</h3>
            </td>
            <td class="code-box">
              <b>${t("haccp_ext.print_md_code")}</b> BM06-KSQT<br/>
              <b>${t("haccp_ext.print_md_issue_num")}</b> 01<br/>
              <b>${t("haccp_ext.print_md_issue_date")}</b> 15/06/2024<br/>
              <b>Trang:</b> 1/1
            </td>
          </tr>
        </table>

        <table class="info-grid">
          <tr>
            <td width="33%"><b>${t("haccp_ext.print_md_equip")}</b> ${log.machine_name} (${log.machine_code})</td>
            <td width="33%"><b>${t("haccp_ext.print_md_check_date")}</b> ${log.log_date} | ${log.check_time}</td>
            <td width="34%"><b>${t("haccp_ext.print_md_shift")}</b> ${log.shift_name}</td>
          </tr>
          <tr>
            <td><b>${t("haccp_ext.print_md_batch")}</b> ${log.batch_number}</td>
            <td colspan="2"><b>${t("haccp_ext.print_md_product")}</b> ${log.product_name}</td>
          </tr>
        </table>

        <table class="data-table">
          <thead>
            <tr>
              <th rowspan="2">${t("haccp_ext.print_md_th_param")}</th>
              <th colspan="2">${t("haccp_ext.print_md_th_test_piece")}</th>
              <th rowspan="2">${t("haccp_ext.print_md_th_reject")}</th>
              <th rowspan="2">${t("haccp_ext.print_md_th_count")}</th>
              <th rowspan="2">${t("haccp_ext.print_col_conclusion")}</th>
              <th rowspan="2">${t("haccp_ext.print_md_th_capa")}</th>
            </tr>
            <tr>
              <th>${t("haccp_ext.print_md_fe_col", { mm: log.fe_standard_mm })}</th>
              <th>${t("haccp_ext.print_md_sus_col", { mm: log.sus_standard_mm })}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><b>${t("haccp_ext.print_md_sensitivity_test")}</b></td>
              <td class="${log.fe_detected ? "status-pass" : "status-fail"}">
                ${log.fe_detected ? t("haccp_ext.print_md_detected") : t("haccp_ext.print_md_not_detected")}
              </td>
              <td class="${log.sus_detected ? "status-pass" : "status-fail"}">
                ${log.sus_detected ? t("haccp_ext.print_md_detected") : t("haccp_ext.print_md_not_detected")}
              </td>
              <td class="${log.rejection_mechanism_working ? "status-pass" : "status-fail"}">
                ${log.rejection_mechanism_working ? t("haccp_ext.print_md_reject_ok") : t("haccp_ext.print_md_reject_fail")}
              </td>
              <td><b>${log.metal_detected_count}</b> ${t("haccp_ext.print_times_unit")}</td>
              <td class="${log.test_result === "PASSED" ? "status-pass" : "status-fail"}">
                ${log.test_result === "PASSED" ? t("haccp_ext.print_md_passed") : t("haccp_ext.print_md_failed")}
              </td>
              <td>${log.corrective_action || t("haccp_ext.print_md_no_incident")}</td>
            </tr>
          </tbody>
        </table>

        <div style="font-size: 11px; margin-bottom: 10px;">
          <b>${t("haccp_ext.print_notes_label")}</b> ${log.notes || t("haccp_ext.print_md_default_notes")}
        </div>

        <table class="sig-table">
          <tr>
            <td>
              <b>${t("haccp_ext.print_md_sig_inspector")}</b><br/>
              <i>${t("haccp_ext.print_sig_sign_name")}</i><br/><br/><br/><br/>
              <b>${log.checked_by_name}</b>
            </td>
            <td>
              <b>${t("haccp_ext.print_md_sig_approver")}</b><br/>
              <i>${t("haccp_ext.print_sig_verify_approve")}</i><br/><br/><br/><br/>
              <b>${log.verified_by_name || t("haccp_ext.default_verifier_name")}</b>
            </td>
          </tr>
        </table>

        <div class="footer-note">
          ${t("haccp_ext.print_md_footer")}
        </div>
      </body>
      </html>
    `;
    printHtml(html);
  };

  // ==================== ACTIONS: IPQC - STAGE QC LOGS ====================
  const handleOpenCreateStageLog = () => {
    setEditingStageLog(null);
    setStageForm({
      inspection_code: `IPQC-2026-${String(inProcessLogs.length + 1).padStart(3, "0")}`,
      stage_code: "DRYING_COOLING",
      stage_name: t("haccp_ext.default_stage_name"),
      log_date: new Date().toISOString().split("T")[0],
      check_time: new Date().toTimeString().slice(0, 5),
      shift_name: "Ca 1",
      batch_number: `LOT-2026-B0${Math.floor(Math.random() * 8 + 1)}`,
      product_name: t("haccp_ext.default_stage_product"),
      criteria_data_str: JSON.stringify(
        {
          drying_temp_c: 85,
          drying_time_min: 45,
          moisture_percent: 11.5,
          cooling_temp_c: 28,
          appearance: t("haccp_ext.default_stage_appearance"),
        },
        null,
        2,
      ),
      overall_status: "PASSED",
      deviations: "",
      corrective_actions: "",
      inspector_name: t("haccp_ext.default_checker_name"),
      supervisor_name: t("haccp_ext.default_verifier_name"),
      notes: t("haccp_ext.default_stage_notes"),
    });
    setShowStageModal(true);
  };

  const handleOpenEditStageLog = (log: InProcessQCLog) => {
    setEditingStageLog(log);
    setStageForm({
      inspection_code: log.inspection_code,
      stage_code: log.stage_code,
      stage_name: log.stage_name,
      log_date: log.log_date,
      check_time: log.check_time,
      shift_name: log.shift_name,
      batch_number: log.batch_number,
      product_name: log.product_name,
      criteria_data_str: JSON.stringify(log.criteria_data || {}, null, 2),
      overall_status: log.overall_status,
      deviations: log.deviations || "",
      corrective_actions: log.corrective_actions || "",
      inspector_name: log.inspector_name,
      supervisor_name: log.supervisor_name || "",
      notes: log.notes || "",
    });
    setShowStageModal(true);
  };

  const handleSaveStageLog = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let parsedCriteria = {};
      try {
        parsedCriteria = JSON.parse(stageForm.criteria_data_str);
      } catch (e) {
        toast.error(t("haccp_ext.toast_invalid_json"));
        return;
      }

      const payload = {
        inspection_code: stageForm.inspection_code,
        stage_code: stageForm.stage_code,
        stage_name: stageForm.stage_name,
        log_date: stageForm.log_date,
        check_time: stageForm.check_time,
        shift_name: stageForm.shift_name,
        batch_number: stageForm.batch_number,
        product_name: stageForm.product_name,
        criteria_data: parsedCriteria,
        overall_status: stageForm.overall_status,
        deviations: stageForm.deviations,
        corrective_actions: stageForm.corrective_actions,
        inspector_name: stageForm.inspector_name,
        supervisor_name: stageForm.supervisor_name,
        notes: stageForm.notes,
      };

      if (editingStageLog) {
        await api.put(`/haccp/in-process-qc-logs/${editingStageLog.log_id}`, payload);
        toast.success(t("haccp_ext.toast_stage_updated"));
      } else {
        await api.post("/haccp/in-process-qc-logs", payload);
        toast.success(t("haccp_ext.toast_stage_created"));
      }
      setShowStageModal(false);
      fetchData();
    } catch (err: any) {
      console.error(err);
      toast.error(t("haccp_ext.toast_stage_save_error") + (err.response?.data?.detail || err.message));
    }
  };

  const handleDeleteStageLog = async (logId: string) => {
    if (!confirm(t("haccp_ext.confirm_delete_stage"))) return;
    try {
      await api.delete(`/haccp/in-process-qc-logs/${logId}`);
      toast.success(t("haccp_ext.toast_stage_deleted"));
      fetchData();
    } catch (err: any) {
      console.error(err);
      toast.error(t("haccp_ext.toast_form_delete_error") + (err.response?.data?.detail || err.message));
    }
  };

  const handlePrintStageLog = (log: InProcessQCLog) => {
    const criteriaRows = Object.entries(log.criteria_data || {})
      .map(
        ([key, val]) => `
      <tr>
        <td style="font-weight: 600; text-align: left; padding: 6px 10px;">${key}</td>
        <td style="font-weight: bold; color: #0284c7; padding: 6px 10px;">${typeof val === "boolean" ? (val ? t("haccp_ext.bool_yes") : t("haccp_ext.bool_no")) : val}</td>
      </tr>
    `,
      )
      .join("");

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>${t("haccp_ext.print_ipqc_doc_title", { code: log.inspection_code })}</title>
        <style>
          @page { size: A4 portrait; margin: 15mm; }
          body { font-family: 'Times New Roman', serif; font-size: 13px; color: #1e293b; line-height: 1.5; margin: 0; }
          .header-table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
          .header-table td { border: 1px solid #334155; padding: 8px; vertical-align: middle; }
          .logo-box { width: 90px; text-align: center; }
          .title-box { text-align: center; font-weight: bold; }
          .title-box h2 { margin: 0; font-size: 15px; text-transform: uppercase; color: #0f172a; }
          .title-box p { margin: 4px 0 0 0; font-size: 11px; font-weight: normal; color: #475569; }
          .code-box { width: 170px; font-size: 11px; }
          .info-table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
          .info-table td { border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 12px; }
          .param-table { width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 15px; }
          .param-table th, .param-table td { border: 1px solid #334155; padding: 6px 8px; text-align: center; font-size: 12px; }
          .param-table th { background-color: #f1f5f9; }
          .status-badge { display: inline-block; padding: 4px 10px; border-radius: 4px; font-weight: bold; }
          .status-passed { background: #dcfce7; color: #15803d; }
          .status-failed { background: #fee2e2; color: #b91c1c; }
          .status-warning { background: #fef3c7; color: #b45309; }
          .sig-table { width: 100%; border-collapse: collapse; margin-top: 30px; }
          .sig-table td { text-align: center; width: 50%; vertical-align: top; }
        </style>
      </head>
      <body>
        <table class="header-table">
          <tr>
            <td class="logo-box">
              <img src="${logoImg}" alt="Logo" style="height: 50px; object-fit: contain;" />
            </td>
            <td class="title-box">
              <h2>${t("haccp_ext.print_ipqc_sys_title")}</h2>
              <p>${t("haccp_ext.print_ipqc_proc_title")}</p>
              <h3 style="margin: 6px 0 0 0; font-size: 14px; color: #0284c7;">${t("haccp_ext.print_ipqc_title")}</h3>
            </td>
            <td class="code-box">
              <b>${t("haccp_ext.print_ipqc_form_code")}</b> ${log.inspection_code}<br/>
              <b>${t("haccp_ext.print_ipqc_stage_code")}</b> ${log.stage_code}<br/>
              <b>${t("haccp_ext.print_ipqc_date")}</b> ${log.log_date}<br/>
              <b>Trang:</b> 1/1
            </td>
          </tr>
        </table>

        <table class="info-table">
          <tr>
            <td width="50%"><b>${t("haccp_ext.print_ipqc_stage_name")}</b> ${log.stage_name}</td>
            <td width="50%"><b>${t("haccp_ext.print_ipqc_check_time")}</b> ${log.check_time} | ${log.shift_name}</td>
          </tr>
          <tr>
            <td><b>${t("haccp_ext.print_ipqc_batch")}</b> ${log.batch_number}</td>
            <td><b>${t("haccp_ext.print_ipqc_product")}</b> ${log.product_name}</td>
          </tr>
          <tr>
            <td><b>${t("haccp_ext.print_ipqc_status")}</b> <span class="status-badge status-${log.overall_status.toLowerCase()}">${log.overall_status}</span></td>
            <td><b>${t("haccp_ext.print_ipqc_supervisor")}</b> ${log.supervisor_name || t("haccp_ext.default_verifier_name")}</td>
          </tr>
        </table>

        <h4 style="margin: 15px 0 5px 0; font-size: 13px; text-transform: uppercase;">${t("haccp_ext.print_ipqc_sec1")}</h4>
        <table class="param-table">
          <thead>
            <tr>
              <th width="50%">${t("haccp_ext.print_ipqc_th_param")}</th>
              <th width="50%">${t("haccp_ext.print_ipqc_th_val")}</th>
            </tr>
          </thead>
          <tbody>
            ${criteriaRows || `<tr><td colspan="2">${t("haccp_ext.print_ipqc_no_params")}</td></tr>`}
          </tbody>
        </table>

        <h4 style="margin: 15px 0 5px 0; font-size: 13px; text-transform: uppercase;">${t("haccp_ext.print_ipqc_sec2")}</h4>
        <div style="border: 1px solid #cbd5e1; padding: 8px 12px; font-size: 12px; margin-bottom: 10px; background-color: #f8fafc;">
          <p style="margin: 0 0 4px 0;"><b>${t("haccp_ext.print_ipqc_dev_label")}</b> ${log.deviations || t("haccp_ext.print_ipqc_no_dev")}</p>
          <p style="margin: 0 0 4px 0;"><b>${t("haccp_ext.print_ipqc_capa_label")}</b> ${log.corrective_actions || t("haccp_ext.print_ipqc_default_capa")}</p>
          <p style="margin: 0;"><b>${t("haccp_ext.print_ipqc_more_notes")}</b> ${log.notes || t("haccp_ext.print_ipqc_default_notes")}</p>
        </div>

        <table class="sig-table">
          <tr>
            <td>
              <b>${t("haccp_ext.print_ipqc_sig_kcs")}</b><br/>
              <i>${t("haccp_ext.print_sig_sign_name")}</i><br/><br/><br/><br/>
              <b>${log.inspector_name}</b>
            </td>
            <td>
              <b>${t("haccp_ext.print_ipqc_sig_foreman")}</b><br/>
              <i>${t("haccp_ext.print_sig_verify_approve")}</i><br/><br/><br/><br/>
              <b>${log.supervisor_name || t("haccp_ext.default_verifier_name")}</b>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `;
    printHtml(html);
  };

  // ==================== ACTIONS: HACCP PLANS ====================
  const handleOpenCreatePlan = () => {
    setEditingPlan(null);
    setPlanForm({
      plan_code: `HACCP-2026-P0${plans.length + 1}`,
      plan_name: t("haccp_ext.default_plan_name"),
      product_line: t("haccp_ext.default_product_line"),
      version: "1.0",
      team_leader: t("haccp_ext.default_role_team_leader"),
      approved_by: t("haccp_ext.default_role_director"),
      scope_description:
        t("haccp_ext.default_plan_scope"),
      status: "ACTIVE",
    });
    setShowPlanModal(true);
  };

  const handleOpenEditPlan = (plan: HACCPPlan) => {
    setEditingPlan(plan);
    setPlanForm({
      plan_code: plan.plan_code,
      plan_name: plan.plan_name,
      product_line: plan.product_line,
      version: plan.version,
      team_leader: plan.team_leader,
      approved_by: plan.approved_by || t("haccp_ext.default_role_director"),
      scope_description: plan.scope_description || "",
      status: plan.status,
    });
    setShowPlanModal(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planForm.plan_code.trim() || !planForm.plan_name.trim()) {
      toast.error(t("haccp_ext.toast_plan_required"));
      return;
    }
    try {
      if (editingPlan) {
        await api.put(`/haccp/plans/${editingPlan.plan_id}`, planForm);
        toast.success(t("haccp_ext.toast_plan_updated", { code: planForm.plan_code }));
      } else {
        const res = await api.post("/haccp/plans", planForm);
        toast.success(t("haccp_ext.toast_plan_created", { code: planForm.plan_code }));
        setSelectedPlanId(res.data.plan_id);
      }
      setShowPlanModal(false);
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("haccp_ext.toast_plan_save_error"));
    }
  };

  const executeDeletePlan = async (plan: HACCPPlan) => {
    try {
      await api.delete(`/haccp/plans/${plan.plan_id}`);
      toast.success(t("haccp_ext.toast_plan_deleted", { name: plan.plan_name }));
      if (selectedPlanId === plan.plan_id) {
        setSelectedPlanId("ALL");
      }
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("haccp_ext.toast_plan_delete_error"));
    }
  };

  // ==================== ACTIONS: PROCESS STEPS ====================
  const handleOpenCreateStep = (targetPlanId?: string) => {
    setEditingStep(null);
    const chosenPlanId =
      targetPlanId || (selectedPlanId !== "ALL" ? selectedPlanId : plans[0]?.plan_id || "");
    const targetPlan = plans.find((p) => p.plan_id === chosenPlanId) || plans[0] || null;
    const planSteps = steps.filter((s) => s.plan_id === chosenPlanId);

    setStepForm({
      plan_id: chosenPlanId,
      step_number: planSteps.length + 1,
      step_name: "",
      product_line: targetPlan?.product_line || t("haccp_ext.default_product_line"),
      description: "",
      role: "",
      is_ccp_or_oprp: false,
    });
    setShowStepModal(true);
  };

  const handleOpenEditStep = (step: ProcessStep) => {
    setEditingStep(step);
    setStepForm({
      plan_id: step.plan_id || currentPlan?.plan_id || "",
      step_number: step.step_number,
      step_name: step.step_name,
      product_line: step.product_line,
      description: step.description || "",
      role: step.role || "",
      is_ccp_or_oprp: step.is_ccp_or_oprp,
    });
    setShowStepModal(true);
  };

  const handleSaveStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stepForm.step_name.trim()) {
      toast.error(t("haccp_ext.toast_step_name_required"));
      return;
    }
    try {
      if (editingStep) {
        await api.put(`/haccp/process-steps/${editingStep.step_id}`, stepForm);
        toast.success(t("haccp_ext.toast_step_updated", { name: stepForm.step_name }));
      } else {
        await api.post("/haccp/process-steps", stepForm);
        toast.success(t("haccp_ext.toast_step_created", { name: stepForm.step_name }));
      }
      setShowStepModal(false);
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("haccp_ext.toast_step_save_error"));
    }
  };

  const executeDeleteStep = async (step: ProcessStep) => {
    try {
      await api.delete(`/haccp/process-steps/${step.step_id}`);
      toast.success(t("haccp_ext.toast_step_deleted"));
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("haccp_ext.toast_step_delete_error"));
    }
  };

  // Convert Steps to Workflow Template for Workflow Builder
  const currentWorkflowData: WorkflowTemplateData = useMemo(() => {
    const nodes = filteredSteps.map((s) => ({
      id: s.step_id,
      type: s.is_ccp_or_oprp ? "ccp_check" : "process",
      label: `${s.step_number}. ${s.step_name}`,
      role: s.is_ccp_or_oprp ? t("haccp_ext.wf_role_qc") : t("haccp_ext.wf_role_prod"),
      description: s.description || t("haccp_ext.wf_step_desc_default"),
      is_ccp: s.is_ccp_or_oprp,
      step_number: s.step_number,
    }));

    const edges = [];
    for (let i = 0; i < filteredSteps.length - 1; i++) {
      edges.push({
        id: `e_${filteredSteps[i].step_id}_${filteredSteps[i + 1].step_id}`,
        source: filteredSteps[i].step_id,
        target: filteredSteps[i + 1].step_id,
        label: filteredSteps[i].is_ccp_or_oprp ? t("haccp_ext.wf_edge_ccp_pass") : t("haccp_ext.wf_edge_next"),
      });
    }

    return {
      module: "HACCP_FLOW",
      code: currentPlan?.plan_code ? `WF-${currentPlan.plan_code}` : "WF-HACCP-FLOW",
      title: currentPlan ? t("haccp_ext.wf_title_plan", { name: currentPlan.plan_name }) : t("haccp_ext.wf_title_default"),
      description:
        currentPlan?.scope_description || t("haccp_ext.wf_desc_default"),
      version: currentPlan?.version || "1.0",
      nodes,
      edges,
      status: "ACTIVE",
    };
  }, [filteredSteps, currentPlan]);

  // ==================== ACTIONS: CCP ====================
  const handleOpenCreateCCP = () => {
    setEditingCCP(null);
    const initialPlanId = selectedPlanId !== "ALL" ? selectedPlanId : plans[0]?.plan_id || "";
    setCcpModalPlanId(initialPlanId);
    const planSteps = steps.filter((s) => s.plan_id === initialPlanId);
    setCcpForm({
      ccp_code: `CCP ${ccps.length + 1}`,
      name: "",
      process_step_id: planSteps.length > 0 ? planSteps[0].step_id : steps[0]?.step_id || "",
      hazard_description: "",
      param_name: t("haccp_ext.default_param_core_temp"),
      min_val: "75.0",
      max_val: "95.0",
      unit: "°C",
      time_min_sec: "15",
      condition_text: t("haccp_ext.default_ccp_condition"),
      monitoring_frequency: t("haccp_ext.default_freq_per_batch"),
      monitoring_method: t("haccp_ext.default_ccp_method"),
      corrective_action_plan: t("haccp_ext.default_ccp_capa"),
      responsible_role: t("haccp_ext.default_ccp_role"),
      status: "ACTIVE",
    });
    setShowCCPModal(true);
  };

  const handleOpenEditCCP = (ccp: CCPDefinition) => {
    setEditingCCP(ccp);
    const linkedStep = steps.find((s) => s.step_id === ccp.process_step_id);
    const planId =
      linkedStep?.plan_id || (selectedPlanId !== "ALL" ? selectedPlanId : plans[0]?.plan_id || "");
    setCcpModalPlanId(planId);
    const cl = ccp.critical_limit || {};
    setCcpForm({
      ccp_code: ccp.ccp_code,
      name: ccp.name,
      process_step_id: ccp.process_step_id || "",
      hazard_description: ccp.hazard_description,
      param_name: cl.param || t("haccp_ext.default_param_core_temp"),
      min_val: cl.min_val !== undefined && cl.min_val !== null ? String(cl.min_val) : "",
      max_val: cl.max_val !== undefined && cl.max_val !== null ? String(cl.max_val) : "",
      unit: cl.unit || "°C",
      time_min_sec: cl.time_min_sec !== undefined ? String(cl.time_min_sec) : "",
      condition_text: cl.condition_text || "",
      monitoring_frequency: ccp.monitoring_frequency,
      monitoring_method: ccp.monitoring_method,
      corrective_action_plan: ccp.corrective_action_plan,
      responsible_role: ccp.responsible_role,
      status: ccp.status,
    });
    setShowCCPModal(true);
  };

  const handleSaveCCP = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const clObj: any = {
        param: ccpForm.param_name,
        min_val: ccpForm.min_val ? parseFloat(ccpForm.min_val) : null,
        max_val: ccpForm.max_val ? parseFloat(ccpForm.max_val) : null,
        unit: ccpForm.unit,
        condition_text:
          ccpForm.condition_text ||
          `${ccpForm.param_name}: ${ccpForm.min_val || ""} ${ccpForm.unit}`,
      };
      if (ccpForm.time_min_sec) {
        clObj.time_min_sec = parseInt(ccpForm.time_min_sec);
      }

      const payload: any = {
        ccp_code: ccpForm.ccp_code.trim(),
        name: ccpForm.name.trim(),
        process_step_id: ccpForm.process_step_id || null,
        hazard_description: ccpForm.hazard_description.trim(),
        critical_limit: clObj,
        monitoring_frequency: ccpForm.monitoring_frequency,
        monitoring_method: ccpForm.monitoring_method,
        corrective_action_plan: ccpForm.corrective_action_plan,
        responsible_role: ccpForm.responsible_role,
        status: ccpForm.status,
      };

      if (editingCCP) {
        await api.put(`/haccp/ccp-definitions/${editingCCP.ccp_id}`, payload);
        toast.success(t("haccp_ext.toast_ccp_updated", { code: payload.ccp_code }));
      } else {
        await api.post("/haccp/ccp-definitions", payload);
        toast.success(t("haccp_ext.toast_ccp_created", { code: payload.ccp_code }));
      }
      setShowCCPModal(false);
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("haccp_ext.toast_ccp_save_error"));
    }
  };

  const executeDeleteCCP = async (ccp: CCPDefinition) => {
    try {
      await api.delete(`/haccp/ccp-definitions/${ccp.ccp_id}`);
      toast.success(t("haccp_ext.toast_ccp_deleted"));
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("haccp_ext.toast_ccp_delete_error"));
    }
  };

  // ==================== ACTIONS: LOGS ====================
  const handleOpenCreateLog = (ccp?: CCPDefinition) => {
    const target = ccp || ccps[0];
    if (!target) {
      toast.error(t("haccp_ext.toast_need_ccp_before_log"));
      return;
    }
    setSelectedCCPForLog(target);
    const cl = target.critical_limit || {};
    let defaultVal = "78.4";
    if (cl.unit === "mm") defaultVal = "1.4";
    else if (cl.unit === "°C" && (cl.max_val || 0) < 0) defaultVal = "-20.5";
    else if (cl.unit === "ppm") defaultVal = "75.0";
    else if (cl.unit === "CFU/g") defaultVal = "2500";

    const isChem = target.name.toLowerCase().includes("clo") || target.name.toLowerCase().includes("hóa") || cl.unit === "ppm";
    const isBio = target.name.toLowerCase().includes("vi sinh") || target.name.toLowerCase().includes("hấp") || cl.unit === "CFU/g";
    const hGroup = isChem ? "CHEMICAL" : isBio ? "BIOLOGICAL" : "PHYSICAL";

    setLogForm({
      ccp_id: target.ccp_id,
      batch_number: "LOT-AG-" + (hGroup === "PHYSICAL" ? "PHY" : hGroup === "CHEMICAL" ? "CHM" : "BIO") + "-" + String(Math.floor(Math.random() * 90 + 10)),
      hazard_group: hGroup,
      parameter_name: cl.param || (hGroup === "PHYSICAL" ? t("haccp_ext.default_param_freezing_temp") : hGroup === "CHEMICAL" ? t("haccp_ext.default_param_chlorine") : t("haccp_ext.default_param_tpc")),
      measured_value: defaultVal,
      unit: cl.unit || (hGroup === "PHYSICAL" ? "°C" : hGroup === "CHEMICAL" ? "ppm" : "CFU/g"),
      deviation_action: "",
      notes: t("haccp_ext.default_log_notes"),
    });
    setShowLogModal(true);
  };

  const handleSeedScenarios = async () => {
    try {
      toast.info(t("haccp_ext.toast_demo_loading"));
      const res = await api.post("/haccp/ccp-logs/seed-scenarios");
      toast.success(res.data?.message || t("haccp_ext.toast_demo_loaded"));
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("haccp_ext.toast_demo_error"));
    }
  };

  const handleSaveLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logForm.measured_value) {
      toast.error(t("haccp_ext.toast_measured_val_required"));
      return;
    }

    try {
      const payload = {
        ccp_id: logForm.ccp_id,
        batch_number: logForm.batch_number.trim(),
        hazard_group: logForm.hazard_group,
        parameter_name: logForm.parameter_name ? logForm.parameter_name.trim() : null,
        measured_value: parseFloat(logForm.measured_value),
        unit: logForm.unit,
        deviation_action: logForm.deviation_action ? logForm.deviation_action.trim() : null,
        notes: logForm.notes ? logForm.notes.trim() : null,
      };

      const res = await api.post("/haccp/ccp-logs", payload);
      const saved = res.data;

      if (saved.status === "CRITICAL") {
        toast.error(
          t("haccp_ext.toast_log_critical", { val: saved.measured_value, unit: saved.unit }),
        );
      } else if (saved.status === "WARNING") {
        toast.warning(t("haccp_ext.toast_log_warning", { val: saved.measured_value, unit: saved.unit }));
      } else {
        toast.success(t("haccp_ext.toast_log_normal"));
      }
      setShowLogModal(false);
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("haccp_ext.toast_log_save_error"));
    }
  };

  // Open CCP Monitoring Form (SOP-aligned, no Builder API)
  const handleOpenDynamicFormLog = async () => {
    setFormTemplateCCP({
      module: "HACCP",
      code: "FORM-CCP-MONITOR",
      title: t("haccp_ext.dyn_tpl_title"),
      version: "1.1",
      fields: [
            {
              id: "batch",
              name: "batch_number",
              label: t("haccp_ext.dyn_fld_batch"),
              type: "TEXT",
              required: true,
              default_value: "LOT-2026-B01",
            },
            {
              id: "temp",
              name: "measured_temp",
              label: t("haccp_ext.dyn_fld_temp"),
              type: "NUMBER",
              required: true,
              unit: "°C",
              default_value: 85.5,
            },
            {
              id: "time",
              name: "holding_time",
              label: t("haccp_ext.dyn_fld_time"),
              type: "NUMBER",
              required: true,
              unit: t("haccp_ext.dyn_unit_min"),
              default_value: 15,
            },
            {
              id: "is_pass",
              name: "is_pass",
              label: t("haccp_ext.dyn_fld_pass"),
              type: "YESNO",
              required: true,
              default_value: true,
            },
            {
              id: "notes",
              name: "notes",
              label: t("haccp_ext.dyn_fld_notes"),
              type: "TEXT",
              required: false,
            },
          ],
      status: "ACTIVE",
    });
    setShowDynamicFormLog(true);
  };

  // ==================== ACTIONS: HAZARDS ====================
  const handleOpenCreateHazard = () => {
    setEditingHazard(null);
    const initialPlanId = selectedPlanId !== "ALL" ? selectedPlanId : plans[0]?.plan_id || "";
    setHazardModalPlanId(initialPlanId);
    const planSteps = steps.filter((s) => s.plan_id === initialPlanId);
    setHazardForm({
      step_id: planSteps.length > 0 ? planSteps[0].step_id : steps[0]?.step_id || "",
      hazard_type: "BIOLOGICAL",
      hazard_name: "",
      potential_consequence: "",
      likelihood: 2,
      severity: 2,
      is_significant: true,
      control_measure: "",
      q1: "YES",
      q2: "NO",
      q3: "YES",
      q4: "NO",
      classification: "PRP",
      notes: "",
    });
    setShowHazardModal(true);
  };

  const handleOpenEditHazard = (h: HazardAnalysis) => {
    setEditingHazard(h);
    const linkedStep = steps.find((s) => s.step_id === h.step_id);
    const planId =
      linkedStep?.plan_id || (selectedPlanId !== "ALL" ? selectedPlanId : plans[0]?.plan_id || "");
    setHazardModalPlanId(planId);
    setHazardForm({
      step_id: h.step_id,
      hazard_type: h.hazard_type,
      hazard_name: h.hazard_name,
      potential_consequence: h.potential_consequence || "",
      likelihood: h.likelihood,
      severity: h.severity,
      is_significant: h.is_significant,
      control_measure: h.control_measure,
      q1: h.q1 || "YES",
      q2: h.q2 || "NO",
      q3: h.q3 || "YES",
      q4: h.q4 || "NO",
      classification: h.classification,
      notes: h.notes || "",
    });
    setShowHazardModal(true);
  };

  const handleSaveHazard = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const risk = hazardForm.likelihood * hazardForm.severity;
      const isSig = risk >= 4;

      const payload = {
        ...hazardForm,
        risk_score: risk,
        is_significant: isSig,
      };

      if (editingHazard) {
        await api.put(`/haccp/hazards/${editingHazard.hazard_id}`, payload);
        toast.success(t("haccp_ext.toast_hazard_updated"));
      } else {
        await api.post("/haccp/hazards", payload);
        toast.success(t("haccp_ext.toast_hazard_created"));
      }
      setShowHazardModal(false);
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("haccp_ext.toast_hazard_save_error"));
    }
  };

  const executeDeleteHazard = async (h: HazardAnalysis) => {
    try {
      await api.delete(`/haccp/hazards/${h.hazard_id}`);
      toast.success(t("haccp_ext.toast_hazard_deleted"));
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("haccp_ext.toast_hazard_delete_error"));
    }
  };

  // ==================== ACTIONS: AI ASSISTANTS ====================
  const handleRunAIHazardSuggest = async (stepName?: string, prodLine?: string) => {
    const sName = stepName || aiStepName;
    const pLine = prodLine || aiProductLine;
    try {
      setAiLoading(true);
      const res = await api.post("/haccp/ai/suggest-hazards", {
        step_name: sName,
        product_line: pLine,
      });
      setAiHazardResults(res.data);
      toast.success(t("haccp_ext.toast_ai_hazard_done"));
    } catch (err: any) {
      toast.error(
        t("haccp_ext.toast_ai_hazard_error") + (err.response?.data?.detail || err.message),
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleApplyAIHazard = async (item: AIHazardItem) => {
    if (steps.length === 0) {
      toast.error(t("haccp_ext.toast_no_steps"));
      return;
    }
    try {
      const payload = {
        step_id: steps[0].step_id,
        hazard_type: item.hazard_type,
        hazard_name: item.hazard_name,
        potential_consequence: item.potential_consequence,
        likelihood: item.likelihood,
        severity: item.severity,
        risk_score: item.risk_score,
        is_significant: item.is_significant,
        control_measure: item.control_measure,
        q1: item.q1,
        q2: item.q2,
        q3: item.q3,
        q4: item.q4,
        classification: item.recommended_classification,
      };
      await api.post("/haccp/hazards", payload);
      toast.success(t("haccp_ext.toast_ai_hazard_added", { name: item.hazard_name }));
      fetchData();
    } catch (err: any) {
      toast.error(t("haccp_ext.toast_ai_add_error") + (err.response?.data?.detail || err.message));
    }
  };

  const handleRunAIDeviation = async (preset?: any) => {
    const target = preset || aiDevPreset;
    try {
      setAiDevLoading(true);
      const res = await api.post("/haccp/ai/advise-ccp-deviation", {
        ccp_code: target.ccp_code,
        measured_value: target.measured_value,
        unit: target.unit,
        batch_number: target.batch_number,
        critical_limit_text: target.critical_limit_text,
        deviation_description: target.description,
      });
      setAiDevResults(res.data);
      toast.success(t("haccp_ext.toast_ai_dev_done"));
    } catch (err: any) {
      toast.error(t("haccp_ext.toast_ai_dev_error") + (err.response?.data?.detail || err.message));
    } finally {
      setAiDevLoading(false);
    }
  };

  // Helper colors
  const getRiskBadge = (score: number) => {
    if (score >= 6)
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300">
          {t("haccp_ext.badge_risk_high", { score })}
        </span>
      );
    if (score >= 3)
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300">
          {t("haccp_ext.badge_risk_med", { score })}
        </span>
      );
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-100 text-emerald-800 border border-emerald-300">
        {t("haccp_ext.badge_risk_low", { score })}
      </span>
    );
  };

  const getClassBadge = (cls: string) => {
    if (cls === "CCP")
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-rose-600 text-white shadow-sm">
          ★ CCP
        </span>
      );
    if (cls === "OPRP")
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500 text-white shadow-sm">
          oPRP
        </span>
      );
    if (cls === "PRP")
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 border border-blue-300">
          PRP
        </span>
      );
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs text-slate-600 bg-slate-100">
        {t("haccp_ext.badge_not_sig")}
      </span>
    );
  };

  const getLogStatusBadge = (s: string, exceeded: boolean) => {
    if (exceeded || s === "CRITICAL") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-rose-600 text-white animate-pulse">
          <AlertOctagon className="h-3.5 w-3.5" /> {t("haccp_ext.badge_log_critical")}
        </span>
      );
    }
    if (s === "WARNING") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300">
          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> {t("haccp_ext.badge_log_warning")}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> {t("haccp_ext.badge_log_normal")}
      </span>
    );
  };

  return (
    <div className="space-y-6 pb-12 font-sans">
      {/* Page Header */}
      <PageHeader
        title={t("pages.haccp.title")}
        description={t("pages.haccp.description")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowGuide(true)}
              className="text-xs border border-emerald-400/80 bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 font-bold shadow-sm transition-all duration-150"
            >
              <BookOpen className="h-3.5 w-3.5 mr-1.5 transition-colors" /> {t("haccp_ext.btn_guide")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (selectedPlanId !== "ALL") {
                  setSelectedPrintPlan(currentPlan);
                  setPrintPlanType("SINGLE_PLAN");
                } else {
                  setSelectedPrintPlan(plans[0] || null);
                  setPrintPlanType("MASTER_SUMMARY");
                }
                setShowPrintPlanModal(true);
              }}
              className="text-xs border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white font-semibold shadow-sm transition-all duration-150"
            >
              <FileDown className="h-3.5 w-3.5 mr-1.5 transition-colors" />{" "}
              {selectedPlanId !== "ALL"
                ? t("haccp_ext.btn_export_plan_pdf_code", { code: currentPlan?.plan_code || "BM-01" })
                : t("haccp_ext.btn_export_plan_pdf")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setLogFilterPlanId(selectedPlanId !== "ALL" ? selectedPlanId : "ALL");
                setShowPrintLogModal(true);
              }}
              className="text-xs border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white font-semibold shadow-sm transition-all duration-150"
            >
              <FileDown className="h-3.5 w-3.5 mr-1.5 transition-colors" /> {t("haccp_ext.btn_export_logs_pdf")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowOcrModal(true)}
              className="text-xs border border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100 font-semibold shadow-sm"
            >
              <FileScan className="h-3.5 w-3.5 mr-1.5" /> {t("haccp_ext.btn_ocr_paper_log")}
            </Button>
            <Button
              size="sm"
              onClick={() => handleOpenCreateLog()}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm"
            >
              <Thermometer className="h-3.5 w-3.5 mr-1.5" /> {t("haccp_ext.btn_record_ccp")}
            </Button>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1 */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {t("haccp_ext.kpi_ccp_title")}
            </span>
            <div className="p-2 bg-rose-100 rounded-lg text-rose-600 border border-rose-200">
              <Flame className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900">{stats?.total_ccps ?? 4}</span>
            <span className="text-xs font-bold text-emerald-900 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300">
              {stats?.active_ccps ?? 4} {t("haccp_ext.kpi_active_100")}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-700 font-medium">
            {t("haccp_ext.kpi_ccp_sub")}
          </p>
        </div>

        {/* Card 2 */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-slate-700">
              {t("haccp_ext.kpi_in_limit_title")}
            </span>
            <div className="p-2 bg-emerald-100 rounded-lg text-emerald-700 border border-emerald-200">
              <Percent className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-emerald-700">
              {stats?.in_limit_percentage ?? 100}%
            </span>
            <span className="text-xs font-bold text-slate-700">
              ({stats?.normal_logs_count ?? 5}/{stats?.total_logs_today ?? 6} {t("haccp_ext.kpi_batches_unit")})
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-700 font-medium">{t("haccp_ext.kpi_in_limit_sub")}</p>
        </div>

        {/* Card 3 */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-slate-700">
              {t("haccp_ext.kpi_warning_title")}
            </span>
            <div className="p-2 bg-amber-100 rounded-lg text-amber-700 border border-amber-200">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-amber-700">
              {stats?.warning_logs_count ?? 1}
            </span>
            <span className="text-xs font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded border border-amber-300">
              {t("haccp_ext.kpi_warning_badge")}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-700 font-medium">{t("haccp_ext.kpi_warning_sub")}</p>
        </div>

        {/* Card 4 */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-slate-700">
              {t("haccp_ext.kpi_critical_title")}
            </span>
            <div
              className={`p-2 rounded-lg ${(stats?.critical_breaches_count ?? 0) > 0 ? "bg-rose-100 text-rose-600 border border-rose-200" : "bg-emerald-100 text-emerald-600 border border-emerald-200"}`}
            >
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span
              className={`text-3xl font-black ${(stats?.critical_breaches_count ?? 0) > 0 ? "text-rose-600" : "text-slate-900"}`}
            >
              {stats?.critical_breaches_count ?? 0}
            </span>
            <span className="text-xs font-bold text-emerald-900 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300">
              {t("haccp_ext.kpi_quarantine_zero")}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-700 font-medium">{t("haccp_ext.kpi_critical_sub")}</p>
        </div>
      </div>

      {/* MODERN CONSOLIDATED TABS NAVIGATION - NO HORIZONTAL CUT-OFF */}
      <div className="space-y-3">
        <div className="bg-slate-100/90 dark:bg-slate-900/90 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-1.5 sm:gap-2 shadow-xs">
          {/* Nhóm 1: Kế Hoạch & Thiết Kế HACCP */}
          <button
            onClick={() => {
              if (
                activeTab !== "flowchart" &&
                activeTab !== "ccp_plan" &&
                activeTab !== "hazards"
              ) {
                setActiveTab("flowchart");
              }
            }}
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeTab === "flowchart" || activeTab === "ccp_plan" || activeTab === "hazards"
                ? "bg-white dark:bg-slate-800 text-emerald-800 dark:text-emerald-400 shadow-sm border border-slate-200/80 dark:border-slate-700 font-black"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900 hover:bg-white/60 dark:hover:bg-slate-800/60"
            }`}
          >
            <Workflow className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{t("haccp_ext.tab_plans_hazards")}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                activeTab === "flowchart" || activeTab === "ccp_plan" || activeTab === "hazards"
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
              }`}
            >
              {filteredSteps.length + hazards.length + ccps.length}
            </span>
          </button>

          {/* Nhóm 2: Giám Sát Vận Hành (CCP & IPQC) */}
          <button
            onClick={() => {
              if (activeTab !== "logs" && activeTab !== "ipqc") {
                setActiveTab("logs");
              }
            }}
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeTab === "logs" || activeTab === "ipqc"
                ? "bg-white dark:bg-slate-800 text-amber-800 dark:text-amber-400 shadow-sm border border-slate-200/80 dark:border-slate-700 font-black"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900 hover:bg-white/60 dark:hover:bg-slate-800/60"
            }`}
          >
            <Clock className="h-4 w-4 shrink-0 text-amber-600" />
            <span>{t("haccp_ext.tab_monitoring_ipqc")}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                activeTab === "logs" || activeTab === "ipqc"
                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
              }`}
            >
              {logs.length + metalDetectorLogs.length + inProcessLogs.length}
            </span>
          </button>

          {/* Nhóm 3: Thẩm Tra Kế Hoạch */}
          <button
            onClick={() => setActiveTab("reviews")}
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeTab === "reviews"
                ? "bg-white dark:bg-slate-800 text-teal-800 dark:text-teal-400 shadow-sm border border-slate-200/80 dark:border-slate-700 font-black"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900 hover:bg-white/60 dark:hover:bg-slate-800/60"
            }`}
          >
            <ShieldCheck className="h-4 w-4 shrink-0 text-teal-600" />
            <span>{t("haccp_ext.tab_reviews")}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                activeTab === "reviews"
                  ? "bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300"
                  : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
              }`}
            >
              {reviews.length}
            </span>
          </button>

          {/* Nhóm 4: Trợ Lý AI Chuyên Gia HACCP */}
          <button
            onClick={() => setActiveTab("ai")}
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeTab === "ai"
                ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-sm font-black"
                : "text-purple-700 dark:text-purple-400 hover:bg-purple-100/60 dark:hover:bg-purple-950/40"
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>{t("haccp_ext.tab_ai")}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-extrabold ${activeTab === "ai" ? "bg-white/20 text-white" : "bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-300"}`}
            >
              AI Pro
            </span>
          </button>

          {/* Nhóm 5: Thư viện Lưu đồ (Workflow Builder) */}
          <button
            onClick={() => {
              setActiveTab("workflow_builder");
              api
                .get("/haccp/flow-templates")
                .then((res) => setFlowTemplates(res.data || []))
                .catch(() => setFlowTemplates([]));
            }}
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeTab === "workflow_builder"
                ? "bg-white dark:bg-slate-800 text-blue-800 dark:text-blue-400 shadow-sm border border-slate-200/80 dark:border-slate-700 font-black"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900 hover:bg-white/60 dark:hover:bg-slate-800/60"
            }`}
          >
            <Workflow className="h-4 w-4 shrink-0 text-blue-600" />
            <span>Thư viện Lưu đồ (Workflow Builder)</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800">
              {flowTemplates.length}
            </span>
          </button>
        </div>

        {/* SUB-TABS: Khi đang ở Nhóm Kế Hoạch & Mối Nguy */}
        {(activeTab === "flowchart" || activeTab === "ccp_plan" || activeTab === "hazards") && (
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-slate-800 w-fit">
            <button
              onClick={() => setActiveTab("flowchart")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === "flowchart"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-900 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <Workflow className="h-3.5 w-3.5" />
              <span>{t("haccp_ext.subtab_flowchart", { count: filteredSteps.length })}</span>
            </button>
            <button
              onClick={() => setActiveTab("hazards")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === "hazards"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-900 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{t("haccp_ext.subtab_hazards", { count: hazards.length })}</span>
            </button>
            <button
              onClick={() => setActiveTab("ccp_plan")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === "ccp_plan"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-900 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              <span>{t("haccp_ext.subtab_ccp_plan", { count: ccps.length })}</span>
            </button>
          </div>
        )}

        {/* SUB-TABS: Khi đang ở Nhóm Giám Sát Vận Hành */}
        {(activeTab === "logs" || activeTab === "ipqc") && (
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-slate-800 w-fit">
            <button
              onClick={() => setActiveTab("logs")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === "logs"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-900 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>{t("haccp_ext.subtab_logs", { count: logs.length })}</span>
            </button>
            <button
              onClick={() => setActiveTab("ipqc")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === "ipqc"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-900 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <ScanLine className="h-3.5 w-3.5" />
              <span>
                {t("haccp_ext.subtab_ipqc", { count: metalDetectorLogs.length + inProcessLogs.length })}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* ==================== TAB WORKFLOW BUILDER: THƯ VIỆN LƯU ĐỒ CỦA DOANH NGHIỆP ==================== */}
      {activeTab === "workflow_builder" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Workflow className="h-5 w-5 text-blue-600" />
                Thư viện Lưu đồ Sản xuất của Doanh nghiệp (Workflow Builder)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tạo sẵn và lưu trữ các mẫu lưu đồ công đoạn riêng cho doanh nghiệp để tái sử dụng nhanh khi lập Kế hoạch HACCP.
              </p>
            </div>
            {canEdit && (
              <Button
                size="sm"
                onClick={() => {
                  setEditingFlowTemplate(null);
                  setTemplateBuilderOpen(true);
                }}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Tạo mẫu lưu đồ mới
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {flowTemplates.length === 0 ? (
              <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
                Doanh nghiệp chưa có mẫu lưu đồ nào. Bấm &quot;Tạo mẫu lưu đồ mới&quot; để thiết kế lưu đồ đầu tiên.
              </div>
            ) : (
              flowTemplates.map((tpl) => {
                const ccpCount = (tpl.nodes || []).filter((n: any) => n.is_ccp).length;
                return (
                  <div
                    key={tpl.template_id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-mono text-[11px] font-bold border border-blue-200">
                          {tpl.template_code}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {(tpl.nodes || []).length} bước · {ccpCount} CCP
                        </span>
                      </div>
                      <h4 className="font-bold text-sm text-slate-900 line-clamp-2">
                        {tpl.template_name}
                      </h4>
                      {tpl.description && (
                        <p className="text-xs text-slate-500 line-clamp-2">{tpl.description}</p>
                      )}
                      {tpl.created_by && (
                        <div className="text-[11px] text-slate-400">
                          Người tạo: {tpl.created_by}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                      {canEdit && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingFlowTemplate(tpl);
                              setTemplateBuilderOpen(true);
                            }}
                            className="h-7 text-xs"
                          >
                            Chỉnh sửa
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              try {
                                await api.delete(`/haccp/flow-templates/${tpl.template_id}`);
                                toast.success("Đã xóa mẫu lưu đồ.");
                                const res = await api.get("/haccp/flow-templates");
                                setFlowTemplates(res.data || []);
                              } catch (err: any) {
                                toast.error(err?.response?.data?.detail || "Không thể xóa mẫu lưu đồ.");
                              }
                            }}
                            className="h-7 text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
                          >
                            Xóa
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {templateBuilderOpen && (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="w-full max-w-6xl h-[90vh] bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-200 flex flex-col">
                <WorkflowBuilder
                  initialData={
                    editingFlowTemplate
                      ? {
                          module: "HACCP_FLOW",
                          code: editingFlowTemplate.template_code,
                          title: editingFlowTemplate.template_name,
                          description: editingFlowTemplate.description || "",
                          version: "1.0",
                          nodes: editingFlowTemplate.nodes || [],
                          edges: editingFlowTemplate.edges || [],
                          status: "ACTIVE",
                        }
                      : undefined
                  }
                  onSave={async (wf) => {
                    const payload = {
                      template_code: wf.code.trim(),
                      template_name: wf.title.trim(),
                      description: wf.description || "",
                      nodes: wf.nodes,
                      edges: wf.edges,
                    };
                    if (editingFlowTemplate) {
                      await api.put(`/haccp/flow-templates/${editingFlowTemplate.template_id}`, payload);
                      toast.success("Đã cập nhật mẫu lưu đồ của doanh nghiệp!");
                    } else {
                      await api.post("/haccp/flow-templates", payload);
                      toast.success("Đã lưu mẫu lưu đồ mới cho doanh nghiệp!");
                    }
                    setTemplateBuilderOpen(false);
                    setEditingFlowTemplate(null);
                    const res = await api.get("/haccp/flow-templates");
                    setFlowTemplates(res.data || []);
                  }}
                  onCancel={() => {
                    setTemplateBuilderOpen(false);
                    setEditingFlowTemplate(null);
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 1: KẾ HOẠCH HACCP & LƯU ĐỒ CÔNG ĐOẠN ==================== */}
      {activeTab === "flowchart" && (
        <div className="space-y-6">
          {/* Plan Selector & Control Bar */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-emerald-600" />
                  {t("haccp_ext.current_plan_label")}
                </span>
                <select
                  value={selectedPlanId}
                  onChange={(e) => setSelectedPlanId(e.target.value)}
                  className="bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-900 focus:border-emerald-600 focus:outline-none min-w-[280px]"
                >
                  <option value="ALL">{t("haccp_ext.all_plans_opt", { count: plans.length })}</option>
                  {plans.map((p) => (
                    <option key={p.plan_id} value={p.plan_id}>
                      {p.plan_code} - {p.plan_name} (Ver {p.version})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  onClick={handleOpenCreatePlan}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t("haccp_ext.btn_create_plan")}
                </Button>

                {currentPlan && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenEditPlan(currentPlan)}
                      className="border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all duration-150 group"
                    >
                      <Pencil className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-900 dark:group-hover:text-white transition-colors" />
                      {t("haccp_ext.btn_edit_plan_profile")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setDeletingPlan(currentPlan)}
                      className="border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white hover:border-rose-600 text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all duration-150 group"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-500 group-hover:text-white transition-colors" />
                      {t("haccp_ext.btn_delete_plan")}
                    </Button>
                  </>
                )}

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowWorkflowStudio(true)}
                  className="border border-blue-400/80 bg-blue-50 text-blue-800 hover:bg-blue-600 hover:text-white hover:border-blue-600 text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all duration-150 group"
                >
                  <Workflow className="w-3.5 h-3.5 text-blue-600 group-hover:text-white transition-colors" />
                  {t("haccp_ext.btn_workflow_studio")}
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowWfGuide(true)}
                  className="border border-indigo-400/80 bg-indigo-50 text-indigo-800 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all duration-150 group"
                >
                  <BookOpen className="w-3.5 h-3.5 text-indigo-600 group-hover:text-white transition-colors" />
                  {t("haccp_ext.btn_flowchart_guide")}
                </Button>
              </div>
            </div>

            {/* Khi chọn Tất cả kế hoạch: Hiển thị danh sách đầy đủ tất cả các kế hoạch HACCP */}
            {selectedPlanId === "ALL" && (
              <div className="space-y-4 pt-3 border-t border-slate-100">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs font-bold text-slate-800 flex items-center gap-2 uppercase tracking-wider">
                    <Layers className="w-4 h-4 text-emerald-600" />
                    {t("haccp_ext.plans_directory_title", { filtered: filteredPlans.length, total: plans.length })}
                  </div>

                  {/* Search, Filter & View Toggle */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[200px]">
                      <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
                      <Input
                        value={planSearch}
                        onChange={(e) => setPlanSearch(e.target.value)}
                        placeholder={t("haccp_ext.search_plans_ph")}
                        className="pl-8 h-8 text-xs bg-white border-slate-300 text-slate-900 placeholder:text-slate-500 font-medium"
                      />
                    </div>

                    <select
                      value={planStatusFilter}
                      onChange={(e) => setPlanStatusFilter(e.target.value)}
                      className="h-8 bg-white border border-slate-300 rounded-lg px-2.5 text-xs font-bold text-slate-800"
                    >
                      <option value="ALL">{t("haccp_ext.filter_all_status")}</option>
                      <option value="APPROVED">{t("haccp_ext.opt_approved")}</option>
                      <option value="ACTIVE">{t("haccp_ext.opt_active")}</option>
                      <option value="DRAFT">{t("haccp_ext.opt_draft")}</option>
                    </select>

                    <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                      <button
                        type="button"
                        onClick={() => setPlanViewMode("grid")}
                        className={`h-7 px-2.5 rounded-md text-xs font-semibold flex items-center gap-1 transition ${
                          planViewMode === "grid"
                            ? "bg-white text-emerald-700 shadow-xs font-bold"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                        title={t("haccp_ext.view_grid_title")}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{t("haccp_ext.view_grid_label")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlanViewMode("table")}
                        className={`h-7 px-2.5 rounded-md text-xs font-semibold flex items-center gap-1 transition ${
                          planViewMode === "table"
                            ? "bg-white text-emerald-700 shadow-xs font-bold"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                        title={t("haccp_ext.view_table_title")}
                      >
                        <Table className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{t("haccp_ext.view_table_label")}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {filteredPlans.length === 0 ? (
                  <div className="p-8 text-center text-slate-500 text-xs border border-dashed border-slate-200 rounded-xl bg-slate-50">
                    {plans.length === 0
                      ? t("haccp_ext.no_plans_empty")
                      : t("haccp_ext.no_plans_match")}
                  </div>
                ) : planViewMode === "grid" ? (
                  /* DẠNG 1: LƯỚI THẺ (GRID CARDS) */
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredPlans.map((p) => {
                      const pSteps = steps.filter((s) => s.plan_id === p.plan_id);
                      const pCcps = pSteps.filter((s) => s.is_ccp_or_oprp);
                      return (
                        <div
                          key={p.plan_id}
                          className="p-4 rounded-xl border border-slate-200 bg-white hover:border-emerald-400 hover:shadow-md transition-all space-y-3 flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-mono font-black text-xs px-2.5 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300">
                                    {p.plan_code}
                                  </span>
                                  <span className="text-xs font-bold text-slate-700">
                                    Ver {p.version}
                                  </span>
                                  <span
                                    className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                                      p.status === "APPROVED"
                                        ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                        : p.status === "ACTIVE"
                                          ? "bg-blue-100 text-blue-800 border border-blue-300"
                                          : "bg-amber-100 text-amber-800 border border-amber-300"
                                    }`}
                                  >
                                    {p.status}
                                  </span>
                                </div>
                                <h4 className="font-black text-sm text-slate-900 mt-1.5">
                                  {p.plan_name}
                                </h4>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleOpenEditPlan(p)}
                                  className="h-7 w-7 p-0 text-slate-700 hover:text-slate-900 hover:bg-slate-200"
                                  title={t("haccp_ext.tooltip_edit_plan")}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setDeletingPlan(p)}
                                  className="h-7 w-7 p-0 text-rose-600 hover:text-rose-800 hover:bg-rose-100"
                                  title={t("haccp_ext.tooltip_delete_plan")}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-100/70 p-2.5 rounded-lg border border-slate-200 mt-3">
                              <div>
                                <span className="text-slate-700 font-bold block text-[11px]">
                                  {t("haccp_ext.label_line")}
                                </span>
                                <span className="font-black text-slate-900 truncate block">
                                  {p.product_line}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-700 font-bold block text-[11px]">
                                  {t("haccp_ext.label_haccp_lead")}
                                </span>
                                <span className="font-black text-slate-900 truncate block">
                                  {p.team_leader}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-700 font-bold block text-[11px]">
                                  {t("haccp_ext.label_eff_date")}
                                </span>
                                <span className="font-bold text-slate-900 block">
                                  {p.effective_date || "15/01/2026"}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-700 font-bold block text-[11px]">
                                  {t("haccp_ext.label_ctrl_scale")}
                                </span>
                                <span className="font-black text-emerald-800 block">
                                  {t("haccp_ext.plan_scale_summary", { steps: pSteps.length, ccps: pCcps.length })}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
                            <span className="text-xs text-slate-700 font-medium truncate">
                              {p.scope_description || t("haccp_ext.plan_scope_fallback")}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setSelectedPrintPlan(p);
                                  setPrintPlanType("SINGLE_PLAN");
                                  setShowPrintPlanModal(true);
                                }}
                                className="h-7 px-2 text-[11px] border-emerald-400 bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white font-bold flex items-center gap-1 shadow-xs transition-colors"
                                title={t("haccp_ext.tooltip_export_plan_bm01")}
                              >
                                <FileDown className="w-3 h-3" />
                                {t("haccp_ext.btn_export_pdf")}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenCreateStep(p.plan_id)}
                                className="h-7 px-2.5 text-[11px] border-emerald-400 text-emerald-800 hover:bg-emerald-50 font-bold"
                              >
                                <Plus className="w-3 h-3 mr-1" />
                                {t("haccp_ext.btn_add_step")}
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => setSelectedPlanId(p.plan_id)}
                                className="h-7 px-3 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                              >
                                {t("haccp_ext.btn_view_flowchart")}
                              </Button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  /* DẠNG 2: BẢNG DỮ LIỆU CHUẨN ISO (DATA TABLE - TỐI ƯU KHI CÓ NHIỀU KẾ HOẠCH) */
                  <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white shadow-xs">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-300 text-slate-900 font-black">
                          <th className="py-2.5 px-3">{t("haccp_ext.th_plan_code")}</th>
                          <th className="py-2.5 px-3">{t("haccp_ext.th_plan_name_scope")}</th>
                          <th className="py-2.5 px-3">{t("haccp_ext.th_line")}</th>
                          <th className="py-2.5 px-3">{t("haccp_ext.th_lead")}</th>
                          <th className="py-2.5 px-3 text-center">{t("haccp_ext.th_scale")}</th>
                          <th className="py-2.5 px-3 text-center">{t("haccp_ext.th_status")}</th>
                          <th className="py-2.5 px-3 text-right">{t("haccp_ext.th_actions")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-slate-800">
                        {filteredPlans.map((p) => {
                          const pSteps = steps.filter((s) => s.plan_id === p.plan_id);
                          const pCcps = pSteps.filter((s) => s.is_ccp_or_oprp);
                          return (
                            <tr key={p.plan_id} className="hover:bg-slate-50/90 transition-colors">
                              <td className="py-3 px-3">
                                <div className="font-mono font-black text-emerald-800">
                                  {p.plan_code}
                                </div>
                                <div className="text-[11px] text-slate-600 font-bold">
                                  Ver {p.version}
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                <div className="font-black text-slate-900">{p.plan_name}</div>
                                <div className="text-[11px] text-slate-700 font-medium truncate max-w-xs">
                                  {p.scope_description || t("haccp_ext.plan_scope_short")}
                                </div>
                              </td>
                              <td className="py-3 px-3 font-bold text-slate-900">
                                {p.product_line}
                              </td>
                              <td className="py-3 px-3 text-slate-800 font-medium">
                                {p.team_leader}
                              </td>
                              <td className="py-3 px-3 text-center">
                                <span className="inline-block px-2.5 py-0.5 rounded bg-emerald-50 text-emerald-900 font-black text-[11px] border border-emerald-300">
                                  {t("haccp_ext.plan_scale_steps_short", { steps: pSteps.length, ccps: pCcps.length })}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-center">
                                <span
                                  className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                                    p.status === "APPROVED"
                                      ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                      : p.status === "ACTIVE"
                                        ? "bg-blue-100 text-blue-800 border border-blue-300"
                                        : "bg-amber-100 text-amber-800 border border-amber-300"
                                  }`}
                                >
                                  {p.status}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      setSelectedPrintPlan(p);
                                      setPrintPlanType("SINGLE_PLAN");
                                      setShowPrintPlanModal(true);
                                    }}
                                    className="h-7 px-2 text-[11px] border-emerald-400 bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white font-bold flex items-center gap-1 shadow-xs transition-colors"
                                    title={t("haccp_ext.tooltip_export_bm01")}
                                  >
                                    <FileDown className="w-3 h-3 mr-0.5" />
                                    PDF
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleOpenCreateStep(p.plan_id)}
                                    className="h-7 px-2 text-[11px] border-emerald-400 text-emerald-800 hover:bg-emerald-50 font-bold"
                                    title={t("haccp_ext.tooltip_add_step_for_plan")}
                                  >
                                    <Plus className="w-3 h-3" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    onClick={() => setSelectedPlanId(p.plan_id)}
                                    className="h-7 px-2.5 text-[11px] bg-slate-900 hover:bg-slate-800 text-white font-bold"
                                  >
                                    {t("haccp_ext.btn_view_flowchart")}
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handleOpenEditPlan(p)}
                                    className="h-7 w-7 p-0 text-slate-600 hover:text-slate-900 hover:bg-slate-200"
                                    title={t("haccp_ext.tooltip_edit_plan")}
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => setDeletingPlan(p)}
                                    className="h-7 w-7 p-0 text-rose-600 hover:text-rose-800 hover:bg-rose-100"
                                    title={t("haccp_ext.tooltip_delete_plan")}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </Button>
                                </div>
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

            {/* Khi chọn một kế hoạch cụ thể: Hiển thị thẻ thông tin kế hoạch đó */}
            {currentPlan && (
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-slate-700 uppercase tracking-wider">
                      {t("haccp_ext.viewing_detail_label")}
                    </span>
                    <span className="font-black text-xs text-emerald-900 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300">
                      {currentPlan.plan_code} - {currentPlan.plan_name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setSelectedPlanId("ALL")}
                      className="text-xs text-slate-700 hover:text-slate-900 font-bold flex items-center gap-1 h-7 px-2"
                    >
                      {t("haccp_ext.btn_back_all_plans")}
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800">
                  <div>
                    <span className="text-slate-700 font-bold">{t("haccp_ext.detail_plan_code")}</span>
                    <div className="font-mono font-black text-emerald-800 mt-0.5">
                      {currentPlan.plan_code}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-700 font-bold">{t("haccp_ext.detail_line")}</span>
                    <div className="font-black text-slate-900 mt-0.5">
                      {currentPlan.product_line}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-700 font-bold">{t("haccp_ext.detail_lead")}</span>
                    <div className="font-black text-slate-900 mt-0.5">
                      {currentPlan.team_leader}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-700 font-bold">{t("haccp_ext.detail_eff_ver")}</span>
                    <div className="font-black text-slate-900 mt-0.5">
                      {currentPlan.effective_date || "15/01/2026"} (Ver {currentPlan.version})
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Flowchart Diagram Section */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-emerald-600" />
                  {t("haccp_ext.flowchart_title")}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedPlanId === "ALL"
                    ? t("haccp_ext.flowchart_desc_all")
                    : t("haccp_ext.flowchart_desc_single", { code: currentPlan?.plan_code || "", name: currentPlan?.plan_name || "" })}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {selectedPlanId === "ALL" && plans.length > 1 && (
                  <div className="flex items-center gap-1.5 mr-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={collapseAllPlans}
                      className="border-slate-200 text-slate-600 hover:bg-slate-100 text-xs h-8"
                      title={t("haccp_ext.tooltip_collapse_all")}
                    >
                      {t("haccp_ext.btn_collapse_all")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={expandAllPlans}
                      className="border-slate-200 text-slate-600 hover:bg-slate-100 text-xs h-8"
                      title={t("haccp_ext.tooltip_expand_all")}
                    >
                      {t("haccp_ext.btn_expand_all")}
                    </Button>
                  </div>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowWfGuide(true)}
                  className="border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold flex items-center gap-1.5 h-8"
                >
                  <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                  {t("haccp_ext.btn_flowchart_rules")}
                </Button>
                <Button
                  size="sm"
                  onClick={() => handleOpenCreateStep(currentPlan?.plan_id)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm h-8"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t("haccp_ext.btn_add_step")}
                </Button>
              </div>
            </div>

            {/* Quick Jump Chips when viewing ALL plans */}
            {selectedPlanId === "ALL" && plans.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
                <span className="text-xs font-black text-slate-800 shrink-0 uppercase tracking-wider flex items-center gap-1">
                  <GitBranch className="w-3.5 h-3.5 text-emerald-600" />
                  {t("haccp_ext.quick_jump_label")}
                </span>
                {plans.map((p) => {
                  const pSteps = steps.filter((s) => s.plan_id === p.plan_id);
                  const isCollapsed = collapsedPlanIds.has(p.plan_id);
                  return (
                    <button
                      key={p.plan_id}
                      type="button"
                      onClick={() => {
                        if (isCollapsed) toggleCollapsePlan(p.plan_id);
                        const el = document.getElementById(`plan-flowchart-${p.plan_id}`);
                        el?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                      className="shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 bg-white border-slate-300 text-slate-800 hover:border-emerald-500 hover:text-emerald-900 hover:bg-emerald-50/70 shadow-xs"
                    >
                      <span className="font-mono font-black text-[11px] bg-emerald-100 text-emerald-900 px-1.5 py-0.2 rounded border border-emerald-300">
                        {p.plan_code}
                      </span>
                      <span className="truncate max-w-[150px] font-bold text-slate-900">
                        {p.plan_name}
                      </span>
                      <span className="text-[11px] text-emerald-900 font-black bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded-full">
                        {pSteps.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Inline Guidance Tip Banner */}
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-gradient-to-r from-blue-50 via-indigo-50/70 to-blue-50 border border-blue-300 text-xs text-blue-950 font-medium shadow-sm">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 text-blue-700 shrink-0" />
                <span>
                  <strong className="font-black text-blue-900">
                    {t("haccp_ext.flowchart_banner_title")}
                  </strong>{" "}
                  {t("haccp_ext.flowchart_banner_body")}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowWfGuide(true)}
                className="shrink-0 px-2.5 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold text-[11px] flex items-center gap-1 shadow-sm transition"
              >
                {t("haccp_ext.btn_view_guide")}
              </button>
            </div>

            {/* Visual Flow Pipeline */}
            {selectedPlanId === "ALL" ? (
              <div className="space-y-8 py-2">
                {plans.length === 0 ? (
                  <EmptyState
                    loading={loading && plans.length === 0}
                    icon={GitBranch}
                    title={t("haccp_ext.empty_plans_title")}
                    description={t("haccp_ext.empty_plans_desc")}
                    actionLabel={t("haccp_ext.empty_plans_action")}
                    onAction={handleOpenCreatePlan}
                    onGuide={() => setShowGuide(true)}
                  />
                ) : (
                  plans.map((plan) => {
                    const planSteps = steps
                      .filter((s) => s.plan_id === plan.plan_id)
                      .sort((a, b) => (a.step_number || 0) - (b.step_number || 0));
                    const planCcps = planSteps.filter((s) => s.is_ccp_or_oprp);
                    const isPlanCollapsed = collapsedPlanIds.has(plan.plan_id);

                    return (
                      <div
                        key={plan.plan_id}
                        id={`plan-flowchart-${plan.plan_id}`}
                        className="rounded-2xl border border-slate-200 bg-slate-50/40 p-5 space-y-4 scroll-mt-24 transition-all"
                      >
                        {/* Plan Sub-header */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono font-black text-xs px-2.5 py-1 rounded-lg bg-emerald-700 text-white shadow-sm">
                              {plan.plan_code}
                            </span>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="text-sm font-black text-slate-900">
                                  {plan.plan_name}
                                </h4>
                                <span className="text-xs text-slate-700 font-bold">
                                  {t("haccp_ext.line_prefix", { line: plan.product_line })}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-700 font-bold">
                                <span className="text-emerald-800">
                                  {t("haccp_ext.steps_count", { count: planSteps.length })}
                                </span>
                                <span>•</span>
                                <span className="text-rose-700">{planCcps.length} CCP/oPRP</span>
                                <span>•</span>
                                <span>Ver {plan.version}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => toggleCollapsePlan(plan.plan_id)}
                              className="text-xs h-8 text-slate-700 hover:text-slate-900 font-bold flex items-center gap-1"
                              title={isPlanCollapsed ? t("haccp_ext.tooltip_expand_flow") : t("haccp_ext.tooltip_collapse_flow")}
                            >
                              {isPlanCollapsed ? (
                                <>
                                  <ChevronDown className="w-3.5 h-3.5 text-slate-600" />
                                  {t("haccp_ext.btn_expand_count", { count: planSteps.length })}
                                </>
                              ) : (
                                <>
                                  <ChevronUp className="w-3.5 h-3.5 text-slate-600" />
                                  {t("haccp_ext.btn_collapse")}
                                </>
                              )}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setSelectedPlanId(plan.plan_id)}
                              className="text-xs h-8 border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold"
                            >
                              {t("haccp_ext.btn_only_this_plan")}
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => handleOpenCreateStep(plan.plan_id)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold h-8 flex items-center gap-1.5 shadow-sm"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              {t("haccp_ext.btn_add_step")}
                            </Button>
                          </div>
                        </div>

                        {/* Plan Steps Sequence or Collapsed Banner */}
                        {isPlanCollapsed ? (
                          <div
                            onClick={() => toggleCollapsePlan(plan.plan_id)}
                            className="p-3.5 text-center rounded-xl bg-slate-100/90 border border-slate-300 text-xs text-slate-800 font-bold hover:bg-emerald-50/80 hover:text-emerald-900 hover:border-emerald-300 cursor-pointer transition flex items-center justify-center gap-2 shadow-xs group"
                          >
                            <ChevronDown className="w-3.5 h-3.5 text-slate-600 group-hover:text-emerald-700 transition" />
                            <span>
                              {t("haccp_ext.collapsed_flow_summary", { steps: planSteps.length, ccps: planCcps.length })}
                              <strong className="underline text-emerald-800">
                                {t("haccp_ext.btn_click_expand")}
                              </strong>
                            </span>
                          </div>
                        ) : planSteps.length === 0 ? (
                          <div className="p-6 text-center rounded-xl bg-white border border-dashed border-slate-300 space-y-2">
                            <GitBranch className="w-8 h-8 text-slate-300 mx-auto" />
                            <div className="text-xs font-bold text-slate-800">
                              {t("haccp_ext.plan_no_steps_title", { code: plan.plan_code })}
                            </div>
                            <p className="text-xs text-slate-600 max-w-md mx-auto">
                              {t("haccp_ext.plan_no_steps_desc", { line: plan.product_line })}
                            </p>
                            <Button
                              size="sm"
                              onClick={() => handleOpenCreateStep(plan.plan_id)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold mt-2 shadow-sm"
                            >
                              <Plus className="w-3.5 h-3.5 mr-1" />
                              {t("haccp_ext.btn_add_step_for", { code: plan.plan_code })}
                            </Button>
                          </div>
                        ) : (
                          <div className="max-w-2xl mx-auto space-y-3 py-1">
                            {planSteps.map((step, idx) => (
                              <React.Fragment key={step.step_id}>
                                <div
                                  className={`p-4 rounded-2xl border transition-all flex items-start justify-between gap-4 ${
                                    step.is_ccp_or_oprp
                                      ? "bg-rose-50 border-rose-300 shadow-sm hover:border-rose-400"
                                      : "bg-white border-slate-200 hover:border-slate-300 shadow-sm"
                                  }`}
                                >
                                  <div className="flex items-start gap-3.5">
                                    <div
                                      className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                                        step.is_ccp_or_oprp
                                          ? "bg-rose-600 text-white"
                                          : "bg-emerald-600 text-white"
                                      }`}
                                    >
                                      {step.step_number}
                                    </div>

                                    <div>
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <h4 className="text-sm font-black text-slate-900">
                                          {step.step_name}
                                        </h4>
                                        {step.is_ccp_or_oprp && (
                                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-600 text-white flex items-center gap-1 animate-pulse">
                                            <Flame className="w-3 h-3" /> {t("haccp_ext.badge_ccp_point")}
                                            (CCP)
                                          </span>
                                        )}
                                        <span className="text-[10px] px-2 py-0.5 rounded bg-slate-200/90 text-slate-900 font-black border border-slate-300">
                                          {t("haccp_ext.hazards_count", { count: step.hazard_count })}
                                        </span>
                                      </div>

                                      {step.description && (
                                        <p className="text-xs text-slate-800 font-medium mt-1.5 leading-relaxed bg-slate-100/80 p-2.5 rounded-lg border border-slate-300">
                                          {step.description}
                                        </p>
                                      )}
                                      {renderStepFormsBar(step)}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      onClick={() => handleOpenEditStep(step)}
                                      className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200 transition-colors"
                                      title={t("haccp_ext.tooltip_edit_step")}
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      onClick={() => setDeletingStep(step)}
                                      className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:text-rose-800 hover:bg-rose-100 transition-colors"
                                      title={t("haccp_ext.tooltip_delete_step")}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                {idx < planSteps.length - 1 && (
                                  <div className="flex flex-col items-center my-0.5">
                                    <div className="w-0.5 h-3 bg-slate-300" />
                                    <div className="px-3 py-0.5 rounded-full bg-white border border-slate-300 text-[10px] font-black text-slate-800 flex items-center gap-1 font-mono shadow-xs">
                                      <ChevronDown className="w-3 h-3 text-slate-600" />
                                      <span>
                                        {step.is_ccp_or_oprp ? t("haccp_ext.step_ccp_ok") : t("haccp_ext.step_next")}
                                      </span>
                                    </div>
                                    <div className="w-0.5 h-3 bg-slate-300" />
                                  </div>
                                )}
                              </React.Fragment>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}

                {/* Kiểm tra có công đoạn mồ côi (không thuộc kế hoạch nào) */}
                {(() => {
                  const orphanSteps = steps.filter(
                    (s) => !plans.some((p) => p.plan_id === s.plan_id),
                  );
                  if (orphanSteps.length === 0) return null;
                  return (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 space-y-4">
                      <div className="flex items-center justify-between pb-3 border-b border-amber-200">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs px-2.5 py-1 rounded-lg bg-amber-600 text-white">
                            {t("haccp_ext.unassigned_badge")}
                          </span>
                          <h4 className="text-sm font-bold text-slate-900">
                            {t("haccp_ext.orphan_steps_title", { count: orphanSteps.length })}
                          </h4>
                        </div>
                      </div>
                      <div className="max-w-2xl mx-auto space-y-3 py-1">
                        {orphanSteps.map((step, idx) => (
                          <React.Fragment key={step.step_id}>
                            <div className="p-4 rounded-2xl border bg-white border-amber-200 shadow-sm flex items-start justify-between gap-4">
                              <div className="flex items-start gap-3.5">
                                <div className="w-8 h-8 rounded-xl flex items-center justify-center font-black text-sm shrink-0 bg-slate-500 text-white">
                                  {step.step_number}
                                </div>
                                <div>
                                  <h4 className="text-sm font-bold text-slate-900">
                                    {step.step_name}
                                  </h4>
                                  {step.description && (
                                    <p className="text-xs text-slate-600 mt-1">
                                      {step.description}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  onClick={() => handleOpenEditStep(step)}
                                  className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:text-slate-900"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => setDeletingStep(step)}
                                  className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:text-rose-800"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            ) : /* Khi chọn 1 kế hoạch cụ thể */
            filteredSteps.length === 0 ? (
              <EmptyState
                loading={loading && filteredSteps.length === 0}
                icon={GitBranch}
                title={t("haccp_ext.single_no_steps_title", { code: currentPlan?.plan_code || "" })}
                description={t("haccp_ext.single_no_steps_desc")}
                actionLabel={t("haccp_ext.single_no_steps_action")}
                onAction={() => handleOpenCreateStep(currentPlan?.plan_id)}
                onGuide={() => setShowGuide(true)}
              />
            ) : (
              <div className="max-w-2xl mx-auto space-y-3 py-2">
                {filteredSteps.map((step, idx) => (
                  <React.Fragment key={step.step_id}>
                    {/* Step Card */}
                    <div
                      className={`p-4 rounded-2xl border transition-all flex items-start justify-between gap-4 ${
                        step.is_ccp_or_oprp
                          ? "bg-rose-50 border-rose-300 shadow-sm hover:border-rose-400"
                          : "bg-white border-slate-200 hover:border-slate-300 shadow-sm"
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                            step.is_ccp_or_oprp
                              ? "bg-rose-600 text-white"
                              : "bg-emerald-600 text-white"
                          }`}
                        >
                          {step.step_number}
                        </div>

                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-sm font-black text-slate-900">{step.step_name}</h4>
                            {step.is_ccp_or_oprp && (
                              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-600 text-white flex items-center gap-1 animate-pulse">
                                <Flame className="w-3 h-3" /> {t("haccp_ext.badge_ccp_point")} (CCP)
                              </span>
                            )}
                            <span className="text-[10px] px-2 py-0.5 rounded bg-slate-200/90 text-slate-900 font-black border border-slate-300">
                              {t("haccp_ext.hazards_count", { count: step.hazard_count })}
                            </span>
                          </div>

                          {step.description && (
                            <p className="text-xs text-slate-800 font-medium mt-1.5 leading-relaxed bg-slate-100/80 p-2.5 rounded-lg border border-slate-300">
                              {step.description}
                            </p>
                          )}
                          {renderStepFormsBar(step)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handleOpenEditStep(step)}
                          className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200 transition-colors"
                          title={t("haccp_ext.tooltip_edit_step")}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setDeletingStep(step)}
                          className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:text-rose-800 hover:bg-rose-100 transition-colors"
                          title={t("haccp_ext.tooltip_delete_step")}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Flow Arrow */}
                    {idx < filteredSteps.length - 1 && (
                      <div className="flex flex-col items-center my-0.5">
                        <div className="w-0.5 h-3 bg-slate-300" />
                        <div className="px-3 py-0.5 rounded-full bg-white border border-slate-300 text-[10px] font-black text-slate-800 flex items-center gap-1 font-mono shadow-xs">
                          <ChevronDown className="w-3 h-3 text-slate-600" />
                          <span>{step.is_ccp_or_oprp ? t("haccp_ext.step_ccp_ok") : t("haccp_ext.step_next")}</span>
                        </div>
                        <div className="w-0.5 h-3 bg-slate-300" />
                      </div>
                    )}
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: KẾ HOẠCH CCP & OPRP MATRIX ==================== */}
      {activeTab === "ccp_plan" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder={t("haccp_ext.search_ccp_ph")}
                className="pl-9 text-sm bg-white border-slate-300 text-slate-900"
                value={ccpSearch}
                onChange={(e) => setCcpSearch(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <select
                className="border border-slate-300 rounded-md px-3 py-2 text-sm bg-white text-slate-800 focus:outline-none"
                value={ccpStatusFilter}
                onChange={(e) => setCcpStatusFilter(e.target.value)}
              >
                <option value="ALL">{t("haccp_ext.filter_all_status")}</option>
                <option value="ACTIVE">{t("haccp_ext.opt_ccp_active")}</option>
                <option value="INACTIVE">{t("haccp_ext.opt_ccp_inactive")}</option>
              </select>
              <Button
                onClick={handleOpenCreateCCP}
                size="sm"
                className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-sm"
              >
                <Plus className="h-4 w-4 mr-2" /> {t("haccp_ext.btn_add_ccp")}
              </Button>
            </div>
          </div>

          {filteredCCPs.length === 0 ? (
            <EmptyState
              loading={loading && filteredCCPs.length === 0}
              icon={Flame}
              title={t("haccp_ext.empty_ccp_title")}
              description={t("haccp_ext.empty_ccp_desc")}
              actionLabel={t("haccp_ext.empty_ccp_action")}
              onAction={handleOpenCreateCCP}
              onGuide={() => setShowGuide(true)}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredCCPs.map((ccp) => {
                const cl = ccp.critical_limit || {};
                const isOprp = ccp.ccp_code.startsWith("oPRP");
                return (
                  <div
                    key={ccp.ccp_id}
                    className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-5 shadow-sm space-y-4 relative overflow-hidden"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`px-3 py-1 rounded-lg text-sm font-black tracking-wider text-white ${isOprp ? "bg-amber-600" : "bg-rose-600"}`}
                        >
                          {ccp.ccp_code}
                        </span>
                        <div>
                          <h4 className="font-bold text-base text-slate-900">{ccp.name}</h4>
                          <p className="text-xs text-slate-500">
                            {t("haccp_ext.ccp_step_prefix")}{ccp.step_name || t("haccp_ext.ccp_step_unassigned")}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleOpenEditCCP(ccp)}
                          className="h-8 w-8 text-slate-500 hover:text-slate-900"
                          title={t("haccp_ext.tooltip_edit_ccp")}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeletingCCP(ccp)}
                          className="h-8 w-8 text-slate-500 hover:text-rose-600"
                          title={t("haccp_ext.tooltip_delete_ccp")}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    {/* Hazard Description */}
                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                      <span className="font-bold text-rose-700 uppercase text-[10px] tracking-wider block mb-1">
                        {t("haccp_ext.ccp_hazard_label")}
                      </span>
                      <p className="text-slate-700 leading-relaxed">{ccp.hazard_description}</p>
                    </div>

                    {/* Critical Limit */}
                    <div className="bg-rose-50 border border-rose-300 p-3.5 rounded-xl text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-rose-800 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                          <Flame className="h-3.5 w-3.5 text-rose-600" /> {t("haccp_ext.ccp_cl_label")}
                        </span>
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold border border-rose-200">
                          {cl.param || t("haccp_ext.ccp_param_fallback")}
                        </span>
                      </div>
                      <p className="text-slate-900 font-black text-sm pt-1">
                        {cl.condition_text ||
                          `${cl.min_val ? ">= " + cl.min_val : ""} ${cl.max_val ? "<= " + cl.max_val : ""} ${cl.unit || ""}`}
                      </p>
                    </div>

                    {/* Monitoring & Action details */}
                    <div className="grid grid-cols-2 gap-3 text-xs text-slate-700 pt-1">
                      <div>
                        <span className="text-slate-500 block text-[11px] font-semibold">
                          {t("haccp_ext.ccp_freq_method_label")}
                        </span>
                        <span className="font-bold text-slate-800">{ccp.monitoring_frequency}</span>
                        <p className="text-[11px] text-slate-500 truncate">
                          {ccp.monitoring_method}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[11px] font-semibold">
                          {t("haccp_ext.ccp_owner_label")}
                        </span>
                        <span className="font-bold text-emerald-700">{ccp.responsible_role}</span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                      <Button
                        size="sm"
                        onClick={() => handleOpenCreateLog(ccp)}
                        className="w-full bg-emerald-50 hover:bg-emerald-600 hover:text-white text-emerald-800 hover:border-emerald-600 border border-emerald-300 text-xs font-bold py-1.5 shadow-none group transition-all"
                      >
                        <Thermometer className="h-3.5 w-3.5 mr-1.5 text-emerald-600 group-hover:text-white transition-colors" />{" "}
                        {t("haccp_ext.btn_record_log_for_ccp", { code: ccp.ccp_code })}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: HAZARDS ANALYSIS ==================== */}
      {activeTab === "hazards" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <select
                className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs bg-white text-slate-800 focus:outline-none font-medium"
                value={hzTypeFilter}
                onChange={(e) => setHzTypeFilter(e.target.value)}
              >
                <option value="ALL">{t("haccp_ext.opt_all_hazard_types")}</option>
                <option value="BIOLOGICAL">{t("haccp_ext.opt_hz_bio")}</option>
                <option value="CHEMICAL">{t("haccp_ext.opt_hz_chem")}</option>
                <option value="PHYSICAL">{t("haccp_ext.opt_hz_phys")}</option>
                <option value="ALLERGEN">{t("haccp_ext.opt_hz_allergen")}</option>
              </select>

              <select
                className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs bg-white text-slate-800 focus:outline-none font-medium"
                value={hzClassFilter}
                onChange={(e) => setHzClassFilter(e.target.value)}
              >
                <option value="ALL">{t("haccp_ext.opt_all_classes")}</option>
                <option value="CCP">{t("haccp_ext.opt_cls_ccp")}</option>
                <option value="OPRP">{t("haccp_ext.opt_cls_oprp")}</option>
                <option value="PRP">{t("haccp_ext.opt_cls_prp")}</option>
              </select>
            </div>

            <Button
              onClick={handleOpenCreateHazard}
              size="sm"
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm"
            >
              <Plus className="h-4 w-4 mr-2" /> {t("haccp_ext.btn_add_hazard")}
            </Button>
          </div>

          {filteredHazards.length === 0 ? (
            <EmptyState
              loading={loading && filteredHazards.length === 0}
              icon={ShieldAlert}
              title={t("haccp_ext.empty_hz_title")}
              description={t("haccp_ext.empty_hz_desc")}
              actionLabel={t("haccp_ext.empty_hz_action")}
              onAction={handleOpenCreateHazard}
              onGuide={() => setShowGuide(true)}
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-800">
                  <thead className="bg-slate-50 text-slate-700 uppercase font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3.5">{t("haccp_ext.th_hz_step")}</th>
                      <th className="p-3.5">{t("haccp_ext.th_hz_name")}</th>
                      <th className="p-3.5">{t("haccp_ext.th_hz_type")}</th>
                      <th className="p-3.5 text-center">{t("haccp_ext.th_hz_risk")}</th>
                      <th className="p-3.5">{t("haccp_ext.th_hz_control")}</th>
                      <th className="p-3.5 text-center">{t("haccp_ext.th_hz_tree")}</th>
                      <th className="p-3.5 text-center">{t("haccp_ext.th_hz_class")}</th>
                      <th className="p-3.5 text-right">{t("haccp_ext.th_actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredHazards.map((h) => (
                      <tr key={h.hazard_id} className="hover:bg-slate-50 transition-colors">
                        <td className="p-3.5 font-bold text-slate-900">
                          {h.step_number ? `${h.step_number}. ` : ""}
                          {h.step_name || t("haccp_ext.hz_step_fallback")}
                        </td>
                        <td className="p-3.5">
                          <div className="font-bold text-slate-900 max-w-xs">{h.hazard_name}</div>
                          {h.potential_consequence && (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {h.potential_consequence}
                            </div>
                          )}
                        </td>
                        <td className="p-3.5 font-mono text-slate-700">{h.hazard_type}</td>
                        <td className="p-3.5 text-center">
                          {getRiskBadge(h.risk_score)}
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            {t("haccp_ext.hz_risk_kn", { l: h.likelihood, s: h.severity })}
                          </div>
                        </td>
                        <td className="p-3.5 text-slate-700 max-w-xs">{h.control_measure}</td>
                        <td className="p-3.5 text-center font-mono text-[11px] text-slate-600 font-bold">
                          {h.q1 || "-"}/{h.q2 || "-"}/{h.q3 || "-"}/{h.q4 || "-"}
                        </td>
                        <td className="p-3.5 text-center">{getClassBadge(h.classification)}</td>
                        <td className="p-3.5 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => handleOpenEditHazard(h)}
                              className="p-1 text-slate-500 hover:text-slate-900"
                              title={t("haccp_ext.tooltip_edit_hazard")}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setDeletingHazard(h)}
                              className="p-1 text-slate-500 hover:text-rose-600"
                              title={t("haccp_ext.tooltip_delete_hazard")}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: REALTIME LOGS ==================== */}
      {activeTab === "logs" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <select
                className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs bg-white text-slate-800 focus:outline-none font-medium"
                value={logCcpFilter}
                onChange={(e) => setLogCcpFilter(e.target.value)}
              >
                <option value="ALL">{t("haccp_ext.opt_all_ccps", { count: ccps.length })}</option>
                {ccps.map((c) => (
                  <option key={c.ccp_id} value={c.ccp_id}>
                    {c.ccp_code} - {c.name}
                  </option>
                ))}
              </select>

              <select
                className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs bg-white text-slate-800 focus:outline-none font-medium"
                value={logStatusFilter}
                onChange={(e) => setLogStatusFilter(e.target.value)}
              >
                <option value="ALL">{t("haccp_ext.filter_all_status")}</option>
                <option value="NORMAL">{t("haccp_ext.opt_log_normal")}</option>
                <option value="WARNING">{t("haccp_ext.opt_log_warning")}</option>
                <option value="CRITICAL">{t("haccp_ext.opt_log_critical")}</option>
              </select>

              {/* Bộ lọc nhóm mối nguy Thuyết minh An Giang */}
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-100 text-xs">
                <button
                  type="button"
                  onClick={() => setLogHazardGroupFilter("ALL")}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    logHazardGroupFilter === "ALL"
                      ? "bg-white text-slate-900 shadow-sm font-bold"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {t("haccp_ext.btn_all_groups")}
                </button>
                <button
                  type="button"
                  onClick={() => setLogHazardGroupFilter("PHYSICAL")}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    logHazardGroupFilter === "PHYSICAL"
                      ? "bg-white text-blue-700 shadow-sm font-bold"
                      : "text-slate-600 hover:text-blue-700"
                  }`}
                >
                  {t("haccp_ext.btn_group_phys")}
                </button>
                <button
                  type="button"
                  onClick={() => setLogHazardGroupFilter("CHEMICAL")}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    logHazardGroupFilter === "CHEMICAL"
                      ? "bg-white text-amber-700 shadow-sm font-bold"
                      : "text-slate-600 hover:text-amber-700"
                  }`}
                >
                  {t("haccp_ext.btn_group_chem")}
                </button>
                <button
                  type="button"
                  onClick={() => setLogHazardGroupFilter("BIOLOGICAL")}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    logHazardGroupFilter === "BIOLOGICAL"
                      ? "bg-white text-purple-700 shadow-sm font-bold"
                      : "text-slate-600 hover:text-purple-700"
                  }`}
                >
                  {t("haccp_ext.btn_group_bio")}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={handleSeedScenarios}
                className="border border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all duration-150"
                title={t("haccp_ext.tooltip_load_demo")}
              >
                <Database className="w-3.5 h-3.5" />
                {t("haccp_ext.btn_load_demo")}
              </Button>

              <Button
                size="sm"
                variant="outline"
                onClick={handleOpenDynamicFormLog}
                className="border border-emerald-400/80 bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all duration-150"
              >
                <Sliders className="w-3.5 h-3.5 transition-colors" />
                {t("haccp_ext.btn_open_dynamic_form")}
              </Button>

              <Button
                onClick={() => handleOpenCreateLog()}
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm"
              >
                <Plus className="h-4 w-4 mr-1.5" /> {t("haccp_ext.btn_quick_log")}
              </Button>
            </div>
          </div>

          {filteredLogs.length === 0 ? (
            <EmptyState
              loading={loading && filteredLogs.length === 0}
              icon={Thermometer}
              title={t("haccp_ext.empty_logs_title")}
              description={t("haccp_ext.empty_logs_desc")}
              actionLabel={t("haccp_ext.empty_logs_action")}
              onAction={() => handleOpenCreateLog()}
              onGuide={() => setShowGuide(true)}
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-800">
                  <thead className="bg-slate-50 text-slate-700 uppercase font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3.5">{t("haccp_ext.th_log_ccp")}</th>
                      <th className="p-3.5">{t("haccp_ext.th_log_group_param")}</th>
                      <th className="p-3.5">{t("haccp_ext.th_log_batch")}</th>
                      <th className="p-3.5">{t("haccp_ext.th_log_time")}</th>
                      <th className="p-3.5">{t("haccp_ext.th_log_actual")}</th>
                      <th className="p-3.5">{t("haccp_ext.th_log_cl")}</th>
                      <th className="p-3.5 text-center">{t("haccp_ext.th_log_status")}</th>
                      <th className="p-3.5">{t("haccp_ext.th_log_monitor")}</th>
                      <th className="p-3.5">{t("haccp_ext.th_log_notes")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLogs.map((l) => (
                      <tr key={l.log_id} className="hover:bg-slate-50 transition-colors">
                        <td className="p-3.5">
                          <span className="font-bold text-rose-700">{l.ccp_code}</span>
                          <div className="text-[11px] text-slate-500">{l.ccp_name}</div>
                        </td>
                        <td className="p-3.5">
                          {l.hazard_group === "CHEMICAL" ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              {t("haccp_ext.tag_chem")}
                            </span>
                          ) : l.hazard_group === "BIOLOGICAL" ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                              {t("haccp_ext.tag_bio")}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                              {t("haccp_ext.tag_phys")}
                            </span>
                          )}
                          <div className="text-xs font-semibold text-slate-800 mt-1">
                            {l.parameter_name || t("haccp_ext.log_param_fallback")}
                          </div>
                        </td>
                        <td className="p-3.5 font-mono font-bold text-slate-900">
                          {l.batch_number}
                        </td>
                        <td className="p-3.5 text-slate-500">{l.test_time || t("haccp_ext.print_today")}</td>
                        <td className="p-3.5 font-mono font-black text-sm text-slate-900">
                          {l.measured_value} {l.unit}
                        </td>
                        <td className="p-3.5 text-slate-600">
                          {l.critical_limit_text || t("haccp_ext.print_standard_val")}
                        </td>
                        <td className="p-3.5 text-center">
                          {getLogStatusBadge(l.status, l.is_critical_limit_exceeded)}
                        </td>
                        <td className="p-3.5 text-slate-700 font-medium">
                          {l.inspector_name || "QC Ca"}
                        </td>
                        <td className="p-3.5 text-slate-600 max-w-xs">
                          {l.deviation_action || l.notes || t("haccp_ext.log_normal_fallback")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 5: AI ASSISTANT ==================== */}
      {activeTab === "ai" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* AI Hazard Suggester */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-purple-100 rounded-xl text-purple-700 border border-purple-200">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {t("haccp_ext.ai_hz_title")}
                </h3>
                <p className="text-xs text-slate-500">
                  {t("haccp_ext.ai_hz_desc")}
                </p>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <div>
                <Label className="text-xs font-bold text-slate-700">
                  {t("haccp_ext.ai_hz_preset_label")}
                </Label>
                <select
                  className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-800 focus:outline-none"
                  onChange={(e) => {
                    const found = AI_STEP_PRESETS.find((p) => p.step_name === e.target.value);
                    if (found) {
                      setAiStepName(found.step_name);
                      setAiProductLine(found.product_line);
                    }
                  }}
                >
                  {AI_STEP_PRESETS.map((p) => (
                    <option key={p.step_name} value={p.step_name}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label className="text-xs font-bold text-slate-700">{t("haccp_ext.ai_hz_step_label")}</Label>
                <Input
                  value={aiStepName}
                  onChange={(e) => setAiStepName(e.target.value)}
                  className="mt-1 text-xs bg-white border-slate-300 text-slate-900 font-semibold"
                />
              </div>

              <div>
                <Label className="text-xs font-bold text-slate-700">{t("haccp_ext.ai_hz_line_label")}</Label>
                <Input
                  value={aiProductLine}
                  onChange={(e) => setAiProductLine(e.target.value)}
                  className="mt-1 text-xs bg-white border-slate-300 text-slate-900 font-semibold"
                />
              </div>

              <Button
                onClick={() => handleRunAIHazardSuggest()}
                disabled={aiLoading}
                className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs py-2 shadow-sm"
              >
                {aiLoading ? t("haccp_ext.ai_hz_running") : t("haccp_ext.ai_hz_run_btn")}
              </Button>
            </div>

            {aiHazardResults && (
              <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
                <div className="text-xs font-bold text-purple-700 uppercase tracking-wider">
                  {t("haccp_ext.ai_hz_results_title")}
                </div>
                {aiHazardResults.hazards?.map((item: any, idx: number) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2"
                  >
                    <div className="flex items-start justify-between">
                      <span className="font-bold text-slate-900">{item.hazard_name}</span>
                      <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-mono text-[10px] font-bold border border-rose-200">
                        {item.recommended_classification}
                      </span>
                    </div>
                    <p className="text-slate-600">{item.control_measure}</p>
                    <Button
                      size="sm"
                      onClick={() => handleApplyAIHazard(item)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] h-7 px-3 font-bold"
                    >
                      {t("haccp_ext.ai_hz_add_btn")}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* AI Deviation Advisory */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-rose-100 rounded-xl text-rose-700 border border-rose-200">
                <AlertOctagon className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {t("haccp_ext.ai_dev_title")}
                </h3>
                <p className="text-xs text-slate-500">
                  {t("haccp_ext.ai_dev_desc")}
                </p>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <div>
                <Label className="text-xs font-bold text-slate-700">{t("haccp_ext.ai_dev_preset_label")}</Label>
                <select
                  className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-800 focus:outline-none"
                  onChange={(e) => {
                    const found = AI_DEVIATION_PRESETS.find((p) => p.title === e.target.value);
                    if (found) setAiDevPreset(found);
                  }}
                >
                  {AI_DEVIATION_PRESETS.map((p) => (
                    <option key={p.title} value={p.title}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1.5 text-slate-700">
                <div>
                  {t("haccp_ext.ai_dev_ccp_label")}{" "}
                  <span className="font-bold text-rose-700">{aiDevPreset.ccp_code}</span>
                </div>
                <div>
                  {t("haccp_ext.ai_dev_lot_label")}{" "}
                  <span className="font-mono font-bold text-slate-900">
                    {aiDevPreset.batch_number}
                  </span>
                </div>
                <div>
                  {t("haccp_ext.ai_dev_val_label")}{" "}
                  <span className="font-bold text-rose-700">
                    {aiDevPreset.measured_value}
                    {aiDevPreset.unit}
                  </span>{" "}
                  ({aiDevPreset.critical_limit_text})
                </div>
                <p className="text-slate-600 mt-1">{aiDevPreset.description}</p>
              </div>

              <Button
                onClick={() => handleRunAIDeviation()}
                disabled={aiDevLoading}
                className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs py-2 shadow-sm"
              >
                {aiDevLoading
                  ? t("haccp_ext.ai_dev_running")
                  : t("haccp_ext.ai_dev_run_btn")}
              </Button>
            </div>

            {aiDevResults && (
              <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
                <div className="text-xs font-bold text-rose-700 uppercase tracking-wider">
                  {t("haccp_ext.ai_dev_results_title")}
                </div>
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs space-y-2 leading-relaxed">
                  <div className="font-bold text-slate-900">{t("haccp_ext.ai_dev_sec1")}</div>
                  <p className="text-slate-700">{aiDevResults.immediate_action}</p>
                  <div className="font-bold text-slate-900 pt-1">
                    {t("haccp_ext.ai_dev_sec2")}
                  </div>
                  <p className="text-slate-700">{aiDevResults.product_disposition}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 6: THẨM TRA ĐỊNH KỲ KẾ HOẠCH HACCP & OPRP ==================== */}
      {activeTab === "reviews" && (
        <div className="space-y-4">
          <div className="bg-gradient-to-r from-emerald-900 to-teal-900 text-white rounded-2xl p-5 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-white/10 backdrop-blur border border-white/20 flex items-center justify-center text-emerald-300 shadow-inner">
                <ClipboardCheck className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  {t("haccp_ext.rev_title")}
                  <span className="text-[10px] font-semibold bg-emerald-500/30 text-emerald-200 border border-emerald-400/30 px-2 py-0.5 rounded-full">
                    ISO 22000:2018
                  </span>
                </h3>
                <p className="text-xs text-slate-200 mt-1 max-w-2xl leading-relaxed">
                  {t("haccp_ext.rev_desc")}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                onClick={openNewReview}
                className="bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-md flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                {t("haccp_ext.btn_create_review")}
              </Button>
            </div>
          </div>

          {/* Filters & Search */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[300px]">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <Input
                  value={reviewSearch}
                  onChange={(e) => setReviewSearch(e.target.value)}
                  placeholder={t("haccp_ext.search_review_ph")}
                  className="pl-9 text-xs bg-slate-50 border-slate-200 text-slate-800"
                />
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500 font-medium">{t("haccp_ext.filter_rev_type")}</span>
                <select
                  value={reviewFilterType}
                  onChange={(e) => setReviewFilterType(e.target.value)}
                  className="h-9 px-3 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="ALL">{t("haccp_ext.opt_all_types")}</option>
                  <option value="PERIODIC">{t("haccp_ext.opt_rev_periodic")}</option>
                  <option value="POST_CHANGE">{t("haccp_ext.opt_rev_post_change")}</option>
                  <option value="INCIDENT_TRIGGERED">{t("haccp_ext.opt_rev_incident")}</option>
                  <option value="ANNUAL">{t("haccp_ext.opt_rev_annual")}</option>
                </select>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500 font-medium">{t("haccp_ext.filter_rev_conclusion")}</span>
                <select
                  value={reviewFilterConclusion}
                  onChange={(e) => setReviewFilterConclusion(e.target.value)}
                  className="h-9 px-3 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="ALL">{t("haccp_ext.opt_all_conclusions")}</option>
                  <option value="COMPLIANT">{t("haccp_ext.opt_conc_compliant")}</option>
                  <option value="NEEDS_UPDATE">{t("haccp_ext.opt_conc_update")}</option>
                  <option value="CRITICAL_DEFICIENCY">{t("haccp_ext.opt_conc_critical")}</option>
                </select>
              </div>
            </div>
            <div className="text-xs text-slate-500 font-semibold">
              {t("haccp_ext.rev_total_label")}{" "}
              <span className="text-slate-900 font-bold">{filteredReviews.length}</span>
            </div>
          </div>

          {/* Table */}
          {reviews.length === 0 ? (
            <EmptyState
              loading={loading && reviews.length === 0}
              icon={ClipboardCheck}
              title={t("haccp_ext.empty_rev_title")}
              description={t("haccp_ext.empty_rev_desc")}
              actionLabel={t("haccp_ext.empty_rev_action")}
              onAction={openNewReview}
              onGuide={() => setShowGuide(true)}
            />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                      <th className="p-3.5">{t("haccp_ext.th_rev_code_plan")}</th>
                      <th className="p-3.5">{t("haccp_ext.th_rev_date_type")}</th>
                      <th className="p-3.5">{t("haccp_ext.th_rev_scope_team")}</th>
                      <th className="p-3.5 text-center">{t("haccp_ext.th_rev_pillars")}</th>
                      <th className="p-3.5 text-center">{t("haccp_ext.th_rev_conclusion")}</th>
                      <th className="p-3.5">{t("haccp_ext.th_rev_approval")}</th>
                      <th className="p-3.5 text-right">{t("haccp_ext.th_actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredReviews.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-slate-400">
                          <ClipboardCheck className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                          {t("haccp_ext.rev_empty_filtered")}
                        </td>
                      </tr>
                    ) : (
                      filteredReviews.map((rev) => {
                        const linkedPlan = plans.find(
                          (p) => p.plan_id === rev.plan_id || p.id === rev.plan_id,
                        );
                        const linkedCR = changeRequests.find(
                          (cr) => cr.id === rev.change_request_id,
                        );
                        return (
                          <tr key={rev.id} className="hover:bg-slate-50 transition-colors">
                            <td className="p-3.5">
                              <div className="font-mono font-bold text-slate-900">
                                {rev.review_code}
                              </div>
                              <div className="text-[11px] text-slate-600 mt-0.5 font-medium">
                                {linkedPlan ? linkedPlan.plan_name : t("haccp_ext.rev_all_plans_label")}
                              </div>
                            </td>
                            <td className="p-3.5">
                              <div className="font-semibold text-slate-800">{rev.review_date}</div>
                              <div className="mt-1 flex flex-wrap items-center gap-1">
                                {rev.review_type === "PERIODIC" && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                    {t("haccp_ext.badge_rev_periodic")}
                                  </span>
                                )}
                                {rev.review_type === "POST_CHANGE" && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                    {t("haccp_ext.badge_rev_post_change")}
                                  </span>
                                )}
                                {rev.review_type === "INCIDENT_TRIGGERED" && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                    {t("haccp_ext.badge_rev_incident")}
                                  </span>
                                )}
                                {rev.review_type === "ANNUAL" && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-300">
                                    {t("haccp_ext.badge_rev_annual")}
                                  </span>
                                )}
                                {linkedCR && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                    MCR: {linkedCR.request_code}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="p-3.5 max-w-xs">
                              <div className="text-slate-800 line-clamp-2 leading-relaxed font-medium">
                                {rev.scope_and_objective}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-1">
                                <span className="font-semibold">{t("haccp_ext.rev_team_prefix")}</span> {rev.reviewers}
                              </div>
                            </td>
                            <td className="p-3.5">
                              <div className="flex flex-col gap-1 items-center">
                                <div className="flex items-center gap-1.5 text-[10px]">
                                  <span className="text-slate-500">{t("haccp_ext.rev_pillar_hazard")}</span>
                                  {rev.hazard_analysis_validity ? (
                                    <span className="font-bold text-emerald-600 flex items-center gap-0.5">
                                      <Check className="w-3 h-3" /> {t("haccp_ext.rev_ok")}
                                    </span>
                                  ) : (
                                    <span className="font-bold text-rose-600 flex items-center gap-0.5">
                                      <XCircle className="w-3 h-3" /> {t("haccp_ext.rev_fix")}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 text-[10px]">
                                  <span className="text-slate-500">{t("haccp_ext.rev_pillar_ccp")}</span>
                                  {rev.monitoring_records_adequate ? (
                                    <span className="font-bold text-emerald-600 flex items-center gap-0.5">
                                      <Check className="w-3 h-3" /> {t("haccp_ext.rev_full")}
                                    </span>
                                  ) : (
                                    <span className="font-bold text-rose-600 flex items-center gap-0.5">
                                      <XCircle className="w-3 h-3" /> {t("haccp_ext.rev_missing")}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 text-[10px]">
                                  <span className="text-slate-500">{t("haccp_ext.rev_pillar_capa")}</span>
                                  {rev.corrective_actions_effective ? (
                                    <span className="font-bold text-emerald-600 flex items-center gap-0.5">
                                      <Check className="w-3 h-3" /> {t("haccp_ext.rev_good")}
                                    </span>
                                  ) : (
                                    <span className="font-bold text-rose-600 flex items-center gap-0.5">
                                      <XCircle className="w-3 h-3" /> {t("haccp_ext.rev_issue")}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="p-3.5 text-center">
                              {rev.conclusion === "COMPLIANT" && (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  {t("haccp_ext.conc_compliant")}
                                </span>
                              )}
                              {rev.conclusion === "NEEDS_UPDATE" && (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                  {t("haccp_ext.conc_update")}
                                </span>
                              )}
                              {rev.conclusion === "CRITICAL_DEFICIENCY" && (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                  {t("haccp_ext.conc_critical")}
                                </span>
                              )}
                            </td>
                            <td className="p-3.5 text-[11px]">
                              <div className="font-semibold text-slate-800">
                                {rev.approved_by || t("haccp_ext.rev_unapproved")}
                              </div>
                              <div className="text-slate-500">{rev.approval_date || "-"}</div>
                              <div className="mt-0.5">
                                <span
                                  className={`inline-block px-1.5 py-0.2 rounded text-[9px] font-bold ${
                                    rev.status === "APPROVED"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-slate-100 text-slate-700"
                                  }`}
                                >
                                  {rev.status}
                                </span>
                              </div>
                            </td>
                            <td className="p-3.5 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handlePrintHACCPReview(rev)}
                                  title={t("haccp_ext.tooltip_export_rev_pdf")}
                                  className="h-7 w-7 p-0 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50"
                                >
                                  <FileDown className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openEditReview(rev)}
                                  title={t("haccp_ext.tooltip_edit_rev")}
                                  className="h-7 w-7 p-0 text-slate-600 hover:text-blue-700 hover:bg-blue-50"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleDeleteReview(rev.id)}
                                  title={t("haccp_ext.tooltip_delete_rev")}
                                  className="h-7 w-7 p-0 text-slate-600 hover:text-rose-700 hover:bg-rose-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 7: KIỂM SOÁT QUÁ TRÌNH (IPQC) & MÁY DÒ KIM LOẠI ==================== */}
      {activeTab === "ipqc" && (
        <div className="space-y-6">
          {/* Header Card */}
          <div className="bg-gradient-to-r from-indigo-900 via-blue-900 to-slate-900 text-white rounded-2xl p-5 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-white/10 backdrop-blur border border-white/20 flex items-center justify-center text-indigo-300 shadow-inner">
                <ScanLine className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  {t("haccp_ext.ipqc_title")}
                  <span className="text-[10px] font-semibold bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 px-2 py-0.5 rounded-full">
                    {t("haccp_ext.ipqc_folder_badge")}
                  </span>
                </h3>
                <p className="text-xs text-slate-200 mt-1 max-w-2xl leading-relaxed">
                  {t("haccp_ext.ipqc_desc")}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                onClick={handleOpenCreateMDLog}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                {t("haccp_ext.btn_add_md")}
              </Button>
              <Button
                onClick={handleOpenCreateStageLog}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                {t("haccp_ext.btn_add_stage")}
              </Button>
            </div>
          </div>

          {/* Sub-Tabs Switcher */}
          <div className="flex border-b border-slate-200">
            <button
              onClick={() => setIpqcSubTab("metal_detector")}
              className={`pb-3 px-5 text-xs font-bold border-b-2 flex items-center gap-2 transition-all ${
                ipqcSubTab === "metal_detector"
                  ? "border-indigo-600 text-indigo-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Cpu className="w-4 h-4" />
              {t("haccp_ext.subtab_md", { count: metalDetectorLogs.length })}
            </button>
            <button
              onClick={() => setIpqcSubTab("process_stages")}
              className={`pb-3 px-5 text-xs font-bold border-b-2 flex items-center gap-2 transition-all ${
                ipqcSubTab === "process_stages"
                  ? "border-blue-600 text-blue-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Layers className="w-4 h-4" />
              {t("haccp_ext.subtab_stages", { count: inProcessLogs.length })}
            </button>
          </div>

          {/* SUB-TAB 1: METAL DETECTOR LOGS */}
          {ipqcSubTab === "metal_detector" && (
            <div className="space-y-4">
              {/* Filter bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm">
                <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
                  <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <Input
                      value={mdSearch}
                      onChange={(e) => setMdSearch(e.target.value)}
                      placeholder={t("haccp_ext.search_md_ph")}
                      className="pl-9 text-xs bg-slate-50 border-slate-200 text-slate-800"
                    />
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500 font-medium">{t("haccp_ext.filter_result")}</span>
                    <select
                      value={mdResultFilter}
                      onChange={(e) => setMdResultFilter(e.target.value)}
                      className="h-9 px-3 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="ALL">{t("haccp_ext.opt_all_results")}</option>
                      <option value="PASSED">{t("haccp_ext.opt_passed")}</option>
                      <option value="FAILED">{t("haccp_ext.opt_failed")}</option>
                    </select>
                  </div>
                </div>
                <div className="text-xs text-slate-500 font-semibold">
                  {t("haccp_ext.showing_label")}{" "}
                  <span className="text-indigo-600 font-bold">{filteredMDLogs.length}</span> {t("haccp_ext.print_records_unit")}
                </div>
              </div>

              {/* Table */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider font-bold text-[11px]">
                        <th className="p-3.5">{t("haccp_ext.th_md_equip_time")}</th>
                        <th className="p-3.5">{t("haccp_ext.th_md_lot_prod")}</th>
                        <th className="p-3.5 text-center">{t("haccp_ext.th_md_fe")}</th>
                        <th className="p-3.5 text-center">{t("haccp_ext.th_md_sus")}</th>
                        <th className="p-3.5 text-center">{t("haccp_ext.th_md_reject")}</th>
                        <th className="p-3.5 text-center">{t("haccp_ext.th_md_count")}</th>
                        <th className="p-3.5 text-center">{t("haccp_ext.th_rev_conclusion")}</th>
                        <th className="p-3.5">{t("haccp_ext.th_md_inspector")}</th>
                        <th className="p-3.5 text-right">{t("haccp_ext.th_actions")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredMDLogs.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="text-center py-12 text-slate-400 italic">
                            {t("haccp_ext.md_empty_filtered")}
                          </td>
                        </tr>
                      ) : (
                        filteredMDLogs.map((log) => (
                          <tr key={log.log_id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="p-3.5">
                              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                <Cpu className="w-3.5 h-3.5 text-indigo-600" />
                                {log.machine_name}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                                {log.machine_code} • {log.log_date} {log.check_time} (
                                {log.shift_name})
                              </div>
                            </td>
                            <td className="p-3.5">
                              <div className="font-semibold text-slate-800">{log.product_name}</div>
                              <div className="text-[11px] font-mono text-indigo-700 font-bold mt-0.5">
                                {t("haccp_ext.lot_prefix")} {log.batch_number}
                              </div>
                            </td>
                            <td className="p-3.5 text-center">
                              {log.fe_detected ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  {t("haccp_ext.md_pass_mm", { mm: log.fe_standard_mm })}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                  <XCircle className="w-3 h-3 text-rose-600" />
                                  {t("haccp_ext.md_fail_short")}
                                </span>
                              )}
                            </td>
                            <td className="p-3.5 text-center">
                              {log.sus_detected ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  {t("haccp_ext.md_pass_mm", { mm: log.sus_standard_mm })}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                  <XCircle className="w-3 h-3 text-rose-600" />
                                  {t("haccp_ext.md_fail_short")}
                                </span>
                              )}
                            </td>
                            <td className="p-3.5 text-center">
                              {log.rejection_mechanism_working ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                                  <Check className="w-3 h-3 text-blue-600" />
                                  {t("haccp_ext.md_reject_ok")}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                  <AlertTriangle className="w-3 h-3 text-rose-600" />
                                  {t("haccp_ext.md_reject_fail")}
                                </span>
                              )}
                            </td>
                            <td className="p-3.5 text-center font-bold font-mono">
                              {log.metal_detected_count > 0 ? (
                                <span className="text-rose-600 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                                  {t("haccp_ext.md_count_times", { count: log.metal_detected_count })}
                                </span>
                              ) : (
                                <span className="text-slate-500">{t("haccp_ext.md_zero_times")}</span>
                              )}
                            </td>
                            <td className="p-3.5 text-center">
                              {log.test_result === "PASSED" ? (
                                <span className="inline-block px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
                                  PASSED
                                </span>
                              ) : (
                                <span className="inline-block px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-300">
                                  FAILED
                                </span>
                              )}
                            </td>
                            <td className="p-3.5">
                              <div className="font-semibold text-slate-800">
                                {log.checked_by_name}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {t("haccp_ext.md_verified_by")} {log.verified_by_name || "-"}
                              </div>
                            </td>
                            <td className="p-3.5 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handlePrintMDLog(log)}
                                  title={t("haccp_ext.tooltip_export_md_pdf")}
                                  className="h-7 w-7 p-0 text-slate-600 hover:text-indigo-700 hover:bg-indigo-50"
                                >
                                  <FileDown className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleOpenEditMDLog(log)}
                                  title={t("haccp_ext.tooltip_edit_log")}
                                  className="h-7 w-7 p-0 text-slate-600 hover:text-blue-700 hover:bg-blue-50"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleDeleteMDLog(log.log_id)}
                                  title={t("haccp_ext.tooltip_delete_log")}
                                  className="h-7 w-7 p-0 text-slate-600 hover:text-rose-700 hover:bg-rose-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 2: PROCESS STAGE QC LOGS (BM01-05) */}
          {ipqcSubTab === "process_stages" && (
            <div className="space-y-4">
              {/* Filter bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm">
                <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
                  <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <Input
                      value={stageSearch}
                      onChange={(e) => setStageSearch(e.target.value)}
                      placeholder={t("haccp_ext.search_stage_ph")}
                      className="pl-9 text-xs bg-slate-50 border-slate-200 text-slate-800"
                    />
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500 font-medium">{t("haccp_ext.filter_stage")}</span>
                    <select
                      value={stageFilter}
                      onChange={(e) => setStageFilter(e.target.value)}
                      className="h-9 px-3 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="ALL">{t("haccp_ext.opt_all_stages")}</option>
                      <option value="PREPARATION">{t("haccp_ext.opt_stage_prep")}</option>
                      <option value="DRYING_COOLING">{t("haccp_ext.opt_stage_dry")}</option>
                      <option value="GRINDING_SIEVING">{t("haccp_ext.opt_stage_grind")}</option>
                      <option value="GELATINIZATION">{t("haccp_ext.opt_stage_gel")}</option>
                      <option value="PACKAGING">{t("haccp_ext.opt_stage_pack")}</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500 font-medium">{t("haccp_ext.filter_status")}</span>
                    <select
                      value={stageStatusFilter}
                      onChange={(e) => setStageStatusFilter(e.target.value)}
                      className="h-9 px-3 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="ALL">{t("haccp_ext.filter_all_status")}</option>
                      <option value="PASSED">{t("haccp_ext.opt_stage_passed")}</option>
                      <option value="WARNING">{t("haccp_ext.opt_stage_warning")}</option>
                      <option value="FAILED">{t("haccp_ext.opt_failed")}</option>
                    </select>
                  </div>
                </div>
                <div className="text-xs text-slate-500 font-semibold">
                  {t("haccp_ext.showing_label")}{" "}
                  <span className="text-blue-600 font-bold">{filteredStageLogs.length}</span> {t("haccp_ext.print_records_unit")}
                </div>
              </div>

              {/* Table */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider font-bold text-[11px]">
                        <th className="p-3.5">{t("haccp_ext.th_stage_code")}</th>
                        <th className="p-3.5">{t("haccp_ext.th_stage_lot_prod")}</th>
                        <th className="p-3.5">{t("haccp_ext.th_stage_params")}</th>
                        <th className="p-3.5 text-center">{t("haccp_ext.th_log_status")}</th>
                        <th className="p-3.5">{t("haccp_ext.th_stage_dev")}</th>
                        <th className="p-3.5">{t("haccp_ext.th_log_monitor")}</th>
                        <th className="p-3.5 text-right">{t("haccp_ext.th_actions")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredStageLogs.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="text-center py-12 text-slate-400 italic">
                            {t("haccp_ext.stage_empty_filtered")}
                          </td>
                        </tr>
                      ) : (
                        filteredStageLogs.map((log) => (
                          <tr key={log.log_id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="p-3.5">
                              <div className="font-bold text-slate-900 font-mono text-blue-700">
                                {log.inspection_code}
                              </div>
                              <div className="font-semibold text-slate-800 mt-0.5">
                                {log.stage_name}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {log.log_date} {log.check_time} ({log.shift_name})
                              </div>
                            </td>
                            <td className="p-3.5">
                              <div className="font-semibold text-slate-800">{log.product_name}</div>
                              <div className="text-[11px] font-mono text-slate-600 font-bold mt-0.5">
                                {t("haccp_ext.lot_prefix")} {log.batch_number}
                              </div>
                            </td>
                            <td className="p-3.5">
                              <div className="flex flex-wrap gap-1 max-w-sm">
                                {Object.entries(log.criteria_data || {}).map(([k, v]) => (
                                  <span
                                    key={k}
                                    className="inline-block px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-[10px] text-slate-700 font-medium"
                                  >
                                    <b>{k}:</b> {String(v)}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="p-3.5 text-center">
                              {log.overall_status === "PASSED" ? (
                                <span className="inline-block px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
                                  PASSED
                                </span>
                              ) : log.overall_status === "WARNING" ? (
                                <span className="inline-block px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300">
                                  WARNING
                                </span>
                              ) : (
                                <span className="inline-block px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-300">
                                  FAILED
                                </span>
                              )}
                            </td>
                            <td className="p-3.5 max-w-xs">
                              {log.deviations ? (
                                <div className="text-amber-800 bg-amber-50 p-1.5 rounded border border-amber-200 text-[11px]">
                                  {log.deviations}
                                </div>
                              ) : (
                                <div className="text-slate-400 italic text-[11px]">
                                  {t("haccp_ext.stage_no_dev")}
                                </div>
                              )}
                            </td>
                            <td className="p-3.5">
                              <div className="font-semibold text-slate-800">
                                {log.inspector_name}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {t("haccp_ext.stage_supervised_by")} {log.supervisor_name || "-"}
                              </div>
                            </td>
                            <td className="p-3.5 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handlePrintStageLog(log)}
                                  title={t("haccp_ext.tooltip_export_stage_pdf")}
                                  className="h-7 w-7 p-0 text-slate-600 hover:text-blue-700 hover:bg-blue-50"
                                >
                                  <FileDown className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleOpenEditStageLog(log)}
                                  title={t("haccp_ext.tooltip_edit_form")}
                                  className="h-7 w-7 p-0 text-slate-600 hover:text-blue-700 hover:bg-blue-50"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleDeleteStageLog(log.log_id)}
                                  title={t("haccp_ext.tooltip_delete_form")}
                                  className="h-7 w-7 p-0 text-slate-600 hover:text-rose-700 hover:bg-rose-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== MODAL: METAL DETECTOR LOG (BM06-KSQT) ==================== */}
      <Dialog open={showMDModal} onOpenChange={setShowMDModal}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-white border-slate-200 text-slate-900 shadow-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Cpu className="w-5 h-5 text-indigo-600" />
              {editingMDLog
                ? t("haccp_ext.modal_md_edit")
                : t("haccp_ext.modal_md_new")}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveMDLog} className="space-y-4 py-2 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_equip_code")}</Label>
                <Input
                  value={mdForm.machine_code}
                  onChange={(e) => setMdForm({ ...mdForm, machine_code: e.target.value })}
                  placeholder="VD: MD-01"
                  className="mt-1 text-xs bg-white border-slate-300 font-mono font-bold"
                  required
                />
              </div>
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_md_name")}</Label>
                <Input
                  value={mdForm.machine_name}
                  onChange={(e) => setMdForm({ ...mdForm, machine_name: e.target.value })}
                  placeholder={t("haccp_ext.ph_md_name")}
                  className="mt-1 text-xs bg-white border-slate-300 font-semibold"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_check_date")}</Label>
                <Input
                  type="date"
                  value={mdForm.log_date}
                  onChange={(e) => setMdForm({ ...mdForm, log_date: e.target.value })}
                  className="mt-1 text-xs bg-white border-slate-300"
                  required
                />
              </div>
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_check_time")}</Label>
                <Input
                  type="time"
                  value={mdForm.check_time}
                  onChange={(e) => setMdForm({ ...mdForm, check_time: e.target.value })}
                  className="mt-1 text-xs bg-white border-slate-300"
                  required
                />
              </div>
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_prod_shift")}</Label>
                <select
                  value={mdForm.shift_name}
                  onChange={(e) => setMdForm({ ...mdForm, shift_name: e.target.value })}
                  className="w-full mt-1 h-9 px-3 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="Ca 1">{t("haccp_ext.shift_1_time")}</option>
                  <option value="Ca 2">{t("haccp_ext.shift_2_time")}</option>
                  <option value="Ca 3">{t("haccp_ext.shift_3_time")}</option>
                  <option value="Ca Hành chính">{t("haccp_ext.shift_admin")}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_batch_lot")}</Label>
                <Input
                  value={mdForm.batch_number}
                  onChange={(e) => setMdForm({ ...mdForm, batch_number: e.target.value })}
                  placeholder="VD: LOT-2026-B01"
                  className="mt-1 text-xs bg-white border-slate-300 font-mono font-bold"
                  required
                />
              </div>
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_product_name")}</Label>
                <Input
                  value={mdForm.product_name}
                  onChange={(e) => setMdForm({ ...mdForm, product_name: e.target.value })}
                  placeholder={t("haccp_ext.ph_md_product")}
                  className="mt-1 text-xs bg-white border-slate-300 font-semibold"
                  required
                />
              </div>
            </div>

            {/* Test Piece Sensitivity Check (An Giang standard) */}
            <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-3">
              <span className="font-bold text-indigo-900 uppercase text-[11px] block flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                {t("haccp_ext.md_test_section")}
              </span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="flex items-center justify-between p-2.5 bg-white border border-indigo-100 rounded-lg">
                  <div>
                    <div className="font-bold text-slate-800">{t("haccp_ext.md_fe_title")}</div>
                    <div className="text-[11px] text-slate-500">
                      {t("haccp_ext.md_std_diam", { mm: mdForm.fe_standard_mm })}
                    </div>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-700 text-xs">
                    <input
                      type="checkbox"
                      checked={mdForm.fe_detected}
                      onChange={(e) => setMdForm({ ...mdForm, fe_detected: e.target.checked })}
                      className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                    />
                    {t("haccp_ext.md_detected_lbl")}
                  </label>
                </div>

                <div className="flex items-center justify-between p-2.5 bg-white border border-indigo-100 rounded-lg">
                  <div>
                    <div className="font-bold text-slate-800">{t("haccp_ext.md_sus_title")}</div>
                    <div className="text-[11px] text-slate-500">
                      {t("haccp_ext.md_std_diam", { mm: mdForm.sus_standard_mm })}
                    </div>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-700 text-xs">
                    <input
                      type="checkbox"
                      checked={mdForm.sus_detected}
                      onChange={(e) => setMdForm({ ...mdForm, sus_detected: e.target.checked })}
                      className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                    />
                    {t("haccp_ext.md_detected_lbl")}
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-between p-2.5 bg-white border border-indigo-100 rounded-lg">
                <div>
                  <div className="font-bold text-slate-800">
                    {t("haccp_ext.md_reject_title")}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {t("haccp_ext.md_reject_sub")}
                  </div>
                </div>
                <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-700 text-xs">
                  <input
                    type="checkbox"
                    checked={mdForm.rejection_mechanism_working}
                    onChange={(e) =>
                      setMdForm({ ...mdForm, rejection_mechanism_working: e.target.checked })
                    }
                    className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                  />
                  {t("haccp_ext.md_working_lbl")}
                </label>
              </div>

              <div>
                <Label className="text-slate-700 font-bold">
                  {t("haccp_ext.lbl_md_count")}
                </Label>
                <Input
                  type="number"
                  min={0}
                  value={mdForm.metal_detected_count}
                  onChange={(e) =>
                    setMdForm({ ...mdForm, metal_detected_count: parseInt(e.target.value) || 0 })
                  }
                  className="mt-1 text-xs bg-white border-slate-300 font-mono font-bold w-32"
                />
              </div>
            </div>

            <div>
              <Label className="text-slate-700 font-bold">
                {t("haccp_ext.lbl_md_capa")}
              </Label>
              <Input
                value={mdForm.corrective_action}
                onChange={(e) => setMdForm({ ...mdForm, corrective_action: e.target.value })}
                placeholder={t("haccp_ext.ph_md_capa")}
                className="mt-1 text-xs bg-white border-slate-300"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_md_inspector")}</Label>
                <Input
                  value={mdForm.checked_by_name}
                  onChange={(e) => setMdForm({ ...mdForm, checked_by_name: e.target.value })}
                  placeholder={t("haccp_ext.ph_inspector")}
                  className="mt-1 text-xs bg-white border-slate-300 font-semibold"
                  required
                />
              </div>
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_md_verifier")}</Label>
                <Input
                  value={mdForm.verified_by_name}
                  onChange={(e) => setMdForm({ ...mdForm, verified_by_name: e.target.value })}
                  placeholder={t("haccp_ext.ph_verifier")}
                  className="mt-1 text-xs bg-white border-slate-300 font-semibold"
                />
              </div>
            </div>

            <div>
              <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_md_notes")}</Label>
              <textarea
                rows={2}
                value={mdForm.notes}
                onChange={(e) => setMdForm({ ...mdForm, notes: e.target.value })}
                placeholder={t("haccp_ext.ph_md_notes")}
                className="w-full mt-1 bg-white border border-slate-300 rounded-md p-2 text-xs text-slate-800"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowMDModal(false)}
                className="text-xs"
              >
                {t("haccp_ext.btn_cancel_full")}
              </Button>
              <Button
                type="submit"
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
              >
                {editingMDLog ? t("haccp_ext.btn_save_update") : t("haccp_ext.btn_save_md")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: IN-PROCESS STAGE QC LOG ==================== */}
      <Dialog open={showStageModal} onOpenChange={setShowStageModal}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-white border-slate-200 text-slate-900 shadow-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Layers className="w-5 h-5 text-blue-600" />
              {editingStageLog
                ? t("haccp_ext.modal_stage_edit")
                : t("haccp_ext.modal_stage_new")}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveStageLog} className="space-y-4 py-2 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_stage_form_code")}</Label>
                <Input
                  value={stageForm.inspection_code}
                  onChange={(e) => setStageForm({ ...stageForm, inspection_code: e.target.value })}
                  placeholder="VD: IPQC-2026-001"
                  className="mt-1 text-xs bg-white border-slate-300 font-mono font-bold"
                  required
                />
              </div>
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_stage_select")}</Label>
                <select
                  value={stageForm.stage_code}
                  onChange={(e) => {
                    const code = e.target.value;
                    let name = t("haccp_ext.stage_default");
                    let sampleCriteria = {};
                    if (code === "PREPARATION") {
                      name = t("haccp_ext.stage_prep");
                      sampleCriteria = {
                        wash_water_chlorine_ppm: 50,
                        wash_water_temp_c: 18,
                        cutting_size_mm: 5,
                      };
                    } else if (code === "DRYING_COOLING") {
                      name = t("haccp_ext.stage_dry");
                      sampleCriteria = {
                        drying_temp_c: 85,
                        drying_time_min: 45,
                        moisture_percent: 11.5,
                        cooling_temp_c: 28,
                      };
                    } else if (code === "GRINDING_SIEVING") {
                      name = t("haccp_ext.stage_grind");
                      sampleCriteria = {
                        sieve_mesh_mesh: 80,
                        fineness_percent: 98.5,
                        magnetic_trap_ok: true,
                      };
                    } else if (code === "GELATINIZATION") {
                      name = t("haccp_ext.stage_gel");
                      sampleCriteria = {
                        cooking_temp_c: 98,
                        cooking_time_min: 25,
                        brix_degree: 16.5,
                        ph_level: 6.2,
                      };
                    } else if (code === "PACKAGING") {
                      name = t("haccp_ext.stage_pack");
                      sampleCriteria = {
                        sealing_temp_c: 165,
                        seal_leak_test: "PASSED",
                        net_weight_g: 250,
                        label_ok: true,
                      };
                    }
                    setStageForm({
                      ...stageForm,
                      stage_code: code,
                      stage_name: name,
                      criteria_data_str: JSON.stringify(sampleCriteria, null, 2),
                    });
                  }}
                  className="w-full mt-1 h-9 px-3 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="PREPARATION">{t("haccp_ext.opt_stage_prep")}</option>
                  <option value="DRYING_COOLING">{t("haccp_ext.opt_stage_dry")}</option>
                  <option value="GRINDING_SIEVING">{t("haccp_ext.opt_stage_grind")}</option>
                  <option value="GELATINIZATION">{t("haccp_ext.opt_stage_gel")}</option>
                  <option value="PACKAGING">{t("haccp_ext.opt_stage_pack")}</option>
                </select>
              </div>
            </div>

            <div>
              <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_stage_detail_name")}</Label>
              <Input
                value={stageForm.stage_name}
                onChange={(e) => setStageForm({ ...stageForm, stage_name: e.target.value })}
                className="mt-1 text-xs bg-white border-slate-300 font-semibold"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_check_date")}</Label>
                <Input
                  type="date"
                  value={stageForm.log_date}
                  onChange={(e) => setStageForm({ ...stageForm, log_date: e.target.value })}
                  className="mt-1 text-xs bg-white border-slate-300"
                  required
                />
              </div>
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_check_time")}</Label>
                <Input
                  type="time"
                  value={stageForm.check_time}
                  onChange={(e) => setStageForm({ ...stageForm, check_time: e.target.value })}
                  className="mt-1 text-xs bg-white border-slate-300"
                  required
                />
              </div>
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_prod_shift")}</Label>
                <select
                  value={stageForm.shift_name}
                  onChange={(e) => setStageForm({ ...stageForm, shift_name: e.target.value })}
                  className="w-full mt-1 h-9 px-3 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="Ca 1">{t("haccp_ext.shift_1")}</option>
                  <option value="Ca 2">{t("haccp_ext.shift_2")}</option>
                  <option value="Ca 3">{t("haccp_ext.shift_3")}</option>
                  <option value="Ca Hành chính">{t("haccp_ext.shift_admin")}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_batch_lot_short")}</Label>
                <Input
                  value={stageForm.batch_number}
                  onChange={(e) => setStageForm({ ...stageForm, batch_number: e.target.value })}
                  placeholder="VD: LOT-2026-B01"
                  className="mt-1 text-xs bg-white border-slate-300 font-mono font-bold"
                  required
                />
              </div>
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_product_name")}</Label>
                <Input
                  value={stageForm.product_name}
                  onChange={(e) => setStageForm({ ...stageForm, product_name: e.target.value })}
                  placeholder={t("haccp_ext.ph_stage_product")}
                  className="mt-1 text-xs bg-white border-slate-300 font-semibold"
                  required
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <Label className="text-slate-700 font-bold">
                  {t("haccp_ext.lbl_stage_json")}
                </Label>
                <span className="text-[10px] text-slate-500">
                  {t("haccp_ext.hint_stage_json")}
                </span>
              </div>
              <textarea
                rows={4}
                value={stageForm.criteria_data_str}
                onChange={(e) => setStageForm({ ...stageForm, criteria_data_str: e.target.value })}
                className="w-full bg-slate-900 text-emerald-400 font-mono p-2.5 rounded-lg text-xs border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_stage_result")}</Label>
                <select
                  value={stageForm.overall_status}
                  onChange={(e) => setStageForm({ ...stageForm, overall_status: e.target.value })}
                  className="w-full mt-1 h-9 px-3 bg-white border border-slate-300 rounded-md text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="PASSED">{t("haccp_ext.opt_ipqc_passed")}</option>
                  <option value="WARNING">{t("haccp_ext.opt_ipqc_warning")}</option>
                  <option value="FAILED">{t("haccp_ext.opt_ipqc_failed")}</option>
                </select>
              </div>
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_stage_inspector")}</Label>
                <Input
                  value={stageForm.inspector_name}
                  onChange={(e) => setStageForm({ ...stageForm, inspector_name: e.target.value })}
                  placeholder={t("haccp_ext.ph_inspector")}
                  className="mt-1 text-xs bg-white border-slate-300 font-semibold"
                  required
                />
              </div>
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_stage_supervisor")}</Label>
                <Input
                  value={stageForm.supervisor_name}
                  onChange={(e) => setStageForm({ ...stageForm, supervisor_name: e.target.value })}
                  placeholder={t("haccp_ext.ph_verifier")}
                  className="mt-1 text-xs bg-white border-slate-300 font-semibold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_stage_dev")}</Label>
                <textarea
                  rows={2}
                  value={stageForm.deviations}
                  onChange={(e) => setStageForm({ ...stageForm, deviations: e.target.value })}
                  placeholder={t("haccp_ext.ph_stage_dev")}
                  className="w-full mt-1 bg-white border border-slate-300 rounded-md p-2 text-xs text-slate-800"
                />
              </div>
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_stage_capa")}</Label>
                <textarea
                  rows={2}
                  value={stageForm.corrective_actions}
                  onChange={(e) =>
                    setStageForm({ ...stageForm, corrective_actions: e.target.value })
                  }
                  placeholder={t("haccp_ext.ph_stage_capa")}
                  className="w-full mt-1 bg-white border border-slate-300 rounded-md p-2 text-xs text-slate-800"
                />
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowStageModal(false)}
                className="text-xs"
              >
                {t("haccp_ext.btn_cancel_full")}
              </Button>
              <Button
                type="submit"
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                {editingStageLog ? t("haccp_ext.btn_save_update") : t("haccp_ext.btn_save_stage")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: HACCP PLAN REVIEW ==================== */}
      <Dialog open={reviewModalOpen} onOpenChange={setReviewModalOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto bg-white border-slate-200 text-slate-900 shadow-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 text-emerald-600" />
              {editingReview
                ? t("haccp_ext.modal_rev_edit")
                : t("haccp_ext.modal_rev_new")}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveReview} className="space-y-4 py-2 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_rev_code")}</Label>
                <Input
                  value={reviewForm.review_code}
                  onChange={(e) => setReviewForm({ ...reviewForm, review_code: e.target.value })}
                  placeholder="VD: REV-HACCP-2026-001"
                  className="mt-1 text-xs bg-white border-slate-300 font-mono font-bold"
                  required
                />
              </div>
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_rev_plan")}</Label>
                <select
                  value={reviewForm.plan_id}
                  onChange={(e) => setReviewForm({ ...reviewForm, plan_id: e.target.value })}
                  className="w-full mt-1 h-9 px-3 py-1 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                >
                  <option value="">{t("haccp_ext.opt_select_plan")}</option>
                  {plans.map((p) => {
                    const pid = p.plan_id || p.id || "";
                    return (
                      <option key={pid} value={pid}>
                        {p.plan_code} - {p.plan_name}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_rev_date")}</Label>
                <Input
                  type="date"
                  value={reviewForm.review_date}
                  onChange={(e) => setReviewForm({ ...reviewForm, review_date: e.target.value })}
                  className="mt-1 text-xs bg-white border-slate-300"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_rev_type")}</Label>
                <select
                  value={reviewForm.review_type}
                  onChange={(e) => setReviewForm({ ...reviewForm, review_type: e.target.value })}
                  className="w-full mt-1 h-9 px-3 py-1 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="PERIODIC">{t("haccp_ext.opt_rev_m_periodic")}</option>
                  <option value="POST_CHANGE">{t("haccp_ext.opt_rev_m_post_change")}</option>
                  <option value="INCIDENT_TRIGGERED">{t("haccp_ext.opt_rev_m_incident")}</option>
                  <option value="ANNUAL">{t("haccp_ext.opt_rev_m_annual")}</option>
                </select>
              </div>
              <div>
                <Label className="text-slate-700 font-semibold">
                  {t("haccp_ext.lbl_rev_mcr")}
                </Label>
                <select
                  value={reviewForm.change_request_id || ""}
                  onChange={(e) =>
                    setReviewForm({ ...reviewForm, change_request_id: e.target.value })
                  }
                  className="w-full mt-1 h-9 px-3 py-1 bg-white border border-slate-300 rounded-md text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">{t("haccp_ext.opt_no_mcr")}</option>
                  {changeRequests.map((cr) => (
                    <option key={cr.id} value={cr.id}>
                      {cr.request_code}: {cr.title} ({cr.status})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_rev_scope")}</Label>
                <textarea
                  rows={2}
                  value={reviewForm.scope_and_objective}
                  onChange={(e) =>
                    setReviewForm({ ...reviewForm, scope_and_objective: e.target.value })
                  }
                  placeholder={t("haccp_ext.ph_rev_scope")}
                  className="w-full mt-1 bg-white border border-slate-300 rounded-md p-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <Label className="text-slate-700 font-bold">
                    {t("haccp_ext.lbl_rev_team")}
                  </Label>
                  <select
                    onChange={(e) => {
                      if (!e.target.value) return;
                      const current = reviewForm.reviewers ? reviewForm.reviewers.trim() : "";
                      const toAdd = e.target.value;
                      if (!current.includes(toAdd)) {
                        setReviewForm({
                          ...reviewForm,
                          reviewers: current ? `${current}; ${toAdd}` : toAdd,
                        });
                      }
                      e.target.value = "";
                    }}
                    className="text-[10px] bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded px-1.5 py-0.5 text-slate-700 font-medium cursor-pointer"
                  >
                    <option value="">{t("haccp_ext.opt_pick_staff")}</option>
                    {users.map((u) => (
                      <option key={u.id} value={`${u.name} (${u.role})`}>
                        {u.name} — {u.role}
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={2}
                  value={reviewForm.reviewers}
                  onChange={(e) => setReviewForm({ ...reviewForm, reviewers: e.target.value })}
                  placeholder={t("haccp_ext.ph_rev_team")}
                  className="w-full mt-1 bg-white border border-slate-300 rounded-md p-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>
            </div>

            {/* 3 Verification Pillars */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div className="font-bold text-slate-800 text-xs">
                {t("haccp_ext.rev_pillars_heading")}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <label className="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-200 cursor-pointer hover:border-emerald-300">
                  <input
                    type="checkbox"
                    checked={reviewForm.hazard_analysis_validity}
                    onChange={(e) =>
                      setReviewForm({ ...reviewForm, hazard_analysis_validity: e.target.checked })
                    }
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span className="text-[11px] font-medium text-slate-800">
                    {t("haccp_ext.rev_pillar_1_chk")}
                  </span>
                </label>
                <label className="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-200 cursor-pointer hover:border-emerald-300">
                  <input
                    type="checkbox"
                    checked={reviewForm.monitoring_records_adequate}
                    onChange={(e) =>
                      setReviewForm({
                        ...reviewForm,
                        monitoring_records_adequate: e.target.checked,
                      })
                    }
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span className="text-[11px] font-medium text-slate-800">
                    {t("haccp_ext.rev_pillar_2_chk")}
                  </span>
                </label>
                <label className="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-200 cursor-pointer hover:border-emerald-300">
                  <input
                    type="checkbox"
                    checked={reviewForm.corrective_actions_effective}
                    onChange={(e) =>
                      setReviewForm({
                        ...reviewForm,
                        corrective_actions_effective: e.target.checked,
                      })
                    }
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span className="text-[11px] font-medium text-slate-800">
                    {t("haccp_ext.rev_pillar_3_chk")}
                  </span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-700 font-semibold">
                  {t("haccp_ext.lbl_rev_ccp_sum")}
                </Label>
                <textarea
                  rows={2}
                  value={reviewForm.ccp_audit_summary || ""}
                  onChange={(e) =>
                    setReviewForm({ ...reviewForm, ccp_audit_summary: e.target.value })
                  }
                  placeholder={t("haccp_ext.ph_rev_ccp_sum")}
                  className="w-full mt-1 bg-white border border-slate-300 rounded-md p-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_rev_prp_sum")}</Label>
                <textarea
                  rows={2}
                  value={reviewForm.prp_audit_summary || ""}
                  onChange={(e) =>
                    setReviewForm({ ...reviewForm, prp_audit_summary: e.target.value })
                  }
                  placeholder={t("haccp_ext.ph_rev_prp_sum")}
                  className="w-full mt-1 bg-white border border-slate-300 rounded-md p-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_rev_findings")}</Label>
                <textarea
                  rows={2}
                  value={reviewForm.findings || ""}
                  onChange={(e) => setReviewForm({ ...reviewForm, findings: e.target.value })}
                  placeholder={t("haccp_ext.ph_rev_findings")}
                  className="w-full mt-1 bg-white border border-slate-300 rounded-md p-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>
              <div>
                <Label className="text-slate-700 font-bold">
                  {t("haccp_ext.lbl_rev_req_actions")}
                </Label>
                <textarea
                  rows={2}
                  value={reviewForm.required_actions || ""}
                  onChange={(e) =>
                    setReviewForm({ ...reviewForm, required_actions: e.target.value })
                  }
                  placeholder={t("haccp_ext.ph_rev_req_actions")}
                  className="w-full mt-1 bg-white border border-slate-300 rounded-md p-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_rev_conclusion")}</Label>
                <select
                  value={reviewForm.conclusion}
                  onChange={(e) => setReviewForm({ ...reviewForm, conclusion: e.target.value })}
                  className="w-full mt-1 h-9 px-3 py-1 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="COMPLIANT">{t("haccp_ext.conc_compliant")}</option>
                  <option value="NEEDS_UPDATE">{t("haccp_ext.conc_update")}</option>
                  <option value="CRITICAL_DEFICIENCY">{t("haccp_ext.conc_critical")}</option>
                </select>
              </div>
              <div>
                <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_rev_approver")}</Label>
                <select
                  value={reviewForm.approved_by || ""}
                  onChange={(e) => setReviewForm({ ...reviewForm, approved_by: e.target.value })}
                  className="w-full mt-1 h-9 px-3 py-1 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">{t("haccp_ext.opt_pick_leader")}</option>
                  {users.map((u) => (
                    <option key={u.id} value={`${u.name} (${u.role})`}>
                      {u.name} — {u.role}
                    </option>
                  ))}
                  {reviewForm.approved_by &&
                    !users.some((u) => `${u.name} (${u.role})` === reviewForm.approved_by) && (
                      <option value={reviewForm.approved_by}>{reviewForm.approved_by}</option>
                    )}
                </select>
              </div>
              <div>
                <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_rev_app_date")}</Label>
                <Input
                  type="date"
                  value={reviewForm.approval_date || ""}
                  onChange={(e) => setReviewForm({ ...reviewForm, approval_date: e.target.value })}
                  className="mt-1 text-xs bg-white border-slate-300"
                />
              </div>
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_rev_status")}</Label>
                <select
                  value={reviewForm.status}
                  onChange={(e) => setReviewForm({ ...reviewForm, status: e.target.value })}
                  className="w-full mt-1 h-9 px-3 py-1 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="DRAFT">{t("haccp_ext.opt_rev_draft")}</option>
                  <option value="PENDING_APPROVAL">{t("haccp_ext.opt_rev_pending")}</option>
                  <option value="APPROVED">{t("haccp_ext.opt_rev_approved")}</option>
                  <option value="REJECTED">{t("haccp_ext.opt_rev_rejected")}</option>
                </select>
              </div>
            </div>

            <div>
              <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_rev_notes")}</Label>
              <textarea
                rows={1}
                value={reviewForm.notes || ""}
                onChange={(e) => setReviewForm({ ...reviewForm, notes: e.target.value })}
                className="w-full mt-1 bg-white border border-slate-300 rounded-md p-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setReviewModalOpen(false)}
                className="text-xs"
              >
                {t("haccp_ext.btn_cancel_full")}
              </Button>
              <Button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                {editingReview ? t("haccp_ext.btn_update_rev") : t("haccp_ext.btn_save_rev")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: HACCP PLAN (CREATE / EDIT) ==================== */}
      <Dialog open={showPlanModal} onOpenChange={setShowPlanModal}>
        <DialogContent className="max-w-md bg-white border-slate-200 text-slate-900 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              {editingPlan ? t("haccp_ext.modal_plan_edit") : t("haccp_ext.modal_plan_new")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSavePlan} className="space-y-3 py-2 text-xs">
            <div>
              <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_plan_code")}</Label>
              <Input
                value={planForm.plan_code}
                onChange={(e) => setPlanForm({ ...planForm, plan_code: e.target.value })}
                placeholder="VD: HACCP-2026-CB01"
                className="mt-1 text-xs bg-white border-slate-300 text-slate-900 font-mono font-bold"
              />
            </div>
            <div>
              <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_plan_name")}</Label>
              <Input
                value={planForm.plan_name}
                onChange={(e) => setPlanForm({ ...planForm, plan_name: e.target.value })}
                placeholder={t("haccp_ext.ph_plan_name")}
                className="mt-1 text-xs bg-white border-slate-300 text-slate-900 font-medium"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_plan_line")}</Label>
                <select
                  value={planForm.product_line}
                  onChange={(e) => setPlanForm({ ...planForm, product_line: e.target.value })}
                  className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {productLines.map((pl) => (
                    <option key={pl} value={pl}>
                      {pl}
                    </option>
                  ))}
                  {planForm.product_line && !productLines.includes(planForm.product_line) && (
                    <option value={planForm.product_line}>{planForm.product_line}</option>
                  )}
                </select>
              </div>
              <div>
                <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_plan_version")}</Label>
                <Input
                  value={planForm.version}
                  onChange={(e) => setPlanForm({ ...planForm, version: e.target.value })}
                  className="mt-1 text-xs bg-white border-slate-300 text-slate-900"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_plan_leader")}</Label>
                <select
                  value={planForm.team_leader}
                  onChange={(e) => setPlanForm({ ...planForm, team_leader: e.target.value })}
                  className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">{t("haccp_ext.opt_pick_staff_2")}</option>
                  {users.map((u) => (
                    <option key={u.id} value={`${u.name} (${u.role})`}>
                      {u.name} — {u.role}
                    </option>
                  ))}
                  {planForm.team_leader &&
                    !users.some((u) => `${u.name} (${u.role})` === planForm.team_leader) && (
                      <option value={planForm.team_leader}>{planForm.team_leader}</option>
                    )}
                </select>
              </div>
              <div>
                <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_plan_approver")}</Label>
                <select
                  value={planForm.approved_by}
                  onChange={(e) => setPlanForm({ ...planForm, approved_by: e.target.value })}
                  className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">{t("haccp_ext.opt_pick_leader_2")}</option>
                  {users.map((u) => (
                    <option key={u.id} value={`${u.name} (${u.role})`}>
                      {u.name} — {u.role}
                    </option>
                  ))}
                  {planForm.approved_by &&
                    !users.some((u) => `${u.name} (${u.role})` === planForm.approved_by) && (
                      <option value={planForm.approved_by}>{planForm.approved_by}</option>
                    )}
                </select>
              </div>
            </div>
            <div>
              <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_plan_scope")}</Label>
              <textarea
                rows={2}
                value={planForm.scope_description}
                onChange={(e) => setPlanForm({ ...planForm, scope_description: e.target.value })}
                className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 focus:outline-none"
              />
            </div>
            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowPlanModal(false)}
                className="border-slate-300 text-slate-700"
              >
                {t("haccp_ext.btn_cancel")}
              </Button>
              <Button
                type="submit"
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              >
                {t("haccp_ext.btn_save_plan")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: PROCESS STEP ==================== */}
      <Dialog open={showStepModal} onOpenChange={setShowStepModal}>
        <DialogContent className="max-w-md bg-white border-slate-200 text-slate-900 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              {editingStep ? t("haccp_ext.modal_step_edit") : t("haccp_ext.modal_step_new")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveStep} className="space-y-3 py-2 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_step_order")}</Label>
                <Input
                  type="number"
                  value={stepForm.step_number}
                  onChange={(e) =>
                    setStepForm({ ...stepForm, step_number: parseInt(e.target.value) || 1 })
                  }
                  className="mt-1 text-xs bg-white border-slate-300 text-slate-900 font-bold"
                />
              </div>
              <div className="col-span-2">
                <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_step_plan")}</Label>
                <select
                  value={stepForm.plan_id}
                  onChange={(e) => {
                    const newPlanId = e.target.value;
                    const planSteps = steps.filter((s) => s.plan_id === newPlanId);
                    const targetPlan = plans.find((p) => p.plan_id === newPlanId);
                    setStepForm({
                      ...stepForm,
                      plan_id: newPlanId,
                      step_number: editingStep ? stepForm.step_number : planSteps.length + 1,
                      product_line: targetPlan?.product_line || stepForm.product_line,
                    });
                  }}
                  className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 font-medium"
                >
                  {plans.map((p) => (
                    <option key={p.plan_id} value={p.plan_id}>
                      {p.plan_code} - {p.plan_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_step_name")}</Label>
              <Input
                value={stepForm.step_name}
                onChange={(e) => setStepForm({ ...stepForm, step_name: e.target.value })}
                placeholder={t("haccp_ext.ph_step_name")}
                className="mt-1 text-xs bg-white border-slate-300 text-slate-900 font-semibold"
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-rose-50 border border-rose-200">
              <div>
                <div className="font-bold text-rose-800 flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-rose-600" />
                  {t("haccp_ext.lbl_step_is_ccp")}
                </div>
                <div className="text-[10px] text-rose-600">{t("haccp_ext.hint_step_is_ccp")}</div>
              </div>
              <input
                type="checkbox"
                checked={stepForm.is_ccp_or_oprp}
                onChange={(e) => setStepForm({ ...stepForm, is_ccp_or_oprp: e.target.checked })}
                className="w-4 h-4 rounded border-rose-300 text-rose-600 focus:ring-rose-500"
              />
            </div>

            <div>
              <Label className="text-slate-700 font-semibold">
                {t("haccp_ext.lbl_step_owner")}
              </Label>
              <select
                value={stepForm.role}
                onChange={(e) => setStepForm({ ...stepForm, role: e.target.value })}
                className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="">{t("haccp_ext.opt_step_owner_default")}</option>
                <optgroup label={t("haccp_ext.optgrp_depts")}>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={t("haccp_ext.optgrp_staff")}>
                  {users.map((u) => (
                    <option key={u.id} value={`${u.name} (${u.role})`}>
                      {u.name} — {u.role}
                    </option>
                  ))}
                </optgroup>
                {stepForm.role &&
                  !departments.includes(stepForm.role) &&
                  !users.some((u) => `${u.name} (${u.role})` === stepForm.role) && (
                    <option value={stepForm.role}>{stepForm.role}</option>
                  )}
              </select>
            </div>

            <div>
              <Label className="text-slate-700 font-semibold">
                {t("haccp_ext.lbl_step_desc")}
              </Label>
              <textarea
                rows={3}
                value={stepForm.description}
                onChange={(e) => setStepForm({ ...stepForm, description: e.target.value })}
                placeholder={t("haccp_ext.ph_step_desc")}
                className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 focus:outline-none"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowStepModal(false)}
                className="border-slate-300 text-slate-700"
              >
                {t("haccp_ext.btn_cancel")}
              </Button>
              <Button
                type="submit"
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              >
                {t("haccp_ext.btn_save_step")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: WORKFLOW STUDIO INTEGRATION ==================== */}
      {showWorkflowStudio && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-6xl h-[90vh] bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-200 flex flex-col">
            <WorkflowBuilder
              initialData={currentWorkflowData}
              onSave={async (wf) => {
                try {
                  const targetPlanId =
                    selectedPlanId !== "ALL"
                      ? selectedPlanId
                      : currentPlan?.plan_id || plans[0]?.plan_id;
                  if (targetPlanId) {
                    const stepPayload = wf.nodes.map((n, idx) => ({
                      step_id: n.id && n.id.length === 36 ? n.id : undefined,
                      step_number: idx + 1,
                      step_name: n.label.replace(/^\d+[.:-]\s*/, ""),
                      description: n.description || "",
                      is_ccp_or_oprp: !!n.is_ccp,
                      product_line: currentPlan?.product_line || t("haccp_ext.default_product_line"),
                    }));
                    // Giao dịch nguyên tử ở backend: Lưu workflow và đồng bộ công đoạn trong 1 request duy nhất
                    await api.post(`/haccp/plans/${targetPlanId}/save-workflow-and-steps`, {
                      workflow: normalizeWorkflowForSave(wf),
                      steps: stepPayload,
                    });
                  } else {
                    throw new Error(t("haccp_ext.toast_studio_select_plan"));
                  }

                  toast.success(t("haccp_ext.toast_studio_saved"));
                  setShowWorkflowStudio(false);
                  await fetchData();
                } catch (err: any) {
                  const msg = workflowErrorMessage(err);
                  throw new Error(msg);
                }
              }}
              onCancel={() => setShowWorkflowStudio(false)}
            />
          </div>
        </div>
      )}

      {/* ==================== MODAL: CCP MODAL ==================== */}
      <Dialog open={showCCPModal} onOpenChange={setShowCCPModal}>
        <DialogContent className="max-w-lg bg-white border-slate-200 text-slate-900 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              {editingCCP ? t("haccp_ext.modal_ccp_edit") : t("haccp_ext.modal_ccp_new")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveCCP} className="space-y-3 py-2 text-xs">
            <div>
              <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_belong_plan")}</Label>
              <select
                value={ccpModalPlanId}
                onChange={(e) => {
                  const newPlanId = e.target.value;
                  setCcpModalPlanId(newPlanId);
                  const planSteps = steps.filter((s) => s.plan_id === newPlanId);
                  setCcpForm((prev) => ({
                    ...prev,
                    process_step_id: planSteps[0]?.step_id || "",
                  }));
                }}
                className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 font-semibold focus:border-emerald-600 focus:outline-none"
              >
                {plans.map((p) => (
                  <option key={p.plan_id} value={p.plan_id}>
                    {p.plan_code} - {p.plan_name} ({p.product_line})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_ccp_code")}</Label>
                <Input
                  value={ccpForm.ccp_code}
                  onChange={(e) => setCcpForm({ ...ccpForm, ccp_code: e.target.value })}
                  placeholder={t("haccp_ext.ph_ccp_code")}
                  className="mt-1 text-xs bg-white border-slate-300 text-slate-900 font-bold"
                />
              </div>
              <div>
                <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_ccp_step")}</Label>
                <select
                  value={ccpForm.process_step_id}
                  onChange={(e) => setCcpForm({ ...ccpForm, process_step_id: e.target.value })}
                  className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 font-medium focus:border-emerald-600 focus:outline-none"
                >
                  <option value="">{t("haccp_ext.opt_select_step")}</option>
                  {steps
                    .filter((s) => !ccpModalPlanId || s.plan_id === ccpModalPlanId)
                    .map((s) => (
                      <option key={s.step_id} value={s.step_id}>
                        {s.step_number}. {s.step_name}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div>
              <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_ccp_name")}</Label>
              <Input
                value={ccpForm.name}
                onChange={(e) => setCcpForm({ ...ccpForm, name: e.target.value })}
                placeholder={t("haccp_ext.ph_ccp_name")}
                className="mt-1 text-xs bg-white border-slate-300 text-slate-900 font-semibold"
              />
            </div>

            <div>
              <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_ccp_hazard")}</Label>
              <textarea
                rows={2}
                value={ccpForm.hazard_description}
                onChange={(e) => setCcpForm({ ...ccpForm, hazard_description: e.target.value })}
                placeholder={t("haccp_ext.ph_ccp_hazard")}
                className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900"
              />
            </div>

            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl space-y-2">
              <span className="font-bold text-rose-800 uppercase text-[11px] block">
                {t("haccp_ext.lbl_ccp_cl_cfg")}
              </span>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label className="text-slate-700 text-[11px] font-semibold">{t("haccp_ext.lbl_min")}</Label>
                  <Input
                    type="number"
                    step="any"
                    value={ccpForm.min_val}
                    onChange={(e) => setCcpForm({ ...ccpForm, min_val: e.target.value })}
                    placeholder="VD: 75.0"
                    className="mt-1 text-xs bg-white border-slate-300 text-slate-900 font-bold font-mono"
                  />
                </div>
                <div>
                  <Label className="text-slate-700 text-[11px] font-semibold">{t("haccp_ext.lbl_max")}</Label>
                  <Input
                    type="number"
                    step="any"
                    value={ccpForm.max_val}
                    onChange={(e) => setCcpForm({ ...ccpForm, max_val: e.target.value })}
                    placeholder="VD: 95.0"
                    className="mt-1 text-xs bg-white border-slate-300 text-slate-900 font-bold font-mono"
                  />
                </div>
                <div>
                  <Label className="text-slate-700 text-[11px] font-semibold">{t("haccp_ext.lbl_unit")}</Label>
                  <Input
                    value={ccpForm.unit}
                    onChange={(e) => setCcpForm({ ...ccpForm, unit: e.target.value })}
                    placeholder={t("haccp_ext.ph_unit")}
                    className="mt-1 text-xs bg-white border-slate-300 text-slate-900 font-bold font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_ccp_freq")}</Label>
                <Input
                  value={ccpForm.monitoring_frequency}
                  onChange={(e) => setCcpForm({ ...ccpForm, monitoring_frequency: e.target.value })}
                  placeholder={t("haccp_ext.ph_ccp_freq")}
                  className="mt-1 text-xs bg-white border-slate-300 text-slate-900"
                />
              </div>
              <div>
                <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_ccp_owner")}</Label>
                <select
                  value={ccpForm.responsible_role}
                  onChange={(e) => setCcpForm({ ...ccpForm, responsible_role: e.target.value })}
                  className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-rose-500"
                >
                  <option value="">{t("haccp_ext.opt_pick_owner")}</option>
                  <optgroup label={t("haccp_ext.optgrp_owner_staff")}>
                    {users.map((u) => (
                      <option key={u.id} value={`${u.name} (${u.role})`}>
                        {u.name} — {u.role}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={t("haccp_ext.optgrp_owner_dept")}>
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </optgroup>
                  {ccpForm.responsible_role &&
                    !users.some((u) => `${u.name} (${u.role})` === ccpForm.responsible_role) &&
                    !departments.includes(ccpForm.responsible_role) && (
                      <option value={ccpForm.responsible_role}>{ccpForm.responsible_role}</option>
                    )}
                </select>
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowCCPModal(false)}
                className="border-slate-300 text-slate-700"
              >
                {t("haccp_ext.btn_cancel")}
              </Button>
              <Button
                type="submit"
                size="sm"
                className="bg-rose-600 hover:bg-rose-700 text-white font-bold"
              >
                {t("haccp_ext.btn_save_ccp")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: HAZARD ==================== */}
      <Dialog open={showHazardModal} onOpenChange={setShowHazardModal}>
        <DialogContent className="max-w-lg bg-white border-slate-200 text-slate-900 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              {editingHazard ? t("haccp_ext.modal_hz_edit") : t("haccp_ext.modal_hz_new")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveHazard} className="space-y-3 py-2 text-xs">
            <div>
              <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_belong_plan")}</Label>
              <select
                value={hazardModalPlanId}
                onChange={(e) => {
                  const newPlanId = e.target.value;
                  setHazardModalPlanId(newPlanId);
                  const planSteps = steps.filter((s) => s.plan_id === newPlanId);
                  setHazardForm((prev) => ({
                    ...prev,
                    step_id: planSteps[0]?.step_id || "",
                  }));
                }}
                className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 font-semibold focus:border-emerald-600 focus:outline-none"
              >
                {plans.map((p) => (
                  <option key={p.plan_id} value={p.plan_id}>
                    {p.plan_code} - {p.plan_name} ({p.product_line})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_hz_step")}</Label>
                <select
                  value={hazardForm.step_id}
                  onChange={(e) => setHazardForm({ ...hazardForm, step_id: e.target.value })}
                  className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 font-medium focus:border-emerald-600 focus:outline-none"
                >
                  {steps
                    .filter((s) => !hazardModalPlanId || s.plan_id === hazardModalPlanId)
                    .map((s) => (
                      <option key={s.step_id} value={s.step_id}>
                        {s.step_number}. {s.step_name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_hz_type")}</Label>
                <select
                  value={hazardForm.hazard_type}
                  onChange={(e) => setHazardForm({ ...hazardForm, hazard_type: e.target.value })}
                  className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 font-medium focus:border-emerald-600 focus:outline-none"
                >
                  <option value="BIOLOGICAL">{t("haccp_ext.opt_hz_bio")}</option>
                  <option value="CHEMICAL">{t("haccp_ext.opt_hz_chem")}</option>
                  <option value="PHYSICAL">{t("haccp_ext.opt_hz_phys")}</option>
                  <option value="ALLERGEN">{t("haccp_ext.opt_hz_allergen")}</option>
                </select>
              </div>
            </div>

            <div>
              <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_hz_name")}</Label>
              <Input
                value={hazardForm.hazard_name}
                onChange={(e) => setHazardForm({ ...hazardForm, hazard_name: e.target.value })}
                placeholder={t("haccp_ext.ph_hz_name")}
                className="mt-1 text-xs bg-white border-slate-300 text-slate-900 font-semibold"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
              <div>
                <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_hz_likelihood")}</Label>
                <select
                  value={hazardForm.likelihood}
                  onChange={(e) =>
                    setHazardForm({ ...hazardForm, likelihood: parseInt(e.target.value) || 2 })
                  }
                  className="w-full mt-1 bg-white border border-slate-300 rounded p-1.5 text-xs text-slate-900"
                >
                  <option value={1}>{t("haccp_ext.opt_1_low")}</option>
                  <option value={2}>{t("haccp_ext.opt_2_med")}</option>
                  <option value={3}>{t("haccp_ext.opt_3_high")}</option>
                </select>
              </div>
              <div>
                <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_hz_severity")}</Label>
                <select
                  value={hazardForm.severity}
                  onChange={(e) =>
                    setHazardForm({ ...hazardForm, severity: parseInt(e.target.value) || 2 })
                  }
                  className="w-full mt-1 bg-white border border-slate-300 rounded p-1.5 text-xs text-slate-900"
                >
                  <option value={1}>{t("haccp_ext.opt_1_low")}</option>
                  <option value={2}>{t("haccp_ext.opt_2_med")}</option>
                  <option value={3}>{t("haccp_ext.opt_3_high")}</option>
                </select>
              </div>
            </div>

            <div>
              <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_hz_control")}</Label>
              <textarea
                rows={2}
                value={hazardForm.control_measure}
                onChange={(e) => setHazardForm({ ...hazardForm, control_measure: e.target.value })}
                placeholder={t("haccp_ext.ph_hz_control")}
                className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_hz_class")}</Label>
                <select
                  value={hazardForm.classification}
                  onChange={(e) => setHazardForm({ ...hazardForm, classification: e.target.value })}
                  className="w-full mt-1 bg-white border border-slate-300 rounded p-2 text-xs text-slate-900 font-bold"
                >
                  <option value="CCP">{t("haccp_ext.opt_cls_ccp")}</option>
                  <option value="OPRP">{t("haccp_ext.opt_cls_oprp")}</option>
                  <option value="PRP">{t("haccp_ext.opt_cls_prp")}</option>
                  <option value="NOT_SIGNIFICANT">{t("haccp_ext.opt_cls_not_sig")}</option>
                </select>
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowHazardModal(false)}
                className="border-slate-300 text-slate-700"
              >
                {t("haccp_ext.btn_cancel")}
              </Button>
              <Button
                type="submit"
                size="sm"
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold"
              >
                {t("haccp_ext.btn_save_hazard")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: OCR PAPER LOG QC ==================== */}
      <OcrPaperLogModal
        open={showOcrModal}
        onOpenChange={setShowOcrModal}
        ccps={ccps}
        onConfirmed={() => void fetchData()}
      />

      {/* ==================== MODAL: FAST LOG ==================== */}
      <Dialog open={showLogModal} onOpenChange={setShowLogModal}>
        <DialogContent className="max-w-md bg-white border-slate-200 text-slate-900 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Thermometer className="h-4 w-4 text-emerald-600" />
              {t("haccp_ext.modal_log_title")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveLog} className="space-y-3 py-2 text-xs">
            <div>
              <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_log_select_ccp")}</Label>
              <select
                value={logForm.ccp_id}
                onChange={(e) => {
                  const target = ccps.find((c) => c.ccp_id === e.target.value);
                  if (target) {
                    setSelectedCCPForLog(target);
                    setLogForm({
                      ...logForm,
                      ccp_id: target.ccp_id,
                      unit: target.critical_limit?.unit || "°C",
                    });
                  }
                }}
                className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 font-bold"
              >
                {ccps.map((c) => (
                  <option key={c.ccp_id} value={c.ccp_id}>
                    {c.ccp_code} - {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_log_batch")}</Label>
              <Input
                value={logForm.batch_number}
                onChange={(e) => setLogForm({ ...logForm, batch_number: e.target.value })}
                className="mt-1 text-xs bg-white border-slate-300 text-slate-900 font-mono font-bold"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_log_group")}</Label>
                <select
                  value={logForm.hazard_group}
                  onChange={(e) => {
                    const group = e.target.value;
                    let defaultParam = logForm.parameter_name;
                    let defaultUnit = logForm.unit;
                    if (group === "PHYSICAL") {
                      defaultParam = t("haccp_ext.default_iqf_core_temp");
                      defaultUnit = "°C";
                    } else if (group === "CHEMICAL") {
                      defaultParam = t("haccp_ext.default_chlorine_disinfect");
                      defaultUnit = "ppm";
                    } else if (group === "BIOLOGICAL") {
                      defaultParam = t("haccp_ext.default_tpc_full");
                      defaultUnit = "CFU/g";
                    }
                    setLogForm({
                      ...logForm,
                      hazard_group: group,
                      parameter_name: defaultParam,
                      unit: defaultUnit,
                    });
                  }}
                  className="w-full mt-1 bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 font-bold"
                >
                  <option value="PHYSICAL">{t("haccp_ext.opt_log_phys")}</option>
                  <option value="CHEMICAL">{t("haccp_ext.opt_log_chem")}</option>
                  <option value="BIOLOGICAL">{t("haccp_ext.opt_log_bio")}</option>
                </select>
              </div>

              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_log_param")}</Label>
                <Input
                  value={logForm.parameter_name}
                  onChange={(e) => setLogForm({ ...logForm, parameter_name: e.target.value })}
                  placeholder={t("haccp_ext.ph_log_param")}
                  className="mt-1 text-xs bg-white border-slate-300 text-slate-900 font-medium"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-slate-700 font-bold">{t("haccp_ext.lbl_log_val")}</Label>
                <Input
                  type="number"
                  step="any"
                  value={logForm.measured_value}
                  onChange={(e) => setLogForm({ ...logForm, measured_value: e.target.value })}
                  className="mt-1 text-sm bg-white border-slate-300 text-slate-900 font-mono font-black"
                />
              </div>
              <div>
                <Label className="text-slate-700 font-semibold">{t("haccp_ext.lbl_log_unit")}</Label>
                <Input
                  value={logForm.unit}
                  onChange={(e) => setLogForm({ ...logForm, unit: e.target.value })}
                  placeholder={t("haccp_ext.ph_log_unit")}
                  className="mt-1 text-xs bg-white border-slate-300 text-slate-800 font-mono font-bold"
                />
              </div>
            </div>

            <div>
              <Label className="text-slate-700 font-semibold">
                {t("haccp_ext.lbl_log_capa")}
              </Label>
              <Input
                value={logForm.deviation_action}
                onChange={(e) => setLogForm({ ...logForm, deviation_action: e.target.value })}
                placeholder={t("haccp_ext.ph_log_capa")}
                className="mt-1 text-xs bg-white border-slate-300 text-slate-900"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowLogModal(false)}
                className="border-slate-300 text-slate-700"
              >
                {t("haccp_ext.btn_cancel")}
              </Button>
              <Button
                type="submit"
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              >
                {t("haccp_ext.btn_confirm_save_log")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: DYNAMIC FORM FOR PROCESS STEP ==================== */}
      {fillingStepForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-4xl">
            <DynamicFormRenderer
              template={{
                template_id: fillingStepForm.template.template_id,
                module: fillingStepForm.template.module_key,
                code: fillingStepForm.template.form_code,
                title: `${fillingStepForm.template.title} — Công đoạn: ${fillingStepForm.stepName}`,
                description: fillingStepForm.template.description || undefined,
                version: fillingStepForm.template.version,
                sections: fillingStepForm.template.schema_json?.sections,
                fields: fillingStepForm.template.schema_json?.fields,
                status: fillingStepForm.template.status,
              }}
              initialValues={{ process_step: fillingStepForm.stepName }}
              onSubmit={async (values) => {
                const payload = {
                  template_id: fillingStepForm.template.template_id,
                  values_json: { ...values, process_step: fillingStepForm.stepName },
                };
                if (typeof navigator !== "undefined" && !navigator.onLine) {
                  enqueueOfflineItem({
                    endpoint: "/forms/submissions",
                    method: "POST",
                    payload,
                    label: `${fillingStepForm.template.form_code} (${fillingStepForm.stepName})`,
                  });
                  toast.info(`Đang ngoại tuyến: đã lưu tạm ${fillingStepForm.template.form_code} vào hàng đợi đồng bộ.`);
                  setFillingStepForm(null);
                  return;
                }
                try {
                  const sub = await formService.submitRecord(payload);
                  toast.success(
                    sub.bridged_record_id
                      ? `Đã cập nhật ${fillingStepForm.template.form_code} cho "${fillingStepForm.stepName}" & đồng bộ KPI!`
                      : `Đã lưu phiếu ${fillingStepForm.template.form_code} cho công đoạn "${fillingStepForm.stepName}"`,
                  );
                  setFillingStepForm(null);
                  if (sub.bridged_record_id) {
                    void fetchData();
                  }
                } catch (err: any) {
                  if (!err?.response || err?.code === "ERR_NETWORK") {
                    enqueueOfflineItem({
                      endpoint: "/forms/submissions",
                      method: "POST",
                      payload,
                      label: `${fillingStepForm.template.form_code} (${fillingStepForm.stepName})`,
                    });
                    toast.info(`Mất kết nối máy chủ: đã lưu tạm ${fillingStepForm.template.form_code} để đồng bộ sau.`);
                    setFillingStepForm(null);
                    return;
                  }
                  toast.error(err?.response?.data?.detail || "Không thể lưu phiếu công đoạn.");
                }
              }}
              onCancel={() => setFillingStepForm(null)}
            />
          </div>
        </div>
      )}

      {/* ==================== MODAL: LINK FORM TEMPLATE TO PROCESS STEP ==================== */}
      {linkingStep && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-slate-50 border-b flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Gắn biểu mẫu cho công đoạn: {linkingStep.step_name}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Chọn biểu mẫu từ thư viện Form Builder của doanh nghiệp để hiển thị ngay tại bước này.
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => setLinkingStep(null)} className="text-xs">
                Đóng
              </Button>
            </div>
            <div className="p-4 max-h-[60vh] overflow-y-auto divide-y divide-slate-100">
              {tenantForms.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Doanh nghiệp chưa có biểu mẫu nào trong Form Builder.
                </div>
              ) : (
                tenantForms.map((tpl) => {
                  const isLinked =
                    tpl.process_step_code?.toLowerCase() === linkingStep.step_name.toLowerCase();
                  return (
                    <div key={tpl.template_id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                            {tpl.form_code}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 truncate">{tpl.title}</span>
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Phân hệ: {tpl.module_key} {tpl.process_step_code ? `· Đang gắn: ${tpl.process_step_code}` : ""}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant={isLinked ? "outline" : "default"}
                        onClick={async () => {
                          try {
                            const updated = await formService.updateTemplate(tpl.template_id, {
                              process_step_code: isLinked ? null : linkingStep.step_name,
                            });
                            setTenantForms((prev) =>
                              prev.map((x) => (x.template_id === updated.template_id ? updated : x)),
                            );
                            toast.success(
                              isLinked
                                ? `Đã bỏ gắn ${tpl.form_code}`
                                : `Đã gắn ${tpl.form_code} vào công đoạn "${linkingStep.step_name}"`,
                            );
                          } catch (err: any) {
                            toast.error(err?.response?.data?.detail || "Không thể cập nhật liên kết.");
                          }
                        }}
                        className={`h-7 text-xs shrink-0 ${
                          isLinked ? "text-rose-600 border-rose-200" : "bg-emerald-600 hover:bg-emerald-700 text-white"
                        }`}
                      >
                        {isLinked ? "Bỏ gắn" : "Gắn vào bước này"}
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: DYNAMIC FORM CCP MONITOR ==================== */}
      {showDynamicFormLog && formTemplateCCP && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-emerald-600" />
                {t("haccp_ext.modal_dyn_title")}
              </h3>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowDynamicFormLog(false)}
                className="text-xs border-slate-300 text-slate-700 hover:bg-slate-100"
              >
                {t("haccp_ext.btn_close")}
              </Button>
            </div>

            <DynamicFormRenderer
              key={`${formTemplateCCP.template_id || "ccp-form"}-${showDynamicFormLog}`}
              template={formTemplateCCP}
              initialValues={{
                batch_number: "LOT-2026-B01",
                retort_number: t("haccp_ext.dyn_retort"),
                core_temperature_c: 85.5,
                measured_temp: 85.5,
                holding_time_min: 15,
                holding_time: 15,
                pressure_bar: 1.8,
                is_limit_pass: true,
                is_pass: true,
              }}
              onSubmit={async (formData) => {
                try {
                  // Ghi nhận nguyên tử 1 request vào bảng Giám Sát CCP (có Idempotency-Key & offline fallback)
                  const targetCcp =
                    ccps.find(
                      (c) =>
                        c.ccp_code === "CCP 1" ||
                        (c.name && c.name.toLowerCase().includes("thanh trùng")),
                    ) || ccps[0];
                  if (targetCcp) {
                    const tempVal = parseFloat(
                      formData["core_temperature_c"] ||
                        formData["measured_temp"] ||
                        formData["measured_value"] ||
                        85.5,
                    );
                    const isPass =
                      formData["is_limit_pass"] !== false &&
                      formData["is_pass"] !== false &&
                      String(formData["is_limit_pass"]).toLowerCase() !== "false";
                    const idempotencyKey = generateIdempotencyKey();

                    const logPayload = {
                      ccp_id: targetCcp.ccp_id,
                      batch_number: String(formData["batch_number"] || "LOT-2026-B01").trim(),
                      measured_value: isNaN(tempVal) ? 85.5 : tempVal,
                      unit: "°C",
                      source:
                        typeof navigator !== "undefined" && !navigator.onLine ? "OFFLINE" : "MANUAL",
                      idempotency_key: idempotencyKey,
                      deviation_action: !isPass
                        ? t("haccp_ext.dyn_capa_quarantine")
                        : null,
                      notes: String(
                        formData["notes"] ||
                          formData["qc_signature"] ||
                          t("haccp_ext.dyn_recorded_via", { code: formTemplateCCP.code }),
                      ),
                    };

                    if (typeof navigator !== "undefined" && !navigator.onLine) {
                      enqueueOfflineItem({
                        endpoint: "/haccp/ccp-logs",
                        payload: logPayload,
                        idempotencyKey,
                        label: t("haccp_ext.dyn_offline_label", { code: targetCcp.ccp_code, batch: logPayload.batch_number }),
                      });
                      toast.info(t("haccp_ext.toast_offline_saved"));
                      setShowDynamicFormLog(false);
                      return;
                    }

                    const res = await api.post("/haccp/ccp-logs", logPayload, {
                      headers: { "Idempotency-Key": idempotencyKey },
                    });
                    const saved = res.data;
                    if (saved.status === "CRITICAL") {
                      toast.error(
                        t("haccp_ext.toast_log_critical", { val: saved.measured_value, unit: saved.unit }),
                      );
                    } else if (saved.status === "WARNING") {
                      toast.warning(
                        t("haccp_ext.toast_log_warning", { val: saved.measured_value, unit: saved.unit }),
                      );
                    } else {
                      toast.success(
                        t("haccp_ext.toast_ccp_log_code_ok", { code: targetCcp.ccp_code }),
                      );
                    }
                  } else {
                    toast.success(t("haccp_ext.toast_ccp_form_saved"));
                  }

                  setShowDynamicFormLog(false);
                  await fetchData();
                } catch (err: any) {
                  toast.error(t("haccp_ext.toast_form_submit_error") + (err.response?.data?.detail || err.message));
                }
              }}
            />
          </div>
        </div>
      )}

      {/* ==================== PRINT MODALS ==================== */}
      {showPrintPlanModal &&
        (() => {
          const activePlan = selectedPrintPlan || currentPlan || plans[0] || null;
          const planSteps = activePlan
            ? steps
                .filter((s) => s.plan_id === activePlan.plan_id)
                .sort((a, b) => a.step_number - b.step_number)
            : [];

          return (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="w-full max-w-5xl bg-white text-slate-900 p-6 sm:p-8 rounded-2xl shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto border border-slate-200">
                {/* Header with Logo & Action */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
                  <div className="flex items-center gap-3">
                    <img src={logoImg} alt="Logo" className="h-10 sm:h-12 w-auto" />
                    <div>
                      <h2 className="text-base sm:text-lg font-black uppercase text-slate-900">
                        {printPlanType === "MASTER_SUMMARY"
                          ? t("haccp_ext.pp_master_title")
                          : t("haccp_ext.pp_single_title")}
                      </h2>
                      <p className="text-xs text-slate-600 font-medium">
                        {printPlanType === "MASTER_SUMMARY"
                          ? t("haccp_ext.pp_master_sub")
                          : t("haccp_ext.pp_single_sub", { code: activePlan?.plan_code || "HACCP" })}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      onClick={handlePrintHaccpPlan}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold gap-1.5 shadow-sm"
                    >
                      <FileDown className="w-3.5 h-3.5" /> {t("haccp_ext.btn_export_pdf_file")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowPrintPlanModal(false)}
                      className="text-xs border-slate-300 text-slate-700"
                    >
                      {t("haccp_ext.btn_close")}
                    </Button>
                  </div>
                </div>

                {/* Mode Selector & Plan Switcher */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                  <div>
                    <span className="text-xs font-bold text-slate-700 block mb-1.5 uppercase tracking-wider">
                      {t("haccp_ext.pp_export_mode")}
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPrintPlanType("MASTER_SUMMARY")}
                        className={`p-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 border ${
                          printPlanType === "MASTER_SUMMARY"
                            ? "bg-emerald-700 text-white border-emerald-800 shadow-sm"
                            : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                        }`}
                      >
                        <FileSpreadsheet className="w-4 h-4 shrink-0" />
                        <span>{t("haccp_ext.pp_mode_master", { count: plans.length })}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintPlanType("SINGLE_PLAN")}
                        className={`p-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 border ${
                          printPlanType === "SINGLE_PLAN"
                            ? "bg-emerald-700 text-white border-emerald-800 shadow-sm"
                            : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                        }`}
                      >
                        <FileText className="w-4 h-4 shrink-0" />
                        <span>{t("haccp_ext.pp_mode_single")}</span>
                      </button>
                    </div>
                  </div>

                  {printPlanType === "SINGLE_PLAN" && plans.length > 0 && (
                    <div className="pt-2.5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-800 shrink-0">
                        {t("haccp_ext.pp_select_plan")}
                      </label>
                      <select
                        value={activePlan?.plan_id || ""}
                        onChange={(e) => {
                          const target = plans.find((p) => p.plan_id === e.target.value);
                          if (target) setSelectedPrintPlan(target);
                        }}
                        className="w-full sm:w-auto min-w-[340px] bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-900 shadow-xs focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                      >
                        {plans.map((p) => (
                          <option key={p.plan_id} value={p.plan_id}>
                            [{p.plan_code}] {p.plan_name} — {p.product_line}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* MODE 1: BÁO CÁO TỔNG HỢP TOÀN NHÀ MÁY (MASTER SUMMARY) */}
                {printPlanType === "MASTER_SUMMARY" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                      <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
                        <span className="text-slate-600 block text-[10px] uppercase font-bold">
                          {t("haccp_ext.pp_issuer")}
                        </span>
                        <strong className="text-slate-900 mt-0.5 block">
                          {t("haccp_ext.pp_issuer_val")}
                        </strong>
                      </div>
                      <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
                        <span className="text-slate-600 block text-[10px] uppercase font-bold">
                          {t("haccp_ext.pp_std")}
                        </span>
                        <strong className="text-emerald-800 mt-0.5 block">ISO 22000:2018</strong>
                      </div>
                      <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
                        <span className="text-slate-600 block text-[10px] uppercase font-bold">
                          {t("haccp_ext.pp_total_plans")}
                        </span>
                        <strong className="text-slate-900 mt-0.5 block">
                          {t("haccp_ext.pp_lines_products", { count: plans.length })}
                        </strong>
                      </div>
                      <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
                        <span className="text-slate-600 block text-[10px] uppercase font-bold">
                          {t("haccp_ext.pp_scale")}
                        </span>
                        <strong className="text-slate-900 mt-0.5 block">
                          {t("haccp_ext.pp_scale_steps", { count: steps.length })}
                          {steps.filter((s) => s.is_ccp_or_oprp).length + ccps.length} CCP
                        </strong>
                      </div>
                    </div>

                    <div className="border border-slate-300 rounded-xl overflow-hidden">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-slate-100 font-bold border-b border-slate-300 text-slate-900">
                          <tr>
                            <th className="p-2.5 border-r border-slate-300 text-center w-10">
                              STT
                            </th>
                            <th className="p-2.5 border-r border-slate-300">{t("haccp_ext.print_col_plan_code")}</th>
                            <th className="p-2.5 border-r border-slate-300">
                              {t("haccp_ext.print_col_plan_name")}
                            </th>
                            <th className="p-2.5 border-r border-slate-300">{t("haccp_ext.th_line")}</th>
                            <th className="p-2.5 border-r border-slate-300">{t("haccp_ext.print_col_lead")}</th>
                            <th className="p-2.5 border-r border-slate-300 text-center">{t("haccp_ext.th_scale")}</th>
                            <th className="p-2.5 border-r border-slate-300 text-center">
                              {t("haccp_ext.print_col_version")}
                            </th>
                            <th className="p-2.5 border-r border-slate-300 text-center">
                              {t("haccp_ext.pp_th_eff_date")}
                            </th>
                            <th className="p-2.5 text-center">{t("haccp_ext.th_status")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-slate-800">
                          {plans.length === 0 ? (
                            <tr>
                              <td
                                colSpan={9}
                                className="text-center py-8 text-slate-500 italic bg-slate-50"
                              >
                                ${t("haccp_ext.print_no_plans_sys")}
                              </td>
                            </tr>
                          ) : (
                            plans.map((p, idx) => {
                              const pSteps = steps.filter((s) => s.plan_id === p.plan_id);
                              const pCcps = pSteps.filter(
                                (s) =>
                                  s.is_ccp_or_oprp ||
                                  ccps.some(
                                    (c) =>
                                      c.process_step_id === s.step_id || c.plan_id === p.plan_id,
                                  ),
                              );
                              return (
                                <tr key={p.plan_id} className="hover:bg-slate-50/80 transition">
                                  <td className="p-2.5 border-r border-slate-300 text-center">
                                    {idx + 1}
                                  </td>
                                  <td className="p-2.5 border-r border-slate-300 font-mono font-black text-emerald-800">
                                    {p.plan_code}
                                  </td>
                                  <td className="p-2.5 border-r border-slate-300">
                                    <strong className="text-slate-900">{p.plan_name}</strong>
                                  </td>
                                  <td className="p-2.5 border-r border-slate-300">
                                    {p.product_line}
                                  </td>
                                  <td className="p-2.5 border-r border-slate-300">
                                    {p.team_leader}
                                  </td>
                                  <td className="p-2.5 border-r border-slate-300 text-center font-bold">
                                    {t("haccp_ext.pp_steps_short", { count: pSteps.length })}
                                    <span className="text-rose-700 font-black">
                                      {pCcps.length} CCP
                                    </span>
                                  </td>
                                  <td className="p-2.5 border-r border-slate-300 text-center font-bold">
                                    Ver {p.version}
                                  </td>
                                  <td className="p-2.5 border-r border-slate-300 text-center">
                                    {p.effective_date || "15/01/2026"}
                                  </td>
                                  <td className="p-2.5 text-center font-bold">
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                        p.status === "APPROVED" || p.status === "ACTIVE"
                                          ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                          : "bg-amber-100 text-amber-800 border border-amber-300"
                                      }`}
                                    >
                                      {p.status}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* MODE 2: KẾ HOẠCH CHI TIẾT 1 DÂY CHUYỀN (BM-HACCP-01) */}
                {printPlanType === "SINGLE_PLAN" && (
                  <div className="space-y-4">
                    {activePlan ? (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                          <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
                            <span className="text-slate-500 text-[10px] uppercase font-bold block">
                              {t("haccp_ext.pp_lbl_plan_name")}
                            </span>
                            <strong className="text-slate-900 block truncate font-black mt-0.5">
                              {activePlan.plan_name}
                            </strong>
                          </div>
                          <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
                            <span className="text-slate-500 text-[10px] uppercase font-bold block">
                              {t("haccp_ext.pp_lbl_code_ver")}
                            </span>
                            <strong className="text-emerald-800 font-mono block mt-0.5">
                              {activePlan.plan_code} (Ver {activePlan.version})
                            </strong>
                          </div>
                          <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
                            <span className="text-slate-500 text-[10px] uppercase font-bold block">
                              {t("haccp_ext.pp_lbl_line")}
                            </span>
                            <strong className="text-slate-900 block truncate mt-0.5">
                              {activePlan.product_line}
                            </strong>
                          </div>
                          <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
                            <span className="text-slate-500 text-[10px] uppercase font-bold block">
                              {t("haccp_ext.pp_lbl_lead")}
                            </span>
                            <strong className="text-slate-900 block truncate mt-0.5">
                              {activePlan.team_leader}
                            </strong>
                          </div>
                          <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
                            <span className="text-slate-500 text-[10px] uppercase font-bold block">
                              {t("haccp_ext.pp_lbl_approver")}
                            </span>
                            <strong className="text-slate-900 block truncate mt-0.5">
                              {activePlan.approved_by || t("haccp_ext.default_approved_by")}
                            </strong>
                          </div>
                          <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
                            <span className="text-slate-500 text-[10px] uppercase font-bold block">
                              {t("haccp_ext.pp_lbl_eff_date")}
                            </span>
                            <strong className="text-slate-900 block mt-0.5">
                              {activePlan.effective_date || "15/01/2026"}
                            </strong>
                          </div>
                          <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs sm:col-span-2">
                            <span className="text-slate-500 text-[10px] uppercase font-bold block">
                              {t("haccp_ext.pp_lbl_scope")}
                            </span>
                            <span className="text-slate-700 block text-[11px] truncate mt-0.5">
                              {activePlan.scope_description ||
                                t("haccp_ext.pp_default_scope")}
                            </span>
                          </div>
                        </div>

                        <div className="border border-slate-300 rounded-xl overflow-hidden">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="bg-slate-100 font-bold border-b border-slate-300 text-slate-800">
                              <tr>
                                <th className="p-2 border-r border-slate-300 text-center w-20">
                                  {t("haccp_ext.pp_th_ctrl_code")}
                                </th>
                                <th className="p-2 border-r border-slate-300">{t("haccp_ext.print_col_flow_step")}</th>
                                <th className="p-2 border-r border-slate-300 text-center w-16">
                                  {t("haccp_ext.print_col_class")}
                                </th>
                                <th className="p-2 border-r border-slate-300">
                                  {t("haccp_ext.pp_th_hazards")}
                                </th>
                                <th className="p-2 border-r border-slate-300">
                                  {t("haccp_ext.pp_th_cl")}
                                </th>
                                <th className="p-2 border-r border-slate-300">{t("haccp_ext.pp_th_mon")}</th>
                                <th className="p-2 border-r border-slate-300">
                                  {t("haccp_ext.pp_th_capa")}
                                </th>
                                <th className="p-2 text-center w-28">{t("haccp_ext.pp_th_owner")}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                              {planSteps.length === 0 ? (
                                <tr>
                                  <td
                                    colSpan={8}
                                    className="text-center py-8 px-4 text-slate-600 bg-slate-50"
                                  >
                                    <div className="font-bold text-slate-800 text-xs">
                                      {t("haccp_ext.pp_no_steps_title", { code: activePlan.plan_code })}
                                    </div>
                                    <p className="text-[11px] text-slate-500 mt-1 max-w-lg mx-auto">
                                      {t("haccp_ext.pp_no_steps_desc")}
                                    </p>
                                  </td>
                                </tr>
                              ) : (
                                planSteps.map((s) => {
                                  const ccpDef = ccps.find(
                                    (c) =>
                                      c.process_step_id === s.step_id ||
                                      (c.plan_id === activePlan.plan_id &&
                                        c.name?.toLowerCase().includes(s.step_name.toLowerCase())),
                                  );
                                  const stepHazards = hazards.filter(
                                    (h) => h.step_id === s.step_id,
                                  );
                                  const isCCP = s.is_ccp_or_oprp || !!ccpDef;
                                  const classification = isCCP
                                    ? "CCP"
                                    : stepHazards.some((h) => h.classification === "OPRP")
                                      ? "oPRP"
                                      : "PRP";
                                  const code = ccpDef
                                    ? ccpDef.ccp_code
                                    : isCCP
                                      ? `CCP-${String(s.step_number).padStart(2, "0")}`
                                      : `PRP-${String(s.step_number).padStart(2, "0")}`;
                                  const hazardText =
                                    stepHazards.length > 0
                                      ? stepHazards
                                          .map(
                                            (h) =>
                                              `[${h.hazard_type || t("haccp_ext.print_hazard_default_type")}] ${h.hazard_name}`,
                                          )
                                          .join("; ")
                                      : isCCP
                                        ? t("haccp_ext.print_hazard_ccp_fallback")
                                        : t("haccp_ext.print_hazard_prp_fallback");
                                  const limitText =
                                    ccpDef?.critical_limit?.condition_text ||
                                    (isCCP
                                      ? s.description ||
                                        t("haccp_ext.print_cl_ccp_fallback")
                                      : t("haccp_ext.print_cl_prp_fallback"));
                                  const monitoringText = ccpDef?.monitoring_frequency
                                    ? `${ccpDef.monitoring_frequency} (${ccpDef.monitoring_method})`
                                    : isCCP
                                      ? t("haccp_ext.print_mon_ccp_fallback")
                                      : t("haccp_ext.pp_mon_prp_full");
                                  const correctiveText =
                                    ccpDef?.corrective_action_plan ||
                                    (isCCP
                                      ? t("haccp_ext.print_capa_ccp_fallback")
                                      : t("haccp_ext.pp_capa_prp_full"));
                                  const responsibleText =
                                    ccpDef?.responsible_role ||
                                    s.role ||
                                    (isCCP
                                      ? t("haccp_ext.pp_resp_ccp_full")
                                      : t("haccp_ext.pp_resp_prp_full"));

                                  return (
                                    <tr
                                      key={s.step_id}
                                      className={`hover:bg-slate-50 transition ${isCCP ? "bg-rose-50/50" : ""}`}
                                    >
                                      <td className="p-2 font-mono font-black border-r border-slate-300 text-center">
                                        <span
                                          className={isCCP ? "text-rose-700" : "text-emerald-700"}
                                        >
                                          {code}
                                        </span>
                                      </td>
                                      <td className="p-2 border-r border-slate-300 font-bold text-slate-900">
                                        {t("haccp_ext.print_step_prefix")} {s.step_number}: {s.step_name}
                                      </td>
                                      <td className="p-2 border-r border-slate-300 text-center">
                                        <span
                                          className={`px-2 py-0.5 rounded text-[10px] font-black border ${
                                            isCCP
                                              ? "bg-rose-100 text-rose-800 border-rose-300"
                                              : classification === "oPRP"
                                                ? "bg-amber-100 text-amber-800 border-amber-300"
                                                : "bg-emerald-100 text-emerald-800 border-emerald-300"
                                          }`}
                                        >
                                          {classification}
                                        </span>
                                      </td>
                                      <td className="p-2 border-r border-slate-300 text-slate-700">
                                        {hazardText}
                                      </td>
                                      <td className="p-2 font-bold border-r border-slate-300 text-slate-900">
                                        {limitText}
                                      </td>
                                      <td className="p-2 border-r border-slate-300 text-slate-700">
                                        {monitoringText}
                                      </td>
                                      <td className="p-2 border-r border-slate-300 text-slate-700">
                                        {correctiveText}
                                      </td>
                                      <td className="p-2 font-semibold text-center text-slate-800">
                                        {responsibleText}
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>
                        </div>
                      </>
                    ) : (
                      <div className="p-8 text-center text-slate-500 text-xs border border-dashed rounded-xl">
                        {t("haccp_ext.pp_no_plan_display")}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-end pt-2 border-t border-slate-100">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowPrintPlanModal(false)}
                    className="text-xs border-slate-300 text-slate-700 font-semibold"
                  >
                    {t("haccp_ext.btn_close_dialog")}
                  </Button>
                </div>
              </div>
            </div>
          );
        })()}

      {showPrintLogModal &&
        (() => {
          let targetLogs = logs;
          let scopeLogText = t("haccp_ext.print_logs_scope_all");
          if (logFilterPlanId !== "ALL") {
            const p = plans.find((x) => x.plan_id === logFilterPlanId);
            if (p) {
              scopeLogText = t("haccp_ext.print_logs_scope_plan", { code: p.plan_code, name: p.plan_name, line: p.product_line });
              const pStepIds = new Set(
                steps.filter((s) => s.plan_id === p.plan_id).map((s) => s.step_id),
              );
              const pCcpCodes = new Set(
                ccps
                  .filter(
                    (c) =>
                      c.plan_id === p.plan_id ||
                      (c.process_step_id && pStepIds.has(c.process_step_id)),
                  )
                  .map((c) => c.ccp_code),
              );
              targetLogs = logs.filter((l) => Boolean(l.ccp_code && pCcpCodes.has(l.ccp_code)));
            }
          }

          return (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="w-full max-w-4xl bg-white text-slate-900 p-6 sm:p-8 rounded-2xl shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto border border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
                  <div>
                    <h2 className="text-base sm:text-lg font-black uppercase text-slate-900">
                      {t("haccp_ext.print_logs_title")}
                    </h2>
                    <p className="text-xs text-slate-600 font-medium">
                      {t("haccp_ext.pp_logs_sub")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      onClick={handlePrintCCPLogs}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold gap-1.5 shadow-sm"
                    >
                      <FileDown className="w-3.5 h-3.5" /> {t("haccp_ext.btn_export_pdf_file")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowPrintLogModal(false)}
                      className="text-xs border-slate-300 text-slate-700"
                    >
                      {t("haccp_ext.btn_close")}
                    </Button>
                  </div>
                </div>

                {/* Filter bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-700">{t("haccp_ext.pp_filter_by_plan")}</span>
                    <select
                      value={logFilterPlanId}
                      onChange={(e) => setLogFilterPlanId(e.target.value)}
                      className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-900"
                    >
                      <option value="ALL">{t("haccp_ext.pp_all_plans_logs", { count: logs.length })}</option>
                      {plans.map((p) => (
                        <option key={p.plan_id} value={p.plan_id}>
                          {p.plan_code} - {p.plan_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="text-slate-600 font-medium">
                    {t("haccp_ext.pp_scope_short")} <strong className="text-slate-900">{scopeLogText}</strong>
                  </div>
                </div>

                <div className="border border-slate-300 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-100 font-bold border-b border-slate-300 text-slate-800">
                      <tr>
                        <th className="p-2 border-r border-slate-300">{t("haccp_ext.th_log_ccp")}</th>
                        <th className="p-2 border-r border-slate-300">{t("haccp_ext.pp_th_lot")}</th>
                        <th className="p-2 border-r border-slate-300">{t("haccp_ext.pp_th_time")}</th>
                        <th className="p-2 border-r border-slate-300">{t("haccp_ext.pp_th_val")}</th>
                        <th className="p-2 border-r border-slate-300">{t("haccp_ext.pp_th_cl_short")}</th>
                        <th className="p-2 border-r border-slate-300">{t("haccp_ext.print_col_conclusion")}</th>
                        <th className="p-2">{t("haccp_ext.th_log_monitor")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {targetLogs.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="text-center py-8 px-4 text-slate-600 bg-slate-50"
                          >
                            <div className="font-bold text-slate-800 text-xs">
                              {t("haccp_ext.print_no_logs_period")}
                            </div>
                            <p className="text-[11px] text-slate-600 mt-1 max-w-lg mx-auto">
                              {t("haccp_ext.pp_no_logs_hint")}
                            </p>
                          </td>
                        </tr>
                      ) : (
                        targetLogs.map((l) => (
                          <tr key={l.log_id}>
                            <td className="p-2 font-bold border-r border-slate-300 text-rose-700">
                              {l.ccp_code}
                            </td>
                            <td className="p-2 font-mono font-bold border-r border-slate-300 text-slate-900">
                              {l.batch_number}
                            </td>
                            <td className="p-2 border-r border-slate-300 text-slate-600">
                              {l.test_time || t("haccp_ext.print_today")}
                            </td>
                            <td className="p-2 font-bold border-r border-slate-300 text-slate-900">
                              {l.measured_value} {l.unit}
                            </td>
                            <td className="p-2 border-r border-slate-300">
                              {l.critical_limit_text || t("haccp_ext.print_standard_val")}
                            </td>
                            <td className="p-2 font-bold border-r border-slate-300">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                  l.status === "PASS" ||
                                  l.status === "PASSED" ||
                                  l.status === "NORMAL"
                                    ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                    : "bg-rose-100 text-rose-800 border border-rose-300"
                                }`}
                              >
                                {l.status === "PASS" ||
                                l.status === "PASSED" ||
                                l.status === "NORMAL"
                                  ? t("haccp_ext.print_pass_mark")
                                  : t("haccp_ext.print_fail_mark")}
                              </span>
                            </td>
                            <td className="p-2 font-medium text-slate-800">
                              {l.inspector_name || "QC Ca"}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end pt-2 border-t border-slate-100">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowPrintLogModal(false)}
                    className="text-xs border-slate-300 text-slate-700 font-semibold"
                  >
                    {t("haccp_ext.btn_close_dialog")}
                  </Button>
                </div>
              </div>
            </div>
          );
        })()}

      {/* Modal Xác Nhận Xóa Kế Hoạch HACCP */}
      <ConfirmDialog
        isOpen={!!deletingPlan}
        onClose={() => setDeletingPlan(null)}
        onConfirm={() => {
          if (deletingPlan) {
            executeDeletePlan(deletingPlan);
            setDeletingPlan(null);
          }
        }}
        title={t("haccp_ext.del_plan_title")}
        description={t("haccp_ext.del_plan_desc", { code: deletingPlan?.plan_code || "", name: deletingPlan?.plan_name || "" })}
        confirmLabel={t("haccp_ext.del_plan_btn")}
        variant="destructive"
      />

      {/* Modal Xác Nhận Xóa Công Đoạn Lưu Đồ */}
      <ConfirmDialog
        isOpen={!!deletingStep}
        onClose={() => setDeletingStep(null)}
        onConfirm={() => {
          if (deletingStep) {
            executeDeleteStep(deletingStep);
            setDeletingStep(null);
          }
        }}
        title={t("haccp_ext.del_step_title")}
        description={t("haccp_ext.del_step_desc", { num: deletingStep?.step_number || "", name: deletingStep?.step_name || "" })}
        confirmLabel={t("haccp_ext.del_step_btn")}
        variant="destructive"
      />

      {/* Modal Xác Nhận Xóa Điểm CCP / oPRP */}
      <ConfirmDialog
        isOpen={!!deletingCCP}
        onClose={() => setDeletingCCP(null)}
        onConfirm={() => {
          if (deletingCCP) {
            executeDeleteCCP(deletingCCP);
            setDeletingCCP(null);
          }
        }}
        title={t("haccp_ext.del_ccp_title")}
        description={t("haccp_ext.del_ccp_desc", { code: deletingCCP?.ccp_code || "", name: deletingCCP?.name || "" })}
        confirmLabel={t("haccp_ext.del_ccp_btn")}
        variant="destructive"
      />

      {/* Modal Xác Nhận Xóa Mối Nguy */}
      <ConfirmDialog
        isOpen={!!deletingHazard}
        onClose={() => setDeletingHazard(null)}
        onConfirm={() => {
          if (deletingHazard) {
            executeDeleteHazard(deletingHazard);
            setDeletingHazard(null);
          }
        }}
        title={t("haccp_ext.del_hz_title")}
        description={t("haccp_ext.del_hz_desc", { name: deletingHazard?.hazard_name || "" })}
        confirmLabel={t("haccp_ext.del_hz_btn")}
        variant="destructive"
      />

      {/* Module Guide Modal */}
      <ModuleGuideModal module="haccp" isOpen={showGuide} onClose={() => setShowGuide(false)} />

      {/* Workflow & Flowchart Guide Modal */}
      <WorkflowGuideModal isOpen={showWfGuide} onClose={() => setShowWfGuide(false)} />
    </div>
  );
}
