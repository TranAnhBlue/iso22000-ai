import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { AppShell } from "@/components/AppShell";
import { PageHeader, AIBadge } from "@/components/PageHeader";
import { PlatformTenantGate } from "@/components/PlatformTenantGate";
import { TenantFormsSection } from "@/components/builder/TenantFormsSection";
import { useTranslation } from "react-i18next";
import i18n from "@/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
  BookOpen,
} from "lucide-react";
import api from "@/lib/api";
import { initCached, isCached } from "@/lib/apiCache";
import { normalizeWorkflowForSave, workflowErrorMessage } from "@/lib/workflow";
import { toast } from "sonner";
// WorkflowBuilder removed per An Giang 8-module scope; CAPA uses native state transitions.
type WorkflowTemplateData = any;
import { useOrgData } from "@/lib/departments";
import { EmptyState } from "@/components/EmptyState";
import { ModuleGuideModal } from "@/components/ModuleGuideModal";
import { printHtml } from "@/lib/print";
import { LOGO_BASE64 } from "@/assets/logoBase64";

export const Route = createFileRoute("/capa")({
  head: () => ({
    meta: [
      { title: i18n.t("capa_ext.meta.title") },
      {
        name: "description",
        content: i18n.t("capa_ext.meta.description"),
      },
      { property: "og:title", content: i18n.t("capa_ext.meta.ogTitle") },
      {
        property: "og:description",
        content: i18n.t("capa_ext.meta.ogDescription"),
      },
    ],
  }),
  component: () => (
    <AppShell module="capa">
      <PlatformTenantGate moduleKey="capa">
        <div className="space-y-6">
          <CAPAManagementPage />
          <TenantFormsSection
            moduleKey="capa"
            title="Biểu Mẫu Xử Lý Sai Lệch, SP Không Phù Hợp & Thu Hồi"
            description="Phiếu xử lý sai lệch OPRP/CCP, khiếu nại ATTP, thu hồi và hành động khắc phục (tự động tạo NC khi cần)."
          />
        </div>
      </PlatformTenantGate>
    </AppShell>
  ),
});

// ==================== INTERFACES ====================
interface NonConformance {
  nc_id: string;
  nc_number: string;
  title: string;
  source:
    | "HACCP_CCP"
    | "PRP_GMP"
    | "IQC_INCOMING"
    | "INTERNAL_AUDIT"
    | "CUSTOMER_COMPLAINT"
    | "EQUIPMENT_FAIL"
    | string;
  severity: "CRITICAL" | "MAJOR" | "MINOR" | "OFI" | string;
  detected_date?: string;
  detected_by_name?: string;
  occurred_date?: string;
  occurred_location?: string;
  description: string;
  lot_number?: string;
  affected_lot_number?: string;
  affected_quantity?: string;
  reported_by_name?: string;
  immediate_action?: string;
  status: "OPEN" | "INVESTIGATING" | "CAPA_REQUIRED" | "CLOSED" | string;
  capa_id?: string;
  created_at?: string;
}

interface CAPAPlan {
  capa_id: string;
  capa_number: string;
  nc_id: string;
  title?: string;
  root_cause_method?: string;
  root_cause_summary: string;
  five_why_analysis?: {
    why1: string;
    why2: string;
    why3: string;
    why4: string;
    why5: string;
  };
  fishbone_analysis?: {
    man?: string[];
    machine?: string[];
    material?: string[];
    method?: string[];
    measurement?: string[];
    environment?: string[];
  };
  corrective_action: string;
  preventive_action?: string;
  assigned_to_name?: string;
  assigned_dept?: string;
  target_date: string;
  completed_date?: string;
  verified_by_name?: string;
  verification_date?: string;
  verification_result?: string;
  verification_status: "PENDING_VERIFY" | "EFFECTIVE" | "INEFFECTIVE";
  status: "DRAFT" | "IN_PROGRESS" | "PENDING_VERIFICATION" | "COMPLETED" | "OVERDUE";
  review_status?: "DRAFT" | "PENDING_REVIEW" | "REVIEWED" | "APPROVED" | "REJECTED" | string;
  reviewed_by_name?: string;
  reviewed_at?: string;
  review_comments?: string;
  approved_by_name?: string;
  approved_at?: string;
  approval_comments?: string;
  evidence_urls?: string[];
  nc_number?: string;
  nc_title?: string;
  nc_severity?: string;
  created_at?: string;
}

type CAPARecord = CAPAPlan;

interface CAPAStats {
  total_ncs: number;
  critical_ncs: number;
  open_ncs: number;
  closed_ncs: number;
  total_capas: number;
  in_progress_capas: number;
  pending_verify_capas: number;
  completed_capas: number;
  overdue_capas: number;
  effectiveness_rate: number;
}

// ==================== MAIN COMPONENT ====================
function CAPAManagementPage() {
  const { t } = useTranslation();
  const { departments, users, userNames } = useOrgData();
  const [activeTab, setActiveTab] = useState<"ncs" | "capas" | "ai_studio" | "verification">("ncs");
  const [stats, setStats] = useState<CAPAStats>(() =>
    initCached("/capa/stats", {
      total_ncs: 0,
      critical_ncs: 0,
      open_ncs: 0,
      closed_ncs: 0,
      total_capas: 0,
      in_progress_capas: 0,
      pending_verify_capas: 0,
      completed_capas: 0,
      overdue_capas: 0,
      effectiveness_rate: 100.0,
    }),
  );

  const [ncs, setNcs] = useState<NonConformance[]>(() => initCached("/capa/ncs", []));
  const [capas, setCapas] = useState<CAPARecord[]>(() => initCached("/capa/records", []));
  const [loading, setLoading] = useState(() => !isCached("/capa/ncs"));

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [severityFilter, setSeverityFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Modals
  const [showNCModal, setShowNCModal] = useState(false);
  const [editingNC, setEditingNC] = useState<NonConformance | null>(null);

  const [showCAPAModal, setShowCAPAModal] = useState(false);
  const [editingCAPA, setEditingCAPA] = useState<CAPARecord | null>(null);
  const [selectedNCForCAPA, setSelectedNCForCAPA] = useState<NonConformance | null>(null);

  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [verifyingCAPA, setVerifyingCAPA] = useState<CAPARecord | null>(null);
  const [verificationForm, setVerificationForm] = useState({
    verified_by_name: "",
    verification_result: "",
    verification_status: "EFFECTIVE",
  });
  const [capaAction, setCapaAction] = useState<{
    capa: CAPARecord;
    type: "review" | "approve" | "reject";
  } | null>(null);
  const [capaActionComments, setCapaActionComments] = useState("");
  const [evidenceCAPA, setEvidenceCAPA] = useState<CAPARecord | null>(null);
  const [evidenceText, setEvidenceText] = useState("");

  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printingCAPA, setPrintingCAPA] = useState<CAPARecord | null>(null);

  const [showWorkflowModal, setShowWorkflowModal] = useState(false);
  const [workflowTemplate, setWorkflowTemplate] = useState<WorkflowTemplateData | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  // AI Studio State
  const [aiSelectedNCId, setAiSelectedNCId] = useState<string>("");
  const [aiCustomTitle, setAiCustomTitle] = useState("");
  const [aiCustomDesc, setAiCustomDesc] = useState("");
  const [aiMethod, setAiMethod] = useState<"5_WHYS" | "FISHBONE_5M">("5_WHYS");
  const [ai5WhyResult, setAi5WhyResult] = useState<any>(null);
  const [aiFishboneResult, setAiFishboneResult] = useState<any>(null);
  const [aiSuggestResult, setAiSuggestResult] = useState<any>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Load Data
  const fetchData = async () => {
    try {
      setLoading(true);
      const [statsRes, ncsRes, capasRes] = await Promise.all([
        api.get("/capa/stats"),
        api.get("/capa/ncs"),
        api.get("/capa/records"),
      ]);
      setStats(statsRes.data);
      setNcs(ncsRes.data);
      setCapas(capasRes.data);
    } catch (err: any) {
      console.error("Error loading CAPA data:", err);
      toast.error(
        t("capa_ext.toast.loadError", { error: err.response?.data?.detail || err.message }),
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handlePrintCAPA = (capa: CAPARecord) => {
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>BM-CAPA-01 - ${capa.capa_number}</title>
        <meta charset="utf-8" />
        <style>
          @page { size: A4 portrait; margin: 12mm 15mm; }
          body { font-family: "Times New Roman", Times, serif; font-size: 10.5pt; line-height: 1.35; color: #000; background: #fff; margin: 0; padding: 10px; }
          .hdr-box { border: 2px solid #000; margin-bottom: 15px; }
          .hdr-tbl { width: 100%; border-collapse: collapse; text-align: center; }
          .hdr-tbl td { padding: 6px 8px; vertical-align: middle; border-right: 1.5px solid #000; }
          .hdr-tbl td:last-child { border-right: none; }
          .title { font-size: 13pt; font-weight: bold; text-transform: uppercase; margin: 0; }
          .sub { font-size: 9pt; font-style: italic; color: #333; margin-top: 2px; }
          .sec-box { border: 1px solid #000; margin-bottom: 12px; border-radius: 2px; }
          .sec-hdr { background: #f1f5f9; padding: 4px 8px; font-weight: bold; font-size: 10pt; text-transform: uppercase; border-bottom: 1px solid #000; }
          .sec-body { padding: 8px 10px; font-size: 10pt; }
          .grid-2 { display: table; width: 100%; }
          .col { display: table-cell; width: 50%; vertical-align: top; padding: 2px 4px; }
          .content-p { background: #f8fafc; border: 1px solid #cbd5e1; padding: 6px 8px; border-radius: 3px; margin: 4px 0 6px 0; font-family: sans-serif; font-size: 9.5pt; line-height: 1.4; }
          .sig-tbl { width: 100%; border-collapse: collapse; margin-top: 25px; text-align: center; font-size: 10pt; page-break-inside: avoid; }
          .sig-tbl td { width: 33.33%; vertical-align: top; }
          .footer-note { margin-top: 20px; font-size: 8pt; text-align: center; color: #64748b; border-top: 1px solid #cbd5e1; padding-top: 6px; }
        </style>
      </head>
      <body>
        <div class="hdr-box">
          <table class="hdr-tbl">
            <tr>
              <td style="width: 28%; text-align: left; padding: 6px 10px;">
                <div style="display: flex; align-items: center; gap: 8px;">
                  <img src="${LOGO_BASE64}" style="height: 44px; width: auto; object-fit: contain;" alt="Logo" />
                  <div>
                    <div style="font-weight: 800; font-size: 11px; text-transform: uppercase; color: #0f172a; line-height: 1.25;">${t("capa_ext.printModal.companyName")}</div>
                    <div style="font-size: 8.5pt; color: #475569; margin-top: 2px;">${t("capa_ext.printModal.deptName")}</div>
                  </div>
                </div>
              </td>
              <td style="width: 48%; text-align: center;">
                <div class="title">${t("capa_ext.printModal.formTitle")}</div>
                <div class="sub">${t("capa_ext.printModal.formSubtitle")}</div>
              </td>
              <td style="width: 24%; font-size: 8.5pt; text-align: left; padding-left: 10px;">
                <div><b>${t("capa_ext.printModal.formCodeLabel")}</b> BM-CAPA-01</div>
                <div><b>${t("capa_ext.printModal.standardLabel")}</b> ISO 22000:2018</div>
                <div><b>${t("capa_ext.printModal.issueLabel")}</b> 02/2026</div>
                <div><b>${t("capa_ext.printModal.docNoLabel")}</b> <strong style="color: #b91c1c;">${capa.capa_number}</strong></div>
              </td>
            </tr>
          </table>
        </div>

        <div class="sec-box">
          <div class="sec-hdr">${t("capa_ext.printModal.sec1Title")}</div>
          <div class="sec-body">
            <div class="grid-2">
              <div class="col">
                <div><b>${t("capa_ext.printModal.ncTitleLabel")}</b> ${capa.title}</div>
                <div><b>${t("capa_ext.printModal.ncCodeLabel")}</b> ${capa.nc_number || "NC-2026"}</div>
              </div>
              <div class="col">
                <div><b>${t("capa_ext.printModal.deptRespLabel")}</b> ${capa.assigned_dept}</div>
                <div><b>${t("capa_ext.printModal.picLabel")}</b> ${capa.assigned_to_name}</div>
              </div>
            </div>
          </div>
        </div>

        <div class="sec-box">
          <div class="sec-hdr">${t("capa_ext.printModal.sec2Title")}</div>
          <div class="sec-body">
            <div><b>${t("capa_ext.printModal.methodAppliedLabel")}</b> ${capa.root_cause_method === "5_WHYS" ? "5-Why Analysis" : "Ishikawa Fishbone Diagram 5M"}</div>
            <div style="margin-top: 4px;"><b>${t("capa_ext.printModal.rootCauseConclusionLabel")}</b></div>
            <div class="content-p">${capa.root_cause_summary || t("capa_ext.printModal.defaultRootCause")}</div>
          </div>
        </div>

        <div class="sec-box">
          <div class="sec-hdr">${t("capa_ext.printModal.sec3Title")}</div>
          <div class="sec-body">
            <div><b>${t("capa_ext.printModal.correctiveActionLabel")}</b></div>
            <div class="content-p">${capa.corrective_action}</div>
            ${
              capa.preventive_action
                ? `
              <div><b>${t("capa_ext.printModal.preventiveActionLabel")}</b></div>
              <div class="content-p">${capa.preventive_action}</div>
            `
                : ""
            }
            <div class="grid-2" style="margin-top: 6px; font-weight: bold;">
              <div class="col">${t("capa_ext.printModal.targetDateLabel")} ${capa.target_date}</div>
              <div class="col">${t("capa_ext.printModal.actualDateLabel")} ${capa.completed_date || t("capa_ext.printModal.inProgress")}</div>
            </div>
          </div>
        </div>

        <div class="sec-box">
          <div class="sec-hdr">${t("capa_ext.printModal.sec4Title")}</div>
          <div class="sec-body">
            <div class="grid-2">
              <div class="col"><b>${t("capa_ext.printModal.verifierLabel")}</b> ${capa.verified_by_name || t("capa_ext.printModal.unspecified")}</div>
              <div class="col"><b>${t("capa_ext.printModal.verifyDateLabel")}</b> ${capa.verification_date || t("capa_ext.printModal.verifyDateFallback")}</div>
            </div>
            <div style="margin-top: 4px;">
              <b>${t("capa_ext.printModal.effectivenessConclusionLabel")} </b>
              <strong style="color: ${capa.verification_status === "EFFECTIVE" ? "#047857" : "#d97706"};">
                ${capa.verification_status === "EFFECTIVE" ? t("capa_ext.printModal.effectiveFull") : t("capa_ext.printModal.pendingVerifyText")}
              </strong>
            </div>
            <div class="content-p">${capa.verification_result || t("capa_ext.printModal.noVerifyResult")}</div>
          </div>
        </div>

        <table class="sig-tbl">
          <tr>
            <td>
              <strong>${t("capa_ext.printModal.sigReporter")}</strong><br/>
              <i>${t("capa_ext.printModal.sigReporterSub")}</i><br/><br/><br/><br/>
              <strong>${capa.assigned_to_name || t("capa_ext.printModal.unspecified")}</strong>
            </td>
            <td>
              <strong>${t("capa_ext.printModal.sigDeptHead")}</strong><br/>
              <i>${t("capa_ext.printModal.sigDeptHeadSub")}</i><br/><br/><br/><br/>
              <strong>Nguyễn Văn Hùng</strong>
            </td>
            <td>
              <strong>${t("capa_ext.printModal.sigQaHead")}</strong><br/>
              <i>${t("capa_ext.printModal.sigQaHeadSub")}</i><br/><br/><br/><br/>
              <strong>Phạm Quốc Bảo</strong>
            </td>
          </tr>
        </table>

        <div class="footer-note">
          ${t("capa_ext.printModal.footerNote")}
        </div>
      </body>
      </html>
    `;
    printHtml(html);
  };

  // Filtered lists
  const filteredNCs = ncs.filter((n) => {
    const matchSearch =
      !searchQuery ||
      n.nc_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
      n.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (n.affected_lot_number &&
        n.affected_lot_number.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchSource = sourceFilter === "ALL" || n.source === sourceFilter;
    const matchSeverity = severityFilter === "ALL" || n.severity === severityFilter;
    const matchStatus = statusFilter === "ALL" || n.status === statusFilter;
    return matchSearch && matchSource && matchSeverity && matchStatus;
  });

  // Open Workflow Studio
  const handleOpenWorkflow = async () => {
    setWorkflowTemplate({
      module: "CAPA",
      code: "WF-CAPA-5STEPS",
      title: t("capa_ext.workflow.title"),
      description: t("capa_ext.workflow.description"),
      version: "1.0",
    });
    setShowWorkflowModal(true);
  };

  // Run AI Analysis
  const handleRunAIAnalysis = async () => {
    let targetTitle = aiCustomTitle.trim();
    let targetDesc = aiCustomDesc.trim();
    let targetSource = "HACCP_CCP";

    if (aiSelectedNCId) {
      const selected = ncs.find((n) => n.nc_id === aiSelectedNCId);
      if (selected) {
        targetTitle = selected.title;
        targetDesc = selected.description;
        targetSource = selected.source;
      }
    }

    if (!targetTitle) {
      toast.error(t("capa_ext.toast.aiSelectOrTitle"));
      return;
    }

    try {
      setAiLoading(true);
      if (aiMethod === "5_WHYS") {
        const res = await api.post("/capa/ai/analyze-5why", {
          nc_title: targetTitle,
          description: targetDesc || targetTitle,
          source: targetSource,
        });
        setAi5WhyResult(res.data);
      } else {
        const res = await api.post("/capa/ai/analyze-fishbone", {
          nc_title: targetTitle,
          description: targetDesc || targetTitle,
        });
        setAiFishboneResult(res.data);
      }

      // Also get suggested actions
      const actRes = await api.post("/capa/ai/suggest-actions", {
        nc_title: targetTitle,
        root_cause: targetTitle,
      });
      setAiSuggestResult(actRes.data);
      toast.success(t("capa_ext.toast.aiSuccess"));
    } catch (err: any) {
      toast.error(t("capa_ext.toast.aiError", { error: err.response?.data?.detail || err.message }));
    } finally {
      setAiLoading(false);
    }
  };

  // Save new / edit NC
  const handleSaveNC = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = {
      nc_number: fd.get("nc_number") as string,
      title: fd.get("title") as string,
      source: fd.get("source") as string,
      severity: fd.get("severity") as string,
      occurred_date: fd.get("occurred_date") as string,
      occurred_location: (fd.get("occurred_location") as string) || null,
      description: fd.get("description") as string,
      immediate_action: (fd.get("immediate_action") as string) || null,
      affected_lot_number: (fd.get("affected_lot_number") as string) || null,
      affected_quantity: (fd.get("affected_quantity") as string) || null,
      reported_by_name: (fd.get("reported_by_name") as string) || "KCS Ca sản xuất",
      status: (fd.get("status") as string) || "NEW",
    };

    try {
      if (editingNC) {
        await api.put(`/capa/ncs/${editingNC.nc_id}`, payload);
        toast.success(t("capa_ext.toast.ncUpdated"));
      } else {
        await api.post("/capa/ncs", payload);
        toast.success(t("capa_ext.toast.ncCreated"));
      }
      setShowNCModal(false);
      setEditingNC(null);
      fetchData();
    } catch (err: any) {
      toast.error(t("capa_ext.toast.ncSaveError", { error: err.response?.data?.detail || err.message }));
    }
  };

  // Save new / edit CAPA
  const handleSaveCAPA = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = {
      capa_number: fd.get("capa_number") as string,
      nc_id:
        (fd.get("nc_id") as string) ||
        (selectedNCForCAPA?.nc_id as string) ||
        (editingCAPA?.nc_id as string),
      title: fd.get("title") as string,
      root_cause_method: fd.get("root_cause_method") as string,
      root_cause_summary: (fd.get("root_cause_summary") as string) || null,
      corrective_action: fd.get("corrective_action") as string,
      preventive_action: (fd.get("preventive_action") as string) || null,
      assigned_to_name: (fd.get("assigned_to_name") as string) || "Trưởng bộ phận",
      assigned_dept: (fd.get("assigned_dept") as string) || "Phòng Sản xuất",
      target_date: fd.get("target_date") as string,
      evidence_urls: String(fd.get("evidence_urls") || "")
        .split(/\r?\n/)
        .map((url) => url.trim())
        .filter(Boolean),
    };

    try {
      if (editingCAPA) {
        await api.put(`/capa/records/${editingCAPA.capa_id}`, payload);
        toast.success(t("capa_ext.toast.capaUpdated"));
      } else {
        await api.post("/capa/records", payload);
        toast.success(t("capa_ext.toast.capaCreated"));
      }
      setShowCAPAModal(false);
      setEditingCAPA(null);
      setSelectedNCForCAPA(null);
      fetchData();
    } catch (err: any) {
      toast.error(t("capa_ext.toast.capaSaveError", { error: err.response?.data?.detail || err.message }));
    }
  };

  const submitForReview = async (capa: CAPARecord) => {
    try {
      await api.post(`/capa/records/${capa.capa_id}/submit-review`);
      toast.success(t("capa_ext.toast.reviewSubmitted"));
      fetchData();
    } catch (err: any) {
      toast.error(t("capa_ext.toast.reviewSubmitError", { error: err.response?.data?.detail || err.message }));
    }
  };

  const handleCAPAAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!capaAction || capaActionComments.trim().length < 3) {
      toast.error(t("capa_ext.toast.commentMinLength"));
      return;
    }
    const { capa, type } = capaAction;
    try {
      if (type === "review") {
        await api.post(`/capa/records/${capa.capa_id}/review`, { comments: capaActionComments });
        toast.success(t("capa_ext.toast.reviewedSuccess"));
      } else {
        await api.post(`/capa/records/${capa.capa_id}/approve`, {
          approved: type === "approve",
          comments: capaActionComments,
        });
        toast.success(
          type === "approve"
            ? t("capa_ext.toast.approvedSuccess")
            : t("capa_ext.toast.rejectedSuccess"),
        );
      }
      setCapaAction(null);
      setCapaActionComments("");
      fetchData();
    } catch (err: any) {
      toast.error(t("capa_ext.toast.capaUpdateError", { error: err.response?.data?.detail || err.message }));
    }
  };

  const submitForVerification = async (capa: CAPARecord) => {
    try {
      await api.post(`/capa/records/${capa.capa_id}/submit-verification`);
      toast.success(t("capa_ext.toast.verifySubmitted"));
      fetchData();
    } catch (err: any) {
      toast.error(t("capa_ext.toast.verifySubmitError", { error: err.response?.data?.detail || err.message }));
    }
  };

  const saveEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evidenceCAPA) return;
    const evidence_urls = evidenceText
      .split(/\r?\n/)
      .map((url) => url.trim())
      .filter(Boolean);
    if (!evidence_urls.length) {
      toast.error(t("capa_ext.toast.evidenceRequired"));
      return;
    }
    try {
      await api.put(`/capa/records/${evidenceCAPA.capa_id}/evidence`, { evidence_urls });
      toast.success(t("capa_ext.toast.evidenceSaved"));
      setEvidenceCAPA(null);
      fetchData();
    } catch (err: any) {
      toast.error(t("capa_ext.toast.evidenceSaveError", { error: err.response?.data?.detail || err.message }));
    }
  };

  // Submit Verification
  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyingCAPA) return;

    if (!verificationForm.verification_result.trim()) {
      toast.error(t("capa_ext.toast.verifyResultRequired"));
      return;
    }

    try {
      await api.post(`/capa/records/${verifyingCAPA.capa_id}/verify`, verificationForm);
      toast.success(
        verificationForm.verification_status === "EFFECTIVE"
          ? t("capa_ext.toast.verifyEffective")
          : t("capa_ext.toast.verifyIneffective"),
      );
      setShowVerifyModal(false);
      setVerifyingCAPA(null);
      fetchData();
    } catch (err: any) {
      toast.error(t("capa_ext.toast.verifyError", { error: err.response?.data?.detail || err.message }));
    }
  };

  // Helper colors & labels
  const getSeverityBadge = (s: string) => {
    switch (s) {
      case "CRITICAL":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300 shadow-xs">
            <Flame className="h-3.5 w-3.5 text-rose-600 shrink-0" />
            {t("capa_ext.severity.CRITICAL")}
          </span>
        );
      case "MAJOR":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300 shadow-xs">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
            {t("capa_ext.severity.MAJOR")}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-sky-100 text-sky-800 border border-sky-300 shadow-xs">
            <ShieldAlert className="h-3.5 w-3.5 text-sky-600 shrink-0" />
            {t("capa_ext.severity.MINOR")}
          </span>
        );
    }
  };

  const getStatusBadge = (s: string) => {
    switch (s) {
      case "NEW":
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-300">
            {t("capa_ext.status.NEW")}
          </span>
        );
      case "ACTION_REQUIRED":
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
            {t("capa_ext.status.ACTION_REQUIRED")}
          </span>
        );
      case "INVESTIGATING":
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-300">
            {t("capa_ext.status.INVESTIGATING")}
          </span>
        );
      case "UNDER_REVIEW":
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800 border border-indigo-300">
            {t("capa_ext.status.UNDER_REVIEW")}
          </span>
        );
      case "CLOSED":
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
            {t("capa_ext.status.CLOSED")}
          </span>
        );
      case "REJECTED":
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300">
            {t("capa_ext.status.REJECTED")}
          </span>
        );
      default:
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-800">
            {s}
          </span>
        );
    }
  };

  const getSourceLabel = (src: string) => {
    switch (src) {
      case "HACCP_CCP":
        return t("capa_ext.source.HACCP_CCP");
      case "PRP_GMP":
        return t("capa_ext.source.PRP_GMP");
      case "IQC_INCOMING":
        return t("capa_ext.source.IQC_INCOMING");
      case "INTERNAL_AUDIT":
        return t("capa_ext.source.INTERNAL_AUDIT");
      case "CUSTOMER_COMPLAINT":
        return t("capa_ext.source.CUSTOMER_COMPLAINT");
      case "EQUIPMENT_FAIL":
        return t("capa_ext.source.EQUIPMENT_FAIL");
      default:
        return src;
    }
  };

  return (
    <div className="space-y-6">
      {/* ==================== HEADER ==================== */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              {t("pages.capa.title")}
            </h1>
            <span className="px-3 py-1 text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-full">
              ISO 22000:2018
            </span>
          </div>
          <p className="text-slate-600 text-sm mt-1.5 font-normal">
            {t("pages.capa.description")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowGuide(true)}
            className="border border-emerald-400/80 bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 flex items-center gap-1.5 text-sm h-10 px-3.5 shadow-xs font-bold transition-all duration-150"
          >
            <BookOpen className="h-4 w-4 transition-colors" />
            <span>{t("capa_ext.header.guideBtn")}</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleOpenWorkflow}
            className="border border-purple-400/80 bg-purple-50 text-purple-800 hover:bg-purple-600 hover:text-white hover:border-purple-600 flex items-center gap-2 font-bold text-sm h-10 px-4 shadow-xs transition-all duration-150"
          >
            <GitFork className="h-4 w-4 transition-colors" />
            <span>{t("capa_ext.header.workflowBtn")}</span>
          </Button>

          <Button
            size="sm"
            onClick={() => {
              setEditingNC(null);
              setShowNCModal(true);
            }}
            className="bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-2 font-bold text-sm h-10 px-4 shadow-md transition-all"
          >
            <Plus className="h-4 w-4" />
            <span>{t("capa_ext.header.reportNcBtn")}</span>
          </Button>
        </div>
      </div>

      <AIBadge>
        <b>{t("capa_ext.header.aiBadgeTitle")}</b> {t("capa_ext.header.aiBadgePrefix")}{" "}
        <b>{t("capa_ext.header.aiBadgeFiveWhy")}</b> {t("capa_ext.header.aiBadgeOr")}{" "}
        <b>{t("capa_ext.header.aiBadgeFishbone")}</b> {t("capa_ext.header.aiBadgeSuffix")}
      </AIBadge>

      {/* ==================== 4 KPI STATS CARDS ==================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Tổng NC */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {t("capa_ext.kpi.totalNcs")}
            </p>
            <h3 className="text-3xl font-black text-slate-900 mt-1">{stats.total_ncs}</h3>
            <div className="flex items-center gap-2 mt-2 text-xs font-medium">
              <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                {t("capa_ext.kpi.openCount", { count: stats.open_ncs })}
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                {t("capa_ext.kpi.closedCount", { count: stats.closed_ncs })}
              </span>
            </div>
          </div>
          <div className="p-3.5 bg-blue-50 text-blue-600 rounded-2xl border border-blue-100">
            <AlertTriangle className="h-7 w-7" />
          </div>
        </div>

        {/* KPI 2: Sự cố Nghiêm trọng (Critical) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-300 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              {t("capa_ext.kpi.criticalNcs")}
            </p>
            <h3 className="text-3xl font-black text-rose-600 mt-1">{stats.critical_ncs}</h3>
            <div className="flex items-center gap-1.5 mt-2 text-xs text-rose-700 font-bold bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
              <Flame className="h-3.5 w-3.5 text-rose-600" />
              <span>{t("capa_ext.kpi.criticalHint")}</span>
            </div>
          </div>
          <div className="p-3.5 bg-rose-50 text-rose-600 rounded-2xl border border-rose-100">
            <ShieldAlert className="h-7 w-7" />
          </div>
        </div>

        {/* KPI 3: Kế hoạch CAPA Đang Xử Lý */}
        <div className="bg-white p-5 rounded-2xl border border-slate-300 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              {t("capa_ext.kpi.inProgressCapas")}
            </p>
            <h3 className="text-3xl font-black text-amber-600 mt-1">
              {stats.in_progress_capas + stats.pending_verify_capas}
            </h3>
            <div className="flex items-center gap-2 mt-2 text-xs font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
              <span>{t("capa_ext.kpi.pendingVerifyCount", { count: stats.pending_verify_capas })}</span>
            </div>
          </div>
          <div className="p-3.5 bg-amber-50 text-amber-600 rounded-2xl border border-amber-100">
            <Clock className="h-7 w-7" />
          </div>
        </div>

        {/* KPI 4: Tỷ lệ thẩm tra hiệu lực */}
        <div className="bg-white p-5 rounded-2xl border border-slate-300 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              {t("capa_ext.kpi.effectivenessRate")}
            </p>
            <h3 className="text-3xl font-black text-emerald-600 mt-1">
              {stats.effectiveness_rate}%
            </h3>
            <div className="flex items-center gap-1.5 mt-2 text-xs text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              <TrendingUp className="h-3.5 w-3.5" />
              <span>{t("capa_ext.kpi.completedCapasCount", { count: stats.completed_capas })}</span>
            </div>
          </div>
          <div className="p-3.5 bg-emerald-50 text-emerald-600 rounded-2xl border border-emerald-100">
            <Award className="h-7 w-7" />
          </div>
        </div>
      </div>

      {/* ==================== 4 TABS NAVIGATION ==================== */}
      <div className="border-b border-slate-200 bg-white rounded-t-2xl px-4 pt-3 flex flex-wrap gap-2 shadow-xs">
        <button
          onClick={() => setActiveTab("ncs")}
          className={`px-5 py-3.5 text-sm border-b-2 transition-all flex items-center gap-2 ${
            activeTab === "ncs"
              ? "border-emerald-600 text-emerald-800 bg-emerald-50/80 rounded-t-lg font-black"
              : "border-transparent text-slate-700 font-bold hover:text-slate-900 hover:border-slate-300"
          }`}
        >
          <AlertTriangle className="h-4 w-4 text-amber-500" />
          <span>{t("capa_ext.tabs.ncs", { count: ncs.length })}</span>
        </button>

        <button
          onClick={() => setActiveTab("capas")}
          className={`px-5 py-3.5 text-sm border-b-2 transition-all flex items-center gap-2 ${
            activeTab === "capas"
              ? "border-emerald-600 text-emerald-800 bg-emerald-50/80 rounded-t-lg font-black"
              : "border-transparent text-slate-700 font-bold hover:text-slate-900 hover:border-slate-300"
          }`}
        >
          <FileText className="h-4 w-4 text-blue-500" />
          <span>{t("capa_ext.tabs.capas", { count: capas.length })}</span>
        </button>

        <button
          onClick={() => setActiveTab("ai_studio")}
          className={`px-5 py-3.5 text-sm border-b-2 transition-all flex items-center gap-2 ${
            activeTab === "ai_studio"
              ? "border-emerald-600 text-emerald-800 bg-emerald-50/80 rounded-t-lg font-black"
              : "border-transparent text-slate-700 font-bold hover:text-slate-900 hover:border-slate-300"
          }`}
        >
          <BrainCircuit className="h-4 w-4 text-purple-600" />
          <span>{t("capa_ext.tabs.aiStudio")}</span>
          <span className="px-2 py-0.5 text-[10px] font-extrabold bg-purple-200 text-purple-800 rounded-full">
            AI
          </span>
        </button>

        <button
          onClick={() => setActiveTab("verification")}
          className={`px-5 py-3.5 text-sm border-b-2 transition-all flex items-center gap-2 ${
            activeTab === "verification"
              ? "border-emerald-600 text-emerald-800 bg-emerald-50/80 rounded-t-lg font-black"
              : "border-transparent text-slate-700 font-bold hover:text-slate-900 hover:border-slate-300"
          }`}
        >
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <span>
            {t("capa_ext.tabs.verification", {
              count: capas.filter((c) => c.status === "PENDING_VERIFICATION").length,
            })}
          </span>
        </button>
      </div>

      {/* ==================== TAB 1: NON-CONFORMANCES (NC) ==================== */}
      {activeTab === "ncs" && (
        <div className="bg-white rounded-b-2xl border border-slate-200 border-t-0 p-6 space-y-5">
          {/* Filters Bar */}
          <div className="flex flex-col lg:flex-row items-center justify-between gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="relative w-full lg:w-96">
              <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <Input
                placeholder={t("capa_ext.ncTab.searchPlaceholder")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 bg-white text-sm h-10 border-slate-300 font-medium"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="h-10 px-3.5 text-sm font-medium bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="ALL">{t("capa_ext.ncTab.allSources")}</option>
                <option value="HACCP_CCP">{t("capa_ext.ncTab.sourceCcp")}</option>
                <option value="PRP_GMP">{t("capa_ext.ncTab.sourcePrp")}</option>
                <option value="IQC_INCOMING">{t("capa_ext.ncTab.sourceIqc")}</option>
                <option value="INTERNAL_AUDIT">{t("capa_ext.ncTab.sourceAudit")}</option>
                <option value="CUSTOMER_COMPLAINT">{t("capa_ext.ncTab.sourceComplaint")}</option>
                <option value="EQUIPMENT_FAIL">{t("capa_ext.ncTab.sourceEquipment")}</option>
              </select>

              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="h-10 px-3.5 text-sm font-medium bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="ALL">{t("capa_ext.ncTab.allSeverities")}</option>
                <option value="CRITICAL">{t("capa_ext.ncTab.sevCritical")}</option>
                <option value="MAJOR">{t("capa_ext.ncTab.sevMajor")}</option>
                <option value="MINOR">{t("capa_ext.ncTab.sevMinor")}</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-10 px-3.5 text-sm font-medium bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="ALL">{t("capa_ext.ncTab.allStatuses")}</option>
                <option value="NEW">{t("capa_ext.ncTab.statusNew")}</option>
                <option value="ACTION_REQUIRED">{t("capa_ext.ncTab.statusActionRequired")}</option>
                <option value="INVESTIGATING">{t("capa_ext.ncTab.statusInvestigating")}</option>
                <option value="CLOSED">{t("capa_ext.ncTab.statusClosed")}</option>
              </select>
            </div>
          </div>

          {/* NC Table */}
          {loading && ncs.length === 0 ? (
            <div className="text-center py-16 text-slate-500 text-sm font-medium">
              {t("capa_ext.ncTab.loading")}
            </div>
          ) : ncs.length === 0 ? (
            <EmptyState
              icon={AlertTriangle}
              title={t("capa_ext.ncTab.emptyTitle")}
              description={t("capa_ext.ncTab.emptyDesc")}
              actionLabel={t("capa_ext.ncTab.emptyAction")}
              onAction={() => {
                setEditingNC(null);
                setShowNCModal(true);
              }}
              onOpenGuide={() => setShowGuide(true)}
            />
          ) : filteredNCs.length === 0 ? (
            <div className="text-center py-16 bg-slate-50 rounded-2xl border border-dashed border-slate-300">
              <CheckCircle2 className="h-12 w-12 text-emerald-500 mx-auto mb-2.5 opacity-60" />
              <p className="text-slate-800 font-bold text-base">
                {t("capa_ext.ncTab.noMatchTitle")}
              </p>
              <p className="text-slate-500 text-sm mt-1">
                {t("capa_ext.ncTab.noMatchDesc")}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-xs">
              <table className="w-full text-left text-sm border-collapse min-w-[1300px]">
                <thead className="bg-slate-100 text-slate-800 font-bold text-xs uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-4 px-4 min-w-[140px]">{t("capa_ext.ncTab.colNcNumber")}</th>
                    <th className="py-4 px-4 min-w-[280px]">{t("capa_ext.ncTab.colTitleLocation")}</th>
                    <th className="py-4 px-4 min-w-[200px]">{t("capa_ext.ncTab.colSource")}</th>
                    <th className="py-4 px-4 min-w-[170px]">{t("capa_ext.ncTab.colSeverity")}</th>
                    <th className="py-4 px-4 min-w-[340px]">{t("capa_ext.ncTab.colImmediateAction")}</th>
                    <th className="py-4 px-4 min-w-[180px]">{t("capa_ext.ncTab.colAffectedLot")}</th>
                    <th className="py-4 px-4 min-w-[150px]">{t("capa_ext.ncTab.colStatus")}</th>
                    <th className="py-4 px-4 text-right min-w-[220px]">{t("capa_ext.ncTab.colActions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {filteredNCs.map((nc) => (
                    <tr key={nc.nc_id} className="hover:bg-slate-50 transition-colors">
                      {/* Mã phiếu & ngày */}
                      <td className="py-4 px-4 align-top">
                        <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200 text-xs inline-block shadow-xs">
                          {nc.nc_number}
                        </span>
                        <div className="text-xs text-slate-500 font-medium mt-1.5 flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-slate-400" />
                          <span>{nc.occurred_date}</span>
                        </div>
                      </td>

                      {/* Tiêu đề & vị trí */}
                      <td className="py-4 px-4 align-top">
                        <p className="font-bold text-slate-900 text-sm leading-snug">{nc.title}</p>
                        {nc.occurred_location && (
                          <div className="flex items-center gap-1.5 text-xs text-slate-600 font-medium mt-1.5 bg-slate-50 px-2 py-1 rounded border border-slate-100 w-fit">
                            <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            <span>{nc.occurred_location}</span>
                          </div>
                        )}
                      </td>

                      {/* Nguồn */}
                      <td className="py-4 px-4 align-top">
                        <span className="font-bold text-slate-800 text-xs block">
                          {getSourceLabel(nc.source)}
                        </span>
                        <div className="text-xs text-slate-500 mt-1">
                          {t("capa_ext.ncTab.byLabel")}{" "}
                          <span className="font-semibold text-slate-700">
                            {nc.reported_by_name}
                          </span>
                        </div>
                      </td>

                      {/* Mức độ */}
                      <td className="py-4 px-4 align-top whitespace-nowrap">
                        {getSeverityBadge(nc.severity)}
                      </td>

                      {/* Khắc phục tức thì (Full text, không bị cắt chữ) */}
                      <td className="py-4 px-4 align-top">
                        <div className="bg-amber-50/80 border border-amber-200 rounded-lg p-3 text-xs text-slate-800 leading-relaxed font-medium shadow-2xs">
                          {nc.immediate_action || t("capa_ext.ncTab.noImmediateAction")}
                        </div>
                      </td>

                      {/* Lô hàng */}
                      <td className="py-4 px-4 align-top">
                        {nc.affected_lot_number ? (
                          <div className="space-y-1">
                            <span className="font-mono font-bold text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 text-xs inline-block">
                              {nc.affected_lot_number}
                            </span>
                            {nc.affected_quantity && (
                              <div className="text-xs text-slate-600 font-semibold">
                                {nc.affected_quantity}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-xs italic">{t("capa_ext.ncTab.none")}</span>
                        )}
                      </td>

                      {/* Trạng thái */}
                      <td className="py-4 px-4 align-top whitespace-nowrap">
                        {getStatusBadge(nc.status)}
                      </td>

                      {/* Thao tác */}
                      <td className="py-4 px-4 align-top text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedNCForCAPA(nc);
                              setEditingCAPA(null);
                              setShowCAPAModal(true);
                            }}
                            className="h-8 text-xs px-2.5 text-blue-800 border border-blue-400/80 bg-blue-50 hover:bg-blue-600 hover:text-white hover:border-blue-600 font-bold flex items-center gap-1 shadow-xs transition-all duration-150 group"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>{t("capa_ext.ncTab.createCapaBtn")}</span>
                          </Button>

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setAiSelectedNCId(nc.nc_id);
                              setActiveTab("ai_studio");
                            }}
                            className="h-8 text-xs px-2.5 text-purple-700 hover:bg-purple-100 font-bold flex items-center gap-1"
                            title={t("capa_ext.ncTab.aiAnalyzeTitle")}
                          >
                            <BrainCircuit className="h-3.5 w-3.5" />
                            <span>{t("capa_ext.ncTab.aiAnalyzeBtn")}</span>
                          </Button>

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditingNC(nc);
                              setShowNCModal(true);
                            }}
                            className="h-8 text-xs px-2 text-slate-700 hover:bg-slate-200 font-semibold"
                          >
                            {t("capa_ext.ncTab.editBtn")}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: CAPA RECORDS ==================== */}
      {activeTab === "capas" && (
        <div className="bg-white rounded-b-2xl border border-slate-200 border-t-0 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-slate-900 text-base">
              {t("capa_ext.capaTab.title")}
            </h3>
            <span className="text-xs font-semibold text-slate-500">
              {t("capa_ext.capaTab.totalCount", { count: capas.length })}
            </span>
          </div>

          {capas.length === 0 ? (
            <EmptyState
              loading={loading && capas.length === 0}
              icon={FileText}
              title={t("capa_ext.capaTab.emptyTitle")}
              description={t("capa_ext.capaTab.emptyDesc")}
              actionLabel={t("capa_ext.capaTab.emptyAction")}
              onAction={() => {
                setSelectedNCForCAPA(null);
                setEditingCAPA(null);
                setShowCAPAModal(true);
              }}
              onOpenGuide={() => setShowGuide(true)}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {capas.map((c) => (
                <div
                  key={c.capa_id}
                  className="bg-white rounded-2xl border border-slate-200 hover:border-slate-300 shadow-sm p-6 space-y-4 transition-all flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-blue-800 bg-blue-50 px-2.5 py-0.5 rounded border border-blue-200">
                            {c.capa_number}
                          </span>
                          <span className="text-xs text-slate-500 font-medium">
                            • NC: {c.nc_number || "NC-2026"}
                          </span>
                          {c.verification_status === "EFFECTIVE" && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> {t("capa_ext.capaTab.effectiveBadge")}
                            </span>
                          )}
                        </div>
                        <h4 className="font-bold text-slate-900 text-base mt-2 leading-snug">
                          {c.title}
                        </h4>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 ${
                          c.status === "COMPLETED"
                            ? "bg-emerald-100 text-emerald-800"
                            : c.status === "PENDING_VERIFICATION"
                              ? "bg-purple-100 text-purple-800"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {c.status === "COMPLETED"
                          ? t("capa_ext.capaTab.statusCompleted")
                          : c.status === "PENDING_VERIFICATION"
                            ? t("capa_ext.capaTab.statusPendingVerify")
                            : t("capa_ext.capaTab.statusInProgress")}
                      </span>
                    </div>

                    {/* Root Cause Summary */}
                    <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between text-slate-600 font-bold">
                        <span className="flex items-center gap-1.5">
                          <BrainCircuit className="h-4 w-4 text-purple-600" />
                          {t("capa_ext.capaTab.rootCauseLabel", {
                            method: c.root_cause_method === "5_WHYS" ? "5-Why" : "Ishikawa 5M",
                          })}
                        </span>
                      </div>
                      <p className="text-slate-900 font-medium leading-relaxed">
                        {c.root_cause_summary || t("capa_ext.capaTab.analyzing")}
                      </p>
                    </div>

                    {/* Actions */}
                    <div className="space-y-3 text-sm">
                      <div>
                        <span className="font-bold text-emerald-800 flex items-center gap-1.5 text-xs uppercase tracking-wide">
                          <Check className="h-4 w-4 text-emerald-600" />
                          {t("capa_ext.capaTab.correctiveLabel")}
                        </span>
                        <p className="text-slate-800 mt-1 pl-5 text-xs leading-relaxed font-medium bg-emerald-50/50 p-2.5 rounded-lg border border-emerald-100">
                          {c.corrective_action}
                        </p>
                      </div>

                      {c.preventive_action && (
                        <div>
                          <span className="font-bold text-blue-800 flex items-center gap-1.5 text-xs uppercase tracking-wide">
                            <ShieldCheck className="h-4 w-4 text-blue-600" />
                            {t("capa_ext.capaTab.preventiveLabel")}
                          </span>
                          <p className="text-slate-800 mt-1 pl-5 text-xs leading-relaxed font-medium bg-blue-50/50 p-2.5 rounded-lg border border-blue-100">
                            {c.preventive_action}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Footer Info */}
                  <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                    <div className="flex items-center gap-3 font-medium">
                      <span className="flex items-center gap-1">
                        <User className="h-3.5 w-3.5 text-slate-400" />
                        <b>{c.assigned_to_name}</b> ({c.assigned_dept})
                      </span>
                      <span className="flex items-center gap-1 text-slate-700 font-bold">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        {t("capa_ext.capaTab.dueLabel")} {c.target_date}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {["DRAFT", "REJECTED"].includes(c.review_status || "DRAFT") && (
                        <Button
                          size="sm"
                          onClick={() => submitForReview(c)}
                          className="h-8 text-xs px-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                        >
                          {t("capa_ext.capaTab.submitReviewBtn")}
                        </Button>
                      )}
                      {c.review_status === "PENDING_REVIEW" && (
                        <Button
                          size="sm"
                          onClick={() => {
                            setCapaAction({ capa: c, type: "review" });
                            setCapaActionComments("");
                          }}
                          className="h-8 text-xs px-3 bg-amber-600 hover:bg-amber-700 text-white font-bold"
                        >
                          {t("capa_ext.capaTab.reviewBtn")}
                        </Button>
                      )}
                      {c.review_status === "REVIEWED" && (
                        <>
                          <Button
                            size="sm"
                            onClick={() => {
                              setCapaAction({ capa: c, type: "approve" });
                              setCapaActionComments("");
                            }}
                            className="h-8 text-xs px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                          >
                            {t("capa_ext.capaTab.approveBtn")}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setCapaAction({ capa: c, type: "reject" });
                              setCapaActionComments("");
                            }}
                            className="h-8 text-xs px-3 text-rose-700 border border-rose-300 bg-white hover:bg-rose-600 hover:text-white hover:border-rose-600 font-bold transition-all duration-150"
                          >
                            {t("capa_ext.capaTab.rejectBtn")}
                          </Button>
                        </>
                      )}
                      {c.review_status === "APPROVED" && c.status === "IN_PROGRESS" && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEvidenceCAPA(c);
                              setEvidenceText((c.evidence_urls || []).join("\n"));
                            }}
                            className="h-8 text-xs px-3 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 font-semibold transition-all duration-150"
                          >
                            {t("capa_ext.capaTab.evidenceBtn")}
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => submitForVerification(c)}
                            className="h-8 text-xs px-3 bg-purple-600 hover:bg-purple-700 text-white font-bold"
                          >
                            {t("capa_ext.capaTab.submitVerifyBtn")}
                          </Button>
                        </>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setPrintingCAPA(c);
                          setShowPrintModal(true);
                        }}
                        className="h-8 text-xs px-3 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 font-bold flex items-center gap-1.5 shadow-sm transition-all duration-150 group"
                      >
                        <FileDown className="h-3.5 w-3.5 text-slate-500 group-hover:text-slate-900 transition-colors" />
                        <span>{t("capa_ext.capaTab.exportPdfBtn")}</span>
                      </Button>

                      {["DRAFT", "REJECTED"].includes(c.review_status || "DRAFT") && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingCAPA(c);
                            setShowCAPAModal(true);
                          }}
                          className="h-8 text-xs px-3 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 font-medium transition-all duration-150"
                        >
                          {t("capa_ext.capaTab.editBtn")}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: AI 5-WHY & FISHBONE STUDIO ==================== */}
      {activeTab === "ai_studio" && (
        <div className="bg-white rounded-b-2xl border border-slate-200 border-t-0 p-6 space-y-6">
          <div className="bg-gradient-to-r from-purple-50 via-indigo-50 to-blue-50 p-6 rounded-2xl border border-purple-200 space-y-5 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-purple-600 text-white rounded-xl shadow-md">
                <BrainCircuit className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">
                  {t("capa_ext.aiTab.title")}
                </h3>
                <p className="text-slate-600 text-sm mt-0.5">
                  {t("capa_ext.aiTab.subtitle")}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
              {/* Chọn NC có sẵn */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  {t("capa_ext.aiTab.selectNcLabel")}
                </label>
                <select
                  value={aiSelectedNCId}
                  onChange={(e) => {
                    setAiSelectedNCId(e.target.value);
                    const sel = ncs.find((n) => n.nc_id === e.target.value);
                    if (sel) {
                      setAiCustomTitle(sel.title);
                      setAiCustomDesc(sel.description);
                    }
                  }}
                  className="w-full text-xs h-10 bg-white border border-purple-300 rounded-lg px-3 text-slate-800 font-medium focus:ring-2 focus:ring-purple-500"
                >
                  <option value="">{t("capa_ext.aiTab.selectNcPlaceholder")}</option>
                  {ncs.map((n) => (
                    <option key={n.nc_id} value={n.nc_id}>
                      [{n.nc_number}] {n.title.substring(0, 45)}...
                    </option>
                  ))}
                </select>
              </div>

              {/* Hoặc nhập tiêu đề */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  {t("capa_ext.aiTab.customTitleLabel")}
                </label>
                <Input
                  placeholder={t("capa_ext.aiTab.customTitlePlaceholder")}
                  value={aiCustomTitle}
                  onChange={(e) => {
                    setAiCustomTitle(e.target.value);
                    setAiSelectedNCId("");
                  }}
                  className="text-xs h-10 bg-white border-purple-300 font-medium"
                />
              </div>

              {/* Chọn phương pháp */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  {t("capa_ext.aiTab.methodLabel")}
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={aiMethod}
                    onChange={(e) => setAiMethod(e.target.value as any)}
                    className="w-full text-xs h-10 bg-white border border-purple-300 rounded-lg px-3 text-slate-800 font-bold focus:ring-2 focus:ring-purple-500"
                  >
                    <option value="5_WHYS">{t("capa_ext.aiTab.method5Why")}</option>
                    <option value="FISHBONE_5M">{t("capa_ext.aiTab.methodFishbone")}</option>
                  </select>

                  <Button
                    onClick={handleRunAIAnalysis}
                    disabled={aiLoading}
                    className="bg-purple-600 hover:bg-purple-700 text-white text-sm h-10 px-5 shrink-0 font-bold shadow-md flex items-center gap-1.5"
                  >
                    {aiLoading ? (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    <span>{aiLoading ? t("capa_ext.aiTab.runningBtn") : t("capa_ext.aiTab.runBtn")}</span>
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {/* AI Result View: 5-Whys */}
          {aiMethod === "5_WHYS" && ai5WhyResult && (
            <div className="space-y-4">
              <div className="border border-purple-200 rounded-2xl bg-white p-6 space-y-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <h4 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                    <BrainCircuit className="h-5 w-5 text-purple-600" />
                    {t("capa_ext.aiTab.fiveWhyTitle")}
                  </h4>
                  <span className="text-xs text-purple-800 font-bold bg-purple-100 px-3 py-1 rounded-full border border-purple-300">
                    {t("capa_ext.aiTab.fiveWhyBadge")}
                  </span>
                </div>

                <div className="space-y-3">
                  {ai5WhyResult.whys.map((w: any) => (
                    <div
                      key={w.level}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/80 flex items-start gap-3.5 transition-colors"
                    >
                      <span className="h-7 w-7 rounded-full bg-purple-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                        {w.level}
                      </span>
                      <div className="space-y-1.5 text-xs w-full">
                        <p className="font-bold text-slate-900 text-sm">{w.question}</p>
                        <p className="text-slate-800 text-xs leading-relaxed pl-3 border-l-2 border-purple-400 bg-white p-2.5 rounded font-medium">
                          {w.answer}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Root cause conclusion box */}
                <div className="p-4 rounded-xl bg-purple-50 border border-purple-200 space-y-2">
                  <h5 className="font-bold text-purple-900 text-xs uppercase tracking-wide flex items-center gap-1.5">
                    <Award className="h-4 w-4 text-purple-700" />
                    {t("capa_ext.aiTab.rootCauseConclusion")}
                  </h5>
                  <p className="text-sm font-bold text-purple-950 leading-relaxed">
                    {ai5WhyResult.root_cause_conclusion}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* AI Result View: Fishbone 5M+1E */}
          {aiMethod === "FISHBONE_5M" && aiFishboneResult && (
            <div className="border border-indigo-200 rounded-2xl bg-white p-6 space-y-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                    <Layers className="h-5 w-5 text-indigo-600" />
                    {t("capa_ext.aiTab.fishboneTitle")}
                  </h4>
                  <p className="text-xs text-slate-500 mt-1 font-medium">
                    {t("capa_ext.aiTab.problemLabel")} {aiFishboneResult.problem_statement}
                  </p>
                </div>
                <span className="text-xs text-indigo-800 font-bold bg-indigo-100 px-3 py-1 rounded-full border border-indigo-300">
                  {t("capa_ext.aiTab.fishboneBadge")}
                </span>
              </div>

              {/* 6 Grid Fishbone Branches */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* 1. Man */}
                <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/50 space-y-2 text-xs">
                  <span className="font-bold text-rose-800 flex items-center gap-1.5 text-sm">
                    <User className="h-4 w-4 text-rose-600" /> {t("capa_ext.aiTab.man")}
                  </span>
                  <ul className="list-disc pl-4 space-y-1.5 text-slate-800 font-medium">
                    {aiFishboneResult.man.map((item: string, idx: number) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                {/* 2. Machine */}
                <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/50 space-y-2 text-xs">
                  <span className="font-bold text-blue-800 flex items-center gap-1.5 text-sm">
                    <Building2 className="h-4 w-4 text-blue-600" /> {t("capa_ext.aiTab.machine")}
                  </span>
                  <ul className="list-disc pl-4 space-y-1.5 text-slate-800 font-medium">
                    {aiFishboneResult.machine.map((item: string, idx: number) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                {/* 3. Material */}
                <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 space-y-2 text-xs">
                  <span className="font-bold text-amber-800 flex items-center gap-1.5 text-sm">
                    <FileText className="h-4 w-4 text-amber-600" /> {t("capa_ext.aiTab.material")}
                  </span>
                  <ul className="list-disc pl-4 space-y-1.5 text-slate-800 font-medium">
                    {aiFishboneResult.material.map((item: string, idx: number) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                {/* 4. Method */}
                <div className="p-4 rounded-xl border border-purple-200 bg-purple-50/50 space-y-2 text-xs">
                  <span className="font-bold text-purple-800 flex items-center gap-1.5 text-sm">
                    <BrainCircuit className="h-4 w-4 text-purple-600" /> {t("capa_ext.aiTab.method")}
                  </span>
                  <ul className="list-disc pl-4 space-y-1.5 text-slate-800 font-medium">
                    {aiFishboneResult.method.map((item: string, idx: number) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                {/* 5. Measurement */}
                <div className="p-4 rounded-xl border border-teal-200 bg-teal-50/50 space-y-2 text-xs">
                  <span className="font-bold text-teal-800 flex items-center gap-1.5 text-sm">
                    <TrendingUp className="h-4 w-4 text-teal-600" /> {t("capa_ext.aiTab.measurement")}
                  </span>
                  <ul className="list-disc pl-4 space-y-1.5 text-slate-800 font-medium">
                    {aiFishboneResult.measurement.map((item: string, idx: number) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                {/* 6. Environment */}
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-2 text-xs">
                  <span className="font-bold text-emerald-800 flex items-center gap-1.5 text-sm">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" /> {t("capa_ext.aiTab.environment")}
                  </span>
                  <ul className="list-disc pl-4 space-y-1.5 text-slate-800 font-medium">
                    {aiFishboneResult.environment.map((item: string, idx: number) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 space-y-1.5">
                <h5 className="font-bold text-indigo-900 text-xs uppercase tracking-wide">
                  {t("capa_ext.aiTab.fishboneSummaryLabel")}
                </h5>
                <p className="text-sm font-bold text-indigo-950">
                  {aiFishboneResult.primary_root_cause}
                </p>
                <p className="text-xs text-indigo-800 mt-1 font-medium">
                  {aiFishboneResult.suggested_capa}
                </p>
              </div>
            </div>
          )}

          {/* AI Suggested Actions Card */}
          {aiSuggestResult && (
            <div className="border border-emerald-200 rounded-2xl bg-white p-6 space-y-4 shadow-sm">
              <h4 className="font-extrabold text-emerald-900 text-base flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                {t("capa_ext.aiTab.suggestTitle")}
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                {/* 1. Containment */}
                <div className="bg-amber-50/80 p-4 rounded-xl border border-amber-200 space-y-2">
                  <span className="font-bold text-amber-900 text-sm flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 text-amber-600" /> {t("capa_ext.aiTab.containmentTitle")}
                  </span>
                  <ul className="list-disc pl-4 space-y-1.5 text-slate-800 font-medium">
                    {aiSuggestResult.immediate_containment.map((act: string, idx: number) => (
                      <li key={idx}>{act}</li>
                    ))}
                  </ul>
                </div>

                {/* 2. Corrective */}
                <div className="bg-emerald-50/80 p-4 rounded-xl border border-emerald-200 space-y-2">
                  <span className="font-bold text-emerald-900 text-sm flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" /> {t("capa_ext.aiTab.correctiveTitle")}
                  </span>
                  <ul className="list-disc pl-4 space-y-1.5 text-slate-800 font-medium">
                    {aiSuggestResult.corrective_actions.map((act: string, idx: number) => (
                      <li key={idx}>{act}</li>
                    ))}
                  </ul>
                </div>

                {/* 3. Preventive */}
                <div className="bg-blue-50/80 p-4 rounded-xl border border-blue-200 space-y-2">
                  <span className="font-bold text-blue-900 text-sm flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-blue-600" /> {t("capa_ext.aiTab.preventiveTitle")}
                  </span>
                  <ul className="list-disc pl-4 space-y-1.5 text-slate-800 font-medium">
                    {aiSuggestResult.preventive_actions.map((act: string, idx: number) => (
                      <li key={idx}>{act}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-800">{t("capa_ext.aiTab.verifyPlanLabel")} </span>
                  <span className="text-slate-600 font-medium">
                    {aiSuggestResult.verification_method_30days}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: 30-DAY VERIFICATION & CLOSURE ==================== */}
      {activeTab === "verification" && (
        <div className="bg-white rounded-b-2xl border border-slate-200 border-t-0 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-extrabold text-slate-900 text-base">
                {t("capa_ext.verifyTab.title")}
              </h3>
              <p className="text-slate-600 text-sm mt-0.5">
                {t("capa_ext.verifyTab.subtitle")}
              </p>
            </div>
          </div>

          {/* AG-12: Phân tích cải tiến Trước – Sau hành động & Tín hiệu tái diễn */}
          {(() => {
            const nowMs = Date.now();
            const day30Ms = 30 * 24 * 60 * 60 * 1000;
            const prev30Count = ncs.filter((n) => {
              const dt = n.created_at || n.detected_date || n.occurred_date;
              if (!dt) return false;
              const tMs = new Date(dt).getTime();
              return tMs >= nowMs - 2 * day30Ms && tMs < nowMs - day30Ms;
            }).length;
            const last30Count = ncs.filter((n) => {
              const dt = n.created_at || n.detected_date || n.occurred_date;
              if (!dt) return false;
              const tMs = new Date(dt).getTime();
              return tMs >= nowMs - day30Ms;
            }).length;
            const sourceCounts: Record<string, number> = {};
            ncs.forEach((n) => {
              sourceCounts[n.source || "OTHER"] = (sourceCounts[n.source || "OTHER"] || 0) + 1;
            });
            const recurringSources = Object.entries(sourceCounts).filter(([, cnt]) => cnt >= 2);
            const ineffectiveCount = capas.filter((c) => c.verification_status === "INEFFECTIVE").length;
            const deltaPct =
              prev30Count > 0 ? Math.round(((last30Count - prev30Count) / prev30Count) * 100) : null;
            return (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="rounded-lg bg-white border p-3 space-y-1">
                  <div className="text-[11px] font-bold uppercase text-slate-500">
                    {t("capa_ext.before_after_title")}
                  </div>
                  <div className="text-lg font-black text-slate-900">
                    {prev30Count} → {last30Count}{" "}
                    {deltaPct !== null && (
                      <span
                        className={`text-xs font-bold ${
                          deltaPct <= 0 ? "text-emerald-700" : "text-rose-600"
                        }`}
                      >
                        ({deltaPct > 0 ? `+${deltaPct}%` : `${deltaPct}%`})
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-600">{t("capa_ext.before_after_desc")}</div>
                </div>

                <div className="rounded-lg bg-white border p-3 space-y-1">
                  <div className="text-[11px] font-bold uppercase text-slate-500">
                    {t("capa_ext.recurrence_title")}
                  </div>
                  <div className="text-lg font-black text-amber-700">
                    {recurringSources.length} {t("capa_ext.recurrence_groups")}
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">
                    {recurringSources.length > 0
                      ? recurringSources.map(([src, cnt]) => `${src} (${cnt})`).join(", ")
                      : t("capa_ext.recurrence_none")}
                  </div>
                </div>

                <div className="rounded-lg bg-white border p-3 space-y-1">
                  <div className="text-[11px] font-bold uppercase text-slate-500">
                    {t("capa_ext.ineffective_title")}
                  </div>
                  <div
                    className={`text-lg font-black ${
                      ineffectiveCount > 0 ? "text-rose-600" : "text-emerald-700"
                    }`}
                  >
                    {ineffectiveCount} CAPA
                  </div>
                  <div className="text-[11px] text-slate-600">{t("capa_ext.ineffective_desc")}</div>
                </div>
              </div>
            );
          })()}

          {capas.filter((c) => c.status === "PENDING_VERIFICATION" || c.status === "COMPLETED")
            .length === 0 ? (
            <EmptyState
              loading={loading && capas.length === 0}
              icon={ShieldCheck}
              title={t("capa_ext.verifyTab.emptyTitle")}
              description={t("capa_ext.verifyTab.emptyDesc")}
              actionLabel={t("capa_ext.verifyTab.emptyAction")}
              onAction={() => {
                setSelectedNCForCAPA(null);
                setEditingCAPA(null);
                setShowCAPAModal(true);
              }}
              onOpenGuide={() => setShowGuide(true)}
            />
          ) : (
            <div className="space-y-3.5">
              {capas
                .filter((c) => c.status === "PENDING_VERIFICATION" || c.status === "COMPLETED")
                .map((c) => (
                  <div
                    key={c.capa_id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm hover:border-slate-300 transition-colors"
                  >
                    <div className="space-y-2 text-xs max-w-2xl">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono font-bold text-blue-800 bg-blue-50 px-2.5 py-1 rounded border border-blue-200 text-xs">
                          {c.capa_number}
                        </span>
                        <span className="font-bold text-slate-900 text-sm">{c.title}</span>
                      </div>
                      <p className="text-slate-800 text-xs font-medium leading-relaxed bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                        <b>{t("capa_ext.verifyTab.correctiveLabel")}</b> {c.corrective_action}
                      </p>
                      <div className="flex items-center gap-3 text-slate-500 text-xs font-medium">
                        <span>
                          {t("capa_ext.verifyTab.assigneeLabel")} <b className="text-slate-700">{c.assigned_to_name}</b>
                        </span>
                        <span>•</span>
                        <span>
                          {t("capa_ext.verifyTab.completedDateLabel")}{" "}
                          <b className="text-slate-700">{c.completed_date || t("capa_ext.verifyTab.inProgress")}</b>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {c.verification_status === "EFFECTIVE" ? (
                        <div className="text-right text-xs">
                          <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-300">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" /> {t("capa_ext.verifyTab.verifiedEffectiveBadge")}
                          </span>
                          <div className="text-xs text-slate-500 mt-1 font-medium">
                            {t("capa_ext.verifyTab.verifiedBy", {
                              name: c.verified_by_name,
                              date: c.verification_date,
                            })}
                          </div>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => {
                            setVerifyingCAPA(c);
                            setVerificationForm({
                              verified_by_name: "",
                              verification_result: "",
                              verification_status: "EFFECTIVE",
                            });
                            setShowVerifyModal(true);
                          }}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-9 px-4 font-bold flex items-center gap-1.5 shadow-sm"
                        >
                          <ShieldCheck className="h-4 w-4" />
                          <span>{t("capa_ext.verifyTab.verifyBtn")}</span>
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {capaAction && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCAPAAction}
            className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="p-5 border-b border-slate-100 flex items-start justify-between gap-4">
              <div>
                <h3 className="font-bold text-slate-900">
                  {capaAction.type === "review"
                    ? t("capa_ext.actionModal.reviewTitle")
                    : capaAction.type === "approve"
                      ? t("capa_ext.actionModal.approveTitle")
                      : t("capa_ext.actionModal.rejectTitle")}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {capaAction.capa.capa_number} — {capaAction.capa.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCapaAction(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <label className="block text-sm font-semibold text-slate-700">
                {t("capa_ext.actionModal.commentsLabel")}
              </label>
              <Textarea
                value={capaActionComments}
                onChange={(e) => setCapaActionComments(e.target.value)}
                rows={4}
                required
                minLength={3}
                placeholder={t("capa_ext.actionModal.commentsPlaceholder")}
              />
              <p className="text-xs text-slate-500">
                {t("capa_ext.actionModal.commentsHint")}
              </p>
            </div>
            <div className="p-4 bg-slate-50 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCapaAction(null)}>
                {t("capa_ext.actionModal.cancel")}
              </Button>
              <Button
                type="submit"
                className={
                  capaAction.type === "reject"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }
              >
                {capaAction.type === "review"
                  ? t("capa_ext.actionModal.confirmReview")
                  : capaAction.type === "approve"
                    ? t("capa_ext.actionModal.confirmApprove")
                    : t("capa_ext.actionModal.confirmReject")}
              </Button>
            </div>
          </form>
        </div>
      )}

      {evidenceCAPA && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={saveEvidence}
            className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="p-5 border-b border-slate-100 flex items-start justify-between gap-4">
              <div>
                <h3 className="font-bold text-slate-900">{t("capa_ext.evidenceModal.title")}</h3>
                <p className="text-xs text-slate-500 mt-1">{evidenceCAPA.capa_number}</p>
              </div>
              <button
                type="button"
                onClick={() => setEvidenceCAPA(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <label className="block text-sm font-semibold text-slate-700">
                {t("capa_ext.evidenceModal.label")}
              </label>
              <Textarea
                value={evidenceText}
                onChange={(e) => setEvidenceText(e.target.value)}
                rows={5}
                required
                placeholder={t("capa_ext.evidenceModal.placeholder")}
              />
            </div>
            <div className="p-4 bg-slate-50 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEvidenceCAPA(null)}>
                {t("capa_ext.evidenceModal.cancel")}
              </Button>
              <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700">
                {t("capa_ext.evidenceModal.save")}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== MODAL 1: CREATE / EDIT NON-CONFORMANCE ==================== */}
      {showNCModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                {editingNC
                  ? t("capa_ext.ncModal.editTitle")
                  : t("capa_ext.ncModal.createTitle")}
              </h3>
              <button
                onClick={() => setShowNCModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNC} className="p-6 space-y-4 overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("capa_ext.ncModal.ncNumberLabel")}
                  </label>
                  <Input
                    name="nc_number"
                    defaultValue={
                      editingNC?.nc_number || `NC-2026-${String(ncs.length + 1).padStart(3, "0")}`
                    }
                    required
                    className="text-xs h-9 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("capa_ext.ncModal.occurredDateLabel")}
                  </label>
                  <Input
                    type="date"
                    name="occurred_date"
                    defaultValue={
                      editingNC?.occurred_date || new Date().toISOString().split("T")[0]
                    }
                    required
                    className="text-xs h-9"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t("capa_ext.ncModal.titleLabel")}
                </label>
                <Input
                  name="title"
                  defaultValue={editingNC?.title || ""}
                  placeholder={t("capa_ext.ncModal.titlePlaceholder")}
                  required
                  className="text-xs h-9"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("capa_ext.ncModal.sourceLabel")}
                  </label>
                  <select
                    name="source"
                    defaultValue={editingNC?.source || "HACCP_CCP"}
                    className="w-full text-xs h-9 bg-white border border-slate-200 rounded-lg px-2.5"
                  >
                    <option value="HACCP_CCP">{t("capa_ext.ncTab.sourceCcp")}</option>
                    <option value="PRP_GMP">{t("capa_ext.ncTab.sourcePrp")}</option>
                    <option value="IQC_INCOMING">{t("capa_ext.ncTab.sourceIqc")}</option>
                    <option value="INTERNAL_AUDIT">{t("capa_ext.ncTab.sourceAudit")}</option>
                    <option value="CUSTOMER_COMPLAINT">{t("capa_ext.ncTab.sourceComplaint")}</option>
                    <option value="EQUIPMENT_FAIL">{t("capa_ext.ncTab.sourceEquipment")}</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("capa_ext.ncModal.severityLabel")}
                  </label>
                  <select
                    name="severity"
                    defaultValue={editingNC?.severity || "MAJOR"}
                    className="w-full text-xs h-9 bg-white border border-slate-200 rounded-lg px-2.5 font-bold"
                  >
                    <option value="CRITICAL">{t("capa_ext.ncModal.sevCriticalOption")}</option>
                    <option value="MAJOR">{t("capa_ext.ncModal.sevMajorOption")}</option>
                    <option value="MINOR">{t("capa_ext.ncModal.sevMinorOption")}</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("capa_ext.ncModal.locationLabel")}
                  </label>
                  <Input
                    name="occurred_location"
                    defaultValue={editingNC?.occurred_location || t("capa_ext.ncModal.defaultLocation")}
                    className="text-xs h-9"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t("capa_ext.ncModal.descLabel")}
                </label>
                <Textarea
                  name="description"
                  defaultValue={editingNC?.description || ""}
                  rows={3}
                  placeholder={t("capa_ext.ncModal.descPlaceholder")}
                  required
                  className="text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t("capa_ext.ncModal.immediateLabel")}
                </label>
                <Textarea
                  name="immediate_action"
                  defaultValue={editingNC?.immediate_action || ""}
                  rows={2}
                  placeholder={t("capa_ext.ncModal.immediatePlaceholder")}
                  className="text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("capa_ext.ncModal.lotLabel")}
                  </label>
                  <Input
                    name="affected_lot_number"
                    defaultValue={editingNC?.affected_lot_number || ""}
                    placeholder="LOT-20260627-01"
                    className="text-xs h-9 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("capa_ext.ncModal.quantityLabel")}
                  </label>
                  <Input
                    name="affected_quantity"
                    defaultValue={editingNC?.affected_quantity || ""}
                    placeholder={t("capa_ext.ncModal.quantityPlaceholder")}
                    className="text-xs h-9"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("capa_ext.ncModal.reporterLabel")}
                  </label>
                  <select
                    name="reported_by_name"
                    defaultValue={editingNC?.reported_by_name || ""}
                    className="w-full text-xs h-9 bg-white border border-slate-200 rounded-lg px-2.5 font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="">{t("capa_ext.ncModal.selectStaffPlaceholder")}</option>
                    {users.map((u) => (
                      <option key={u.id} value={`${u.name} (${u.role})`}>
                        {u.name} — {u.role} [{u.dept}]
                      </option>
                    ))}
                    {editingNC?.reported_by_name &&
                      !users.some(
                        (u) => `${u.name} (${u.role})` === editingNC.reported_by_name,
                      ) && (
                        <option value={editingNC.reported_by_name}>
                          {editingNC.reported_by_name}
                        </option>
                      )}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("capa_ext.ncModal.statusLabel")}
                  </label>
                  <select
                    name="status"
                    defaultValue={editingNC?.status || "NEW"}
                    className="w-full text-xs h-9 bg-white border border-slate-200 rounded-lg px-2.5 font-semibold"
                  >
                    <option value="NEW">{t("capa_ext.ncModal.statusNew")}</option>
                    <option value="ACTION_REQUIRED">{t("capa_ext.ncModal.statusActionRequired")}</option>
                    <option value="INVESTIGATING">{t("capa_ext.ncModal.statusInvestigating")}</option>
                    <option value="CLOSED">{t("capa_ext.ncModal.statusClosed")}</option>
                  </select>
                </div>
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2 -mx-6 -mb-6">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowNCModal(false)}
                >
                  {t("capa_ext.ncModal.cancel")}
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  {editingNC ? t("capa_ext.ncModal.saveEdit") : t("capa_ext.ncModal.saveCreate")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL 2: CREATE / EDIT CAPA RECORD ==================== */}
      {showCAPAModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-600" />
                {editingCAPA
                  ? t("capa_ext.capaModal.editTitle")
                  : t("capa_ext.capaModal.createTitle")}
              </h3>
              <button
                onClick={() => setShowCAPAModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCAPA} className="p-6 space-y-4 overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("capa_ext.capaModal.capaNumberLabel")}
                  </label>
                  <Input
                    name="capa_number"
                    defaultValue={
                      editingCAPA?.capa_number ||
                      `CAPA-2026-${String(capas.length + 1).padStart(3, "0")}`
                    }
                    required
                    className="text-xs h-9 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("capa_ext.capaModal.linkedNcLabel")}
                  </label>
                  <select
                    name="nc_id"
                    defaultValue={
                      editingCAPA?.nc_id || selectedNCForCAPA?.nc_id || (ncs[0]?.nc_id ?? "")
                    }
                    className="w-full text-xs h-9 bg-white border border-slate-200 rounded-lg px-2.5 font-medium"
                  >
                    {ncs.map((n) => (
                      <option key={n.nc_id} value={n.nc_id}>
                        [{n.nc_number}] {n.title.substring(0, 45)}...
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t("capa_ext.capaModal.titleLabel")}
                </label>
                <Input
                  name="title"
                  defaultValue={
                    editingCAPA?.title ||
                    `${t("capa_ext.capaModal.defaultTitlePrefix")}${selectedNCForCAPA?.title || ""}`
                  }
                  required
                  className="text-xs h-9"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("capa_ext.capaModal.methodLabel")}
                  </label>
                  <select
                    name="root_cause_method"
                    defaultValue={editingCAPA?.root_cause_method || "5_WHYS"}
                    className="w-full text-xs h-9 bg-white border border-slate-200 rounded-lg px-2.5 font-semibold"
                  >
                    <option value="5_WHYS">5-Why Analysis</option>
                    <option value="FISHBONE_5M">{t("capa_ext.aiTab.methodFishbone")}</option>
                    <option value="OTHER">{t("capa_ext.capaModal.methodOther")}</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("capa_ext.capaModal.targetDateLabel")}
                  </label>
                  <Input
                    type="date"
                    name="target_date"
                    defaultValue={editingCAPA?.target_date || ""}
                    required
                    className="text-xs h-9"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t("capa_ext.capaModal.rootCauseSummaryLabel")}
                </label>
                <Textarea
                  name="root_cause_summary"
                  defaultValue={editingCAPA?.root_cause_summary || ""}
                  rows={2}
                  placeholder={t("capa_ext.capaModal.rootCausePlaceholder")}
                  className="text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t("capa_ext.capaModal.correctiveLabel")}
                </label>
                <Textarea
                  name="corrective_action"
                  defaultValue={editingCAPA?.corrective_action || ""}
                  rows={2}
                  placeholder={t("capa_ext.capaModal.correctivePlaceholder")}
                  required
                  className="text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t("capa_ext.capaModal.preventiveLabel")}
                </label>
                <Textarea
                  name="preventive_action"
                  defaultValue={editingCAPA?.preventive_action || ""}
                  rows={2}
                  placeholder={t("capa_ext.capaModal.preventivePlaceholder")}
                  className="text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("capa_ext.capaModal.assigneeLabel")}
                  </label>
                  <select
                    name="assigned_to_name"
                    defaultValue={editingCAPA?.assigned_to_name || ""}
                    className="w-full text-xs h-9 bg-white border border-slate-200 rounded-lg px-2.5 font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="">{t("capa_ext.capaModal.selectStaffPlaceholder")}</option>
                    {users.map((u) => (
                      <option key={u.id} value={`${u.name} (${u.role})`}>
                        {u.name} — {u.role} [{u.dept}]
                      </option>
                    ))}
                    {editingCAPA?.assigned_to_name &&
                      !users.some(
                        (u) => `${u.name} (${u.role})` === editingCAPA.assigned_to_name,
                      ) && (
                        <option value={editingCAPA.assigned_to_name}>
                          {editingCAPA.assigned_to_name}
                        </option>
                      )}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("capa_ext.capaModal.deptLabel")}
                  </label>
                  <select
                    name="assigned_dept"
                    defaultValue={editingCAPA?.assigned_dept || ""}
                    className="w-full text-xs h-9 bg-white border border-slate-200 rounded-lg px-2.5 font-semibold focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t("capa_ext.capaModal.evidenceLabel")}
                </label>
                <Textarea
                  name="evidence_urls"
                  defaultValue={(editingCAPA?.evidence_urls || []).join("\n")}
                  rows={2}
                  placeholder={t("capa_ext.evidenceModal.placeholder")}
                  className="text-xs"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {t("capa_ext.capaModal.evidenceHint")}
                </p>
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2 -mx-6 -mb-6">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowCAPAModal(false)}
                >
                  {t("capa_ext.capaModal.cancel")}
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold"
                >
                  {editingCAPA ? t("capa_ext.capaModal.saveEdit") : t("capa_ext.capaModal.saveCreate")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL 3: EFFECTIVENESS VERIFICATION ==================== */}
      {showVerifyModal && verifyingCAPA && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-emerald-50">
              <h3 className="font-bold text-emerald-900 text-sm flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                {t("capa_ext.verifyModal.title")}
              </h3>
              <button
                onClick={() => setShowVerifyModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitVerification} className="p-6 space-y-4 text-xs">
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                <div className="font-bold text-slate-900 text-sm">
                  {verifyingCAPA.capa_number}: {verifyingCAPA.title}
                </div>
                <div className="text-slate-600 font-medium">
                  {t("capa_ext.verifyModal.assignee", { name: verifyingCAPA.assigned_to_name })}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  {t("capa_ext.verifyModal.verifierLabel")}
                </label>
                <select
                  value={verificationForm.verified_by_name}
                  onChange={(e) =>
                    setVerificationForm({ ...verificationForm, verified_by_name: e.target.value })
                  }
                  required
                  className="w-full text-xs h-9 bg-white border border-slate-200 rounded-lg px-2.5 font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500"
                >
                  <option value="">{t("capa_ext.verifyModal.selectVerifierPlaceholder")}</option>
                  {users.map((u) => (
                    <option key={u.id} value={`${u.name} (${u.role})`}>
                      {u.name} — {u.role} [{u.dept}]
                    </option>
                  ))}
                  {verificationForm.verified_by_name &&
                    !users.some(
                      (u) => `${u.name} (${u.role})` === verificationForm.verified_by_name,
                    ) && (
                      <option value={verificationForm.verified_by_name}>
                        {verificationForm.verified_by_name}
                      </option>
                    )}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  {t("capa_ext.verifyModal.statusLabel")}
                </label>
                <select
                  value={verificationForm.verification_status}
                  onChange={(e) =>
                    setVerificationForm({
                      ...verificationForm,
                      verification_status: e.target.value,
                    })
                  }
                  className="w-full text-xs h-9 bg-white border border-slate-200 rounded-lg px-2.5 font-bold text-emerald-800"
                >
                  <option value="EFFECTIVE">
                    {t("capa_ext.verifyModal.effectiveOption")}
                  </option>
                  <option value="INEFFECTIVE">
                    {t("capa_ext.verifyModal.ineffectiveOption")}
                  </option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  {t("capa_ext.verifyModal.resultLabel")}
                </label>
                <Textarea
                  value={verificationForm.verification_result}
                  onChange={(e) =>
                    setVerificationForm({
                      ...verificationForm,
                      verification_result: e.target.value,
                    })
                  }
                  rows={4}
                  required
                  placeholder={t("capa_ext.verifyModal.resultPlaceholder")}
                  className="text-xs font-medium"
                />
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2 -mx-6 -mb-6">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowVerifyModal(false)}
                >
                  {t("capa_ext.verifyModal.cancel")}
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  {t("capa_ext.verifyModal.submit")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL 4: IN BIỂU MẪU CHUẨN ISO BM-CAPA-01 ==================== */}
      {showPrintModal && printingCAPA && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[95vh] overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <FileDown className="h-5 w-5 text-emerald-600" />
                <h3 className="font-bold text-slate-900 text-sm">
                  {t("capa_ext.printModal.previewTitle", { capaNumber: printingCAPA.capa_number })}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => printingCAPA && handlePrintCAPA(printingCAPA)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 h-8 px-3"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>{t("capa_ext.printModal.exportPdfBtn")}</span>
                </Button>
                <button
                  onClick={() => setShowPrintModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* A4 Document Paper Preview */}
            <div className="p-8 overflow-y-auto bg-slate-100 flex justify-center">
              <div className="w-full max-w-3xl bg-white p-8 shadow-md border border-slate-300 rounded-sm text-slate-900 text-xs space-y-6 font-sans">
                {/* ISO Form Header */}
                <div className="border-2 border-slate-800 p-4">
                  <div className="grid grid-cols-4 items-center divide-x-2 divide-slate-800 text-center">
                    <div className="col-span-1 p-2 font-bold text-emerald-700 text-sm">
                      WCERT FSMS
                      <div className="text-[10px] text-slate-500 font-normal">ISO 22000:2018</div>
                    </div>
                    <div className="col-span-2 p-2">
                      <h2 className="font-extrabold text-sm uppercase tracking-wide">
                        {t("capa_ext.printModal.formTitle")}
                      </h2>
                      <div className="text-[10px] text-slate-600 mt-0.5">
                        {t("capa_ext.printModal.formSubtitle")}
                      </div>
                    </div>
                    <div className="col-span-1 p-2 text-[10px] text-left space-y-0.5 pl-3">
                      <div>
                        <b>{t("capa_ext.printModal.formCodeLabel")}</b> BM-CAPA-01
                      </div>
                      <div>
                        <b>{t("capa_ext.printModal.issueLabel")}</b> 02/2026
                      </div>
                      <div>
                        <b>{t("capa_ext.printModal.docNoLabel")}</b> {printingCAPA.capa_number}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 1: Non-Conformance Info */}
                <div className="space-y-2 border border-slate-400 p-3.5 rounded">
                  <h4 className="font-bold text-slate-900 uppercase text-[11px] bg-slate-100 p-1.5 -m-3.5 mb-2 border-b border-slate-400">
                    {t("capa_ext.printModal.sec1Title")}
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <b>{t("capa_ext.printModal.ncTitleLabel")}</b> {printingCAPA.title}
                    </div>
                    <div>
                      <b>{t("capa_ext.printModal.ncCodeLabel")}</b> {printingCAPA.nc_number || "NC-2026"}
                    </div>
                    <div>
                      <b>{t("capa_ext.printModal.deptRespLabel")}</b> {printingCAPA.assigned_dept}
                    </div>
                    <div>
                      <b>{t("capa_ext.printModal.picLabel")}</b> {printingCAPA.assigned_to_name}
                    </div>
                  </div>
                </div>

                {/* Section 2: Root Cause Analysis */}
                <div className="space-y-2 border border-slate-400 p-3.5 rounded">
                  <h4 className="font-bold text-slate-900 uppercase text-[11px] bg-slate-100 p-1.5 -m-3.5 mb-2 border-b border-slate-400">
                    {t("capa_ext.printModal.sec2TitleShort")}
                  </h4>
                  <div className="text-[11px] space-y-1.5">
                    <div>
                      <b>{t("capa_ext.printModal.methodAppliedLabel")}</b>{" "}
                      {printingCAPA.root_cause_method === "5_WHYS"
                        ? "5-Why Analysis"
                        : "Ishikawa Fishbone Diagram 5M"}
                    </div>
                    <div>
                      <b>{t("capa_ext.printModal.rootCauseConclusionLabel")}</b>
                      <p className="p-2 bg-slate-50 border border-slate-200 rounded mt-1 text-slate-800 leading-relaxed font-medium">
                        {printingCAPA.root_cause_summary ||
                          t("capa_ext.printModal.defaultRootCause")}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Section 3: Actions Plan */}
                <div className="space-y-2 border border-slate-400 p-3.5 rounded">
                  <h4 className="font-bold text-slate-900 uppercase text-[11px] bg-slate-100 p-1.5 -m-3.5 mb-2 border-b border-slate-400">
                    {t("capa_ext.printModal.sec3Title")}
                  </h4>
                  <div className="text-[11px] space-y-2">
                    <div>
                      <b>{t("capa_ext.printModal.correctiveActionLabel")}</b>
                      <p className="p-2 bg-slate-50 border border-slate-200 rounded mt-1 leading-relaxed font-medium">
                        {printingCAPA.corrective_action}
                      </p>
                    </div>
                    {printingCAPA.preventive_action && (
                      <div>
                        <b>{t("capa_ext.printModal.preventiveActionLabel")}</b>
                        <p className="p-2 bg-slate-50 border border-slate-200 rounded mt-1 leading-relaxed font-medium">
                          {printingCAPA.preventive_action}
                        </p>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2 pt-1 font-semibold">
                      <div>
                        {t("capa_ext.printModal.targetDateLabel")} {printingCAPA.target_date}
                      </div>
                      <div>
                        {t("capa_ext.printModal.actualDateLabel")}{" "}
                        {printingCAPA.completed_date || t("capa_ext.printModal.inProgress")}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 4: Verification */}
                <div className="space-y-2 border border-slate-400 p-3.5 rounded">
                  <h4 className="font-bold text-slate-900 uppercase text-[11px] bg-slate-100 p-1.5 -m-3.5 mb-2 border-b border-slate-400">
                    {t("capa_ext.printModal.sec4Title")}
                  </h4>
                  <div className="text-[11px] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <b>{t("capa_ext.printModal.verifierLabel")}</b>{" "}
                        {printingCAPA.verified_by_name || t("capa_ext.printModal.unspecified")}
                      </div>
                      <div>
                        <b>{t("capa_ext.printModal.verifyDateLabel")}</b>{" "}
                        {printingCAPA.verification_date ||
                          t("capa_ext.printModal.verifyDateFallback")}
                      </div>
                    </div>
                    <div>
                      <b>{t("capa_ext.printModal.effectivenessConclusionLabel")} </b>
                      <span className="font-bold text-emerald-700">
                        {printingCAPA.verification_status === "EFFECTIVE"
                          ? t("capa_ext.printModal.effectiveShort")
                          : t("capa_ext.printModal.pendingVerifyShort")}
                      </span>
                    </div>
                    <p className="p-2 bg-slate-50 border border-slate-200 rounded text-slate-800 leading-relaxed font-medium">
                      {printingCAPA.verification_result ||
                        t("capa_ext.printModal.noVerifyResult")}
                    </p>
                  </div>
                </div>

                {/* Section 5: 3 Signatures Block */}
                <div className="grid grid-cols-3 text-center pt-6 text-[11px]">
                  <div className="space-y-12">
                    <p className="font-bold uppercase">{t("capa_ext.printModal.sigReporter")}</p>
                    <p className="font-semibold text-slate-700">
                      {printingCAPA.assigned_to_name || "Trần Văn An"}
                    </p>
                  </div>

                  <div className="space-y-12">
                    <p className="font-bold uppercase">{t("capa_ext.printModal.sigDeptHead")}</p>
                    <p className="font-semibold text-slate-700">Nguyễn Văn Hùng</p>
                  </div>

                  <div className="space-y-12">
                    <p className="font-bold uppercase text-emerald-800">
                      {t("capa_ext.printModal.sigQaHead")}
                    </p>
                    <p className="font-semibold text-emerald-900">Phạm Quốc Bảo</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL 5: QUY TRÌNH CAPA CHUẨN ==================== */}
      {showWorkflowModal && workflowTemplate && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-200 p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">{workflowTemplate.title}</h3>
            <p className="text-sm text-slate-600">{workflowTemplate.description}</p>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs font-medium">
              <div className="rounded-lg border p-3 bg-rose-50">{t("capa_ext.workflow.step1")}</div>
              <div className="rounded-lg border p-3 bg-amber-50">{t("capa_ext.workflow.step2")}</div>
              <div className="rounded-lg border p-3 bg-blue-50">{t("capa_ext.workflow.step3")}</div>
              <div className="rounded-lg border p-3 bg-purple-50">{t("capa_ext.workflow.step4")}</div>
              <div className="rounded-lg border p-3 bg-emerald-50">{t("capa_ext.workflow.step5")}</div>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => setShowWorkflowModal(false)}>
                {t("capa_ext.workflow.close")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Module Guide Modal */}
      <ModuleGuideModal module="capa" isOpen={showGuide} onClose={() => setShowGuide(false)} />
    </div>
  );
}
