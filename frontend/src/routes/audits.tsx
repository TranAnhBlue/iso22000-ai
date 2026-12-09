import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useMemo } from "react";
import { AppShell } from "@/components/AppShell";
import { PageHeader, AIBadge } from "@/components/PageHeader";
import { PlatformTenantGate } from "@/components/PlatformTenantGate";
import { TenantFormsSection } from "@/components/builder/TenantFormsSection";
import { useTranslation } from "react-i18next";
import i18n from "@/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Plus,
  Printer,
  FileDown,
  RefreshCw,
  Search,
  Sparkles,
  ShieldCheck,
  ShieldAlert,
  Flame,
  GitFork,
  BrainCircuit,
  Award,
  Layers,
  X,
  Calendar,
  Building2,
  User,
  Check,
  TrendingUp,
  GraduationCap,
  ClipboardCheck,
  HeartPulse,
  Thermometer,
  Stethoscope,
  BookOpen,
  UserCheck,
  UserX,
  FileCheck,
  ListOrdered,
  Send,
  Eye,
  Trash2,
  Edit,
  AlertCircle,
  HelpCircle,
} from "lucide-react";
import api from "@/lib/api";
import { initCached, isCached, getCachedApi } from "@/lib/apiCache";
import { normalizeWorkflowForSave, workflowErrorMessage } from "@/lib/workflow";
import { toast } from "sonner";
import logoImg from "/logo.png";
import { printHtml } from "@/lib/print";
import { LOGO_BASE64 } from "@/assets/logoBase64";
// WorkflowBuilder removed per An Giang 8-module scope; Audits uses native state transitions.
type WorkflowTemplateData = any;
import { useOrgData } from "@/lib/departments";
import { EmptyState } from "@/components/EmptyState";
import { ModuleGuideModal } from "@/components/ModuleGuideModal";

export const Route = createFileRoute("/audits")({
  head: () => ({
    meta: [
      { title: i18n.t("audits_ext.meta.title") },
      {
        name: "description",
        content: i18n.t("audits_ext.meta.description"),
      },
      {
        property: "og:title",
        content: i18n.t("audits_ext.meta.ogTitle"),
      },
      {
        property: "og:description",
        content: i18n.t("audits_ext.meta.ogDescription"),
      },
    ],
  }),
  component: () => (
    <AppShell module="audits">
      <PlatformTenantGate moduleKey="audits">
        <div className="space-y-6">
          <AuditManagementPage />
          <TenantFormsSection
            moduleKey="audits"
            title="Biểu Mẫu Đào Tạo & Đánh Giá Nội Bộ"
            description="Hồ sơ đào tạo năng lực và checklist đánh giá nội bộ theo mẫu riêng của doanh nghiệp."
          />
        </div>
      </PlatformTenantGate>
    </AppShell>
  ),
});

// ==================== INTERFACES ====================
interface InternalAudit {
  audit_id: string;
  audit_code: string;
  title: string;
  audit_type: "PERIODIC" | "UNANNOUNCED" | "FOLLOW_UP" | "PRE_CERTIFICATION";
  start_date: string;
  end_date: string;
  lead_auditor_name: string;
  lead_auditor_id?: string;
  auditor_team?: { name: string; role: string; dept: string }[];
  audited_dept: string;
  audited_lead_name?: string;
  scope: string;
  standard_clauses?: string[];
  findings_summary?: string;
  conclusion?: string;
  status: "PLANNED" | "IN_PROGRESS" | "REPORTING" | "COMPLETED" | "CLOSED";
  created_at?: string;
  total_findings?: number;
  conformity_count?: number;
  major_nc_count?: number;
  minor_nc_count?: number;
  ofi_count?: number;
}

interface AuditFinding {
  finding_id: string;
  audit_id: string;
  clause_number: string;
  clause_title: string;
  department: string;
  question: string;
  evidence_reviewed?: string;
  result: "CONFORMITY" | "MAJOR_NC" | "MINOR_NC" | "OFI";
  finding_notes?: string;
  linked_nc_id?: string;
  nc_number?: string;
  nc_status?: string;
  created_at?: string;
}

interface TrainingCourse {
  course_id: string;
  course_code: string;
  title: string;
  category:
    | "ISO_AWARENESS"
    | "HACCP_CCP"
    | "FOOD_HYGIENE_GMP"
    | "ALLERGEN_CONTROL"
    | "EQUIPMENT_OPERATION"
    | "EMERGENCY_RECALL";
  trainer_name: string;
  training_type: "INTERNAL" | "EXTERNAL";
  schedule_date: string;
  duration_hours: number;
  target_dept: string;
  content_summary?: string;
  status: "PLANNED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  created_at?: string;
  total_participants?: number;
  passed_participants?: number;
  avg_score?: number;
}

interface TrainingParticipant {
  participant_id: string;
  course_id: string;
  employee_code: string;
  employee_name: string;
  department: string;
  position?: string;
  attendance_status: "ATTENDED" | "ABSENT" | "EXCUSED";
  pre_test_score?: number;
  post_test_score?: number;
  evaluation_result: "PASSED" | "FAILED" | "RE_TRAINING_REQUIRED";
  certificate_issued: boolean;
  notes?: string;
  created_at?: string;
}

interface TrainingRequest {
  request_id: string;
  request_code: string;
  department: string;
  requested_by: string;
  request_date: string;
  training_topic: string;
  target_audience?: string;
  expected_participants_count: number;
  reason_and_objective: string;
  expected_timeframe?: string;
  estimated_cost: number;
  proposed_trainer?: string;
  approval_status: "PENDING" | "APPROVED" | "REJECTED";
  approved_by?: string;
  approval_date?: string;
  approval_notes?: string;
  created_at?: string;
}

interface TrainingEvaluation {
  evaluation_id: string;
  course_id?: string;
  evaluation_code: string;
  evaluation_date: string;
  evaluator_name: string;
  evaluator_position?: string;
  evaluated_employee_name: string;
  department: string;
  post_training_period: "1_MONTH" | "3_MONTHS" | "6_MONTHS";
  criteria_ratings?: Record<string, any>;
  overall_rating: number;
  is_effective: boolean;
  improvements_observed?: string;
  further_actions_needed?: string;
  reviewed_by?: string;
  created_at?: string;
}

interface HealthDeclaration {
  declaration_id: string;
  employee_code: string;
  employee_name: string;
  department: string;
  shift_date: string;
  shift_name: string;
  symptoms: {
    fever?: boolean;
    cough?: boolean;
    diarrhea?: boolean;
    vomiting?: boolean;
    open_wound?: boolean;
    skin_infection?: boolean;
  };
  body_temperature: number;
  personal_hygiene_check: {
    nails_trimmed?: boolean;
    jewelry_removed?: boolean;
    clean_uniform?: boolean;
  };
  cleared_for_shift: "CLEARED" | "RESTRICTED" | "SUSPENDED";
  supervisor_name: string;
  notes?: string;
  created_at?: string;
}

interface AuditStats {
  total_audits: number;
  completed_audits: number;
  in_progress_audits: number;
  planned_audits: number;
  total_findings: number;
  major_nc_count: number;
  minor_nc_count: number;
  ofi_count: number;
  conformity_rate: number;
  total_courses: number;
  completed_courses: number;
  total_learners: number;
  passed_rate: number;
  total_health_declarations: number;
  today_cleared_count: number;
  today_suspended_count: number;
}

// ==================== MAIN COMPONENT ====================
function AuditManagementPage() {
  const { t } = useTranslation();
  const { departments, users, userNames } = useOrgData();
  const [activeTab, setActiveTab] = useState<"audits" | "training" | "health" | "ai_studio">(
    "audits",
  );
  const [showGuide, setShowGuide] = useState(false);
  const [stats, setStats] = useState<AuditStats>({
    total_audits: 0,
    completed_audits: 0,
    in_progress_audits: 0,
    planned_audits: 0,
    total_findings: 0,
    major_nc_count: 0,
    minor_nc_count: 0,
    ofi_count: 0,
    conformity_rate: 100.0,
    total_courses: 0,
    completed_courses: 0,
    total_learners: 0,
    passed_rate: 100.0,
    total_health_declarations: 0,
    today_cleared_count: 0,
    today_suspended_count: 0,
  });

  const [audits, setAudits] = useState<InternalAudit[]>(() => initCached("/audits/audits", []));
  const [selectedAudit, setSelectedAudit] = useState<InternalAudit | null>(() => {
    const cached = getCachedApi<InternalAudit[]>("/audits/audits");
    return cached && cached.length > 0 ? cached[0] : null;
  });
  const [findings, setFindings] = useState<AuditFinding[]>([]);
  const [courses, setCourses] = useState<TrainingCourse[]>(() =>
    initCached("/audits/training/courses", []),
  );
  const [selectedCourse, setSelectedCourse] = useState<TrainingCourse | null>(() => {
    const cached = getCachedApi<TrainingCourse[]>("/audits/training/courses");
    return cached && cached.length > 0 ? cached[0] : null;
  });
  const [participants, setParticipants] = useState<TrainingParticipant[]>([]);
  const [healthLogs, setHealthLogs] = useState<HealthDeclaration[]>(() =>
    initCached("/audits/health-declarations", []),
  );
  const [loading, setLoading] = useState(() => !isCached("/audits/audits"));

  // Training sub-tabs and records
  const [trainingSubTab, setTrainingSubTab] = useState<"courses" | "requests" | "evaluations">(
    "courses",
  );
  const [trainingRequests, setTrainingRequests] = useState<TrainingRequest[]>(() =>
    initCached("/audits/training/requests", []),
  );
  const [trainingEvaluations, setTrainingEvaluations] = useState<TrainingEvaluation[]>(() =>
    initCached("/audits/training/evaluations", []),
  );

  // Request Filters & Modal
  const [requestSearch, setRequestSearch] = useState("");
  const [requestStatusFilter, setRequestStatusFilter] = useState("ALL");
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [editingRequest, setEditingRequest] = useState<TrainingRequest | null>(null);
  const [requestForm, setRequestForm] = useState({
    request_code: "",
    department: "Phòng Quản Lý Chất Lượng (QA)",
    requested_by: "Trần Thị QA",
    request_date: new Date().toISOString().split("T")[0],
    training_topic: "Cập nhật tiêu chuẩn FSSC 22000 Version 6.0 & Giám sát dị nguyên",
    target_audience: "Đội HACCP, KCS, Trưởng ca sản xuất",
    expected_participants_count: 12,
    reason_and_objective:
      "Nâng cao năng lực nhận diện rủi ro chéo dị nguyên và đáp ứng yêu cầu khách hàng xuất khẩu",
    expected_timeframe: "Tháng 04/2026 (2 ngày)",
    estimated_cost: 15000000,
    proposed_trainer: "Viện Đào Tạo Tiêu Chuẩn Chất Lượng",
    approval_status: "PENDING" as "PENDING" | "APPROVED" | "REJECTED",
    approved_by: "",
    approval_notes: "",
  });

  // Evaluation Filters & Modal
  const [evalSearch, setEvalSearch] = useState("");
  const [evalEffectiveFilter, setEvalEffectiveFilter] = useState("ALL");
  const [showEvalModal, setShowEvalModal] = useState(false);
  const [editingEvaluation, setEditingEvaluation] = useState<TrainingEvaluation | null>(null);
  const [evalForm, setEvalForm] = useState({
    course_id: "" as any,
    evaluation_code: "",
    evaluation_date: new Date().toISOString().split("T")[0],
    evaluator_name: "Lê Văn Trưởng Xưởng",
    evaluator_position: "Trưởng Xưởng Chế Biến",
    evaluator_title: "Trưởng Xưởng Chế Biến",
    employee_code: "NV-001",
    evaluated_employee_name: "Nguyễn Văn Kiểm",
    department: "Tổ Sơ Chế & Rửa",
    post_training_period: "1_MONTH" as "1_MONTH" | "3_MONTHS" | "6_MONTHS",
    criteria_ratings_str: JSON.stringify(
      {
        work_quality: 5,
        compliance_sop: 5,
        problem_handling: 4,
        hygiene_discipline: 5,
      },
      null,
      2,
    ),
    overall_rating: 4.8,
    is_effective: true,
    improvements_observed:
      "Thao tác gọt vỏ, phân loại nguyên liệu chuẩn xác; tuân thủ quy định thay găng tay đúng tần suất.",
    further_actions_needed: "Duy trì giám sát chéo giữa các ca sản xuất",
    reviewed_by: "Ban Giám Đốc",
  });

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [auditTypeFilter, setAuditTypeFilter] = useState("ALL");
  const [auditStatusFilter, setAuditStatusFilter] = useState("ALL");
  const [courseCatFilter, setCourseCatFilter] = useState("ALL");
  const [healthStatusFilter, setHealthStatusFilter] = useState("ALL");

  const filteredRequests = useMemo(() => {
    return trainingRequests.filter((req) => {
      const matchSearch =
        req.request_code.toLowerCase().includes(requestSearch.toLowerCase()) ||
        req.training_topic.toLowerCase().includes(requestSearch.toLowerCase()) ||
        req.department.toLowerCase().includes(requestSearch.toLowerCase()) ||
        req.requested_by.toLowerCase().includes(requestSearch.toLowerCase());
      const matchStatus =
        requestStatusFilter === "ALL" || req.approval_status === requestStatusFilter;
      return matchSearch && matchStatus;
    });
  }, [trainingRequests, requestSearch, requestStatusFilter]);

  const filteredEvaluations = useMemo(() => {
    return trainingEvaluations.filter((ev) => {
      const matchSearch =
        ev.evaluation_code.toLowerCase().includes(evalSearch.toLowerCase()) ||
        ev.evaluated_employee_name.toLowerCase().includes(evalSearch.toLowerCase()) ||
        ev.department.toLowerCase().includes(evalSearch.toLowerCase()) ||
        ev.evaluator_name.toLowerCase().includes(evalSearch.toLowerCase());
      const matchEff =
        evalEffectiveFilter === "ALL" ||
        (evalEffectiveFilter === "EFFECTIVE" && ev.is_effective) ||
        (evalEffectiveFilter === "NOT_EFFECTIVE" && !ev.is_effective);
      return matchSearch && matchEff;
    });
  }, [trainingEvaluations, evalSearch, evalEffectiveFilter]);

  // Modals
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [editingAudit, setEditingAudit] = useState<InternalAudit | null>(null);
  const [auditForm, setAuditForm] = useState({
    audit_code: "",
    title: "",
    audit_type: "PERIODIC",
    start_date: new Date().toISOString().split("T")[0],
    end_date: new Date().toISOString().split("T")[0],
    lead_auditor_name: "ThS. Nguyễn Văn An (Lead Auditor)",
    audited_dept: "Phòng Sản Xuất & Chế Biến",
    audited_lead_name: "Quản Đốc Xưởng",
    scope: "Toàn bộ chu trình từ tiếp nhận nguyên liệu đến lưu kho thành phẩm.",
    findings_summary: "",
    conclusion: "",
    status: "PLANNED",
  });

  const [showFindingModal, setShowFindingModal] = useState(false);
  const [findingForm, setFindingForm] = useState({
    clause_number: "8.2.4",
    clause_title: "Bố trí mặt bằng & Kiểm soát vệ sinh PRP",
    department: "Xưởng Sơ Chế",
    question: "Tình trạng bề mặt bàn chế biến có sạch sẽ và khử trùng đúng tần suất không?",
    evidence_reviewed: "Biên bản kiểm tra đầu ca và mẫu test nhanh vi sinh bề mặt.",
    result: "CONFORMITY",
    finding_notes: "",
  });

  const [showCourseModal, setShowCourseModal] = useState(false);
  const [courseForm, setCourseForm] = useState({
    course_code: "",
    title: "",
    category: "HACCP_CCP",
    trainer_name: "ThS. Nguyễn Văn An",
    training_type: "INTERNAL",
    schedule_date: new Date().toISOString().split("T")[0],
    duration_hours: 4.0,
    target_dept: "Phòng Sản Xuất & QA",
    content_summary: "",
    status: "PLANNED",
  });

  const [showParticipantModal, setShowParticipantModal] = useState(false);
  const [participantForm, setParticipantForm] = useState({
    employee_code: "NV-0101",
    employee_name: "Nguyễn Văn A",
    department: "Xưởng Chế Biến",
    position: "Công nhân vận hành",
    attendance_status: "ATTENDED",
    pre_test_score: 50.0,
    post_test_score: 85.0,
    evaluation_result: "PASSED",
    certificate_issued: true,
    notes: "",
  });

  const [showHealthModal, setShowHealthModal] = useState(false);
  const [healthForm, setHealthForm] = useState({
    employee_code: "NV-0102",
    employee_name: "Phạm Văn Dũng",
    department: "Xưởng Sản Xuất",
    shift_date: new Date().toISOString().split("T")[0],
    shift_name: "Ca Sáng",
    body_temperature: 36.5,
    symptoms: {
      fever: false,
      cough: false,
      diarrhea: false,
      vomiting: false,
      open_wound: false,
      skin_infection: false,
    },
    personal_hygiene_check: {
      nails_trimmed: true,
      jewelry_removed: true,
      clean_uniform: true,
    },
    cleared_for_shift: "CLEARED",
    supervisor_name: "Y tế Ca: Nguyễn Thị Lan",
    notes: "",
  });

  // Print Modals
  const [showPrintAuditModal, setShowPrintAuditModal] = useState(false);
  const [showPrintTrainModal, setShowPrintTrainModal] = useState(false);
  const [showPrintHealthModal, setShowPrintHealthModal] = useState(false);

  // Workflow Modal
  const [showWorkflowModal, setShowWorkflowModal] = useState(false);
  const [workflowTemplate, setWorkflowTemplate] = useState<WorkflowTemplateData | null>(null);

  // AI Studio State
  const [aiTopic, setAiTopic] = useState("8.5 HACCP");
  const [aiChecklistResult, setAiChecklistResult] = useState<any>(null);
  const [aiFindingText, setAiFindingText] = useState("");
  const [aiEvalResult, setAiEvalResult] = useState<any>(null);
  const [aiQuizTopic, setAiQuizTopic] = useState("HACCP & 7 Nguyên Tắc");
  const [aiQuizResult, setAiQuizResult] = useState<any>(null);
  const [aiHealthRiskResult, setAiHealthRiskResult] = useState<any>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Load Data
  const fetchData = async () => {
    try {
      setLoading(true);
      const [statsRes, auditsRes, coursesRes, healthRes, requestsRes, evaluationsRes] =
        await Promise.all([
          api.get("/audits/stats"),
          api.get("/audits/audits"),
          api.get("/audits/training/courses"),
          api.get("/audits/health-declarations"),
          api.get("/audits/training/requests"),
          api.get("/audits/training/evaluations"),
        ]);
      setStats(statsRes.data);
      setAudits(auditsRes.data);
      setCourses(coursesRes.data);
      setHealthLogs(healthRes.data);
      setTrainingRequests(requestsRes.data || []);
      setTrainingEvaluations(evaluationsRes.data || []);

      if (auditsRes.data.length > 0 && !selectedAudit) {
        setSelectedAudit(auditsRes.data[0]);
        loadFindings(auditsRes.data[0].audit_id);
      }
      if (coursesRes.data.length > 0 && !selectedCourse) {
        setSelectedCourse(coursesRes.data[0]);
        loadParticipants(coursesRes.data[0].course_id);
      }
    } catch (err: any) {
      console.error("Error loading Audits data:", err);
      toast.error(
        t("audits_ext.toast.loadError", { error: err.response?.data?.detail || err.message }),
      );
    } finally {
      setLoading(false);
    }
  };

  const loadFindings = async (auditId: string) => {
    try {
      const res = await api.get(`/audits/audits/${auditId}/findings`);
      setFindings(res.data);
    } catch (err: any) {
      toast.error(
        t("audits_ext.toast.loadFindingsError", {
          error: err.response?.data?.detail || err.message,
        }),
      );
    }
  };

  const loadParticipants = async (courseId: string) => {
    try {
      const res = await api.get(`/audits/training/courses/${courseId}/participants`);
      setParticipants(res.data);
    } catch (err: any) {
      toast.error(
        t("audits_ext.toast.loadParticipantsError", {
          error: err.response?.data?.detail || err.message,
        }),
      );
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Filtered lists
  const filteredAudits = audits.filter((a) => {
    const matchSearch =
      !searchQuery ||
      a.audit_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.audited_dept.toLowerCase().includes(searchQuery.toLowerCase());
    const matchType = auditTypeFilter === "ALL" || a.audit_type === auditTypeFilter;
    const matchStatus = auditStatusFilter === "ALL" || a.status === auditStatusFilter;
    return matchSearch && matchType && matchStatus;
  });

  const filteredCourses = courses.filter((c) => {
    const matchSearch =
      !searchQuery ||
      c.course_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.title.toLowerCase().includes(searchQuery.toLowerCase());
    const matchCat = courseCatFilter === "ALL" || c.category === courseCatFilter;
    return matchSearch && matchCat;
  });

  const filteredHealth = healthLogs.filter((h) => {
    const matchSearch =
      !searchQuery ||
      h.employee_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      h.employee_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      h.department.toLowerCase().includes(searchQuery.toLowerCase());
    const matchStatus = healthStatusFilter === "ALL" || h.cleared_for_shift === healthStatusFilter;
    return matchSearch && matchStatus;
  });

  // Convert Finding to NC
  const handleConvertToNC = async (findingId: string) => {
    try {
      const res = await api.post(`/audits/findings/${findingId}/convert-to-nc`);
      toast.success(res.data.message || t("audits_ext.toast.convertNcSuccess"));
      if (selectedAudit) loadFindings(selectedAudit.audit_id);
      fetchData();
    } catch (err: any) {
      toast.error(
        t("audits_ext.toast.convertNcError", { error: err.response?.data?.detail || err.message }),
      );
    }
  };

  // Open Audit Process Guide
  const handleOpenWorkflow = async () => {
    setWorkflowTemplate({
      module: "INTERNAL_AUDIT",
      code: "WF-AUDIT-4STEPS",
      title: t("audits_ext.workflow.title"),
      description: t("audits_ext.workflow.description"),
      version: "1.0",
    });
    setShowWorkflowModal(true);
  };

  // AI Actions
  const handleGenerateChecklist = async () => {
    try {
      setAiLoading(true);
      const res = await api.post("/audits/ai/generate-checklist", { clause_or_dept: aiTopic });
      setAiChecklistResult(res.data);
      toast.success(t("audits_ext.toast.aiChecklistSuccess"));
    } catch (err: any) {
      toast.error(
        t("audits_ext.toast.aiChecklistError", {
          error: err.response?.data?.detail || err.message,
        }),
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleEvaluateFinding = async () => {
    if (!aiFindingText.trim()) {
      toast.error(t("audits_ext.toast.aiFindingRequired"));
      return;
    }
    try {
      setAiLoading(true);
      const res = await api.post("/audits/ai/evaluate-finding", { finding_text: aiFindingText });
      setAiEvalResult(res.data);
      toast.success(t("audits_ext.toast.aiEvalSuccess"));
    } catch (err: any) {
      toast.error(
        t("audits_ext.toast.aiEvalError", { error: err.response?.data?.detail || err.message }),
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleGenerateQuiz = async () => {
    try {
      setAiLoading(true);
      const res = await api.post("/audits/ai/generate-quiz", { topic: aiQuizTopic });
      setAiQuizResult(res.data);
      toast.success(t("audits_ext.toast.aiQuizSuccess"));
    } catch (err: any) {
      toast.error(
        t("audits_ext.toast.aiQuizError", { error: err.response?.data?.detail || err.message }),
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleScanHealthRisk = async () => {
    try {
      setAiLoading(true);
      const res = await api.post("/audits/ai/scan-health-risk", {});
      setAiHealthRiskResult(res.data);
      toast.success(t("audits_ext.toast.aiHealthSuccess"));
    } catch (err: any) {
      toast.error(
        t("audits_ext.toast.aiHealthError", { error: err.response?.data?.detail || err.message }),
      );
    } finally {
      setAiLoading(false);
    }
  };

  // ==================== TRIGGER PRINT FUNCTIONS ====================
  const triggerPrintAuditReport = (audit: InternalAudit, list: AuditFinding[]) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const rowsHtml =
      list.length === 0
        ? `<tr><td colspan="5" style="text-align: center; padding: 14px; font-weight: bold; color: #047857; background: #f0fdf4;">${t("audits_ext.print.audit.allConformity")}</td></tr>`
        : list
            .map(
              (f, idx) => `
        <tr>
          <td style="text-align: center; font-family: monospace; font-weight: bold;">${idx + 1}</td>
          <td style="text-align: center; font-weight: bold; font-family: monospace;">${t("audits_ext.auditTab.clausePrefix", { clause: f.clause_number })}</td>
          <td><b>${f.clause_title}</b><br/><span style="color: #334155;">${f.question}</span></td>
          <td style="text-align: center; font-weight: 800; font-size: 11px;">
            ${
              f.result === "MAJOR_NC"
                ? '<span style="color: #b91c1c; background: #fee2e2; padding: 3px 8px; border-radius: 4px; border: 1px solid #fca5a5;">MAJOR NC</span>'
                : f.result === "MINOR_NC"
                  ? '<span style="color: #b45309; background: #fef3c7; padding: 3px 8px; border-radius: 4px; border: 1px solid #fcd34d;">MINOR NC</span>'
                  : f.result === "OFI"
                    ? '<span style="color: #1d4ed8; background: #dbeafe; padding: 3px 8px; border-radius: 4px; border: 1px solid #93c5fd;">OFI</span>'
                    : `<span style="color: #047857; background: #d1fae5; padding: 3px 8px; border-radius: 4px; border: 1px solid #6ee7b7;">${t("audits_ext.print.audit.resultConformity")}</span>`
            }
          </td>
          <td style="font-size: 11px; line-height: 1.4;">
            ${f.finding_notes ? `<b>${t("audits_ext.print.audit.printDeviation")}</b> ${f.finding_notes}<br/>` : ""}
            ${f.evidence_reviewed ? `<span style="color: #64748b;"><b>${t("audits_ext.print.audit.evidencePrefix")}</b> ${f.evidence_reviewed}</span>` : "--"}
          </td>
        </tr>
      `,
            )
            .join("");

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>BM-AUDIT-01 - Báo Cáo ĐGNB [${audit.audit_code}]</title>
        <meta charset="utf-8" />
        <style>
          @page { size: A4 portrait; margin: 12mm 15mm; }
          body { font-family: 'Times New Roman', Times, serif; padding: 8px; color: #111; line-height: 1.45; font-size: 13px; background: #fff; }
          .header-table { width: 100%; border: 2px solid #0f172a; border-collapse: collapse; margin-bottom: 14px; }
          .header-table td { border: 1px solid #0f172a; padding: 8px 10px; vertical-align: middle; }
          .logo-box { width: 25%; text-align: center; background-color: #f8fafc; }
          .logo-title { font-size: 13px; font-weight: 900; color: #047857; letter-spacing: 0.5px; }
          .logo-sub { font-size: 9.5px; color: #475569; font-weight: 700; text-transform: uppercase; }
          .title-box { width: 50%; text-align: center; }
          .title-main { font-size: 14px; font-weight: 900; color: #0f172a; text-transform: uppercase; margin-top: 3px; }
          .meta-box { width: 25%; font-size: 10.5px; background-color: #f8fafc; line-height: 1.4; }
          .doc-title { text-align: center; margin-bottom: 14px; }
          .doc-title h2 { margin: 0; font-size: 16px; font-weight: 900; text-transform: uppercase; color: #0f172a; }
          .doc-title p { margin: 4px 0 0; font-size: 12px; color: #475569; font-style: italic; }
          table.data-table { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 12px; }
          table.data-table th, table.data-table td { border: 1px solid #0f172a; padding: 6px 8px; text-align: left; vertical-align: middle; }
          table.data-table th { background-color: #f1f5f9; font-weight: bold; text-align: center; }
          .info-table { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 12px; background-color: #f8fafc; }
          .info-table td { border: 1px solid #cbd5e1; padding: 6px 10px; }
          .sig-box { display: flex; justify-content: space-between; margin-top: 24px; page-break-inside: avoid; }
          .sig-col { width: 32%; text-align: center; font-size: 11.5px; line-height: 1.35; }
          .footer-note { margin-top: 24px; border-top: 1px dashed #cbd5e1; padding-top: 6px; font-size: 9.5px; color: #64748b; text-align: center; }
        </style>
      </head>
      <body>
        <table class="header-table">
          <tr>
            <td class="logo-box">
              <img src="${LOGO_BASE64}" style="height: 48px; width: auto; object-fit: contain; margin-bottom: 2px;" /><br/>
              <span class="logo-title">WCERT FSMS</span><br/>
              <span class="logo-sub">Food Safety Management</span>
            </td>
            <td class="title-box">
              <div style="font-size: 11px; font-weight: bold; color: #334155;">${t("audits_ext.print.companyName")}</div>
              <div class="title-main">${t("audits_ext.print.audit.printDocTitle")}</div>
              <div style="font-size: 11px; font-style: italic; color: #475569; margin-top: 2px;">ISO 22000:2018</div>
            </td>
            <td class="meta-box">
              <b>${t("audits_ext.print.audit.printFormCodeLabel")}</b> BM-AUDIT-01<br/>
              <b>${t("audits_ext.print.audit.printAuditCodeLabel")}</b> <span style="font-weight: bold; color: #1e40af;">${audit.audit_code}</span><br/>
              <b>${t("audits_ext.print.audit.printIssueDateLabel")}</b> ${audit.start_date}<br/>
              <b>${t("audits_ext.print.audit.printIssueNoLabel")}</b> 01 / 2026
            </td>
          </tr>
        </table>

        <div class="doc-title">
          <h2>${t("audits_ext.print.audit.docTitle")}</h2>
          <p>${audit.title}</p>
        </div>

        <table class="info-table">
          <tr>
            <td style="width: 50%;"><b>${t("audits_ext.print.audit.deptAudited")}</b> ${audit.audited_dept}</td>
            <td style="width: 50%;"><b>${t("audits_ext.print.audit.leadAuditor")}</b> ${audit.lead_auditor_name}</td>
          </tr>
          <tr>
            <td><b>${t("audits_ext.print.audit.period")}</b> ${audit.start_date} ~ ${audit.end_date}</td>
            <td><b>${t("audits_ext.print.audit.type")}</b> ${audit.audit_type === "PERIODIC" ? t("audits_ext.print.audit.typePeriodic") : audit.audit_type === "UNANNOUNCED" ? t("audits_ext.print.audit.typeUnannounced") : audit.audit_type === "PRE_CERTIFICATION" ? t("audits_ext.print.audit.typePreCert") : t("audits_ext.print.audit.typeFollowUp")}</td>
          </tr>
          <tr>
            <td colspan="2"><b>${t("audits_ext.print.audit.scope")}</b> ${audit.scope || t("audits_ext.print.audit.printDefaultScope")}</td>
          </tr>
        </table>

        <div style="font-weight: bold; font-size: 12px; text-transform: uppercase; margin-bottom: 6px; color: #0f172a;">
          ${t("audits_ext.print.audit.printChecklistHdr")}
        </div>

        <table class="data-table">
          <thead>
            <tr>
              <th style="width: 35px;">${t("audits_ext.print.audit.colStt")}</th>
              <th style="width: 75px;">${t("audits_ext.print.audit.colClause")}</th>
              <th>${t("audits_ext.print.audit.colQuestion")}</th>
              <th style="width: 95px;">${t("audits_ext.print.audit.colResult")}</th>
              <th style="width: 180px;">${t("audits_ext.print.audit.colNotes")}</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="sig-box">
          <div class="sig-col">
             <b>${t("audits_ext.print.audit.sigDeptRep")}</b><br/>
             <i>${t("audits_ext.print.audit.sigSignName")}</i><br/><br/><br/><br/>
             <b>${audit.audited_lead_name || "Quản Đốc Phân Xưởng"}</b><br/>
             <span style="font-size: 10px; color: #64748b;">${t("audits_ext.print.audit.printAuditeeSub")}</span>
          </div>
          <div class="sig-col">
             <b>${t("audits_ext.print.audit.sigLeadAuditor")}</b><br/>
             <i>${t("audits_ext.print.audit.sigSignName")}</i><br/><br/><br/><br/>
             <b>${audit.lead_auditor_name}</b><br/>
             <span style="font-size: 10px; color: #64748b;">Lead Auditor</span>
          </div>
          <div class="sig-col">
             <b>${t("audits_ext.print.audit.sigDirector")}</b><br/>
             <i>${t("audits_ext.print.audit.sigStamp")}</i><br/><br/><br/><br/>
             <b>${t("audits_ext.print.audit.printDirectorName")}</b><br/>
             <span style="font-size: 10px; color: #64748b;">${t("audits_ext.print.audit.printDirectorSub")}</span>
          </div>
        </div>

        <div class="footer-note">
          ${t("audits_ext.print.footerNote")}
        </div>
      </body>
      </html>
    `;
    printHtml(htmlContent);
  };

  const triggerPrintTrainingRecord = (course: TrainingCourse, list: TrainingParticipant[]) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const rowsHtml =
      list.length === 0
        ? `<tr><td colspan="8" style="text-align: center; padding: 14px; color: #475569; font-style: italic; background: #f8fafc;">${t("audits_ext.print.train.noParticipants")}</td></tr>`
        : list
            .map(
              (p, idx) => `
        <tr>
          <td style="text-align: center; font-family: monospace;">${idx + 1}</td>
          <td style="text-align: center; font-family: monospace; font-weight: bold;">${p.employee_code}</td>
          <td style="font-weight: bold;">${p.employee_name}</td>
          <td>${p.department}</td>
          <td style="text-align: center; font-family: monospace;">${p.pre_test_score !== null ? `${p.pre_test_score}` : "--"}</td>
          <td style="text-align: center; font-family: monospace; font-weight: bold; color: #7e22ce;">${p.post_test_score !== null ? `${p.post_test_score}` : "--"}</td>
          <td style="text-align: center; font-weight: bold;">
            ${p.evaluation_result === "PASSED" ? `<span style="color: #047857; background: #d1fae5; padding: 2px 6px; border-radius: 4px;">${t("audits_ext.print.train.passed")}</span>` : `<span style="color: #b91c1c; background: #fee2e2; padding: 2px 6px; border-radius: 4px;">${t("audits_ext.print.train.failed")}</span>`}
          </td>
          <td style="text-align: center;">${p.certificate_issued ? `<span style="color: #047857; font-weight: bold;">${t("audits_ext.print.train.certYes")}</span>` : `<span style="color: #94a3b8;">${t("audits_ext.print.train.certNo")}</span>`}</td>
        </tr>
      `,
            )
            .join("");

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>BM-TRAIN-02 - Biên Bản Đào Tạo [${course.course_code}]</title>
        <meta charset="utf-8" />
        <style>
          @page { size: A4 portrait; margin: 12mm 15mm; }
          body { font-family: 'Times New Roman', Times, serif; padding: 8px; color: #111; line-height: 1.45; font-size: 13px; background: #fff; }
          .header-table { width: 100%; border: 2px solid #0f172a; border-collapse: collapse; margin-bottom: 14px; }
          .header-table td { border: 1px solid #0f172a; padding: 8px 10px; vertical-align: middle; }
          .logo-box { width: 25%; text-align: center; background-color: #f8fafc; }
          .logo-title { font-size: 13px; font-weight: 900; color: #7e22ce; letter-spacing: 0.5px; }
          .logo-sub { font-size: 9.5px; color: #475569; font-weight: 700; text-transform: uppercase; }
          .title-box { width: 50%; text-align: center; }
          .title-main { font-size: 14px; font-weight: 900; color: #0f172a; text-transform: uppercase; margin-top: 3px; }
          .meta-box { width: 25%; font-size: 10.5px; background-color: #f8fafc; line-height: 1.4; }
          .doc-title { text-align: center; margin-bottom: 14px; }
          .doc-title h2 { margin: 0; font-size: 16px; font-weight: 900; text-transform: uppercase; color: #0f172a; }
          .doc-title p { margin: 4px 0 0; font-size: 12px; color: #475569; font-style: italic; }
          table.data-table { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 12px; }
          table.data-table th, table.data-table td { border: 1px solid #0f172a; padding: 6px 8px; text-align: left; vertical-align: middle; }
          table.data-table th { background-color: #f1f5f9; font-weight: bold; text-align: center; }
          .info-table { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 12px; background-color: #f8fafc; }
          .info-table td { border: 1px solid #cbd5e1; padding: 6px 10px; }
          .sig-box { display: flex; justify-content: space-between; margin-top: 24px; page-break-inside: avoid; }
          .sig-col { width: 48%; text-align: center; font-size: 12px; line-height: 1.35; }
          .footer-note { margin-top: 24px; border-top: 1px dashed #cbd5e1; padding-top: 6px; font-size: 9.5px; color: #64748b; text-align: center; }
        </style>
      </head>
      <body>
        <table class="header-table">
          <tr>
            <td class="logo-box">
              <img src="${LOGO_BASE64}" style="height: 48px; width: auto; object-fit: contain; margin-bottom: 2px;" /><br/>
              <span class="logo-title">WCERT FSMS</span><br/>
              <span class="logo-sub">Human Resource & Training</span>
            </td>
            <td class="title-box">
              <div style="font-size: 11px; font-weight: bold; color: #334155;">${t("audits_ext.print.companyName")}</div>
              <div class="title-main">${t("audits_ext.print.train.printDocTitle")}</div>
              <div style="font-size: 11px; font-style: italic; color: #475569; margin-top: 2px;">ISO 22000:2018</div>
            </td>
            <td class="meta-box">
              <b>${t("audits_ext.print.audit.printFormCodeLabel")}</b> BM-TRAIN-02<br/>
              <b>${t("audits_ext.print.train.codeLabel")}</b> <span style="font-weight: bold; color: #7e22ce;">${course.course_code}</span><br/>
              <b>${t("audits_ext.print.train.scheduleLabel")}</b> ${course.schedule_date}<br/>
              <b>${t("audits_ext.modals.course.durationLabel")}:</b> ${course.duration_hours} ${t("audits_ext.print.train.hoursUnit")}
            </td>
          </tr>
        </table>

        <div class="doc-title">
          <h2>${t("audits_ext.print.train.docTitle")}</h2>
          <p>${course.title}</p>
        </div>

        <table class="info-table">
          <tr>
            <td style="width: 50%;"><b>${t("audits_ext.print.train.trainerLabel")}</b> ${course.trainer_name}</td>
            <td style="width: 50%;"><b>${t("audits_ext.print.train.typeLabel")}</b> ${course.training_type === "INTERNAL" ? t("audits_ext.trainingTab.typeInternal") : t("audits_ext.trainingTab.typeExternal")}</td>
          </tr>
          <tr>
            <td><b>${t("audits_ext.print.train.audienceLabel")}</b> ${course.target_dept}</td>
            <td><b>${t("audits_ext.print.train.printTotalLearners")}</b> ${list.length} ${t("audits_ext.print.train.printPeopleUnit")}</td>
          </tr>
          <tr>
            <td colspan="2"><b>${t("audits_ext.print.train.printSummaryLabel")}</b> ${course.content_summary || t("audits_ext.print.train.printDefaultSummary")}</td>
          </tr>
        </table>

        <div style="font-weight: bold; font-size: 12px; text-transform: uppercase; margin-bottom: 6px; color: #0f172a;">
          ${t("audits_ext.print.train.tableTitle")}
        </div>

        <table class="data-table">
          <thead>
            <tr>
              <th style="width: 35px;">${t("audits_ext.print.train.colStt")}</th>
              <th style="width: 75px;">${t("audits_ext.print.train.colEmpCode")}</th>
              <th>${t("audits_ext.print.train.colEmpNameFull")}</th>
              <th style="width: 140px;">${t("audits_ext.print.train.colDept")}</th>
              <th style="width: 65px;">${t("audits_ext.print.train.colPre")}</th>
              <th style="width: 65px;">${t("audits_ext.print.train.colPost")}</th>
              <th style="width: 80px;">${t("audits_ext.print.train.colResult")}</th>
              <th style="width: 80px;">${t("audits_ext.print.train.colCert")}</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="sig-box">
          <div class="sig-col">
             <b>${t("audits_ext.print.train.sigTrainer")}</b><br/>
             <i>${t("audits_ext.print.audit.sigSignName")}</i><br/><br/><br/><br/>
             <b>${course.trainer_name}</b><br/>
             <span style="font-size: 10px; color: #64748b;">${t("audits_ext.print.train.printTrainerSub")}</span>
          </div>
          <div class="sig-col">
             <b>${t("audits_ext.print.train.sigHrQa")}</b><br/>
             <i>${t("audits_ext.print.train.sigSignConfirm")}</i><br/><br/><br/><br/>
             <b>${t("audits_ext.print.train.printHrQaName")}</b><br/>
             <span style="font-size: 10px; color: #64748b;">${t("audits_ext.print.train.printHrQaSub")}</span>
          </div>
        </div>

        <div class="footer-note">
          ${t("audits_ext.print.footerNote")}
        </div>
      </body>
      </html>
    `;
    printHtml(htmlContent);
  };

  const triggerPrintTrainingRequest = (req: TrainingRequest) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>BM01-QTĐT - Phiếu Đề Xuất Đào Tạo [${req.request_code}]</title>
        <meta charset="utf-8" />
        <style>
          @page { size: A4 portrait; margin: 15mm; }
          body { font-family: 'Times New Roman', Times, serif; padding: 8px; color: #111; line-height: 1.5; font-size: 13px; background: #fff; }
          .header-table { width: 100%; border: 2px solid #0f172a; border-collapse: collapse; margin-bottom: 16px; }
          .header-table td { border: 1px solid #0f172a; padding: 8px 10px; vertical-align: middle; }
          .logo-box { width: 25%; text-align: center; background-color: #f8fafc; }
          .title-box { width: 50%; text-align: center; }
          .title-main { font-size: 14px; font-weight: 900; color: #0f172a; text-transform: uppercase; margin-top: 3px; }
          .meta-box { width: 25%; font-size: 11px; background-color: #f8fafc; line-height: 1.4; }
          .doc-title { text-align: center; margin-bottom: 16px; }
          .doc-title h2 { margin: 0; font-size: 16px; font-weight: 900; text-transform: uppercase; color: #0f172a; }
          .doc-title p { margin: 4px 0 0; font-size: 12px; color: #475569; font-style: italic; }
          .info-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 13px; }
          .info-table td { border: 1px solid #cbd5e1; padding: 8px 10px; }
          .sig-box { display: flex; justify-content: space-between; margin-top: 32px; page-break-inside: avoid; }
          .sig-col { width: 30%; text-align: center; font-size: 12px; line-height: 1.35; }
          .footer-note { margin-top: 32px; border-top: 1px dashed #cbd5e1; padding-top: 6px; font-size: 10px; color: #64748b; text-align: center; }
        </style>
      </head>
      <body>
        <table class="header-table">
          <tr>
            <td class="logo-box">
              <img src="${origin}/logo.png" style="height: 48px; width: auto; object-contain; margin-bottom: 2px;" /><br/>
              <span style="font-size: 13px; font-weight: 900; color: #7e22ce;">WCERT FSMS</span><br/>
              <span style="font-size: 9.5px; color: #475569; font-weight: 700;">Human Resource & Training</span>
            </td>
            <td class="title-box">
              <div style="font-size: 11px; font-weight: bold; color: #334155;">${t("audits_ext.print.companyName")}</div>
              <div class="title-main">${t("audits_ext.print.request.formTitle")}</div>
              <div style="font-size: 11px; font-style: italic; color: #475569; margin-top: 2px;">${t("audits_ext.print.request.formSubtitle")}</div>
            </td>
            <td class="meta-box">
              <b>${t("audits_ext.print.audit.printFormCodeLabel")}</b> BM01-QTĐT<br/>
              <b>${t("audits_ext.modals.request.codeLabel")}</b> <span style="font-weight: bold; color: #7e22ce;">${req.request_code}</span><br/>
              <b>${t("audits_ext.modals.request.dateLabel")}</b> ${req.request_date}<br/>
              <b>${t("audits_ext.modals.request.approvalStatusLabel")}:</b> <b>${req.approval_status}</b>
            </td>
          </tr>
        </table>

        <div class="doc-title">
          <h2>${t("audits_ext.print.request.docTitle")}</h2>
          <p>${t("audits_ext.print.request.recipient")}</p>
        </div>

        <table class="info-table">
          <tr>
            <td style="width: 50%;"><b>${t("audits_ext.print.request.deptLabel")}</b> ${req.department}</td>
            <td style="width: 50%;"><b>${t("audits_ext.print.request.requesterLabel")}</b> ${req.requested_by}</td>
          </tr>
          <tr>
            <td colspan="2"><b>${t("audits_ext.print.request.topicLabel")}</b><br/>
              <div style="font-weight: bold; color: #0f172a; margin-top: 4px; font-size: 14px;">${req.training_topic}</div>
            </td>
          </tr>
          <tr>
            <td colspan="2"><b>${t("audits_ext.print.request.reasonLabel")}</b><br/>
              <div style="margin-top: 4px; color: #334155;">${req.reason_and_objective}</div>
            </td>
          </tr>
          <tr>
            <td><b>${t("audits_ext.print.request.audienceLabel")}</b> ${req.target_audience || t("audits_ext.print.request.defaultAudience")}</td>
            <td><b>${t("audits_ext.print.request.countLabel")}</b> ${req.expected_participants_count} ${t("audits_ext.print.request.peopleUnit")}</td>
          </tr>
          <tr>
            <td><b>${t("audits_ext.print.request.timeframeLabel")}</b> ${req.expected_timeframe || t("audits_ext.print.request.defaultTimeframe")}</td>
            <td><b>${t("audits_ext.print.request.costLabel")}</b> ${new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(req.estimated_cost)}</td>
          </tr>
          <tr>
            <td colspan="2"><b>${t("audits_ext.print.request.trainerLabel")}</b> ${req.proposed_trainer || t("audits_ext.print.request.defaultTrainer")}</td>
          </tr>
          <tr>
            <td colspan="2"><b>${t("audits_ext.print.request.approvalOpinionLabel")}</b><br/>
              <div style="margin-top: 4px; color: #047857; font-weight: bold;">
                ${
                  req.approval_status === "APPROVED"
                    ? t("audits_ext.print.request.approvedText", {
                        approver: req.approved_by || t("audits_ext.toast.approveDefaultName"),
                        date: req.approval_date || req.request_date,
                        notes: req.approval_notes || t("audits_ext.print.request.defaultApprovedNotes"),
                      })
                    : req.approval_status === "REJECTED"
                      ? t("audits_ext.print.request.rejectedText", {
                          notes: req.approval_notes || t("audits_ext.print.request.defaultRejectedNotes"),
                        })
                      : t("audits_ext.print.request.pendingText")
                }
              </div>
            </td>
          </tr>
        </table>

        <div class="sig-box">
          <div class="sig-col">
            <b>${t("audits_ext.print.request.sigRequester")}</b><br/>
            <i>${t("audits_ext.print.audit.sigSignName")}</i><br/><br/><br/><br/>
            <b>${req.requested_by}</b>
          </div>
          <div class="sig-col">
            <b>${t("audits_ext.print.request.sigHr")}</b><br/>
            <i>${t("audits_ext.print.request.sigHrSub")}</i><br/><br/><br/><br/>
            <b>${t("audits_ext.print.request.sigHrName")}</b>
          </div>
          <div class="sig-col">
            <b>${t("audits_ext.print.request.sigDirector")}</b><br/>
            <i>${t("audits_ext.print.request.sigDirectorSub")}</i><br/><br/><br/><br/>
            <b>${req.approved_by || t("audits_ext.print.request.defaultDirectorName")}</b>
          </div>
        </div>

        <div class="footer-note">
          ${t("audits_ext.print.footerNote")} (BM01-QTĐT)
        </div>
      </body>
      </html>
    `;
    printHtml(htmlContent);
  };

  const triggerPrintTrainingEvaluation = (ev: TrainingEvaluation) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const periodMap: Record<string, string> = {
      "1_MONTH": t("audits_ext.print.eval.period1m"),
      "3_MONTHS": t("audits_ext.print.eval.period3m"),
      "6_MONTHS": t("audits_ext.print.eval.period6m"),
    };
    const criteriaRows = ev.criteria_ratings
      ? Object.entries(ev.criteria_ratings)
          .map(
            ([k, v], idx) => `
      <tr>
        <td style="text-align: center; font-family: monospace;">${idx + 1}</td>
        <td><b>${k}</b></td>
        <td style="text-align: center; font-weight: bold; color: #7e22ce;">${v} / 5</td>
        <td>${Number(v) >= 4 ? t("audits_ext.print.eval.goodComment") : t("audits_ext.print.eval.needsMoreComment")}</td>
      </tr>
    `,
          )
          .join("")
      : "";

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>BM04-QTĐT - Đánh Giá Chất Lượng Sau Đào Tạo [${ev.evaluation_code}]</title>
        <meta charset="utf-8" />
        <style>
          @page { size: A4 portrait; margin: 15mm; }
          body { font-family: 'Times New Roman', Times, serif; padding: 8px; color: #111; line-height: 1.5; font-size: 13px; background: #fff; }
          .header-table { width: 100%; border: 2px solid #0f172a; border-collapse: collapse; margin-bottom: 16px; }
          .header-table td { border: 1px solid #0f172a; padding: 8px 10px; vertical-align: middle; }
          .logo-box { width: 25%; text-align: center; background-color: #f8fafc; }
          .title-box { width: 50%; text-align: center; }
          .title-main { font-size: 14px; font-weight: 900; color: #0f172a; text-transform: uppercase; margin-top: 3px; }
          .meta-box { width: 25%; font-size: 11px; background-color: #f8fafc; line-height: 1.4; }
          .doc-title { text-align: center; margin-bottom: 16px; }
          .doc-title h2 { margin: 0; font-size: 16px; font-weight: 900; text-transform: uppercase; color: #0f172a; }
          .doc-title p { margin: 4px 0 0; font-size: 12px; color: #475569; font-style: italic; }
          table.data-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12px; }
          table.data-table th, table.data-table td { border: 1px solid #0f172a; padding: 6px 8px; text-align: left; vertical-align: middle; }
          table.data-table th { background-color: #f1f5f9; font-weight: bold; text-align: center; }
          .info-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 13px; }
          .info-table td { border: 1px solid #cbd5e1; padding: 8px 10px; }
          .sig-box { display: flex; justify-content: space-between; margin-top: 32px; page-break-inside: avoid; }
          .sig-col { width: 48%; text-align: center; font-size: 12px; line-height: 1.35; }
          .footer-note { margin-top: 32px; border-top: 1px dashed #cbd5e1; padding-top: 6px; font-size: 10px; color: #64748b; text-align: center; }
        </style>
      </head>
      <body>
        <table class="header-table">
          <tr>
            <td class="logo-box">
              <img src="${origin}/logo.png" style="height: 48px; width: auto; object-contain; margin-bottom: 2px;" /><br/>
              <span style="font-size: 13px; font-weight: 900; color: #7e22ce;">WCERT FSMS</span><br/>
              <span style="font-size: 9.5px; color: #475569; font-weight: 700;">Human Resource & Training</span>
            </td>
            <td class="title-box">
              <div style="font-size: 11px; font-weight: bold; color: #334155;">${t("audits_ext.print.companyName")}</div>
              <div class="title-main">${t("audits_ext.print.eval.formTitle")}</div>
              <div style="font-size: 11px; font-style: italic; color: #475569; margin-top: 2px;">${t("audits_ext.print.eval.formSubtitle")}</div>
            </td>
            <td class="meta-box">
              <b>${t("audits_ext.print.audit.printFormCodeLabel")}</b> BM04-QTĐT<br/>
              <b>${t("audits_ext.modals.eval.codeLabel")}</b> <span style="font-weight: bold; color: #7e22ce;">${ev.evaluation_code}</span><br/>
              <b>${t("audits_ext.modals.eval.dateLabel")}</b> ${ev.evaluation_date}<br/>
              <b>${t("audits_ext.modals.eval.periodLabel")}:</b> ${periodMap[ev.post_training_period] || ev.post_training_period}
            </td>
          </tr>
        </table>

        <div class="doc-title">
          <h2>${t("audits_ext.print.eval.docTitle")}</h2>
          <p>${t("audits_ext.print.eval.docSubtitle")}</p>
        </div>

        <table class="info-table">
          <tr>
            <td style="width: 50%;"><b>${t("audits_ext.print.eval.empLabel")}</b> <span style="font-weight: bold; color: #0f172a;">${ev.evaluated_employee_name}</span></td>
            <td style="width: 50%;"><b>${t("audits_ext.print.eval.deptLabel")}</b> ${ev.department}</td>
          </tr>
          <tr>
            <td><b>${t("audits_ext.print.eval.evaluatorLabel")}</b> ${ev.evaluator_name}</td>
            <td><b>${t("audits_ext.print.eval.positionLabel")}</b> ${ev.evaluator_position || t("audits_ext.print.eval.defaultPosition")}</td>
          </tr>
          <tr>
            <td><b>${t("audits_ext.print.eval.avgRatingLabel")}</b> <span style="font-size: 15px; font-weight: bold; color: #7e22ce;">${ev.overall_rating} / 5.0</span></td>
            <td><b>${t("audits_ext.print.eval.effectiveLabel")}</b> ${ev.is_effective ? `<span style="color: #047857; font-weight: bold; background: #d1fae5; padding: 2px 8px; border-radius: 4px;">${t("audits_ext.print.eval.effectiveYes")}</span>` : `<span style="color: #b91c1c; font-weight: bold; background: #fee2e2; padding: 2px 8px; border-radius: 4px;">${t("audits_ext.print.eval.effectiveNo")}</span>`}</td>
          </tr>
        </table>

        ${
          criteriaRows
            ? `
        <div style="font-weight: bold; font-size: 12px; text-transform: uppercase; margin-bottom: 6px; color: #0f172a;">
          ${t("audits_ext.print.eval.criteriaTitle")}
        </div>
        <table class="data-table">
          <thead>
            <tr>
              <th style="width: 40px;">${t("audits_ext.print.eval.colStt")}</th>
              <th>${t("audits_ext.print.eval.colCriteria")}</th>
              <th style="width: 100px;">${t("audits_ext.print.eval.colScore")}</th>
              <th>${t("audits_ext.print.eval.colComment")}</th>
            </tr>
          </thead>
          <tbody>
            ${criteriaRows}
          </tbody>
        </table>
        `
            : ""
        }

        <table class="info-table">
          <tr>
            <td><b>${t("audits_ext.print.eval.improvementsLabel")}</b><br/>
              <div style="margin-top: 4px; color: #047857;">${ev.improvements_observed || t("audits_ext.print.eval.defaultImprovements")}</div>
            </td>
          </tr>
          <tr>
            <td><b>${t("audits_ext.print.eval.furtherLabel")}</b><br/>
              <div style="margin-top: 4px; color: #334155;">${ev.further_actions_needed || t("audits_ext.print.eval.defaultFurther")}</div>
            </td>
          </tr>
        </table>

        <div class="sig-box">
          <div class="sig-col">
            <b>${t("audits_ext.print.eval.sigEvaluator")}</b><br/>
            <i>${t("audits_ext.print.audit.sigSignName")}</i><br/><br/><br/><br/>
            <b>${ev.evaluator_name}</b><br/>
            <span style="font-size: 10px; color: #64748b;">${ev.evaluator_position || t("audits_ext.print.eval.defaultPosition")}</span>
          </div>
          <div class="sig-col">
            <b>${t("audits_ext.print.eval.sigReviewer")}</b><br/>
            <i>${t("audits_ext.print.eval.sigReviewerSub")}</i><br/><br/><br/><br/>
            <b>${ev.reviewed_by || t("audits_ext.toast.approveDefaultName")}</b><br/>
            <span style="font-size: 10px; color: #64748b;">${t("audits_ext.print.eval.sigReviewerNote")}</span>
          </div>
        </div>

        <div class="footer-note">
          ${t("audits_ext.print.footerNote")} (BM04-QTĐT)
        </div>
      </body>
      </html>
    `;
    printHtml(htmlContent);
  };

  // Request CRUD Handlers
  const handleOpenCreateRequest = () => {
    setEditingRequest(null);
    setRequestForm({
      request_code: `REQ-TRAIN-2026-0${trainingRequests.length + 1}`,
      department: "Phòng Quản Lý Chất Lượng (QA)",
      requested_by: "Trần Thị QA",
      request_date: new Date().toISOString().split("T")[0],
      training_topic: "Cập nhật tiêu chuẩn FSSC 22000 Version 6.0 & Giám sát dị nguyên",
      target_audience: "Đội HACCP, KCS, Trưởng ca sản xuất",
      expected_participants_count: 12,
      reason_and_objective:
        "Nâng cao năng lực nhận diện rủi ro chéo dị nguyên và đáp ứng yêu cầu khách hàng xuất khẩu",
      expected_timeframe: "Tháng 04/2026 (2 ngày)",
      estimated_cost: 15000000,
      proposed_trainer: "Viện Đào Tạo Tiêu Chuẩn Chất Lượng",
      approval_status: "PENDING",
      approved_by: "",
      approval_notes: "",
    });
    setShowRequestModal(true);
  };

  const handleOpenEditRequest = (req: TrainingRequest) => {
    setEditingRequest(req);
    setRequestForm({
      request_code: req.request_code,
      department: req.department,
      requested_by: req.requested_by,
      request_date: req.request_date,
      training_topic: req.training_topic,
      target_audience: req.target_audience || "",
      expected_participants_count: req.expected_participants_count,
      reason_and_objective: req.reason_and_objective,
      expected_timeframe: req.expected_timeframe || "",
      estimated_cost: req.estimated_cost,
      proposed_trainer: req.proposed_trainer || "",
      approval_status: req.approval_status,
      approved_by: req.approved_by || "",
      approval_notes: req.approval_notes || "",
    });
    setShowRequestModal(true);
  };

  const handleSaveRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingRequest) {
        const res = await api.put(
          `/audits/training/requests/${editingRequest.request_id}`,
          requestForm,
        );
        setTrainingRequests((prev) =>
          prev.map((r) => (r.request_id === editingRequest.request_id ? res.data : r)),
        );
        toast.success(t("audits_ext.toast.requestUpdated"));
      } else {
        const res = await api.post("/audits/training/requests", requestForm);
        setTrainingRequests((prev) => [res.data, ...prev]);
        toast.success(t("audits_ext.toast.requestCreated"));
      }
      setShowRequestModal(false);
    } catch (err: any) {
      toast.error(
        t("audits_ext.toast.requestSaveError", {
          error: err.response?.data?.detail || err.message,
        }),
      );
    }
  };

  const handleDeleteRequest = async (requestId: string) => {
    if (!confirm(t("audits_ext.toast.requestDeleteConfirm"))) return;
    try {
      await api.delete(`/audits/training/requests/${requestId}`);
      setTrainingRequests((prev) => prev.filter((r) => r.request_id !== requestId));
      toast.success(t("audits_ext.toast.requestDeleted"));
    } catch (err: any) {
      toast.error(
        t("audits_ext.toast.requestDeleteError", {
          error: err.response?.data?.detail || err.message,
        }),
      );
    }
  };

  const handleApproveRequest = async (req: TrainingRequest, newStatus: "APPROVED" | "REJECTED") => {
    const approverName =
      prompt(t("audits_ext.toast.approvePromptName"), t("audits_ext.toast.approveDefaultName")) ||
      t("audits_ext.toast.approveDefaultName");
    const notes =
      prompt(
        t("audits_ext.toast.approvePromptNotes"),
        newStatus === "APPROVED"
          ? t("audits_ext.toast.approveDefaultYes")
          : t("audits_ext.toast.approveDefaultNo"),
      ) || "";
    try {
      const res = await api.put(`/audits/training/requests/${req.request_id}`, {
        approval_status: newStatus,
        approved_by: approverName,
        approval_date: new Date().toISOString().split("T")[0],
        approval_notes: notes,
      });
      setTrainingRequests((prev) =>
        prev.map((r) => (r.request_id === req.request_id ? res.data : r)),
      );
      toast.success(
        t("audits_ext.toast.requestStatusUpdated", {
          status:
            newStatus === "APPROVED"
              ? t("audits_ext.toast.approvedLabel")
              : t("audits_ext.toast.rejectedLabel"),
        }),
      );
    } catch (err: any) {
      toast.error(
        t("audits_ext.toast.statusUpdateError", {
          error: err.response?.data?.detail || err.message,
        }),
      );
    }
  };

  // Evaluation CRUD Handlers
  const handleOpenCreateEval = () => {
    setEditingEvaluation(null);
    setEvalForm({
      course_id: courses[0]?.course_id || "",
      evaluation_code: `EVAL-TRAIN-2026-0${trainingEvaluations.length + 1}`,
      evaluation_date: new Date().toISOString().split("T")[0],
      evaluator_name: "Lê Văn Trưởng Xưởng",
      evaluator_position: "Trưởng Xưởng Chế Biến",
      evaluator_title: "Trưởng Xưởng Chế Biến",
      employee_code: "NV-001",
      evaluated_employee_name: "Nguyễn Văn Kiểm",
      department: "Tổ Sơ Chế & Rửa",
      post_training_period: "1_MONTH",
      criteria_ratings_str: JSON.stringify(
        {
          work_quality: 5,
          compliance_sop: 5,
          problem_handling: 4,
          hygiene_discipline: 5,
        },
        null,
        2,
      ),
      overall_rating: 4.8,
      is_effective: true,
      improvements_observed:
        "Thao tác gọt vỏ, phân loại nguyên liệu chuẩn xác; tuân thủ quy định thay găng tay đúng tần suất.",
      further_actions_needed: "Duy trì giám sát chéo giữa các ca sản xuất",
      reviewed_by: "Ban Giám Đốc",
    });
    setShowEvalModal(true);
  };

  const handleOpenEditEval = (ev: TrainingEvaluation) => {
    setEditingEvaluation(ev);
    setEvalForm({
      course_id: ev.course_id || "",
      evaluation_code: ev.evaluation_code,
      evaluation_date: ev.evaluation_date,
      evaluator_name: ev.evaluator_name,
      evaluator_position: ev.evaluator_position || "",
      evaluator_title: (ev as any).evaluator_title || ev.evaluator_position || "",
      employee_code: (ev as any).employee_code || "NV-001",
      evaluated_employee_name: ev.evaluated_employee_name,
      department: ev.department,
      post_training_period: ev.post_training_period,
      criteria_ratings_str: JSON.stringify(ev.criteria_ratings || {}, null, 2),
      overall_rating: ev.overall_rating,
      is_effective: ev.is_effective,
      improvements_observed: ev.improvements_observed || "",
      further_actions_needed: ev.further_actions_needed || "",
      reviewed_by: ev.reviewed_by || "",
    });
    setShowEvalModal(true);
  };

  const handleSaveEval = async (e: React.FormEvent) => {
    e.preventDefault();
    let parsedCriteria = {};
    try {
      parsedCriteria = JSON.parse(evalForm.criteria_ratings_str);
    } catch {
      toast.error(t("audits_ext.toast.invalidJsonCriteria"));
      return;
    }
    const payload = {
      course_id: evalForm.course_id || undefined,
      evaluation_code: evalForm.evaluation_code,
      evaluation_date: evalForm.evaluation_date,
      evaluator_name: evalForm.evaluator_name,
      evaluator_position: evalForm.evaluator_position,
      evaluated_employee_name: evalForm.evaluated_employee_name,
      department: evalForm.department,
      post_training_period: evalForm.post_training_period,
      criteria_ratings: parsedCriteria,
      overall_rating: Number(evalForm.overall_rating),
      is_effective: Boolean(evalForm.is_effective),
      improvements_observed: evalForm.improvements_observed,
      further_actions_needed: evalForm.further_actions_needed,
      reviewed_by: evalForm.reviewed_by,
    };
    try {
      if (editingEvaluation) {
        const res = await api.put(
          `/audits/training/evaluations/${editingEvaluation.evaluation_id}`,
          payload,
        );
        setTrainingEvaluations((prev) =>
          prev.map((ev) => (ev.evaluation_id === editingEvaluation.evaluation_id ? res.data : ev)),
        );
        toast.success(t("audits_ext.toast.evalUpdated"));
      } else {
        const res = await api.post("/audits/training/evaluations", payload);
        setTrainingEvaluations((prev) => [res.data, ...prev]);
        toast.success(t("audits_ext.toast.evalCreated"));
      }
      setShowEvalModal(false);
    } catch (err: any) {
      toast.error(
        t("audits_ext.toast.evalSaveError", { error: err.response?.data?.detail || err.message }),
      );
    }
  };

  const handleDeleteEval = async (evalId: string) => {
    if (!confirm(t("audits_ext.toast.evalDeleteConfirm"))) return;
    try {
      await api.delete(`/audits/training/evaluations/${evalId}`);
      setTrainingEvaluations((prev) => prev.filter((ev) => ev.evaluation_id !== evalId));
      toast.success(t("audits_ext.toast.evalDeleted"));
    } catch (err: any) {
      toast.error(
        t("audits_ext.toast.evalDeleteError", { error: err.response?.data?.detail || err.message }),
      );
    }
  };

  const triggerPrintHealthLog = (logs: HealthDeclaration[]) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const rowsHtml =
      logs.length === 0
        ? `<tr><td colspan="9" style="text-align: center; padding: 14px; color: #475569; font-style: italic;">${t("audits_ext.print.health.noRows")}</td></tr>`
        : logs
            .map(
              (h, idx) => `
        <tr>
          <td style="text-align: center; font-family: monospace;">${idx + 1}</td>
          <td style="text-align: center; font-family: monospace; font-weight: bold;">${h.employee_code}</td>
          <td style="font-weight: bold;">${h.employee_name}</td>
          <td>${h.department}</td>
          <td style="text-align: center;">${h.shift_name}</td>
          <td style="text-align: center; font-family: monospace; font-weight: bold; ${h.body_temperature >= 37.8 ? "color: #b91c1c;" : ""}">${h.body_temperature}°C</td>
          <td style="font-size: 11px;">
            ${h.symptoms?.fever ? `<span style="color: #b91c1c; font-weight: bold;">${t("audits_ext.healthTab.symFever")}. </span>` : ""}
            ${h.symptoms?.cough ? `<span style="color: #b45309;">${t("audits_ext.healthTab.symCough")}. </span>` : ""}
            ${h.symptoms?.open_wound ? `<span style="color: #b91c1c; font-weight: bold;">${t("audits_ext.healthTab.symOpenWound")}. </span>` : ""}
            ${h.symptoms?.diarrhea ? `<span style="color: #b91c1c; font-weight: bold;">${t("audits_ext.healthTab.symDiarrhea")}. </span>` : ""}
            ${!h.symptoms?.fever && !h.symptoms?.cough && !h.symptoms?.open_wound && !h.symptoms?.diarrhea ? `<span style="color: #047857;">${t("audits_ext.print.health.normal")}</span>` : ""}
          </td>
          <td style="text-align: center; font-weight: bold; font-size: 11px;">
            ${
              h.cleared_for_shift === "CLEARED"
                ? `<span style="color: #047857; background: #d1fae5; padding: 2px 6px; border-radius: 4px;">${t("audits_ext.print.health.cleared")}</span>`
                : h.cleared_for_shift === "RESTRICTED"
                  ? `<span style="color: #b45309; background: #fef3c7; padding: 2px 6px; border-radius: 4px;">${t("audits_ext.print.health.restricted")}</span>`
                  : `<span style="color: #b91c1c; background: #fee2e2; padding: 2px 6px; border-radius: 4px;">${t("audits_ext.print.health.suspended")}</span>`
            }
          </td>
          <td>${h.supervisor_name}</td>
        </tr>
      `,
            )
            .join("");

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>BM-HEALTH-03 - Sổ Nhật Ký Khai Báo Sức Khỏe Ca</title>
        <meta charset="utf-8" />
        <style>
          @page { size: A4 portrait; margin: 12mm 15mm; }
          body { font-family: 'Times New Roman', Times, serif; padding: 8px; color: #111; line-height: 1.45; font-size: 13px; background: #fff; }
          .header-table { width: 100%; border: 2px solid #0f172a; border-collapse: collapse; margin-bottom: 14px; }
          .header-table td { border: 1px solid #0f172a; padding: 8px 10px; vertical-align: middle; }
          .logo-box { width: 25%; text-align: center; background-color: #f8fafc; }
          .logo-title { font-size: 13px; font-weight: 900; color: #059669; letter-spacing: 0.5px; }
          .logo-sub { font-size: 9.5px; color: #475569; font-weight: 700; text-transform: uppercase; }
          .title-box { width: 50%; text-align: center; }
          .title-main { font-size: 14px; font-weight: 900; color: #0f172a; text-transform: uppercase; margin-top: 3px; }
          .meta-box { width: 25%; font-size: 10.5px; background-color: #f8fafc; line-height: 1.4; }
          .doc-title { text-align: center; margin-bottom: 14px; }
          .doc-title h2 { margin: 0; font-size: 16px; font-weight: 900; text-transform: uppercase; color: #0f172a; }
          .doc-title p { margin: 4px 0 0; font-size: 12px; color: #475569; font-style: italic; }
          table.data-table { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 11.5px; }
          table.data-table th, table.data-table td { border: 1px solid #0f172a; padding: 6px 8px; text-align: left; vertical-align: middle; }
          table.data-table th { background-color: #f1f5f9; font-weight: bold; text-align: center; }
          .sig-box { display: flex; justify-content: space-between; margin-top: 24px; page-break-inside: avoid; }
          .sig-col { width: 48%; text-align: center; font-size: 12px; line-height: 1.35; }
          .footer-note { margin-top: 24px; border-top: 1px dashed #cbd5e1; padding-top: 6px; font-size: 9.5px; color: #64748b; text-align: center; }
        </style>
      </head>
      <body>
        <table class="header-table">
          <tr>
            <td class="logo-box">
              <img src="${origin}/logo.png" style="height: 48px; width: auto; object-contain; margin-bottom: 2px;" /><br/>
              <span class="logo-title">WCERT FSMS</span><br/>
              <span class="logo-sub">Hygiene & Health Log</span>
            </td>
            <td class="title-box">
              <div style="font-size: 11px; font-weight: bold; color: #334155;">${t("audits_ext.print.companyName")}</div>
              <div class="title-main">${t("audits_ext.print.health.docTitle")}</div>
              <div style="font-size: 11px; font-style: italic; color: #475569; margin-top: 2px;">${t("audits_ext.print.health.standardClause")}</div>
            </td>
            <td class="meta-box">
              <b>${t("audits_ext.print.audit.printFormCodeLabel")}</b> BM-HEALTH-03<br/>
              <b>${t("audits_ext.print.health.printDateLabel")}</b> ${new Date().toLocaleDateString("vi-VN")}<br/>
              <b>Total:</b> ${logs.length}
            </td>
          </tr>
        </table>

        <div class="doc-title">
          <h2>${t("audits_ext.print.health.docTitle")}</h2>
          <p>${t("audits_ext.print.health.docSubtitle")}</p>
        </div>

        <table class="data-table">
          <thead>
            <tr>
              <th style="width: 30px;">${t("audits_ext.print.health.colStt")}</th>
              <th style="width: 65px;">${t("audits_ext.print.health.colEmpCode")}</th>
              <th>${t("audits_ext.print.health.colEmpName")}</th>
              <th style="width: 110px;">${t("audits_ext.print.health.colDept")}</th>
              <th style="width: 60px;">${t("audits_ext.print.health.colShift")}</th>
              <th style="width: 65px;">${t("audits_ext.print.health.colTemp")}</th>
              <th>${t("audits_ext.print.health.colSymptoms")}</th>
              <th style="width: 90px;">${t("audits_ext.print.health.colResult")}</th>
              <th style="width: 100px;">${t("audits_ext.print.health.colChecker")}</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="sig-box">
          <div class="sig-col">
             <b>${t("audits_ext.print.health.sigMedic")}</b><br/>
             <i>${t("audits_ext.print.health.sigSignName")}</i><br/><br/><br/><br/>
             <b>${t("audits_ext.print.health.sigMedic")}</b>
          </div>
          <div class="sig-col">
             <b>${t("audits_ext.print.health.sigFsms")}</b><br/>
             <i>${t("audits_ext.print.health.sigSignConfirm")}</i><br/><br/><br/><br/>
             <b>${t("audits_ext.print.health.sigFsms")}</b>
          </div>
        </div>

        <div class="footer-note">
          ${t("audits_ext.print.footerNote")}
        </div>
      </body>
      </html>
    `;
    printHtml(htmlContent);
  };

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto pb-12">
      {/* ==================== PAGE HEADER ==================== */}
      <PageHeader
        title={t("pages.audits.title")}
        description={t("pages.audits.description")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() => setShowGuide(true)}
              variant="outline"
              size="sm"
              className="border border-emerald-400/80 text-emerald-800 bg-emerald-50 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 font-bold text-xs shadow-sm transition-all duration-150"
            >
              <BookOpen className="h-4 w-4 mr-1.5 transition-colors" /> {t("audits_ext.header.guideBtn")}
            </Button>
            <Button
              onClick={handleOpenWorkflow}
              variant="outline"
              size="sm"
              className="border border-indigo-400/80 text-indigo-800 bg-indigo-50 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 font-bold text-xs shadow-sm transition-all duration-150"
            >
              <GitFork className="h-4 w-4 mr-1.5 transition-colors" /> {t("audits_ext.header.workflowBtn")}
            </Button>
            {activeTab === "audits" && (
              <Button
                onClick={() => {
                  setEditingAudit(null);
                  setAuditForm({
                    audit_code: `IA-2026-0${audits.length + 1}`,
                    title: "Đợt đánh giá nội bộ định kỳ",
                    audit_type: "PERIODIC",
                    start_date: new Date().toISOString().split("T")[0],
                    end_date: new Date().toISOString().split("T")[0],
                    lead_auditor_name: "ThS. Nguyễn Văn An",
                    audited_dept: "Phòng Sản Xuất",
                    audited_lead_name: "Quản Đốc Xưởng",
                    scope: "Toàn bộ chu trình sản xuất từ tiếp nhận đến thành phẩm.",
                    findings_summary: "",
                    conclusion: "",
                    status: "PLANNED",
                  });
                  setShowAuditModal(true);
                }}
                size="sm"
                className="bg-primary text-primary-foreground font-bold text-xs"
              >
                <Plus className="h-4 w-4 mr-1.5" /> {t("audits_ext.header.newAuditBtn")}
              </Button>
            )}
            {activeTab === "training" && (
              <Button
                onClick={() => {
                  setCourseForm({
                    course_code: `TR-2026-0${courses.length + 1}`,
                    title: "Khóa đào tạo an toàn thực phẩm mới",
                    category: "HACCP_CCP",
                    trainer_name: "ThS. Nguyễn Văn An",
                    training_type: "INTERNAL",
                    schedule_date: new Date().toISOString().split("T")[0],
                    duration_hours: 4.0,
                    target_dept: "Phòng Sản Xuất & QA",
                    content_summary: "",
                    status: "PLANNED",
                  });
                  setShowCourseModal(true);
                }}
                size="sm"
                className="bg-primary text-primary-foreground font-bold text-xs"
              >
                <Plus className="h-4 w-4 mr-1.5" /> {t("audits_ext.header.newCourseBtn")}
              </Button>
            )}
            {activeTab === "health" && (
              <Button
                onClick={() => setShowHealthModal(true)}
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs"
              >
                <Plus className="h-4 w-4 mr-1.5" /> {t("audits_ext.header.newHealthBtn")}
              </Button>
            )}
          </div>
        }
      />

      <AIBadge>
        <b>{t("audits_ext.header.aiBadgeTitle")}</b> {t("audits_ext.header.aiBadgeBody")}
      </AIBadge>

      {/* ==================== 4 KPI CARDS ==================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1 */}
        <div className="bg-card rounded-2xl border p-5 shadow-sm hover:shadow-md transition-all relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {t("audits_ext.kpi.auditTitle")}
            </span>
            <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-600 border border-blue-200">
              <ClipboardCheck className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900">{stats.total_audits}</span>
            <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
              {t("audits_ext.kpi.auditCompleted", { count: stats.completed_audits })}
            </span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>
              {t("audits_ext.kpi.auditSub", {
                inProgress: stats.in_progress_audits,
                planned: stats.planned_audits,
              })}
            </span>
          </p>
        </div>

        {/* KPI 2 */}
        <div className="bg-card rounded-2xl border p-5 shadow-sm hover:shadow-md transition-all relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {t("audits_ext.kpi.complianceTitle")}
            </span>
            <div
              className={`p-2.5 rounded-xl border ${stats.conformity_rate >= 80 ? "bg-emerald-500/10 text-emerald-600 border-emerald-200" : "bg-amber-500/10 text-amber-600 border-amber-200"}`}
            >
              <ShieldCheck className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span
              className={`text-3xl font-black ${stats.conformity_rate >= 80 ? "text-emerald-700" : "text-amber-700"}`}
            >
              {stats.conformity_rate}%
            </span>
            <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
              {t("audits_ext.kpi.findingsCount", { count: stats.total_findings })}
            </span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground flex items-center gap-1.5">
            <span className="text-rose-600 font-bold">{stats.major_nc_count} Major NC</span> ·
            <span className="text-amber-600 font-bold">{stats.minor_nc_count} Minor NC</span> ·
            <span className="text-blue-600 font-bold">{stats.ofi_count} OFI</span>
          </p>
        </div>

        {/* KPI 3 */}
        <div className="bg-card rounded-2xl border p-5 shadow-sm hover:shadow-md transition-all relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {t("audits_ext.kpi.trainingTitle")}
            </span>
            <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-600 border border-purple-200">
              <GraduationCap className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-purple-700">{stats.passed_rate}%</span>
            <span className="text-xs font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200">
              {t("audits_ext.kpi.learnersCount", { count: stats.total_learners })}
            </span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-slate-400" />
            <span>
              {t("audits_ext.kpi.trainingSub", {
                total: stats.total_courses,
                completed: stats.completed_courses,
              })}
            </span>
          </p>
        </div>

        {/* KPI 4 */}
        <div className="bg-card rounded-2xl border p-5 shadow-sm hover:shadow-md transition-all relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {t("audits_ext.kpi.healthTitle")}
            </span>
            <div
              className={`p-2.5 rounded-xl border ${stats.today_suspended_count > 0 ? "bg-rose-500/10 text-rose-600 border-rose-200" : "bg-emerald-500/10 text-emerald-600 border-emerald-200"}`}
            >
              <HeartPulse className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900">
              {stats.total_health_declarations}
            </span>
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded-md border ${stats.today_suspended_count > 0 ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-emerald-50 text-emerald-700 border-emerald-200"}`}
            >
              {stats.today_suspended_count > 0
                ? t("audits_ext.kpi.suspendedCount", { count: stats.today_suspended_count })
                : t("audits_ext.kpi.healthStandard")}
            </span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>{t("audits_ext.kpi.healthClearedToday", { count: stats.today_cleared_count })}</span>
          </p>
        </div>
      </div>

      {/* ==================== 4 TABS NAVIGATION ==================== */}
      <div className="border-b overflow-x-auto no-scrollbar">
        <div className="flex space-x-1 sm:space-x-4 min-w-max pb-1">
          <button
            onClick={() => setActiveTab("audits")}
            className={`pb-3 px-3 text-xs sm:text-sm border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === "audits"
                ? "border-emerald-600 text-emerald-800 font-black"
                : "border-transparent text-slate-700 font-bold hover:text-slate-900 hover:border-slate-300"
            }`}
          >
            <ClipboardCheck className="h-4 w-4 shrink-0" />
            {t("audits_ext.tabs.audits", { count: audits.length })}
          </button>
          <button
            onClick={() => setActiveTab("training")}
            className={`pb-3 px-3 text-xs sm:text-sm border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === "training"
                ? "border-emerald-600 text-emerald-800 font-black"
                : "border-transparent text-slate-700 font-bold hover:text-slate-900 hover:border-slate-300"
            }`}
          >
            <GraduationCap className="h-4 w-4 shrink-0" />
            {t("audits_ext.tabs.training", { count: courses.length })}
          </button>
          <button
            onClick={() => setActiveTab("health")}
            className={`pb-3 px-3 text-xs sm:text-sm border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === "health"
                ? "border-emerald-600 text-emerald-800 font-black"
                : "border-transparent text-slate-700 font-bold hover:text-slate-900 hover:border-slate-300"
            }`}
          >
            <HeartPulse className="h-4 w-4 shrink-0" />
            {t("audits_ext.tabs.health", { count: healthLogs.length })}
          </button>
          <button
            onClick={() => setActiveTab("ai_studio")}
            className={`pb-3 px-3 text-xs sm:text-sm border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === "ai_studio"
                ? "border-emerald-600 text-emerald-800 font-black"
                : "border-transparent text-slate-700 font-bold hover:text-slate-900 hover:border-slate-300"
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
            {t("audits_ext.tabs.aiStudio")}
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: INTERNAL AUDITS ==================== */}
      {activeTab === "audits" && (
        <div className="space-y-6">
          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card p-4 rounded-2xl border shadow-sm">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t("audits_ext.auditTab.searchPlaceholder")}
                className="pl-9 text-xs"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <select
                className="border rounded-xl px-3 py-2 text-xs bg-background text-foreground font-semibold"
                value={auditTypeFilter}
                onChange={(e) => setAuditTypeFilter(e.target.value)}
              >
                <option value="ALL">{t("audits_ext.auditTab.allTypes")}</option>
                <option value="PERIODIC">{t("audits_ext.auditTab.typePeriodic")}</option>
                <option value="UNANNOUNCED">{t("audits_ext.auditTab.typeUnannounced")}</option>
                <option value="PRE_CERTIFICATION">{t("audits_ext.auditTab.typePreCert")}</option>
                <option value="FOLLOW_UP">{t("audits_ext.auditTab.typeFollowUp")}</option>
              </select>

              <select
                className="border rounded-xl px-3 py-2 text-xs bg-background text-foreground font-semibold"
                value={auditStatusFilter}
                onChange={(e) => setAuditStatusFilter(e.target.value)}
              >
                <option value="ALL">{t("audits_ext.auditTab.allStatuses")}</option>
                <option value="PLANNED">{t("audits_ext.auditTab.statusPlanned")}</option>
                <option value="IN_PROGRESS">{t("audits_ext.auditTab.statusInProgress")}</option>
                <option value="REPORTING">{t("audits_ext.auditTab.statusReporting")}</option>
                <option value="COMPLETED">{t("audits_ext.auditTab.statusCompleted")}</option>
              </select>
            </div>
          </div>

          {/* 2-Column Layout: Audit Campaigns List (Left) & Findings Checklist (Right) */}
          {audits.length === 0 ? (
            <EmptyState
              loading={loading && audits.length === 0}
              icon={ClipboardCheck}
              title={t("audits_ext.auditTab.emptyTitle")}
              description={t("audits_ext.auditTab.emptyDesc")}
              actionLabel={t("audits_ext.auditTab.emptyAction")}
              onAction={() => {
                setEditingAudit(null);
                setAuditForm({
                  audit_code: `IA-2026-0${audits.length + 1}`,
                  title: "Đợt đánh giá nội bộ định kỳ",
                  audit_type: "PERIODIC",
                  start_date: new Date().toISOString().split("T")[0],
                  end_date: new Date().toISOString().split("T")[0],
                  lead_auditor_name: "ThS. Nguyễn Văn An",
                  audited_dept: departments[0] || "Phòng Sản Xuất & Chế Biến",
                  audited_lead_name: "Quản Đốc Xưởng",
                  scope: "Toàn bộ chu trình từ tiếp nhận nguyên liệu đến lưu kho thành phẩm.",
                  findings_summary: "",
                  conclusion: "",
                  status: "PLANNED",
                });
                setShowAuditModal(true);
              }}
              onGuide={() => setShowGuide(true)}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Campaigns List */}
              <div className="lg:col-span-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 text-blue-600" />
                    {t("audits_ext.auditTab.listTitle", { count: filteredAudits.length })}
                  </h3>
                </div>

                {filteredAudits.map((a) => {
                  const isSelected = selectedAudit?.audit_id === a.audit_id;
                  return (
                    <div
                      key={a.audit_id}
                      onClick={() => {
                        setSelectedAudit(a);
                        loadFindings(a.audit_id);
                      }}
                      className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                        isSelected
                          ? "bg-blue-50/70 border-blue-400 shadow-md ring-2 ring-blue-300/50"
                          : "bg-card hover:bg-slate-50 border-slate-200 shadow-sm"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 border border-blue-200">
                              {a.audit_code}
                            </span>
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                a.status === "COMPLETED"
                                  ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                  : a.status === "IN_PROGRESS"
                                    ? "bg-amber-100 text-amber-800 border border-amber-200"
                                    : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {a.status === "COMPLETED"
                                ? t("audits_ext.auditTab.statusLabelCompleted")
                                : a.status === "IN_PROGRESS"
                                  ? t("audits_ext.auditTab.statusLabelInProgress")
                                  : a.status === "REPORTING"
                                    ? t("audits_ext.auditTab.statusLabelReporting")
                                    : t("audits_ext.auditTab.statusLabelPlanned")}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 leading-snug">
                            {a.title}
                          </h4>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600 bg-white/80 p-2.5 rounded-xl border border-slate-200">
                        <div>
                          <span className="text-slate-400 block text-[10px]">
                            {t("audits_ext.auditTab.deptLabel")}
                          </span>
                          <span className="font-semibold text-slate-800">{a.audited_dept}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">
                            {t("audits_ext.auditTab.leadAuditorLabel")}
                          </span>
                          <span className="font-semibold text-slate-800">
                            {a.lead_auditor_name}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">
                            {t("audits_ext.auditTab.timeLabel")}
                          </span>
                          <span className="font-mono text-slate-700">
                            {a.start_date} ~ {a.end_date}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">
                            {t("audits_ext.auditTab.findingsLabel")}
                          </span>
                          <span className="font-bold text-slate-900">
                            {t("audits_ext.auditTab.itemsCount", { count: a.total_findings || 0 })}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Right Column: Findings Checklist Details */}
              <div className="lg:col-span-7 space-y-4">
                {selectedAudit ? (
                  <div className="bg-card rounded-2xl border p-5 shadow-sm space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                            {selectedAudit.audit_code}
                          </span>
                          <span className="text-xs font-bold text-slate-600">
                            {t("audits_ext.auditTab.deptLabel")} {selectedAudit.audited_dept}
                          </span>
                        </div>
                        <h3 className="text-base font-black text-slate-900">
                          {selectedAudit.title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setShowPrintAuditModal(true)}
                          className="text-xs font-bold border-slate-300 text-slate-700 hover:bg-slate-100"
                        >
                          <FileDown className="h-4 w-4 mr-1.5 text-slate-600" />{" "}
                          {t("audits_ext.auditTab.exportPdfBtn")}
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => {
                            setFindingForm({
                              clause_number: "8.2.4",
                              clause_title: "Kiểm soát vệ sinh PRP & Nhà xưởng",
                              department: selectedAudit.audited_dept,
                              question:
                                "Tình trạng vệ sinh thiết bị và mặt sàn có đạt yêu cầu không?",
                              evidence_reviewed: "",
                              result: "CONFORMITY",
                              finding_notes: "",
                            });
                            setShowFindingModal(true);
                          }}
                          className="bg-primary text-primary-foreground font-bold text-xs"
                        >
                          <Plus className="h-4 w-4 mr-1.5" /> {t("audits_ext.auditTab.addFindingBtn")}
                        </Button>
                      </div>
                    </div>

                    {/* Findings Table */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                          <ListOrdered className="w-4 h-4 text-blue-600" />{" "}
                          {t("audits_ext.auditTab.checklistTitle", { count: findings.length })}
                        </h4>
                      </div>

                      {findings.length === 0 ? (
                        <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed text-slate-500 space-y-2">
                          <AlertCircle className="w-8 h-8 mx-auto text-slate-400" />
                          <p className="text-xs font-semibold">
                            {t("audits_ext.auditTab.noFindings")}
                          </p>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setShowFindingModal(true)}
                            className="text-xs"
                          >
                            {t("audits_ext.auditTab.addFirstFinding")}
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {findings.map((f, idx) => (
                            <div
                              key={f.finding_id}
                              className={`p-4 rounded-xl border transition-all ${
                                f.result === "MAJOR_NC"
                                  ? "bg-rose-50/70 border-rose-300"
                                  : f.result === "MINOR_NC"
                                    ? "bg-amber-50/70 border-amber-300"
                                    : f.result === "OFI"
                                      ? "bg-blue-50/70 border-blue-300"
                                      : "bg-white border-slate-200"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-mono font-black text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                                      {t("audits_ext.auditTab.clausePrefix", {
                                        clause: f.clause_number,
                                      })}
                                    </span>
                                    <span className="text-xs font-bold text-slate-700">
                                      {f.clause_title}
                                    </span>
                                  </div>
                                  <p className="text-xs font-semibold text-slate-900 leading-relaxed mt-1">
                                    <b>{t("audits_ext.auditTab.questionLabel")}</b> {f.question}
                                  </p>
                                  {f.evidence_reviewed && (
                                    <p className="text-[11px] text-slate-600">
                                      <b>{t("audits_ext.auditTab.evidenceLabel")}</b>{" "}
                                      {f.evidence_reviewed}
                                    </p>
                                  )}
                                  {f.finding_notes && (
                                    <div className="mt-2 p-2.5 rounded-lg bg-white/90 border text-xs font-medium text-slate-800">
                                      <b>{t("audits_ext.auditTab.notesLabel")}</b> {f.finding_notes}
                                    </div>
                                  )}
                                </div>

                                {/* Badges & Actions */}
                                <div className="text-right shrink-0 space-y-2">
                                  <span
                                    className={`inline-block text-[11px] font-black px-2.5 py-1 rounded-full border ${
                                      f.result === "MAJOR_NC"
                                        ? "bg-rose-100 text-rose-800 border-rose-300"
                                        : f.result === "MINOR_NC"
                                          ? "bg-amber-100 text-amber-800 border-amber-300"
                                          : f.result === "OFI"
                                            ? "bg-blue-100 text-blue-800 border-blue-300"
                                            : "bg-emerald-100 text-emerald-800 border-emerald-300"
                                    }`}
                                  >
                                    {f.result === "MAJOR_NC"
                                      ? t("audits_ext.auditTab.resultMajor")
                                      : f.result === "MINOR_NC"
                                        ? t("audits_ext.auditTab.resultMinor")
                                        : f.result === "OFI"
                                          ? t("audits_ext.auditTab.resultOfi")
                                          : t("audits_ext.auditTab.resultConformity")}
                                  </span>

                                  {(f.result === "MAJOR_NC" || f.result === "MINOR_NC") && (
                                    <div>
                                      {f.nc_number ? (
                                        <div className="text-[11px] font-mono font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                                          {t("audits_ext.auditTab.ncCreated", { code: f.nc_number })}
                                        </div>
                                      ) : (
                                        <Button
                                          size="sm"
                                          onClick={() => handleConvertToNC(f.finding_id)}
                                          className="text-[11px] bg-rose-600 hover:bg-rose-700 text-white font-bold h-7 px-2.5 rounded-lg shadow-sm"
                                        >
                                          <Flame className="w-3 h-3 mr-1" />{" "}
                                          {t("audits_ext.auditTab.convertToCapa")}
                                        </Button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="bg-card rounded-2xl border p-12 text-center text-slate-500">
                    {t("audits_ext.auditTab.selectAuditPrompt")}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: TRAINING & COMPETENCE ==================== */}
      {activeTab === "training" && (
        <div className="space-y-6">
          {/* Sub-Tabs: Courses (BM02/03) | Requests (BM01) | Evaluations (BM04) */}
          <div className="flex border-b border-slate-200 gap-2 pb-1 overflow-x-auto">
            <button
              onClick={() => setTrainingSubTab("courses")}
              className={`pb-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-all whitespace-nowrap ${
                trainingSubTab === "courses"
                  ? "border-purple-600 text-purple-700 bg-purple-50/50 rounded-t-lg"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              {t("audits_ext.trainingTab.subTabCourses", { count: courses.length })}
            </button>
            <button
              onClick={() => setTrainingSubTab("requests")}
              className={`pb-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-all whitespace-nowrap ${
                trainingSubTab === "requests"
                  ? "border-purple-600 text-purple-700 bg-purple-50/50 rounded-t-lg"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <FileText className="w-4 h-4" />
              {t("audits_ext.trainingTab.subTabRequests", { count: trainingRequests.length })}
            </button>
            <button
              onClick={() => setTrainingSubTab("evaluations")}
              className={`pb-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-all whitespace-nowrap ${
                trainingSubTab === "evaluations"
                  ? "border-purple-600 text-purple-700 bg-purple-50/50 rounded-t-lg"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Award className="w-4 h-4" />
              {t("audits_ext.trainingTab.subTabEvaluations", { count: trainingEvaluations.length })}
            </button>
          </div>

          {trainingSubTab === "courses" && (
            <div className="space-y-6">
              {/* Filter Bar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card p-4 rounded-2xl border shadow-sm">
                <div className="relative w-full sm:w-80">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder={t("audits_ext.trainingTab.searchCoursePlaceholder")}
                    className="pl-9 text-xs"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <select
                    className="border rounded-xl px-3 py-2 text-xs bg-background text-foreground font-semibold"
                    value={courseCatFilter}
                    onChange={(e) => setCourseCatFilter(e.target.value)}
                  >
                    <option value="ALL">{t("audits_ext.trainingTab.allCategories")}</option>
                    <option value="HACCP_CCP">{t("audits_ext.trainingTab.catHaccp")}</option>
                    <option value="FOOD_HYGIENE_GMP">{t("audits_ext.trainingTab.catGmp")}</option>
                    <option value="ALLERGEN_CONTROL">{t("audits_ext.trainingTab.catAllergen")}</option>
                    <option value="EMERGENCY_RECALL">{t("audits_ext.trainingTab.catRecall")}</option>
                    <option value="ISO_AWARENESS">{t("audits_ext.trainingTab.catIso")}</option>
                  </select>
                </div>
              </div>

              {/* 2-Column Layout: Course Cards (Left) & Participants Table (Right) */}
              {courses.length === 0 ? (
                <EmptyState
                  loading={loading && courses.length === 0}
                  icon={GraduationCap}
                  title={t("audits_ext.trainingTab.emptyCoursesTitle")}
                  description={t("audits_ext.trainingTab.emptyCoursesDesc")}
                  actionLabel={t("audits_ext.trainingTab.emptyCoursesAction")}
                  onAction={() => {
                    setCourseForm({
                      course_code: `TR-2026-0${courses.length + 1}`,
                      title: "",
                      category: "HACCP_CCP",
                      trainer_name: "ThS. Nguyễn Văn An",
                      training_type: "INTERNAL",
                      schedule_date: new Date().toISOString().split("T")[0],
                      duration_hours: 4.0,
                      target_dept: departments[0] || "Phòng Sản Xuất & QA",
                      content_summary: "",
                      status: "PLANNED",
                    });
                    setShowCourseModal(true);
                  }}
                  onGuide={() => setShowGuide(true)}
                />
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left Column: Courses List */}
                  <div className="lg:col-span-5 space-y-4">
                    <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                      <GraduationCap className="w-4 h-4 text-purple-600" />
                      {t("audits_ext.trainingTab.annualCoursesTitle", {
                        count: filteredCourses.length,
                      })}
                    </h3>

                    {filteredCourses.map((c) => {
                      const isSelected = selectedCourse?.course_id === c.course_id;
                      return (
                        <div
                          key={c.course_id}
                          onClick={() => {
                            setSelectedCourse(c);
                            loadParticipants(c.course_id);
                          }}
                          className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                            isSelected
                              ? "bg-purple-50/70 border-purple-400 shadow-md ring-2 ring-purple-300/50"
                              : "bg-card hover:bg-slate-50 border-slate-200 shadow-sm"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 border border-purple-200">
                                  {c.course_code}
                                </span>
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                  {c.training_type === "INTERNAL"
                                    ? t("audits_ext.trainingTab.typeInternal")
                                    : t("audits_ext.trainingTab.typeExternal")}
                                </span>
                              </div>
                              <h4 className="text-sm font-bold text-slate-900 leading-snug">
                                {c.title}
                              </h4>
                            </div>
                          </div>

                          <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600 bg-white/80 p-2.5 rounded-xl border border-slate-200">
                            <div>
                              <span className="text-slate-400 block text-[10px]">
                                {t("audits_ext.trainingTab.trainerLabel")}
                              </span>
                              <span className="font-semibold text-slate-800">{c.trainer_name}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">
                                {t("audits_ext.trainingTab.dateLabel")}
                              </span>
                              <span className="font-mono text-slate-800">
                                {c.schedule_date} ({c.duration_hours}h)
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">
                                {t("audits_ext.trainingTab.learnersLabel")}
                              </span>
                              <span className="font-bold text-purple-700">
                                {t("audits_ext.trainingTab.peopleCount", {
                                  count: c.total_participants || 0,
                                })}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">
                                {t("audits_ext.trainingTab.avgScoreLabel")}
                              </span>
                              <span className="font-bold text-emerald-700">
                                {c.avg_score || 0}/100
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Right Column: Participants List & Roster */}
                  <div className="lg:col-span-7 space-y-4">
                    {selectedCourse ? (
                      <div className="bg-card rounded-2xl border p-5 shadow-sm space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-purple-100 text-purple-800">
                                {selectedCourse.course_code}
                              </span>
                              <span className="text-xs font-bold text-slate-600">
                                {t("audits_ext.trainingTab.audienceLabel")} {selectedCourse.target_dept}
                              </span>
                            </div>
                            <h3 className="text-base font-black text-slate-900">
                              {selectedCourse.title}
                            </h3>
                          </div>

                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setShowPrintTrainModal(true)}
                              className="text-xs font-bold border-slate-300 text-slate-700 hover:bg-slate-100"
                            >
                              <FileDown className="h-4 w-4 mr-1.5 text-slate-600" />{" "}
                              {t("audits_ext.trainingTab.exportPdfBtn")}
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => {
                                setParticipantForm({
                                  employee_code: `NV-0${participants.length + 101}`,
                                  employee_name: "",
                                  department: "Xưởng Sản Xuất",
                                  position: "Công nhân",
                                  attendance_status: "ATTENDED",
                                  pre_test_score: 50.0,
                                  post_test_score: 85.0,
                                  evaluation_result: "PASSED",
                                  certificate_issued: true,
                                  notes: "",
                                });
                                setShowParticipantModal(true);
                              }}
                              className="bg-primary text-primary-foreground font-bold text-xs"
                            >
                              <Plus className="h-4 w-4 mr-1.5" />{" "}
                              {t("audits_ext.trainingTab.addParticipantBtn")}
                            </Button>
                          </div>
                        </div>

                        {/* Participants Table */}
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs text-left border-collapse min-w-[650px]">
                            <thead>
                              <tr className="bg-slate-50 text-slate-700 border-b font-bold uppercase text-[10px] tracking-wider">
                                <th className="p-3 w-12 text-center">{t("audits_ext.trainingTab.colStt")}</th>
                                <th className="p-3">{t("audits_ext.trainingTab.colLearner")}</th>
                                <th className="p-3">{t("audits_ext.trainingTab.colDept")}</th>
                                <th className="p-3 text-center">{t("audits_ext.trainingTab.colPreTest")}</th>
                                <th className="p-3 text-center">{t("audits_ext.trainingTab.colPostTest")}</th>
                                <th className="p-3 text-center">{t("audits_ext.trainingTab.colResult")}</th>
                                <th className="p-3 text-center">{t("audits_ext.trainingTab.colCert")}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {participants.length === 0 ? (
                                <tr>
                                  <td colSpan={7} className="p-6 text-center text-slate-400">
                                    {t("audits_ext.trainingTab.noParticipants")}
                                  </td>
                                </tr>
                              ) : (
                                participants.map((p, idx) => (
                                  <tr key={p.participant_id} className="hover:bg-slate-50/80">
                                    <td className="p-3 text-center font-mono text-slate-400">
                                      {idx + 1}
                                    </td>
                                    <td className="p-3">
                                      <div className="font-bold text-slate-900">
                                        {p.employee_name}
                                      </div>
                                      <div className="text-[10px] font-mono text-slate-500">
                                        {p.employee_code} · {p.position}
                                      </div>
                                    </td>
                                    <td className="p-3 text-slate-700 font-medium">
                                      {p.department}
                                    </td>
                                    <td className="p-3 text-center font-mono font-semibold text-slate-600">
                                      {p.pre_test_score !== null
                                        ? `${p.pre_test_score}${t("audits_ext.trainingTab.scoreUnit")}`
                                        : "--"}
                                    </td>
                                    <td className="p-3 text-center font-mono font-black text-purple-700 text-sm">
                                      {p.post_test_score !== null
                                        ? `${p.post_test_score}${t("audits_ext.trainingTab.scoreUnit")}`
                                        : "--"}
                                    </td>
                                    <td className="p-3 text-center">
                                      <span
                                        className={`inline-block text-[10px] font-black px-2 py-0.5 rounded-full ${
                                          p.evaluation_result === "PASSED"
                                            ? "bg-emerald-100 text-emerald-800"
                                            : "bg-rose-100 text-rose-800"
                                        }`}
                                      >
                                        {p.evaluation_result === "PASSED"
                                          ? t("audits_ext.trainingTab.resultPassed")
                                          : t("audits_ext.trainingTab.resultFailed")}
                                      </span>
                                    </td>
                                    <td className="p-3 text-center">
                                      {p.certificate_issued ? (
                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                          <Award className="w-3 h-3 text-emerald-600" />{" "}
                                          {t("audits_ext.trainingTab.certIssued")}
                                        </span>
                                      ) : (
                                        <span className="text-[10px] text-slate-400">
                                          {t("audits_ext.trainingTab.certNotIssued")}
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-card rounded-2xl border p-12 text-center text-slate-500">
                        {t("audits_ext.trainingTab.selectCoursePrompt")}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== SUB-TAB: TRAINING REQUESTS (BM01-QTĐT) ==================== */}
          {trainingSubTab === "requests" && (
            <div className="space-y-6">
              {/* Filter Bar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card p-4 rounded-2xl border shadow-sm">
                <div className="relative w-full sm:w-80">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder={t("audits_ext.requestTab.searchPlaceholder")}
                    className="pl-9 text-xs"
                    value={requestSearch}
                    onChange={(e) => setRequestSearch(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  <select
                    className="border rounded-xl px-3 py-2 text-xs bg-background text-foreground font-semibold"
                    value={requestStatusFilter}
                    onChange={(e) => setRequestStatusFilter(e.target.value)}
                  >
                    <option value="ALL">{t("audits_ext.requestTab.allStatuses")}</option>
                    <option value="PENDING">{t("audits_ext.requestTab.statusPending")}</option>
                    <option value="APPROVED">{t("audits_ext.requestTab.statusApproved")}</option>
                    <option value="REJECTED">{t("audits_ext.requestTab.statusRejected")}</option>
                  </select>
                  <Button
                    size="sm"
                    onClick={handleOpenCreateRequest}
                    className="bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs"
                  >
                    <Plus className="w-4 h-4 mr-1.5" /> {t("audits_ext.requestTab.createBtn")}
                  </Button>
                </div>
              </div>

              {/* Stats overview */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-card p-4 rounded-2xl border shadow-sm flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold text-muted-foreground">
                      {t("audits_ext.requestTab.kpiTotal")}
                    </p>
                    <h3 className="text-xl font-extrabold text-foreground mt-0.5">
                      {trainingRequests.length}
                    </h3>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center text-purple-600">
                    <FileText className="w-5 h-5" />
                  </div>
                </div>
                <div className="bg-card p-4 rounded-2xl border shadow-sm flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold text-amber-600">
                      {t("audits_ext.requestTab.kpiPending")}
                    </p>
                    <h3 className="text-xl font-extrabold text-amber-700 mt-0.5">
                      {trainingRequests.filter((r) => r.approval_status === "PENDING").length}
                    </h3>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center text-amber-600">
                    <Clock className="w-5 h-5" />
                  </div>
                </div>
                <div className="bg-card p-4 rounded-2xl border shadow-sm flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold text-emerald-600">
                      {t("audits_ext.requestTab.kpiApproved")}
                    </p>
                    <h3 className="text-xl font-extrabold text-emerald-700 mt-0.5">
                      {trainingRequests.filter((r) => r.approval_status === "APPROVED").length}
                    </h3>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center text-emerald-600">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                </div>
                <div className="bg-card p-4 rounded-2xl border shadow-sm flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold text-muted-foreground">
                      {t("audits_ext.requestTab.kpiBudget")}
                    </p>
                    <h3 className="text-xl font-extrabold text-foreground mt-0.5">
                      {new Intl.NumberFormat("vi-VN", {
                        style: "currency",
                        currency: "VND",
                        maximumFractionDigits: 0,
                      }).format(
                        trainingRequests.reduce((sum, r) => sum + (r.estimated_cost || 0), 0),
                      )}
                    </h3>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-600">
                    <Award className="w-5 h-5" />
                  </div>
                </div>
              </div>

              {/* Requests Table */}
              <div className="bg-card rounded-2xl border shadow-sm overflow-hidden">
                <div className="p-4 border-b flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-foreground">
                      {t("audits_ext.requestTab.tableTitle")}
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      {t("audits_ext.requestTab.tableSubtitle")}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-muted-foreground">
                    {t("audits_ext.requestTab.showingCount", { count: filteredRequests.length })}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-muted/50 border-b text-muted-foreground">
                        <th className="py-3 px-4 text-left font-bold">
                          {t("audits_ext.requestTab.colCodeDate")}
                        </th>
                        <th className="py-3 px-4 text-left font-bold">
                          {t("audits_ext.requestTab.colTopicReason")}
                        </th>
                        <th className="py-3 px-4 text-left font-bold">
                          {t("audits_ext.requestTab.colDeptRequester")}
                        </th>
                        <th className="py-3 px-4 text-center font-bold">
                          {t("audits_ext.requestTab.colCountTime")}
                        </th>
                        <th className="py-3 px-4 text-right font-bold">
                          {t("audits_ext.requestTab.colCost")}
                        </th>
                        <th className="py-3 px-4 text-center font-bold">
                          {t("audits_ext.requestTab.colApproval")}
                        </th>
                        <th className="py-3 px-4 text-right font-bold">
                          {t("audits_ext.requestTab.colActions")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredRequests.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-muted-foreground italic">
                            {t("audits_ext.requestTab.empty")}
                          </td>
                        </tr>
                      ) : (
                        filteredRequests.map((req) => (
                          <tr key={req.request_id} className="hover:bg-muted/30 transition-colors">
                            <td className="py-3 px-4">
                              <span className="font-mono font-bold text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 px-2 py-0.5 rounded border border-purple-200">
                                {req.request_code}
                              </span>
                              <div className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                {req.request_date}
                              </div>
                            </td>
                            <td className="py-3 px-4 max-w-xs">
                              <p className="font-bold text-foreground text-xs">
                                {req.training_topic}
                              </p>
                              <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                                {req.reason_and_objective}
                              </p>
                              {req.proposed_trainer && (
                                <span className="inline-block mt-1 text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-1.5 py-0.5 rounded">
                                  {t("audits_ext.requestTab.trainerPrefix", {
                                    name: req.proposed_trainer,
                                  })}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-foreground flex items-center gap-1">
                                <Building2 className="w-3 h-3 text-muted-foreground" />
                                {req.department}
                              </div>
                              <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1">
                                <User className="w-3 h-3" />
                                {req.requested_by}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span className="font-bold text-foreground">
                                {req.expected_participants_count}
                              </span>
                              <span className="text-[11px] text-muted-foreground">
                                {" "}
                                {t("audits_ext.requestTab.peopleSuffix")}
                              </span>
                              <div className="text-[11px] text-muted-foreground mt-0.5">
                                {req.expected_timeframe || "-"}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-foreground">
                              {new Intl.NumberFormat("vi-VN", {
                                style: "currency",
                                currency: "VND",
                              }).format(req.estimated_cost)}
                            </td>
                            <td className="py-3 px-4 text-center">
                              {req.approval_status === "APPROVED" && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                                  <Check className="w-3 h-3" />{" "}
                                  {t("audits_ext.requestTab.badgeApproved")}
                                </span>
                              )}
                              {req.approval_status === "PENDING" && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                                  <Clock className="w-3 h-3" />{" "}
                                  {t("audits_ext.requestTab.badgePending")}
                                </span>
                              )}
                              {req.approval_status === "REJECTED" && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
                                  <X className="w-3 h-3" />{" "}
                                  {t("audits_ext.requestTab.badgeRejected")}
                                </span>
                              )}
                              {req.approved_by && (
                                <div className="text-[10px] text-muted-foreground mt-1">
                                  {t("audits_ext.requestTab.approvedByPrefix", {
                                    name: req.approved_by,
                                  })}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1">
                                {req.approval_status === "PENDING" && (
                                  <>
                                    <button
                                      title={t("audits_ext.requestTab.titleApprove")}
                                      onClick={() => handleApproveRequest(req, "APPROVED")}
                                      className="p-1 rounded text-emerald-600 hover:bg-emerald-50 border border-emerald-200"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      title={t("audits_ext.requestTab.titleReject")}
                                      onClick={() => handleApproveRequest(req, "REJECTED")}
                                      className="p-1 rounded text-rose-600 hover:bg-rose-50 border border-rose-200"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                                <button
                                  title={t("audits_ext.requestTab.titleExportPdf")}
                                  onClick={() => triggerPrintTrainingRequest(req)}
                                  className="p-1 rounded text-blue-600 hover:bg-blue-50 border border-blue-200"
                                >
                                  <FileDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  title={t("audits_ext.requestTab.titleEdit")}
                                  onClick={() => handleOpenEditRequest(req)}
                                  className="p-1 rounded text-slate-600 hover:bg-slate-100 border border-slate-200"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  title={t("audits_ext.requestTab.titleDelete")}
                                  onClick={() => handleDeleteRequest(req.request_id)}
                                  className="p-1 rounded text-rose-600 hover:bg-rose-50 border border-rose-200"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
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

          {/* ==================== SUB-TAB: TRAINING EVALUATIONS (BM04-QTĐT) ==================== */}
          {trainingSubTab === "evaluations" && (
            <div className="space-y-6">
              {/* Filter Bar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card p-4 rounded-2xl border shadow-sm">
                <div className="relative w-full sm:w-80">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder={t("audits_ext.evalTab.searchPlaceholder")}
                    className="pl-9 text-xs"
                    value={evalSearch}
                    onChange={(e) => setEvalSearch(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  <select
                    className="border rounded-xl px-3 py-2 text-xs bg-background text-foreground font-semibold"
                    value={evalEffectiveFilter}
                    onChange={(e) => setEvalEffectiveFilter(e.target.value)}
                  >
                    <option value="ALL">{t("audits_ext.evalTab.allResults")}</option>
                    <option value="EFFECTIVE">{t("audits_ext.evalTab.resultEffective")}</option>
                    <option value="NOT_EFFECTIVE">{t("audits_ext.evalTab.resultNotEffective")}</option>
                  </select>
                  <Button
                    size="sm"
                    onClick={handleOpenCreateEval}
                    className="bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs"
                  >
                    <Plus className="w-4 h-4 mr-1.5" /> {t("audits_ext.evalTab.createBtn")}
                  </Button>
                </div>
              </div>

              {/* Stats overview */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-card p-4 rounded-2xl border shadow-sm flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold text-muted-foreground">
                      {t("audits_ext.evalTab.kpiTotal")}
                    </p>
                    <h3 className="text-xl font-extrabold text-foreground mt-0.5">
                      {trainingEvaluations.length}
                    </h3>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center text-purple-600">
                    <Award className="w-5 h-5" />
                  </div>
                </div>
                <div className="bg-card p-4 rounded-2xl border shadow-sm flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold text-emerald-600">
                      {t("audits_ext.evalTab.kpiEffective")}
                    </p>
                    <h3 className="text-xl font-extrabold text-emerald-700 mt-0.5">
                      {trainingEvaluations.filter((e) => e.is_effective).length}
                    </h3>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center text-emerald-600">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                </div>
                <div className="bg-card p-4 rounded-2xl border shadow-sm flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold text-blue-600">
                      {t("audits_ext.evalTab.kpiRate")}
                    </p>
                    <h3 className="text-xl font-extrabold text-blue-700 mt-0.5">
                      {trainingEvaluations.length > 0
                        ? `${Math.round((trainingEvaluations.filter((e) => e.is_effective).length / trainingEvaluations.length) * 100)}%`
                        : "0%"}
                    </h3>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-600">
                    <GraduationCap className="w-5 h-5" />
                  </div>
                </div>
                <div className="bg-card p-4 rounded-2xl border shadow-sm flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold text-muted-foreground">
                      {t("audits_ext.evalTab.kpiAvgRating")}
                    </p>
                    <h3 className="text-xl font-extrabold text-purple-700 dark:text-purple-400 mt-0.5">
                      {trainingEvaluations.length > 0
                        ? (
                            trainingEvaluations.reduce(
                              (sum, e) => sum + (e.overall_rating || 0),
                              0,
                            ) / trainingEvaluations.length
                          ).toFixed(1)
                        : "0.0"}{" "}
                      / 5.0
                    </h3>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center text-purple-600">
                    <Award className="w-5 h-5" />
                  </div>
                </div>
              </div>

              {/* Evaluations Table */}
              <div className="bg-card rounded-2xl border shadow-sm overflow-hidden">
                <div className="p-4 border-b flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-foreground">
                      {t("audits_ext.evalTab.tableTitle")}
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      {t("audits_ext.evalTab.tableSubtitle")}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-muted-foreground">
                    {t("audits_ext.evalTab.showingCount", { count: filteredEvaluations.length })}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-muted/50 border-b text-muted-foreground">
                        <th className="py-3 px-4 text-left font-bold">
                          {t("audits_ext.evalTab.colCodeDate")}
                        </th>
                        <th className="py-3 px-4 text-left font-bold">
                          {t("audits_ext.evalTab.colEmployeeDept")}
                        </th>
                        <th className="py-3 px-4 text-center font-bold">
                          {t("audits_ext.evalTab.colPeriod")}
                        </th>
                        <th className="py-3 px-4 text-center font-bold">
                          {t("audits_ext.evalTab.colAvgScore")}
                        </th>
                        <th className="py-3 px-4 text-center font-bold">
                          {t("audits_ext.evalTab.colEffectiveness")}
                        </th>
                        <th className="py-3 px-4 text-left font-bold">
                          {t("audits_ext.evalTab.colEvaluatorNotes")}
                        </th>
                        <th className="py-3 px-4 text-right font-bold">
                          {t("audits_ext.evalTab.colActions")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredEvaluations.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-muted-foreground italic">
                            {t("audits_ext.evalTab.empty")}
                          </td>
                        </tr>
                      ) : (
                        filteredEvaluations.map((ev) => (
                          <tr
                            key={ev.evaluation_id}
                            className="hover:bg-muted/30 transition-colors"
                          >
                            <td className="py-3 px-4">
                              <span className="font-mono font-bold text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 px-2 py-0.5 rounded border border-purple-200">
                                {ev.evaluation_code}
                              </span>
                              <div className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                {ev.evaluation_date}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-bold text-foreground text-xs flex items-center gap-1">
                                <User className="w-3 h-3 text-muted-foreground" />
                                {ev.evaluated_employee_name}
                              </p>
                              <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                                <Building2 className="w-3 h-3 text-muted-foreground" />
                                {ev.department}
                              </p>
                            </td>
                            <td className="py-3 px-4 text-center font-semibold">
                              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px]">
                                {ev.post_training_period === "1_MONTH"
                                  ? t("audits_ext.evalTab.period1m")
                                  : ev.post_training_period === "3_MONTHS"
                                    ? t("audits_ext.evalTab.period3m")
                                    : t("audits_ext.evalTab.period6m")}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span className="text-sm font-extrabold text-purple-700 dark:text-purple-400">
                                {ev.overall_rating}
                              </span>
                              <span className="text-[10px] text-muted-foreground"> / 5.0</span>
                            </td>
                            <td className="py-3 px-4 text-center">
                              {ev.is_effective ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                                  <Check className="w-3 h-3" />{" "}
                                  {t("audits_ext.evalTab.badgeEffective")}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
                                  <X className="w-3 h-3" />{" "}
                                  {t("audits_ext.evalTab.badgeNotEffective")}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 max-w-xs">
                              <p className="font-bold text-foreground text-xs">
                                {ev.evaluator_name}
                              </p>
                              <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                                {ev.improvements_observed ||
                                  ev.further_actions_needed ||
                                  t("audits_ext.evalTab.defaultNote")}
                              </p>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  title={t("audits_ext.evalTab.titleExportPdf")}
                                  onClick={() => triggerPrintTrainingEvaluation(ev)}
                                  className="p-1 rounded text-blue-600 hover:bg-blue-50 border border-blue-200"
                                >
                                  <FileDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  title={t("audits_ext.evalTab.titleEdit")}
                                  onClick={() => handleOpenEditEval(ev)}
                                  className="p-1 rounded text-slate-600 hover:bg-slate-100 border border-slate-200"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  title={t("audits_ext.evalTab.titleDelete")}
                                  onClick={() => handleDeleteEval(ev.evaluation_id)}
                                  className="p-1 rounded text-rose-600 hover:bg-rose-50 border border-rose-200"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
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

      {/* ==================== TAB 3: DAILY HEALTH DECLARATION ==================== */}
      {activeTab === "health" && (
        <div className="space-y-6">
          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card p-4 rounded-2xl border shadow-sm">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t("audits_ext.healthTab.searchPlaceholder")}
                className="pl-9 text-xs"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <select
                className="border rounded-xl px-3 py-2 text-xs bg-background text-foreground font-semibold"
                value={healthStatusFilter}
                onChange={(e) => setHealthStatusFilter(e.target.value)}
              >
                <option value="ALL">{t("audits_ext.healthTab.allStatuses")}</option>
                <option value="CLEARED">{t("audits_ext.healthTab.statusCleared")}</option>
                <option value="RESTRICTED">{t("audits_ext.healthTab.statusRestricted")}</option>
                <option value="SUSPENDED">{t("audits_ext.healthTab.statusSuspended")}</option>
              </select>

              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowPrintHealthModal(true)}
                className="text-xs font-bold border-slate-300 text-slate-700 hover:bg-slate-100"
              >
                <FileDown className="h-4 w-4 mr-1.5 text-slate-600" />{" "}
                {t("audits_ext.healthTab.exportPdfBtn")}
              </Button>
            </div>
          </div>

          {/* Health Declarations Table */}
          {healthLogs.length === 0 ? (
            <EmptyState
              loading={loading && healthLogs.length === 0}
              icon={HeartPulse}
              title={t("audits_ext.healthTab.emptyTitle")}
              description={t("audits_ext.healthTab.emptyDesc")}
              actionLabel={t("audits_ext.healthTab.emptyAction")}
              onAction={() => {
                setHealthForm({
                  employee_code: `NV-0${healthLogs.length + 101}`,
                  employee_name: "",
                  department: departments[0] || "Xưởng Sản Xuất",
                  shift_date: new Date().toISOString().split("T")[0],
                  shift_name: "Ca Sáng",
                  body_temperature: 36.5,
                  symptoms: {
                    fever: false,
                    cough: false,
                    diarrhea: false,
                    vomiting: false,
                    open_wound: false,
                    skin_infection: false,
                  },
                  personal_hygiene_check: {
                    nails_trimmed: true,
                    jewelry_removed: true,
                    clean_uniform: true,
                  },
                  cleared_for_shift: "CLEARED",
                  supervisor_name: "Y tế Ca trực",
                  notes: "",
                });
                setShowHealthModal(true);
              }}
              onGuide={() => setShowGuide(true)}
            />
          ) : (
            <div className="bg-card rounded-2xl border shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse min-w-[950px]">
                  <thead>
                    <tr className="bg-slate-50 text-slate-700 border-b font-bold uppercase text-[10px] tracking-wider">
                      <th className="p-3 w-12 text-center">{t("audits_ext.healthTab.colStt")}</th>
                      <th className="p-3">{t("audits_ext.healthTab.colStaff")}</th>
                      <th className="p-3">{t("audits_ext.healthTab.colDept")}</th>
                      <th className="p-3">{t("audits_ext.healthTab.colShiftDate")}</th>
                      <th className="p-3 text-center">{t("audits_ext.healthTab.colTemp")}</th>
                      <th className="p-3">{t("audits_ext.healthTab.colSymptoms")}</th>
                      <th className="p-3">{t("audits_ext.healthTab.colHygiene")}</th>
                      <th className="p-3 text-center">{t("audits_ext.healthTab.colConclusion")}</th>
                      <th className="p-3">{t("audits_ext.healthTab.colSupervisor")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredHealth.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="p-8 text-center text-slate-400">
                          {t("audits_ext.healthTab.noRows")}
                        </td>
                      </tr>
                    ) : (
                      filteredHealth.map((h, idx) => {
                        const hasSymptom = h.symptoms && Object.values(h.symptoms).some(Boolean);
                        return (
                          <tr
                            key={h.declaration_id}
                            className={`hover:bg-slate-50/80 ${h.cleared_for_shift === "SUSPENDED" ? "bg-rose-50/40" : ""}`}
                          >
                            <td className="p-3 text-center font-mono text-slate-400">{idx + 1}</td>
                            <td className="p-3">
                              <div className="font-bold text-slate-900">{h.employee_name}</div>
                              <div className="text-[10px] font-mono text-slate-500">
                                {h.employee_code}
                              </div>
                            </td>
                            <td className="p-3 text-slate-700 font-medium">{h.department}</td>
                            <td className="p-3">
                              <div className="font-semibold text-slate-800">{h.shift_name}</div>
                              <div className="text-[10px] font-mono text-slate-500">
                                {h.shift_date}
                              </div>
                            </td>
                            <td className="p-3 text-center">
                              <span
                                className={`inline-flex items-center gap-1 font-mono font-bold px-2 py-0.5 rounded text-xs ${
                                  h.body_temperature >= 37.8
                                    ? "bg-rose-100 text-rose-800 border border-rose-300"
                                    : "bg-slate-100 text-slate-800"
                                }`}
                              >
                                <Thermometer className="w-3 h-3 text-slate-500" />
                                {h.body_temperature}°C
                              </span>
                            </td>
                            <td className="p-3">
                              {hasSymptom ? (
                                <div className="space-y-0.5">
                                  {h.symptoms.fever && (
                                    <span className="inline-block text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded mr-1">
                                      {t("audits_ext.healthTab.symFever")}
                                    </span>
                                  )}
                                  {h.symptoms.cough && (
                                    <span className="inline-block text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded mr-1">
                                      {t("audits_ext.healthTab.symCough")}
                                    </span>
                                  )}
                                  {h.symptoms.open_wound && (
                                    <span className="inline-block text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded mr-1">
                                      {t("audits_ext.healthTab.symOpenWound")}
                                    </span>
                                  )}
                                  {h.symptoms.diarrhea && (
                                    <span className="inline-block text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded mr-1">
                                      {t("audits_ext.healthTab.symDiarrhea")}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />{" "}
                                  {t("audits_ext.healthTab.noSymptoms")}
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-[11px] text-slate-600">
                              {h.personal_hygiene_check?.clean_uniform
                                ? t("audits_ext.healthTab.hygieneOk")
                                : t("audits_ext.healthTab.hygieneFix")}
                            </td>
                            <td className="p-3 text-center">
                              <span
                                className={`inline-block text-[10px] font-black px-2.5 py-1 rounded-full border ${
                                  h.cleared_for_shift === "CLEARED"
                                    ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                                    : h.cleared_for_shift === "RESTRICTED"
                                      ? "bg-amber-100 text-amber-800 border-amber-300"
                                      : "bg-rose-100 text-rose-800 border-rose-300"
                                }`}
                              >
                                {h.cleared_for_shift === "CLEARED"
                                  ? t("audits_ext.healthTab.badgeCleared")
                                  : h.cleared_for_shift === "RESTRICTED"
                                    ? t("audits_ext.healthTab.badgeRestricted")
                                    : t("audits_ext.healthTab.badgeSuspended")}
                              </span>
                            </td>
                            <td className="p-3 text-[11px] text-slate-700">
                              <div className="font-semibold">{h.supervisor_name}</div>
                              {h.notes && (
                                <div className="text-slate-500 text-[10px] italic">{h.notes}</div>
                              )}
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

      {/* ==================== TAB 4: AI AUDIT & TRAINING STUDIO ==================== */}
      {activeTab === "ai_studio" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* AI Tool 1: Checklist Generator */}
            <div className="bg-card rounded-2xl border p-5 shadow-sm space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600">
                  <BrainCircuit className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {t("audits_ext.aiTab.checklistTitle")}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t("audits_ext.aiTab.checklistDesc")}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs">{t("audits_ext.aiTab.checklistLabel")}</Label>
                <div className="flex items-center gap-2">
                  <Input
                    placeholder={t("audits_ext.aiTab.checklistPlaceholder")}
                    className="text-xs"
                    value={aiTopic}
                    onChange={(e) => setAiTopic(e.target.value)}
                  />
                  <Button
                    onClick={handleGenerateChecklist}
                    disabled={aiLoading}
                    size="sm"
                    className="bg-blue-600 hover:bg-blue-700 text-white text-xs shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5 mr-1" /> {t("audits_ext.aiTab.checklistBtn")}
                  </Button>
                </div>
              </div>

              {aiChecklistResult && (
                <div className="space-y-2.5 pt-2 border-t">
                  <h4 className="text-xs font-bold text-blue-800">
                    {t("audits_ext.aiTab.checklistResultTitle", {
                      count: aiChecklistResult.suggested_questions?.length,
                    })}
                  </h4>
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {aiChecklistResult.suggested_questions?.map((q: any, idx: number) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-slate-50 border text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between font-bold text-slate-900">
                          <span>
                            {t("audits_ext.aiTab.clausePrefix", {
                              clause: q.clause,
                              title: q.title,
                            })}
                          </span>
                          <span className="text-[10px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                            {q.dept}
                          </span>
                        </div>
                        <p className="text-slate-800">
                          <b>{t("audits_ext.aiTab.askLabel")}</b> {q.question}
                        </p>
                        <p className="text-slate-500 text-[11px]">
                          <b>{t("audits_ext.aiTab.evidenceLabel")}</b> {q.evidence}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* AI Tool 2: Finding Classifier */}
            <div className="bg-card rounded-2xl border p-5 shadow-sm space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {t("audits_ext.aiTab.classifierTitle")}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t("audits_ext.aiTab.classifierDesc")}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs">{t("audits_ext.aiTab.classifierLabel")}</Label>
                <Textarea
                  placeholder={t("audits_ext.aiTab.classifierPlaceholder")}
                  className="text-xs h-20"
                  value={aiFindingText}
                  onChange={(e) => setAiFindingText(e.target.value)}
                />
                <Button
                  onClick={handleEvaluateFinding}
                  disabled={aiLoading}
                  size="sm"
                  className="w-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold"
                >
                  <Sparkles className="w-3.5 h-3.5 mr-1" /> {t("audits_ext.aiTab.classifierBtn")}
                </Button>
              </div>

              {aiEvalResult && (
                <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700">
                      {t("audits_ext.aiTab.classifierSuggested")}
                    </span>
                    <span className="font-black text-rose-700 bg-rose-100 px-2 py-0.5 rounded border border-rose-300">
                      {aiEvalResult.suggested_classification}
                    </span>
                  </div>
                  <p>
                    <b>{t("audits_ext.aiTab.classifierClause")}</b> {aiEvalResult.suggested_clause}
                  </p>
                  <p>
                    <b>{t("audits_ext.aiTab.classifierReason")}</b> {aiEvalResult.severity_reason}
                  </p>
                  <p className="text-rose-700 font-bold">
                    <b>{t("audits_ext.aiTab.classifierAction")}</b>{" "}
                    {aiEvalResult.recommended_action}
                  </p>
                </div>
              )}
            </div>

            {/* AI Tool 3: Quiz Generator */}
            <div className="bg-card rounded-2xl border p-5 shadow-sm space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {t("audits_ext.aiTab.quizTitle")}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t("audits_ext.aiTab.quizDesc")}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs">{t("audits_ext.aiTab.quizLabel")}</Label>
                <div className="flex items-center gap-2">
                  <Input
                    placeholder={t("audits_ext.aiTab.quizPlaceholder")}
                    className="text-xs"
                    value={aiQuizTopic}
                    onChange={(e) => setAiQuizTopic(e.target.value)}
                  />
                  <Button
                    onClick={handleGenerateQuiz}
                    disabled={aiLoading}
                    size="sm"
                    className="bg-purple-600 hover:bg-purple-700 text-white text-xs shrink-0 font-bold"
                  >
                    <Sparkles className="w-3.5 h-3.5 mr-1" /> {t("audits_ext.aiTab.quizBtn")}
                  </Button>
                </div>
              </div>

              {aiQuizResult && (
                <div className="space-y-2.5 pt-2 border-t">
                  <h4 className="text-xs font-bold text-purple-800">
                    {t("audits_ext.aiTab.quizResultTitle", {
                      count: aiQuizResult.questions?.length,
                    })}
                  </h4>
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {aiQuizResult.questions?.map((q: any) => (
                      <div
                        key={q.id}
                        className="p-2.5 rounded-xl bg-slate-50 border text-xs space-y-1"
                      >
                        <div className="font-bold text-slate-900">
                          {t("audits_ext.aiTab.quizQuestionPrefix", { id: q.id })} {q.question}
                        </div>
                        <div className="space-y-0.5 text-slate-700 pl-2">
                          {q.options.map((opt: string, i: number) => (
                            <div
                              key={i}
                              className={
                                opt.startsWith(q.correct_option) ? "text-emerald-700 font-bold" : ""
                              }
                            >
                              {opt}
                            </div>
                          ))}
                        </div>
                        <div className="text-[10px] text-slate-500 italic pt-1">
                          {t("audits_ext.aiTab.quizExplanation")} {q.explanation}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* AI Tool 4: Health Risk Scanner */}
            <div className="bg-card rounded-2xl border p-5 shadow-sm space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600">
                  <HeartPulse className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {t("audits_ext.aiTab.healthScanTitle")}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t("audits_ext.aiTab.healthScanDesc")}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Button
                  onClick={handleScanHealthRisk}
                  disabled={aiLoading}
                  size="sm"
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  <Sparkles className="w-3.5 h-3.5 mr-1" /> {t("audits_ext.aiTab.healthScanBtn")}
                </Button>
              </div>

              {aiHealthRiskResult && (
                <div className="p-3 rounded-xl bg-slate-50 border text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700">
                      {t("audits_ext.aiTab.healthRiskLevel")}
                    </span>
                    <span
                      className={`font-black px-2 py-0.5 rounded ${
                        aiHealthRiskResult.risk_level === "HIGH"
                          ? "bg-rose-100 text-rose-800"
                          : aiHealthRiskResult.risk_level === "MEDIUM"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {aiHealthRiskResult.risk_level === "HIGH"
                        ? t("audits_ext.aiTab.riskHigh")
                        : aiHealthRiskResult.risk_level === "MEDIUM"
                          ? t("audits_ext.aiTab.riskMedium")
                          : t("audits_ext.aiTab.riskLow")}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] bg-white p-2 rounded-lg border">
                    <div>
                      {t("audits_ext.aiTab.feverCases")}{" "}
                      <b className="text-rose-700">{aiHealthRiskResult.fever_count}</b>
                    </div>
                    <div>
                      {t("audits_ext.aiTab.openWoundCases")}{" "}
                      <b className="text-rose-700">{aiHealthRiskResult.open_wound_count}</b>
                    </div>
                    <div>
                      {t("audits_ext.aiTab.suspendedCases")}{" "}
                      <b className="text-rose-700">{aiHealthRiskResult.suspended_count}</b>
                    </div>
                    <div>
                      {t("audits_ext.aiTab.totalScanned")}{" "}
                      <b>{aiHealthRiskResult.total_scanned}</b>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="font-bold text-slate-900 block text-[11px]">
                      {t("audits_ext.aiTab.medicalRecs")}
                    </span>
                    {aiHealthRiskResult.recommendations?.map((r: string, i: number) => (
                      <div
                        key={i}
                        className="text-rose-700 font-medium text-[11px] flex items-start gap-1"
                      >
                        • {r}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: ADD/EDIT AUDIT ==================== */}
      <Dialog open={showAuditModal} onOpenChange={setShowAuditModal}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("audits_ext.modals.audit.title")}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                if (editingAudit) {
                  await api.put(`/audits/audits/${editingAudit.audit_id}`, auditForm);
                  toast.success(t("audits_ext.toast.auditUpdated"));
                } else {
                  await api.post("/audits/audits", auditForm);
                  toast.success(t("audits_ext.toast.auditCreated"));
                }
                setShowAuditModal(false);
                fetchData();
              } catch (err: any) {
                toast.error(
                  t("audits_ext.toast.genericError", {
                    error: err.response?.data?.detail || err.message,
                  }),
                );
              }
            }}
            className="space-y-4 text-xs"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.audit.codeLabel")}</Label>
                <Input
                  required
                  value={auditForm.audit_code}
                  onChange={(e) => setAuditForm({ ...auditForm, audit_code: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.audit.typeLabel")}</Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background"
                  value={auditForm.audit_type}
                  onChange={(e) => setAuditForm({ ...auditForm, audit_type: e.target.value })}
                >
                  <option value="PERIODIC">{t("audits_ext.auditTab.typePeriodic")}</option>
                  <option value="UNANNOUNCED">{t("audits_ext.auditTab.typeUnannounced")}</option>
                  <option value="PRE_CERTIFICATION">{t("audits_ext.auditTab.typePreCert")}</option>
                  <option value="FOLLOW_UP">{t("audits_ext.auditTab.typeFollowUp")}</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("audits_ext.modals.audit.titleLabel")}</Label>
              <Input
                required
                value={auditForm.title}
                onChange={(e) => setAuditForm({ ...auditForm, title: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.audit.deptLabel")}</Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background font-semibold"
                  value={auditForm.audited_dept}
                  onChange={(e) => setAuditForm({ ...auditForm, audited_dept: e.target.value })}
                >
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.audit.leadLabel")}</Label>
                <select
                  required
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background font-semibold"
                  value={auditForm.lead_auditor_name}
                  onChange={(e) =>
                    setAuditForm({ ...auditForm, lead_auditor_name: e.target.value })
                  }
                >
                  <option value="">{t("audits_ext.modals.audit.selectLead")}</option>
                  {users.map((u) => (
                    <option key={u.id} value={`${u.name} (${u.role})`}>
                      {u.name} — {u.role} [{u.dept}]
                    </option>
                  ))}
                  {auditForm.lead_auditor_name &&
                    !users.some(
                      (u) =>
                        `${u.name} (${u.role})` === auditForm.lead_auditor_name ||
                        u.name === auditForm.lead_auditor_name,
                    ) && (
                      <option value={auditForm.lead_auditor_name}>
                        {auditForm.lead_auditor_name}
                      </option>
                    )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.audit.startLabel")}</Label>
                <Input
                  type="date"
                  required
                  value={auditForm.start_date}
                  onChange={(e) => setAuditForm({ ...auditForm, start_date: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.audit.endLabel")}</Label>
                <Input
                  type="date"
                  required
                  value={auditForm.end_date}
                  onChange={(e) => setAuditForm({ ...auditForm, end_date: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("audits_ext.modals.audit.scopeLabel")}</Label>
              <Textarea
                rows={2}
                value={auditForm.scope}
                onChange={(e) => setAuditForm({ ...auditForm, scope: e.target.value })}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowAuditModal(false)}>
                {t("audits_ext.modals.cancel")}
              </Button>
              <Button type="submit" className="bg-primary text-primary-foreground">
                {t("audits_ext.modals.audit.saveBtn")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: ADD FINDING ==================== */}
      <Dialog open={showFindingModal} onOpenChange={setShowFindingModal}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("audits_ext.modals.finding.title")}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!selectedAudit) return;
              try {
                await api.post(`/audits/audits/${selectedAudit.audit_id}/findings`, {
                  ...findingForm,
                  audit_id: selectedAudit.audit_id,
                });
                toast.success(t("audits_ext.toast.findingSaved"));
                setShowFindingModal(false);
                loadFindings(selectedAudit.audit_id);
                fetchData();
              } catch (err: any) {
                toast.error(
                  t("audits_ext.toast.genericError", {
                    error: err.response?.data?.detail || err.message,
                  }),
                );
              }
            }}
            className="space-y-4 text-xs"
          >
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.finding.clauseLabel")}</Label>
                <Input
                  required
                  placeholder={t("audits_ext.modals.finding.clausePlaceholder")}
                  value={findingForm.clause_number}
                  onChange={(e) =>
                    setFindingForm({ ...findingForm, clause_number: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1 col-span-2">
                <Label className="text-xs">{t("audits_ext.modals.finding.clauseTitleLabel")}</Label>
                <Input
                  required
                  placeholder={t("audits_ext.modals.finding.clauseTitlePlaceholder")}
                  value={findingForm.clause_title}
                  onChange={(e) => setFindingForm({ ...findingForm, clause_title: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("audits_ext.modals.finding.questionLabel")}</Label>
              <Textarea
                required
                rows={2}
                value={findingForm.question}
                onChange={(e) => setFindingForm({ ...findingForm, question: e.target.value })}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("audits_ext.modals.finding.evidenceLabel")}</Label>
              <Input
                placeholder={t("audits_ext.modals.finding.evidencePlaceholder")}
                value={findingForm.evidence_reviewed}
                onChange={(e) =>
                  setFindingForm({ ...findingForm, evidence_reviewed: e.target.value })
                }
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("audits_ext.modals.finding.resultLabel")}</Label>
              <select
                className="w-full border rounded-md px-3 py-2 text-xs bg-background font-bold"
                value={findingForm.result}
                onChange={(e) => setFindingForm({ ...findingForm, result: e.target.value })}
              >
                <option value="CONFORMITY">{t("audits_ext.modals.finding.optConformity")}</option>
                <option value="MINOR_NC">{t("audits_ext.modals.finding.optMinor")}</option>
                <option value="MAJOR_NC">{t("audits_ext.modals.finding.optMajor")}</option>
                <option value="OFI">{t("audits_ext.modals.finding.optOfi")}</option>
              </select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("audits_ext.modals.finding.notesLabel")}</Label>
              <Textarea
                rows={2}
                placeholder={t("audits_ext.modals.finding.notesPlaceholder")}
                value={findingForm.finding_notes}
                onChange={(e) => setFindingForm({ ...findingForm, finding_notes: e.target.value })}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowFindingModal(false)}>
                {t("audits_ext.modals.cancel")}
              </Button>
              <Button type="submit" className="bg-primary text-primary-foreground font-bold">
                {t("audits_ext.modals.finding.saveBtn")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: ADD COURSE ==================== */}
      <Dialog open={showCourseModal} onOpenChange={setShowCourseModal}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("audits_ext.modals.course.title")}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.post("/audits/training/courses", courseForm);
                toast.success(t("audits_ext.toast.courseCreated"));
                setShowCourseModal(false);
                fetchData();
              } catch (err: any) {
                toast.error(
                  t("audits_ext.toast.genericError", {
                    error: err.response?.data?.detail || err.message,
                  }),
                );
              }
            }}
            className="space-y-4 text-xs"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.course.codeLabel")}</Label>
                <Input
                  required
                  value={courseForm.course_code}
                  onChange={(e) => setCourseForm({ ...courseForm, course_code: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.course.categoryLabel")}</Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background font-semibold"
                  value={courseForm.category}
                  onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })}
                >
                  <option value="HACCP_CCP">{t("audits_ext.trainingTab.catHaccp")}</option>
                  <option value="FOOD_HYGIENE_GMP">{t("audits_ext.trainingTab.catGmp")}</option>
                  <option value="ALLERGEN_CONTROL">{t("audits_ext.trainingTab.catAllergen")}</option>
                  <option value="EMERGENCY_RECALL">{t("audits_ext.trainingTab.catRecall")}</option>
                  <option value="ISO_AWARENESS">{t("audits_ext.trainingTab.catIso")}</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("audits_ext.modals.course.titleLabel")}</Label>
              <Input
                required
                value={courseForm.title}
                onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.course.trainerLabel")}</Label>
                <select
                  required
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background font-semibold"
                  value={courseForm.trainer_name}
                  onChange={(e) => setCourseForm({ ...courseForm, trainer_name: e.target.value })}
                >
                  <option value="">{t("audits_ext.modals.course.selectTrainer")}</option>
                  <optgroup label={t("audits_ext.modals.course.internalGroup")}>
                    {users.map((u) => (
                      <option key={u.id} value={`${u.name} (${u.role})`}>
                        {u.name} — {u.role} [{u.dept}]
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={t("audits_ext.modals.course.externalGroup")}>
                    <option value="ThS. Nguyễn Văn An (Chuyên gia Lead Auditor)">
                      {t("audits_ext.modals.course.extTrainer1")}
                    </option>
                    <option value="Viện Đào Tạo Tiêu Chuẩn Chất Lượng">
                      {t("audits_ext.modals.course.extTrainer2")}
                    </option>
                    <option value="Tổ chức Chứng nhận Quốc tế">
                      {t("audits_ext.modals.course.extTrainer3")}
                    </option>
                  </optgroup>
                  {courseForm.trainer_name &&
                    !users.some((u) => `${u.name} (${u.role})` === courseForm.trainer_name) && (
                      <option value={courseForm.trainer_name}>{courseForm.trainer_name}</option>
                    )}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.course.audienceLabel")}</Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background font-semibold"
                  value={courseForm.target_dept}
                  onChange={(e) => setCourseForm({ ...courseForm, target_dept: e.target.value })}
                >
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.course.dateLabel")}</Label>
                <Input
                  type="date"
                  required
                  value={courseForm.schedule_date}
                  onChange={(e) => setCourseForm({ ...courseForm, schedule_date: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.course.durationLabel")}</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={courseForm.duration_hours}
                  onChange={(e) =>
                    setCourseForm({
                      ...courseForm,
                      duration_hours: parseFloat(e.target.value) || 4.0,
                    })
                  }
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowCourseModal(false)}>
                {t("audits_ext.modals.cancel")}
              </Button>
              <Button type="submit" className="bg-primary text-primary-foreground font-bold">
                {t("audits_ext.modals.course.saveBtn")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: ADD PARTICIPANT ==================== */}
      <Dialog open={showParticipantModal} onOpenChange={setShowParticipantModal}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("audits_ext.modals.participant.title")}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!selectedCourse) return;
              try {
                const passed = participantForm.post_test_score >= 70;
                await api.post(
                  `/audits/training/courses/${selectedCourse.course_id}/participants`,
                  {
                    ...participantForm,
                    course_id: selectedCourse.course_id,
                    evaluation_result: passed ? "PASSED" : "FAILED",
                    certificate_issued: passed,
                  },
                );
                toast.success(t("audits_ext.toast.participantAdded"));
                setShowParticipantModal(false);
                loadParticipants(selectedCourse.course_id);
                fetchData();
              } catch (err: any) {
                toast.error(
                  t("audits_ext.toast.genericError", {
                    error: err.response?.data?.detail || err.message,
                  }),
                );
              }
            }}
            className="space-y-4 text-xs"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.participant.codeLabel")}</Label>
                <Input
                  required
                  value={participantForm.employee_code}
                  onChange={(e) =>
                    setParticipantForm({ ...participantForm, employee_code: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.participant.nameLabel")}</Label>
                <Input
                  required
                  value={participantForm.employee_name}
                  onChange={(e) =>
                    setParticipantForm({ ...participantForm, employee_name: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.participant.deptLabel")}</Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background font-semibold"
                  value={participantForm.department}
                  onChange={(e) =>
                    setParticipantForm({ ...participantForm, department: e.target.value })
                  }
                >
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.participant.positionLabel")}</Label>
                <Input
                  value={participantForm.position}
                  onChange={(e) =>
                    setParticipantForm({ ...participantForm, position: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.participant.preTestLabel")}</Label>
                <Input
                  type="number"
                  step="1"
                  value={participantForm.pre_test_score}
                  onChange={(e) =>
                    setParticipantForm({
                      ...participantForm,
                      pre_test_score: parseFloat(e.target.value) || 0,
                    })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.participant.postTestLabel")}</Label>
                <Input
                  type="number"
                  step="1"
                  required
                  value={participantForm.post_test_score}
                  onChange={(e) =>
                    setParticipantForm({
                      ...participantForm,
                      post_test_score: parseFloat(e.target.value) || 0,
                    })
                  }
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowParticipantModal(false)}
              >
                {t("audits_ext.modals.cancel")}
              </Button>
              <Button type="submit" className="bg-primary text-primary-foreground font-bold">
                {t("audits_ext.modals.participant.saveBtn")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: TRAINING REQUEST (BM01-QTĐT) ==================== */}
      <Dialog open={showRequestModal} onOpenChange={setShowRequestModal}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingRequest
                ? t("audits_ext.modals.request.editTitle")
                : t("audits_ext.modals.request.createTitle")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveRequest} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.request.codeLabel")}</Label>
                <Input
                  required
                  value={requestForm.request_code}
                  onChange={(e) => setRequestForm({ ...requestForm, request_code: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.request.dateLabel")}</Label>
                <Input
                  type="date"
                  required
                  value={requestForm.request_date}
                  onChange={(e) => setRequestForm({ ...requestForm, request_date: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("audits_ext.modals.request.topicLabel")}</Label>
              <Input
                required
                placeholder={t("audits_ext.modals.request.topicPlaceholder")}
                value={requestForm.training_topic}
                onChange={(e) => setRequestForm({ ...requestForm, training_topic: e.target.value })}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("audits_ext.modals.request.reasonLabel")}</Label>
              <Textarea
                rows={2}
                required
                placeholder={t("audits_ext.modals.request.reasonPlaceholder")}
                value={requestForm.reason_and_objective}
                onChange={(e) =>
                  setRequestForm({ ...requestForm, reason_and_objective: e.target.value })
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.request.deptLabel")}</Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background font-semibold"
                  value={requestForm.department}
                  onChange={(e) => setRequestForm({ ...requestForm, department: e.target.value })}
                >
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.request.requesterLabel")}</Label>
                <Input
                  required
                  value={requestForm.requested_by}
                  onChange={(e) => setRequestForm({ ...requestForm, requested_by: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.request.audienceLabel")}</Label>
                <Input
                  placeholder={t("audits_ext.modals.request.audiencePlaceholder")}
                  value={requestForm.target_audience}
                  onChange={(e) =>
                    setRequestForm({ ...requestForm, target_audience: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.request.countLabel")}</Label>
                <Input
                  type="number"
                  min="1"
                  value={requestForm.expected_participants_count}
                  onChange={(e) =>
                    setRequestForm({
                      ...requestForm,
                      expected_participants_count: parseInt(e.target.value) || 1,
                    })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.request.timeframeLabel")}</Label>
                <Input
                  placeholder={t("audits_ext.modals.request.timeframePlaceholder")}
                  value={requestForm.expected_timeframe}
                  onChange={(e) =>
                    setRequestForm({ ...requestForm, expected_timeframe: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.request.trainerLabel")}</Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background font-semibold"
                  value={requestForm.proposed_trainer}
                  onChange={(e) =>
                    setRequestForm({ ...requestForm, proposed_trainer: e.target.value })
                  }
                >
                  <option value="">{t("audits_ext.modals.request.selectTrainer")}</option>
                  <optgroup label={t("audits_ext.modals.course.internalGroup")}>
                    {users.map((u) => (
                      <option key={u.id} value={`${u.name} (${u.role})`}>
                        {u.name} — {u.role} [{u.dept}]
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={t("audits_ext.modals.course.externalGroup")}>
                    <option value="Viện Đào Tạo Tiêu Chuẩn Chất Lượng">
                      {t("audits_ext.modals.course.extTrainer2")}
                    </option>
                    <option value="Chuyên gia Đánh giá Trưởng Lead Auditor">
                      {t("audits_ext.modals.course.extTrainer1")}
                    </option>
                    <option value="Tổ chức Chứng nhận Quốc tế">
                      {t("audits_ext.modals.course.extTrainer3")}
                    </option>
                  </optgroup>
                  {requestForm.proposed_trainer &&
                    !users.some(
                      (u) => `${u.name} (${u.role})` === requestForm.proposed_trainer,
                    ) && (
                      <option value={requestForm.proposed_trainer}>
                        {requestForm.proposed_trainer}
                      </option>
                    )}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.request.costLabel")}</Label>
                <Input
                  type="number"
                  step="50000"
                  value={requestForm.estimated_cost}
                  onChange={(e) =>
                    setRequestForm({
                      ...requestForm,
                      estimated_cost: parseFloat(e.target.value) || 0,
                    })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 border-t">
              <div className="space-y-1">
                <Label className="text-xs">
                  {t("audits_ext.modals.request.approvalStatusLabel")}
                </Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background font-semibold"
                  value={requestForm.approval_status}
                  onChange={(e) =>
                    setRequestForm({ ...requestForm, approval_status: e.target.value as any })
                  }
                >
                  <option value="PENDING">{t("audits_ext.requestTab.statusPending")}</option>
                  <option value="APPROVED">{t("audits_ext.requestTab.statusApproved")}</option>
                  <option value="REJECTED">{t("audits_ext.requestTab.statusRejected")}</option>
                </select>
              </div>
              <div className="space-y-1 col-span-2">
                <Label className="text-xs">{t("audits_ext.modals.request.approverLabel")}</Label>
                <Input
                  placeholder={t("audits_ext.modals.request.approverPlaceholder")}
                  value={requestForm.approved_by || ""}
                  onChange={(e) =>
                    setRequestForm({
                      ...requestForm,
                      approved_by: e.target.value,
                      approval_notes: e.target.value,
                    })
                  }
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowRequestModal(false)}>
                {t("audits_ext.modals.cancel")}
              </Button>
              <Button
                type="submit"
                className="bg-purple-600 hover:bg-purple-700 text-white font-bold"
              >
                {editingRequest
                  ? t("audits_ext.modals.request.saveEdit")
                  : t("audits_ext.modals.request.saveCreate")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: TRAINING EVALUATION (BM04-QTĐT) ==================== */}
      <Dialog open={showEvalModal} onOpenChange={setShowEvalModal}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingEvaluation
                ? t("audits_ext.modals.eval.editTitle")
                : t("audits_ext.modals.eval.createTitle")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveEval} className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.eval.codeLabel")}</Label>
                <Input
                  required
                  value={evalForm.evaluation_code}
                  onChange={(e) => setEvalForm({ ...evalForm, evaluation_code: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.eval.dateLabel")}</Label>
                <Input
                  type="date"
                  required
                  value={evalForm.evaluation_date}
                  onChange={(e) => setEvalForm({ ...evalForm, evaluation_date: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.eval.periodLabel")}</Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background font-semibold"
                  value={evalForm.post_training_period}
                  onChange={(e) =>
                    setEvalForm({ ...evalForm, post_training_period: e.target.value as any })
                  }
                >
                  <option value="1_MONTH">{t("audits_ext.modals.eval.period1m")}</option>
                  <option value="3_MONTHS">{t("audits_ext.modals.eval.period3m")}</option>
                  <option value="6_MONTHS">{t("audits_ext.modals.eval.period6m")}</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("audits_ext.modals.eval.courseLabel")}</Label>
              <select
                className="w-full border rounded-md px-3 py-2 text-xs bg-background font-semibold"
                value={evalForm.course_id || ""}
                onChange={(e) =>
                  setEvalForm({
                    ...evalForm,
                    course_id: e.target.value || "",
                  })
                }
              >
                <option value="">{t("audits_ext.modals.eval.selectCourse")}</option>
                {courses.map((c) => (
                  <option key={c.course_id} value={c.course_id}>
                    [{c.course_code}] {c.title} ({c.schedule_date})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.eval.empCodeLabel")}</Label>
                <Input
                  required
                  value={evalForm.employee_code}
                  onChange={(e) => setEvalForm({ ...evalForm, employee_code: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.eval.empNameLabel")}</Label>
                <Input
                  required
                  value={evalForm.evaluated_employee_name}
                  onChange={(e) =>
                    setEvalForm({ ...evalForm, evaluated_employee_name: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.eval.deptLabel")}</Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background font-semibold"
                  value={evalForm.department}
                  onChange={(e) => setEvalForm({ ...evalForm, department: e.target.value })}
                >
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.eval.evaluatorLabel")}</Label>
                <Input
                  required
                  value={evalForm.evaluator_name}
                  onChange={(e) => setEvalForm({ ...evalForm, evaluator_name: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.eval.evaluatorTitleLabel")}</Label>
                <Input
                  value={evalForm.evaluator_title}
                  onChange={(e) => setEvalForm({ ...evalForm, evaluator_title: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 bg-purple-50/50 dark:bg-purple-950/20 rounded-xl border border-purple-100">
              <div className="space-y-1">
                <Label className="text-xs font-bold text-purple-900 dark:text-purple-200">
                  {t("audits_ext.modals.eval.ratingLabel")}
                </Label>
                <Input
                  type="number"
                  step="0.1"
                  min="1"
                  max="5"
                  required
                  value={evalForm.overall_rating}
                  onChange={(e) => {
                    const rating = parseFloat(e.target.value) || 0;
                    setEvalForm({
                      ...evalForm,
                      overall_rating: rating,
                      is_effective: rating >= 3.5,
                    });
                  }}
                />
              </div>
              <div className="space-y-1 flex flex-col justify-end">
                <Label className="text-xs font-bold text-purple-900 dark:text-purple-200">
                  {t("audits_ext.modals.eval.conclusionLabel")}
                </Label>
                <div className="flex items-center gap-2 mt-2">
                  <input
                    type="checkbox"
                    id="is_effective_check"
                    checked={evalForm.is_effective}
                    onChange={(e) => setEvalForm({ ...evalForm, is_effective: e.target.checked })}
                    className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                  />
                  <label
                    htmlFor="is_effective_check"
                    className="text-xs font-bold text-foreground cursor-pointer"
                  >
                    {evalForm.is_effective
                      ? t("audits_ext.modals.eval.effectiveCheck")
                      : t("audits_ext.modals.eval.notEffectiveCheck")}
                  </label>
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("audits_ext.modals.eval.improvementsLabel")}</Label>
              <Textarea
                rows={2}
                placeholder={t("audits_ext.modals.eval.improvementsPlaceholder")}
                value={evalForm.improvements_observed}
                onChange={(e) =>
                  setEvalForm({ ...evalForm, improvements_observed: e.target.value })
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.eval.furtherLabel")}</Label>
                <Input
                  placeholder={t("audits_ext.modals.eval.furtherPlaceholder")}
                  value={evalForm.further_actions_needed}
                  onChange={(e) =>
                    setEvalForm({ ...evalForm, further_actions_needed: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.eval.reviewedByLabel")}</Label>
                <Input
                  value={evalForm.reviewed_by}
                  onChange={(e) => setEvalForm({ ...evalForm, reviewed_by: e.target.value })}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowEvalModal(false)}>
                {t("audits_ext.modals.cancel")}
              </Button>
              <Button
                type="submit"
                className="bg-purple-600 hover:bg-purple-700 text-white font-bold"
              >
                {editingEvaluation
                  ? t("audits_ext.modals.eval.saveEdit")
                  : t("audits_ext.modals.eval.saveCreate")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: ADD HEALTH DECLARATION ==================== */}
      <Dialog open={showHealthModal} onOpenChange={setShowHealthModal}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("audits_ext.modals.health.title")}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.post("/audits/health-declarations", healthForm);
                toast.success(t("audits_ext.toast.healthSaved"));
                setShowHealthModal(false);
                fetchData();
              } catch (err: any) {
                toast.error(
                  t("audits_ext.toast.genericError", {
                    error: err.response?.data?.detail || err.message,
                  }),
                );
              }
            }}
            className="space-y-4 text-xs"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.health.codeLabel")}</Label>
                <Input
                  required
                  value={healthForm.employee_code}
                  onChange={(e) => setHealthForm({ ...healthForm, employee_code: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.health.nameLabel")}</Label>
                <Input
                  required
                  value={healthForm.employee_name}
                  onChange={(e) => setHealthForm({ ...healthForm, employee_name: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1 col-span-2">
                <Label className="text-xs">{t("audits_ext.modals.health.deptLabel")}</Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background font-semibold"
                  value={healthForm.department}
                  onChange={(e) => setHealthForm({ ...healthForm, department: e.target.value })}
                >
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("audits_ext.modals.health.shiftLabel")}</Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background font-semibold"
                  value={healthForm.shift_name}
                  onChange={(e) => setHealthForm({ ...healthForm, shift_name: e.target.value })}
                >
                  <option value="Ca Sáng">{t("audits_ext.modals.health.shiftMorning")}</option>
                  <option value="Ca Chiều">{t("audits_ext.modals.health.shiftAfternoon")}</option>
                  <option value="Ca Đêm">{t("audits_ext.modals.health.shiftNight")}</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("audits_ext.modals.health.tempLabel")}</Label>
              <Input
                type="number"
                step="0.1"
                required
                value={healthForm.body_temperature}
                onChange={(e) =>
                  setHealthForm({
                    ...healthForm,
                    body_temperature: parseFloat(e.target.value) || 36.5,
                  })
                }
              />
            </div>

            {/* Symptoms Checklist */}
            <div className="p-3 bg-slate-50 rounded-xl border space-y-2">
              <Label className="text-xs font-bold text-slate-800">
                {t("audits_ext.modals.health.symptomsLabel")}
              </Label>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={healthForm.symptoms.fever}
                    onChange={(e) =>
                      setHealthForm({
                        ...healthForm,
                        symptoms: { ...healthForm.symptoms, fever: e.target.checked },
                      })
                    }
                    className="rounded text-rose-600"
                  />
                  <span>{t("audits_ext.modals.health.symFever")}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={healthForm.symptoms.cough}
                    onChange={(e) =>
                      setHealthForm({
                        ...healthForm,
                        symptoms: { ...healthForm.symptoms, cough: e.target.checked },
                      })
                    }
                    className="rounded text-amber-600"
                  />
                  <span>{t("audits_ext.modals.health.symCough")}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={healthForm.symptoms.open_wound}
                    onChange={(e) =>
                      setHealthForm({
                        ...healthForm,
                        symptoms: { ...healthForm.symptoms, open_wound: e.target.checked },
                      })
                    }
                    className="rounded text-rose-600"
                  />
                  <span>{t("audits_ext.modals.health.symOpenWound")}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={healthForm.symptoms.diarrhea}
                    onChange={(e) =>
                      setHealthForm({
                        ...healthForm,
                        symptoms: { ...healthForm.symptoms, diarrhea: e.target.checked },
                      })
                    }
                    className="rounded text-rose-600"
                  />
                  <span>{t("audits_ext.modals.health.symDiarrhea")}</span>
                </label>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowHealthModal(false)}>
                {t("audits_ext.modals.cancel")}
              </Button>
              <Button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              >
                {t("audits_ext.modals.health.saveBtn")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: PRINT BM-AUDIT-01 ==================== */}
      <Dialog open={showPrintAuditModal} onOpenChange={setShowPrintAuditModal}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto print:p-0 print:border-none print:shadow-none">
          <DialogHeader className="print:hidden">
            <DialogTitle>{t("audits_ext.print.audit.modalTitle")}</DialogTitle>
          </DialogHeader>

          {selectedAudit && (
            <div
              id="printable-audit"
              className="bg-white text-slate-900 p-8 rounded-lg border font-sans text-xs space-y-6"
            >
              <div className="flex items-center justify-between border-b-2 border-slate-900 pb-4">
                <div className="flex items-center gap-3">
                  <img src={logoImg} alt="WCERT Logo" className="h-14 w-auto object-contain" />
                  <div>
                    <h2 className="font-extrabold text-base tracking-tight text-slate-900">
                      {t("audits_ext.print.companyName")}
                    </h2>
                    <p className="text-[11px] text-slate-600">
                      {t("audits_ext.print.audit.deptSub")}
                    </p>
                  </div>
                </div>
                <div className="text-right text-[11px] text-slate-600">
                  <p className="font-bold text-slate-900 text-sm">
                    {t("audits_ext.print.audit.formCode")}
                  </p>
                  <p>{t("audits_ext.print.audit.standardClause")}</p>
                  <p>
                    {t("audits_ext.print.audit.codeLabel")}{" "}
                    <b className="text-blue-800">{selectedAudit.audit_code}</b>
                  </p>
                </div>
              </div>

              <div className="text-center space-y-1">
                <h1 className="text-lg font-black text-slate-900 uppercase">
                  {t("audits_ext.print.audit.docTitle")}
                </h1>
                <p className="text-xs text-slate-600">{selectedAudit.title}</p>
              </div>

              <div className="grid grid-cols-2 gap-4 border p-3 rounded-lg bg-slate-50 text-[11px]">
                <div>
                  <b>{t("audits_ext.print.audit.deptAudited")}</b> {selectedAudit.audited_dept}
                </div>
                <div>
                  <b>{t("audits_ext.print.audit.leadAuditor")}</b> {selectedAudit.lead_auditor_name}
                </div>
                <div>
                  <b>{t("audits_ext.print.audit.period")}</b> {selectedAudit.start_date} ~{" "}
                  {selectedAudit.end_date}
                </div>
                <div>
                  <b>{t("audits_ext.print.audit.type")}</b> {selectedAudit.audit_type}
                </div>
                <div className="col-span-2">
                  <b>{t("audits_ext.print.audit.scope")}</b> {selectedAudit.scope}
                </div>
              </div>

              {/* Table of Findings */}
              <div className="space-y-2">
                <h3 className="font-bold text-slate-900 uppercase text-xs">
                  {t("audits_ext.print.audit.tableTitle")}
                </h3>
                <table className="w-full border-collapse border border-slate-400 text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-400 font-bold text-center">
                      <th className="border border-slate-400 p-2 w-12">
                        {t("audits_ext.print.audit.colStt")}
                      </th>
                      <th className="border border-slate-400 p-2 w-24">
                        {t("audits_ext.print.audit.colClause")}
                      </th>
                      <th className="border border-slate-400 p-2">
                        {t("audits_ext.print.audit.colQuestion")}
                      </th>
                      <th className="border border-slate-400 p-2 w-28">
                        {t("audits_ext.print.audit.colResult")}
                      </th>
                      <th className="border border-slate-400 p-2">
                        {t("audits_ext.print.audit.colNotes")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {findings.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="border border-slate-300 p-4 text-center font-bold text-emerald-700 bg-emerald-50"
                        >
                          {t("audits_ext.print.audit.allConformity")}
                        </td>
                      </tr>
                    ) : (
                      findings.map((f, idx) => (
                        <tr key={f.finding_id} className="border-b border-slate-300">
                          <td className="border border-slate-300 p-2 text-center font-mono">
                            {idx + 1}
                          </td>
                          <td className="border border-slate-300 p-2 text-center font-bold font-mono">
                            {t("audits_ext.auditTab.clausePrefix", { clause: f.clause_number })}
                          </td>
                          <td className="border border-slate-300 p-2">
                            <b>{f.clause_title}</b>
                            <p className="text-slate-600 mt-0.5">{f.question}</p>
                          </td>
                          <td className="border border-slate-300 p-2 text-center font-bold">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[10px] ${
                                f.result === "MAJOR_NC"
                                  ? "bg-rose-100 text-rose-800 border border-rose-200"
                                  : f.result === "MINOR_NC"
                                    ? "bg-amber-100 text-amber-800 border border-amber-200"
                                    : f.result === "OFI"
                                      ? "bg-blue-100 text-blue-800 border border-blue-200"
                                      : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                              }`}
                            >
                              {f.result === "MAJOR_NC"
                                ? "MAJOR NC"
                                : f.result === "MINOR_NC"
                                  ? "MINOR NC"
                                  : f.result === "OFI"
                                    ? "OFI"
                                    : t("audits_ext.print.audit.resultConformity")}
                            </span>
                          </td>
                          <td className="border border-slate-300 p-2">
                            {f.finding_notes ? (
                              <p className="font-semibold text-slate-800">{f.finding_notes}</p>
                            ) : null}
                            {f.evidence_reviewed ? (
                              <p className="text-slate-500 text-[10px]">
                                {t("audits_ext.print.audit.evidencePrefix")} {f.evidence_reviewed}
                              </p>
                            ) : (
                              "--"
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-3 gap-6 pt-8 text-center text-xs">
                <div className="space-y-12">
                  <p className="font-bold text-slate-900">
                    {t("audits_ext.print.audit.sigDeptRep")}
                  </p>
                  <p className="font-semibold text-slate-700">
                    {t("audits_ext.print.audit.sigSignName")}
                  </p>
                </div>
                <div className="space-y-12">
                  <p className="font-bold text-slate-900">
                    {t("audits_ext.print.audit.sigLeadAuditor")}
                  </p>
                  <p className="font-semibold text-slate-700">{selectedAudit.lead_auditor_name}</p>
                </div>
                <div className="space-y-12">
                  <p className="font-bold text-slate-900">
                    {t("audits_ext.print.audit.sigDirector")}
                  </p>
                  <p className="font-semibold text-slate-700">
                    {t("audits_ext.print.audit.sigStamp")}
                  </p>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="print:hidden">
            <Button variant="outline" onClick={() => setShowPrintAuditModal(false)}>
              {t("audits_ext.modals.close")}
            </Button>
            <Button
              onClick={() => selectedAudit && triggerPrintAuditReport(selectedAudit, findings)}
              className="bg-primary text-primary-foreground font-bold"
            >
              <FileDown className="h-4 w-4 mr-1.5" /> {t("audits_ext.print.audit.exportBtn")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: PRINT BM-TRAIN-02 ==================== */}
      <Dialog open={showPrintTrainModal} onOpenChange={setShowPrintTrainModal}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto print:p-0 print:border-none print:shadow-none">
          <DialogHeader className="print:hidden">
            <DialogTitle>{t("audits_ext.print.train.modalTitle")}</DialogTitle>
          </DialogHeader>

          {selectedCourse && (
            <div
              id="printable-train"
              className="bg-white text-slate-900 p-8 rounded-lg border font-sans text-xs space-y-6"
            >
              <div className="flex items-center justify-between border-b-2 border-slate-900 pb-4">
                <div className="flex items-center gap-3">
                  <img src={logoImg} alt="WCERT Logo" className="h-14 w-auto object-contain" />
                  <div>
                    <h2 className="font-extrabold text-base tracking-tight text-slate-900">
                      {t("audits_ext.print.companyName")}
                    </h2>
                    <p className="text-[11px] text-slate-600">
                      {t("audits_ext.print.train.deptSub")}
                    </p>
                  </div>
                </div>
                <div className="text-right text-[11px] text-slate-600">
                  <p className="font-bold text-slate-900 text-sm">
                    {t("audits_ext.print.train.formCode")}
                  </p>
                  <p>{t("audits_ext.print.train.standardClause")}</p>
                  <p>
                    {t("audits_ext.print.train.codeLabel")}{" "}
                    <b className="text-purple-800">{selectedCourse.course_code}</b>
                  </p>
                </div>
              </div>

              <div className="text-center space-y-1">
                <h1 className="text-lg font-black text-slate-900 uppercase">
                  {t("audits_ext.print.train.docTitle")}
                </h1>
                <p className="text-xs text-slate-600">{selectedCourse.title}</p>
              </div>

              <div className="grid grid-cols-2 gap-4 border p-3 rounded-lg bg-slate-50 text-[11px]">
                <div>
                  <b>{t("audits_ext.print.train.trainerLabel")}</b> {selectedCourse.trainer_name}
                </div>
                <div>
                  <b>{t("audits_ext.print.train.scheduleLabel")}</b> {selectedCourse.schedule_date} (
                  {selectedCourse.duration_hours} {t("audits_ext.print.train.hoursUnit")})
                </div>
                <div>
                  <b>{t("audits_ext.print.train.audienceLabel")}</b> {selectedCourse.target_dept}
                </div>
                <div>
                  <b>{t("audits_ext.print.train.typeLabel")}</b>{" "}
                  {selectedCourse.training_type === "INTERNAL"
                    ? t("audits_ext.trainingTab.typeInternal")
                    : t("audits_ext.trainingTab.typeExternal")}
                </div>
              </div>

              {/* Table of Participants */}
              <div className="space-y-2">
                <h3 className="font-bold text-slate-900 uppercase text-xs">
                  {t("audits_ext.print.train.tableTitle")}
                </h3>
                <table className="w-full border-collapse border border-slate-400 text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-400 font-bold text-center">
                      <th className="border border-slate-400 p-2 w-12">
                        {t("audits_ext.print.train.colStt")}
                      </th>
                      <th className="border border-slate-400 p-2 w-20">
                        {t("audits_ext.print.train.colEmpCode")}
                      </th>
                      <th className="border border-slate-400 p-2">
                        {t("audits_ext.print.train.colEmpName")}
                      </th>
                      <th className="border border-slate-400 p-2 w-32">
                        {t("audits_ext.print.train.colDept")}
                      </th>
                      <th className="border border-slate-400 p-2 w-20">
                        {t("audits_ext.print.train.colPre")}
                      </th>
                      <th className="border border-slate-400 p-2 w-20">
                        {t("audits_ext.print.train.colPost")}
                      </th>
                      <th className="border border-slate-400 p-2 w-24">
                        {t("audits_ext.print.train.colResult")}
                      </th>
                      <th className="border border-slate-400 p-2 w-24">
                        {t("audits_ext.print.train.colCert")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {participants.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="border border-slate-300 p-4 text-center text-slate-500 italic bg-slate-50"
                        >
                          {t("audits_ext.print.train.noParticipants")}
                        </td>
                      </tr>
                    ) : (
                      participants.map((p, idx) => (
                        <tr key={p.participant_id} className="border-b border-slate-300">
                          <td className="border border-slate-300 p-2 text-center font-mono">
                            {idx + 1}
                          </td>
                          <td className="border border-slate-300 p-2 text-center font-mono font-bold">
                            {p.employee_code}
                          </td>
                          <td className="border border-slate-300 p-2 font-bold">
                            {p.employee_name}
                          </td>
                          <td className="border border-slate-300 p-2">{p.department}</td>
                          <td className="border border-slate-300 p-2 text-center font-mono">
                            {p.pre_test_score !== null ? `${p.pre_test_score}` : "--"}
                          </td>
                          <td className="border border-slate-300 p-2 text-center font-mono font-bold text-purple-800">
                            {p.post_test_score !== null ? `${p.post_test_score}` : "--"}
                          </td>
                          <td className="border border-slate-300 p-2 text-center font-bold">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[10px] ${p.evaluation_result === "PASSED" ? "bg-emerald-100 text-emerald-800 border border-emerald-200" : "bg-rose-100 text-rose-800 border border-rose-200"}`}
                            >
                              {p.evaluation_result === "PASSED"
                                ? t("audits_ext.print.train.passed")
                                : t("audits_ext.print.train.failed")}
                            </span>
                          </td>
                          <td className="border border-slate-300 p-2 text-center">
                            {p.certificate_issued ? (
                              <span className="text-emerald-700 font-bold">
                                {t("audits_ext.print.train.certYes")}
                              </span>
                            ) : (
                              <span className="text-slate-400">
                                {t("audits_ext.print.train.certNo")}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs">
                <div className="space-y-12">
                  <p className="font-bold text-slate-900">
                    {t("audits_ext.print.train.sigTrainer")}
                  </p>
                  <p className="font-semibold text-slate-700">{selectedCourse.trainer_name}</p>
                </div>
                <div className="space-y-12">
                  <p className="font-bold text-slate-900">
                    {t("audits_ext.print.train.sigHrQa")}
                  </p>
                  <p className="font-semibold text-slate-700">
                    {t("audits_ext.print.train.sigSignConfirm")}
                  </p>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="print:hidden">
            <Button variant="outline" onClick={() => setShowPrintTrainModal(false)}>
              {t("audits_ext.modals.close")}
            </Button>
            <Button
              onClick={() =>
                selectedCourse && triggerPrintTrainingRecord(selectedCourse, participants)
              }
              className="bg-primary text-primary-foreground font-bold"
            >
              <FileDown className="h-4 w-4 mr-1.5" /> {t("audits_ext.print.train.exportBtn")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: PRINT BM-HEALTH-03 ==================== */}
      <Dialog open={showPrintHealthModal} onOpenChange={setShowPrintHealthModal}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto print:p-0 print:border-none print:shadow-none">
          <DialogHeader className="print:hidden">
            <DialogTitle>{t("audits_ext.print.health.modalTitle")}</DialogTitle>
          </DialogHeader>

          <div
            id="printable-health"
            className="bg-white text-slate-900 p-8 rounded-lg border font-sans text-xs space-y-6"
          >
            <div className="flex items-center justify-between border-b-2 border-slate-900 pb-4">
              <div className="flex items-center gap-3">
                <img src={logoImg} alt="WCERT Logo" className="h-14 w-auto object-contain" />
                <div>
                  <h2 className="font-extrabold text-base tracking-tight text-slate-900">
                    {t("audits_ext.print.companyName")}
                  </h2>
                  <p className="text-[11px] text-slate-600">
                    {t("audits_ext.print.health.deptSub")}
                  </p>
                </div>
              </div>
              <div className="text-right text-[11px] text-slate-600">
                <p className="font-bold text-slate-900 text-sm">
                  {t("audits_ext.print.health.formCode")}
                </p>
                <p>{t("audits_ext.print.health.standardClause")}</p>
                <p>
                  {t("audits_ext.print.health.printDateLabel")}{" "}
                  {new Date().toLocaleDateString("vi-VN")}
                </p>
              </div>
            </div>

            <div className="text-center space-y-1">
              <h1 className="text-lg font-black text-slate-900 uppercase">
                {t("audits_ext.print.health.docTitle")}
              </h1>
              <p className="text-xs text-slate-600">{t("audits_ext.print.health.docSubtitle")}</p>
            </div>

            {/* Table of Health Declarations */}
            <table className="w-full border-collapse border border-slate-400 text-[11px]">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-400 font-bold text-center">
                  <th className="border border-slate-400 p-2 w-10">
                    {t("audits_ext.print.health.colStt")}
                  </th>
                  <th className="border border-slate-400 p-2 w-16">
                    {t("audits_ext.print.health.colEmpCode")}
                  </th>
                  <th className="border border-slate-400 p-2">
                    {t("audits_ext.print.health.colEmpName")}
                  </th>
                  <th className="border border-slate-400 p-2 w-28">
                    {t("audits_ext.print.health.colDept")}
                  </th>
                  <th className="border border-slate-400 p-2 w-16">
                    {t("audits_ext.print.health.colShift")}
                  </th>
                  <th className="border border-slate-400 p-2 w-16">
                    {t("audits_ext.print.health.colTemp")}
                  </th>
                  <th className="border border-slate-400 p-2">
                    {t("audits_ext.print.health.colSymptoms")}
                  </th>
                  <th className="border border-slate-400 p-2 w-28">
                    {t("audits_ext.print.health.colResult")}
                  </th>
                  <th className="border border-slate-400 p-2 w-24">
                    {t("audits_ext.print.health.colChecker")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {healthLogs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="border border-slate-300 p-4 text-center text-slate-500 italic bg-slate-50"
                    >
                      {t("audits_ext.print.health.noRows")}
                    </td>
                  </tr>
                ) : (
                  healthLogs.map((h, idx) => (
                    <tr key={h.declaration_id} className="border-b border-slate-300">
                      <td className="border border-slate-300 p-2 text-center font-mono">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-300 p-2 text-center font-mono font-bold">
                        {h.employee_code}
                      </td>
                      <td className="border border-slate-300 p-2 font-bold">{h.employee_name}</td>
                      <td className="border border-slate-300 p-2">{h.department}</td>
                      <td className="border border-slate-300 p-2 text-center">{h.shift_name}</td>
                      <td className="border border-slate-300 p-2 text-center font-mono font-bold">
                        {h.body_temperature}°C
                      </td>
                      <td className="border border-slate-300 p-2">
                        {h.symptoms?.fever ? (
                          <span className="text-rose-600 font-bold">
                            {t("audits_ext.healthTab.symFever")}.{" "}
                          </span>
                        ) : (
                          ""
                        )}
                        {h.symptoms?.cough ? (
                          <span className="text-amber-600">
                            {t("audits_ext.healthTab.symCough")}.{" "}
                          </span>
                        ) : (
                          ""
                        )}
                        {h.symptoms?.open_wound ? (
                          <span className="text-rose-600 font-bold">
                            {t("audits_ext.healthTab.symOpenWound")}.{" "}
                          </span>
                        ) : (
                          ""
                        )}
                        {h.symptoms?.diarrhea ? (
                          <span className="text-rose-600 font-bold">
                            {t("audits_ext.healthTab.symDiarrhea")}.{" "}
                          </span>
                        ) : (
                          ""
                        )}
                        {!h.symptoms?.fever &&
                        !h.symptoms?.cough &&
                        !h.symptoms?.open_wound &&
                        !h.symptoms?.diarrhea ? (
                          <span className="text-emerald-700">
                            {t("audits_ext.print.health.normal")}
                          </span>
                        ) : (
                          ""
                        )}
                      </td>
                      <td className="border border-slate-300 p-2 text-center font-bold">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] ${
                            h.cleared_for_shift === "CLEARED"
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                              : h.cleared_for_shift === "RESTRICTED"
                                ? "bg-amber-100 text-amber-800 border border-amber-200"
                                : "bg-rose-100 text-rose-800 border border-rose-200"
                          }`}
                        >
                          {h.cleared_for_shift === "CLEARED"
                            ? t("audits_ext.print.health.cleared")
                            : h.cleared_for_shift === "RESTRICTED"
                              ? t("audits_ext.print.health.restricted")
                              : t("audits_ext.print.health.suspended")}
                        </span>
                      </td>
                      <td className="border border-slate-300 p-2 text-center">
                        {h.supervisor_name}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs">
              <div className="space-y-12">
                <p className="font-bold text-slate-900">{t("audits_ext.print.health.sigMedic")}</p>
                <p className="font-semibold text-slate-700">
                  {t("audits_ext.print.health.sigSignName")}
                </p>
              </div>
              <div className="space-y-12">
                <p className="font-bold text-slate-900">{t("audits_ext.print.health.sigFsms")}</p>
                <p className="font-semibold text-slate-700">
                  {t("audits_ext.print.health.sigSignConfirm")}
                </p>
              </div>
            </div>
          </div>

          <DialogFooter className="print:hidden">
            <Button variant="outline" onClick={() => setShowPrintHealthModal(false)}>
              {t("audits_ext.modals.close")}
            </Button>
            <Button
              onClick={() => triggerPrintHealthLog(healthLogs)}
              className="bg-primary text-primary-foreground font-bold"
            >
              <FileDown className="h-4 w-4 mr-1.5" /> {t("audits_ext.print.health.exportBtn")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: WORKFLOW STUDIO ==================== */}
      {showWorkflowModal && workflowTemplate && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-5xl h-[88vh] bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b shrink-0">
              <div className="flex items-center gap-2">
                <GitFork className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900">{workflowTemplate.title}</h3>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowWorkflowModal(false)}
                className="text-xs"
              >
                {t("audits_ext.workflow.close")}
              </Button>
            </div>
            <div className="flex-1 overflow-auto pt-4 space-y-4">
              <p className="text-sm text-slate-600">{workflowTemplate.description}</p>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs font-medium">
                <div className="rounded-lg border p-3 bg-slate-50">{t("audits_ext.workflow.step1")}</div>
                <div className="rounded-lg border p-3 bg-blue-50">{t("audits_ext.workflow.step2")}</div>
                <div className="rounded-lg border p-3 bg-amber-50">{t("audits_ext.workflow.step3")}</div>
                <div className="rounded-lg border p-3 bg-emerald-50">{t("audits_ext.workflow.step4")}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: MODULE GUIDE ==================== */}
      <ModuleGuideModal module="audits" isOpen={showGuide} onClose={() => setShowGuide(false)} />
    </div>
  );
}

export default AuditManagementPage;
