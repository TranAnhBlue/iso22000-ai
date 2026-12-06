import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useMemo } from "react";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { PlatformTenantGate } from "@/components/PlatformTenantGate";
import { useTranslation } from "react-i18next";
import i18n from "@/i18n";
import { printHtml } from "@/lib/print";
import { exportHtmlStringToPdf } from "@/lib/pdfExporter";
import { generateCleanWordDocHtml, cleanTextToHtml } from "@/lib/documentContentHelper";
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
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  FileText,
  Plus,
  Search,
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Sparkles,
  ExternalLink,
  Eye,
  Pencil,
  Save,
  Trash2,
  FileCheck,
  BookOpen,
  Check,
  FileSpreadsheet,
  FileCode,
  Calendar,
  Building2,
  Copy,
  ShieldCheck,
  Award,
  Link as LinkIcon,
  XCircle,
  FolderOpen,
  Printer,
  FileDown,
  Download,
  GitFork,
  Send,
  Share2,
  Globe,
  RotateCcw,
  CheckCheck,
  BadgeAlert,
  FileWarning,
  History,
  ShieldAlert,
  Archive,
  FolderArchive,
} from "lucide-react";
import api from "@/lib/api";
import { initCached, isCached } from "@/lib/apiCache";
import { normalizeWorkflowForSave, workflowErrorMessage } from "@/lib/workflow";
import logoImg from "@/assets/logo.png";
// WorkflowBuilder removed per An Giang 8-module scope; SOP uses native state transitions.
type WorkflowTemplateData = any;
import { useModuleAccess } from "@/lib/rbac";
import { EmptyState } from "@/components/EmptyState";
import { ModuleGuideModal } from "@/components/ModuleGuideModal";
import { ChangeRequestsTab } from "@/components/documents/ChangeRequestsTab";
import { DistributionsTab } from "@/components/documents/DistributionsTab";
import { ExternalDocumentsTab } from "@/components/documents/ExternalDocumentsTab";
import { PeriodicReviewTab } from "@/components/documents/PeriodicReviewTab";
import { RecordsRetentionTab } from "@/components/documents/RecordsRetentionTab";
import { generateMasterDocumentListHtml } from "@/components/documents/dmsPrintHelpers";
import { WordDocumentEditorModal } from "@/components/documents/WordDocumentEditorModal";
import { DocumentRevisionsModal } from "@/components/documents/DocumentRevisionsModal";

export const Route = createFileRoute("/documents")({
  head: () => ({
    meta: [
      { title: i18n.t("docs_ext.meta_title") },
      {
        name: "description",
        content: i18n.t("docs_ext.meta_description"),
      },
    ],
  }),
  component: () => (
    <AppShell module="documents">
      <PlatformTenantGate moduleKey="documents">
        <DocumentsPage />
      </PlatformTenantGate>
    </AppShell>
  ),
});

async function openDocumentAttachment(fileUrl: string) {
  // Private Storage objects are fetched through Axios so the application's JWT
  // is sent. External links retain their normal browser behavior.
  if (!fileUrl.startsWith("/documents/files/")) {
    window.open(fileUrl, "_blank", "noopener,noreferrer");
    return;
  }

  try {
    const response = await api.get(fileUrl, { responseType: "blob" });
    const objectUrl = URL.createObjectURL(response.data);
    const tab = window.open(objectUrl, "_blank", "noopener,noreferrer");
    if (!tab) {
      const link = window.document.createElement("a");
      link.href = objectUrl;
      link.download = "document";
      link.click();
    }
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  } catch {
    toast.error(i18n.t("docs_ext.toast_attachment_error"));
  }
}

import { useDepartments } from "@/lib/departments";
import {
  DEPARTMENTS,
  STANDARDS,
  DOC_TYPES,
  STATUS_CONFIG,
  type DocumentItem,
  type DocumentChangeRequest,
  type DocumentDistribution,
  type ExternalDocument,
  type PeriodicReviewItem,
  type RecordRetention,
} from "@/lib/documentConstants";

export type {
  DocumentItem,
  DocumentChangeRequest,
  DocumentDistribution,
  ExternalDocument,
  PeriodicReviewItem,
  RecordRetention,
};

// Các mẫu gợi ý AI cho ISO 22000
const AI_SOP_TEMPLATE_META = [
  {
    keyPrefix: "ai_tpl_1",
    code: "SOP-ALLERGEN-01",
    type: "SOP",
    department: "Ban QLCL & ATTP",
    standard: "ISO 22000:2018",
    version: "1.0",
  },
  {
    keyPrefix: "ai_tpl_2",
    code: "WI-PROD-PASTEUR-02",
    type: "WI",
    department: "Phòng Sản xuất",
    standard: "HACCP CCP1",
    version: "2.0",
  },
  {
    keyPrefix: "ai_tpl_3",
    code: "SOP-TRACE-01",
    type: "SOP",
    department: "Ban QLCL & ATTP",
    standard: "ISO 22000:2018",
    version: "1.2",
  },
  {
    keyPrefix: "ai_tpl_4",
    code: "SOP-SSOP-03",
    type: "SOP",
    department: "Phòng Sản xuất",
    standard: "PRP / SSOP",
    version: "1.0",
  },
];

function DocumentsPage() {
  const { t } = useTranslation();
  const { canEdit, isManagement, isPlatformAdmin, isTenantAdmin } = useModuleAccess();
  const isAdmin = isPlatformAdmin || isTenantAdmin;
  const { departments } = useDepartments();
  const [documents, setDocuments] = useState<DocumentItem[]>(() => initCached("/documents", []));
  const [loading, setLoading] = useState(() => !isCached("/documents"));
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [selectedDept, setSelectedDept] = useState<string>("ALL");
  const [showGuide, setShowGuide] = useState(false);

  // Phân hệ Tabs nghiệp vụ DMS & KSHS An Giang
  type DocumentSubTab =
    | "INTERNAL_DOCS"
    | "CHANGE_REQUESTS"
    | "DISTRIBUTIONS"
    | "EXTERNAL_DOCS"
    | "PERIODIC_REVIEWS"
    | "RETENTION_RECORDS";

  const [activeTab, setActiveTab] = useState<DocumentSubTab>("INTERNAL_DOCS");

  // Dữ liệu cho các tab nghiệp vụ
  const [changeRequests, setChangeRequests] = useState<DocumentChangeRequest[]>(() =>
    initCached("/documents/change-requests", []),
  );
  const [loadingCR, setLoadingCR] = useState(() => !isCached("/documents/change-requests"));

  const [distributions, setDistributions] = useState<DocumentDistribution[]>(() =>
    initCached("/documents/distributions", []),
  );
  const [loadingDist, setLoadingDist] = useState(() => !isCached("/documents/distributions"));

  const [externalDocs, setExternalDocs] = useState<ExternalDocument[]>(() =>
    initCached("/documents/external-documents", []),
  );
  const [loadingExt, setLoadingExt] = useState(() => !isCached("/documents/external-documents"));

  const [periodicReviews, setPeriodicReviews] = useState<PeriodicReviewItem[]>(() =>
    initCached("/documents/periodic-reviews", []),
  );
  const [loadingPR, setLoadingPR] = useState(() => !isCached("/documents/periodic-reviews"));

  const [retentionRecords, setRetentionRecords] = useState<RecordRetention[]>(() =>
    initCached("/documents/retention", []),
  );
  const [loadingRetention, setLoadingRetention] = useState(() => !isCached("/documents/retention"));

  const fetchChangeRequests = async () => {
    setLoadingCR(true);
    try {
      const res = await api.get("/documents/change-requests");
      setChangeRequests(res.data || []);
    } catch (err) {
      console.error("Lỗi khi tải yêu cầu xem xét tài liệu:", err);
    } finally {
      setLoadingCR(false);
    }
  };

  const fetchDistributions = async () => {
    setLoadingDist(true);
    try {
      const res = await api.get("/documents/distributions");
      setDistributions(res.data || []);
    } catch (err) {
      console.error("Lỗi khi tải sổ phân phối tài liệu:", err);
    } finally {
      setLoadingDist(false);
    }
  };

  const fetchExternalDocs = async () => {
    setLoadingExt(true);
    try {
      const res = await api.get("/documents/external-documents");
      setExternalDocs(res.data || []);
    } catch (err) {
      console.error("Lỗi khi tải tài liệu bên ngoài:", err);
    } finally {
      setLoadingExt(false);
    }
  };

  const fetchPeriodicReviews = async () => {
    setLoadingPR(true);
    try {
      const res = await api.get("/documents/periodic-reviews");
      setPeriodicReviews(res.data || []);
    } catch (err) {
      console.error("Lỗi khi tải kế hoạch soát xét tài liệu:", err);
    } finally {
      setLoadingPR(false);
    }
  };

  const fetchRetentionRecords = async () => {
    setLoadingRetention(true);
    try {
      const res = await api.get("/documents/retention");
      setRetentionRecords(res.data || []);
    } catch (err) {
      console.error("Lỗi khi tải danh mục hồ sơ lưu trữ:", err);
    } finally {
      setLoadingRetention(false);
    }
  };

  // Tự động tải dữ liệu khi chuyển tab
  useEffect(() => {
    if (activeTab === "CHANGE_REQUESTS") fetchChangeRequests();
    else if (activeTab === "DISTRIBUTIONS") fetchDistributions();
    else if (activeTab === "EXTERNAL_DOCS") fetchExternalDocs();
    else if (activeTab === "PERIODIC_REVIEWS") fetchPeriodicReviews();
    else if (activeTab === "RETENTION_RECORDS") fetchRetentionRecords();
  }, [activeTab]);

  // Modal States
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<DocumentItem | null>(null);
  const [viewingDoc, setViewingDoc] = useState<DocumentItem | null>(null);
  const [revisionsDoc, setRevisionsDoc] = useState<DocumentItem | null>(null);
  const [revisionInitialCR, setRevisionInitialCR] = useState<DocumentChangeRequest | null>(null);
  const [isAIAssistantOpen, setIsAIAssistantOpen] = useState(false);
  const AI_SOP_TEMPLATES = useMemo(
    () =>
      AI_SOP_TEMPLATE_META.map((m) => ({
        ...m,
        topic: t(`docs_ext.${m.keyPrefix}_topic`),
        title: t(`docs_ext.${m.keyPrefix}_title`),
        summary: t(`docs_ext.${m.keyPrefix}_summary`),
        content: t(`docs_ext.${m.keyPrefix}_content`),
      })),
    [t],
  );
  const [selectedAITemplateCode, setSelectedAITemplateCode] = useState(
    AI_SOP_TEMPLATE_META[0].code,
  );
  const selectedAITemplate = useMemo(
    () => AI_SOP_TEMPLATES.find((tpl) => tpl.code === selectedAITemplateCode) || AI_SOP_TEMPLATES[0],
    [AI_SOP_TEMPLATES, selectedAITemplateCode],
  );
  const [isCopiedUrl, setIsCopiedUrl] = useState(false);
  const [isCopiedAI, setIsCopiedAI] = useState(false);

  // Modal Xuất / Xem trước PDF
  const [exportingDoc, setExportingDoc] = useState<DocumentItem | null>(null);
  const [wasCreateOpenBeforeExport, setWasCreateOpenBeforeExport] = useState(false);
  const [exportContent, setExportContent] = useState<string>("");
  const [isCopiedExport, setIsCopiedExport] = useState(false);
  const [isEditingExport, setIsEditingExport] = useState(false);
  const [isSavingExport, setIsSavingExport] = useState(false);

  // Workflow Builder State
  const [showSopWorkflowModal, setShowSopWorkflowModal] = useState(false);
  const [sopWorkflowTemplate, setSopWorkflowTemplate] = useState<WorkflowTemplateData | null>(null);
  const [deletingDocItem, setDeletingDocItem] = useState<{
    id: string;
    code: string;
    title: string;
  } | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    doc_code: "",
    doc_title: "",
    doc_type: "SOP",
    department: "Ban QLCL & ATTP",
    standard: "ISO 22000:2018",
    current_version: "1.0",
    status: "DRAFT",
    content: "",
    file_url: "",
    effective_date: new Date().toISOString().split("T")[0],
  });

  // Tải danh sách tài liệu từ Backend API
  const fetchDocuments = async () => {
    setLoading(true);
    try {
      const res = await api.get("/documents", {
        params: {
          q: searchQuery.trim() || undefined,
          doc_type: selectedType !== "ALL" ? selectedType : undefined,
          status_filter: selectedStatus !== "ALL" ? selectedStatus : undefined,
          department: selectedDept !== "ALL" ? selectedDept : undefined,
        },
      });

      // Chuẩn hoá document_id -> id
      const mapped = (res.data || []).map((d: any) => ({
        ...d,
        id: d.document_id,
        department: d.department || "Ban QLCL & ATTP",
        standard: d.standard || "ISO 22000:2018",
      }));
      setDocuments(mapped);
    } catch (err: any) {
      console.error("Lỗi khi tải tài liệu:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [selectedType, selectedStatus, selectedDept]);

  // Tự động mở tài liệu chuẩn ISO PDF nếu URL có query param ?view= hoặc ?code=
  useEffect(() => {
    if (typeof window !== "undefined" && documents.length > 0) {
      const params = new URLSearchParams(window.location.search);
      const viewCode = params.get("view") || params.get("code");
      if (viewCode) {
        const targetDoc = documents.find(
          (d) => d.doc_code.toUpperCase() === viewCode.toUpperCase() || d.document_id === viewCode,
        );
        if (targetDoc) {
          handleOpenExportPDF(targetDoc);
        }
      }
    }
  }, [documents]);

  // Tìm kiếm khi submit form
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchDocuments();
  };

  // Mở Form Thêm Mới
  const handleOpenCreate = () => {
    setEditingDoc(null);
    const targetType = selectedType !== "ALL" ? selectedType : "SOP";
    const prefixMap: Record<string, string> = {
      POLICY: "POL-FSMS",
      MANUAL: "MAN-FSMS",
      SOP: "SOP-FSMS",
      WI: "WI-FSMS",
      FORM: "FORM-FSMS",
      RECORD: "REC-FSMS",
    };
    const prefix = prefixMap[targetType] || "DOC-FSMS";
    const countForType = documents.filter((d) => d.doc_type === targetType).length + 1;
    const docCode = `${prefix}-${String(countForType).padStart(2, "0")}`;
    const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:8080";

    setFormData({
      doc_code: docCode,
      doc_title: "",
      doc_type: targetType,
      department: "Ban QLCL & ATTP",
      standard: "ISO 22000:2018",
      current_version: "1.0",
      status: "DRAFT",
      content: "",
      file_url: `${origin}/documents?view=${docCode}`,
      effective_date: new Date().toISOString().split("T")[0],
    });
    setIsCreateOpen(true);
  };

  // Mở Form Chỉnh Sửa
  const handleOpenEdit = (doc: DocumentItem) => {
    setEditingDoc(doc);
    const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:8080";
    const defaultLink = doc.file_url || `${origin}/documents?view=${doc.doc_code}`;

    setFormData({
      doc_code: doc.doc_code,
      doc_title: doc.doc_title,
      doc_type: doc.doc_type,
      department: doc.department || "Ban QLCL & ATTP",
      standard: doc.standard || "ISO 22000:2018",
      current_version: doc.current_version,
      status: doc.status,
      content: doc.content || getDocumentContent(doc),
      file_url: defaultLink,
      effective_date: doc.effective_date || new Date().toISOString().split("T")[0],
    });
    setIsCreateOpen(true);
  };

  // Lưu Form Thêm / Sửa
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingDoc) {
        // Cập nhật
        const res = await api.put(`/documents/${editingDoc.document_id}`, {
          doc_code: formData.doc_code,
          doc_title: formData.doc_title,
          doc_type: formData.doc_type,
          department: formData.department,
          standard: formData.standard,
          current_version: formData.current_version,
          status: formData.status,
          content: formData.content || null,
          file_url: formData.file_url || null,
          effective_date: formData.effective_date || null,
        });
        const updated = { ...res.data, id: res.data.document_id };
        setDocuments((prev) =>
          prev.map((d) => (d.document_id === editingDoc.document_id ? updated : d)),
        );
      } else {
        // Tạo mới - Đảm bảo mã tài liệu không bị trùng gây lỗi 400
        let targetCode = (formData.doc_code || "").trim();
        const existingCodes = new Set(documents.map((d) => d.doc_code.toUpperCase()));
        if (existingCodes.has(targetCode.toUpperCase())) {
          const prefix = targetCode.replace(/-\d+$/, "");
          let counter = 1;
          while (existingCodes.has(`${prefix}-${String(counter).padStart(2, "0")}`.toUpperCase())) {
            counter++;
          }
          targetCode = `${prefix}-${String(counter).padStart(2, "0")}`;
        }

        const res = await api.post("/documents", {
          doc_code: targetCode,
          doc_title: formData.doc_title || t("docs_ext.default_doc_title"),
          doc_type: formData.doc_type || "SOP",
          department: formData.department,
          standard: formData.standard,
          current_version: formData.current_version,
          status: formData.status,
          content: formData.content || null,
          file_url: formData.file_url || null,
          effective_date: formData.effective_date || null,
        });
        const created = { ...res.data, id: res.data.document_id };
        setDocuments((prev) => [created, ...prev]);
        toast.success(t("docs_ext.toast_create_success", { code: targetCode }));
      }
      setIsCreateOpen(false);
      setEditingDoc(null);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("docs_ext.toast_save_error"));
    }
  };

  // Xoá tài liệu thực tế
  const executeDeleteDocument = async (id: string, code: string) => {
    try {
      await api.delete(`/documents/${id}`);
      setDocuments((prev) => prev.filter((d) => d.document_id !== id));
      toast.success(t("docs_ext.toast_delete_success", { code }));
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("docs_ext.toast_delete_error"));
    }
  };

  // Duyệt nhanh tài liệu
  const handleQuickApprove = async (doc: DocumentItem) => {
    try {
      const res = await api.put(`/documents/${doc.document_id}`, {
        status: "APPROVED",
        effective_date: new Date().toISOString().split("T")[0],
      });
      const updated = { ...res.data, id: res.data.document_id };
      setDocuments((prev) => prev.map((d) => (d.document_id === doc.document_id ? updated : d)));
      toast.success(t("docs_ext.toast_approve_success", { code: doc.doc_code }));
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("docs_ext.toast_approve_error"));
    }
  };

  // ==================== WORKFLOW HANDLERS ====================
  const handleOpenSopWorkflow = async () => {
    setSopWorkflowTemplate({
      module: "DOCUMENTS",
      code: "WF-SOP-APPROVAL",
      title: t("docs_ext.wf_modal_title"),
      description: t("docs_ext.wf_modal_desc"),
      version: "1.0",
    });
    setShowSopWorkflowModal(true);
  };

  // Áp dụng mẫu gợi ý AI vào form tạo tài liệu (Tự động tránh trùng mã để không bị lỗi 400)
  const handleApplyAITemplate = (tpl: (typeof AI_SOP_TEMPLATES)[0]) => {
    let candidateCode = tpl.code;
    const existingCodes = new Set(documents.map((d) => d.doc_code.toUpperCase()));
    if (existingCodes.has(candidateCode.toUpperCase())) {
      let suffix = 2;
      const basePrefix = tpl.code.replace(/-\d+$/, "");
      while (existingCodes.has(`${basePrefix}-${String(suffix).padStart(2, "0")}`.toUpperCase())) {
        suffix++;
      }
      candidateCode = `${basePrefix}-${String(suffix).padStart(2, "0")}`;
    }

    const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:8080";
    setFormData({
      doc_code: candidateCode,
      doc_title: tpl.title,
      doc_type: tpl.type,
      department: tpl.department,
      standard: tpl.standard,
      current_version: tpl.version,
      status: "DRAFT",
      content: tpl.content,
      file_url: `${origin}/documents?view=${candidateCode}`,
      effective_date: new Date().toISOString().split("T")[0],
    });
    setIsAIAssistantOpen(false);
    setEditingDoc(null);
    setIsCreateOpen(true);
  };

  // Lấy nội dung văn bản chuẩn ISO 22000 phục vụ in/xuất PDF
  const getDocumentContent = (doc: DocumentItem): string => {
    if (doc.content && doc.content.trim()) return doc.content;
    const matched = AI_SOP_TEMPLATES.find((tpl) => tpl.code === doc.doc_code);
    if (matched) return matched.content;

    if (doc.doc_type === "POLICY") {
      return t("docs_ext.tpl_policy_content");
    }

    if (doc.doc_type === "MANUAL") {
      return t("docs_ext.tpl_manual_content");
    }

    if (doc.doc_type === "FORM" || doc.doc_type === "RECORD") {
      return t("docs_ext.tpl_form_content");
    }

    return t("docs_ext.tpl_default_content", {
      title: doc.doc_title,
      department: doc.department || "Ban QLCL & ATTP",
    });
  };

  // Mở Trình Soạn thảo Văn bản Trực tiếp Chuẩn Word / Google Docs Clone (ISO 22000)
  const handleOpenExportPDF = (doc: DocumentItem, customContent?: string) => {
    if (isCreateOpen) {
      setWasCreateOpenBeforeExport(true);
      setIsCreateOpen(false);
    }
    setViewingDoc(null);
    setIsAIAssistantOpen(false);

    setExportingDoc(doc);
    if (customContent !== undefined) {
      setExportContent(customContent);
    } else {
      const existing = doc.content && doc.content.trim() ? doc.content : getDocumentContent(doc);
      setExportContent(existing);
    }
  };

  // Lưu tài liệu trực tiếp từ Word / Docs Editor (lưu cả Mã, Tiêu đề, Phân cấp, Phòng ban, Tiêu chuẩn, Phiên bản, Ngày, Người ký, Nội dung sạch không chứa code)
  const handleSaveWordDocument = async (updatedDoc: DocumentItem, cleanContent: string) => {
    try {
      // 1. Đồng bộ vào Form Tạo / Chỉnh sửa tài liệu nếu đang mở (hoặc trước đó mở từ form)
      if (isCreateOpen || wasCreateOpenBeforeExport || updatedDoc.document_id === "preview") {
        setFormData((prev) => ({
          ...prev,
          doc_code: updatedDoc.doc_code || prev.doc_code,
          doc_title: updatedDoc.doc_title || prev.doc_title,
          doc_type: updatedDoc.doc_type || prev.doc_type,
          department: updatedDoc.department || prev.department,
          standard: updatedDoc.standard || prev.standard,
          current_version: updatedDoc.current_version || prev.current_version,
          effective_date: updatedDoc.effective_date || prev.effective_date,
          content: cleanContent,
        }));
        setExportingDoc({ ...updatedDoc, content: cleanContent });
        setExportContent(cleanContent);
        toast.success(t("docs_ext.toast_sync_form_success"));
      }

      // 2. Nếu là tài liệu đã lưu trên hệ thống (có UUID thực tế)
      if (
        updatedDoc.document_id &&
        updatedDoc.document_id !== "preview" &&
        updatedDoc.document_id !== "ai-preview"
      ) {
        await api.put(`/documents/${updatedDoc.document_id}`, {
          doc_code: updatedDoc.doc_code,
          doc_title: updatedDoc.doc_title,
          doc_type: updatedDoc.doc_type,
          department: updatedDoc.department,
          standard: updatedDoc.standard,
          current_version: updatedDoc.current_version,
          status: updatedDoc.status,
          content: cleanContent,
          file_url: updatedDoc.file_url,
          effective_date: updatedDoc.effective_date,
          drafter_name: updatedDoc.drafter_name,
          reviewer_name: updatedDoc.reviewer_name,
        });

        // Cập nhật state documents tại chỗ
        setDocuments((prev) =>
          prev.map((d) =>
            d.document_id === updatedDoc.document_id
              ? { ...d, ...updatedDoc, content: cleanContent }
              : d,
          ),
        );

        // Cập nhật viewingDoc nếu đang mở
        if (viewingDoc && viewingDoc.document_id === updatedDoc.document_id) {
          setViewingDoc((prev) =>
            prev ? { ...prev, ...updatedDoc, content: cleanContent } : null,
          );
        }

        setExportingDoc({ ...updatedDoc, content: cleanContent });
        setExportContent(cleanContent);

        toast.success(t("docs_ext.toast_save_system_success"));
      }
    } catch (err: any) {
      console.error("Lỗi khi lưu tài liệu:", err);
      toast.error(err?.response?.data?.detail || t("docs_ext.toast_save_error"));
    }
  };

  // Xuất file PDF từ HTML chuẩn của Word Editor (Trực tiếp tải về file .pdf)
  const handleExportPDFFromEditor = async (updatedDoc: DocumentItem, cleanHtml: string) => {
    try {
      const filename = `${updatedDoc.doc_code || "TAI-LIEU"}_${(updatedDoc.doc_title || "ISO22000").replace(/[/\\?%*:|"<>]/g, "_")}.pdf`;
      toast.info(t("docs_ext.toast_pdf_generating"));
      await exportHtmlStringToPdf(cleanHtml, filename);
      toast.success(t("docs_ext.toast_pdf_downloaded", { filename }));
    } catch (e) {
      console.error(e);
      printHtml(cleanHtml);
    }
  };

  // In / Xuất PDF trực tiếp qua hidden iframe sạch sẽ 100% không bị trắng trang
  const handlePrintPDF = () => {
    if (!exportingDoc) return;

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="vi">
      <head>
        <meta charset="utf-8">
        <title>${exportingDoc.doc_code} - ${exportingDoc.doc_title}</title>
        <style>
          @page {
            size: A4 portrait;
            margin: 12mm 15mm 12mm 15mm;
          }
          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            font-size: 11.5px;
            line-height: 1.6;
            color: #0f172a;
            margin: 0;
            padding: 0;
            background: #ffffff;
          }
          .header-table {
            width: 100%;
            border: 2px solid #0f172a;
            border-collapse: collapse;
            margin-bottom: 16px;
          }
          .header-table td {
            border: 1px solid #0f172a;
            padding: 8px 10px;
            vertical-align: middle;
          }
          .logo-box {
            width: 25%;
            text-align: center;
            background-color: #f8fafc;
          }
          .logo-title {
            font-size: 15px;
            font-weight: 900;
            color: #047857;
            letter-spacing: 0.5px;
          }
          .logo-sub {
            font-size: 9.5px;
            color: #475569;
            font-weight: 700;
            text-transform: uppercase;
          }
          .title-box {
            width: 50%;
            text-align: center;
          }
          .title-main {
            font-size: 13px;
            font-weight: 900;
            color: #0f172a;
            text-transform: uppercase;
            margin-top: 3px;
          }
          .meta-box {
            width: 25%;
            font-size: 10px;
            background-color: #f8fafc;
            line-height: 1.4;
          }
          .meta-grid {
            display: flex;
            justify-content: space-between;
            border-bottom: 1px solid #cbd5e1;
            padding-bottom: 6px;
            margin-bottom: 14px;
            font-size: 11px;
          }
          .content-body {
            font-size: 11.5px;
            white-space: pre-wrap;
            line-height: 1.7;
            color: #1e293b;
            margin-bottom: 25px;
          }
          .signatures-container {
            margin-top: 30px;
            padding-top: 12px;
            border-top: 2px solid #0f172a;
            page-break-inside: avoid;
          }
          .sig-header {
            text-align: center;
            font-size: 10.5px;
            font-weight: bold;
            text-transform: uppercase;
            color: #475569;
            margin-bottom: 20px;
          }
          .sig-table {
            width: 100%;
            text-align: center;
            font-size: 11px;
          }
          .sig-col {
            width: 33.33%;
            vertical-align: top;
          }
          .sig-title {
            font-weight: bold;
            text-transform: uppercase;
            color: #0f172a;
          }
          .sig-sub {
            font-size: 9px;
            color: #64748b;
            font-style: italic;
            margin-top: 2px;
          }
          .sig-space {
            height: 45px;
          }
          .sig-name {
            font-weight: 600;
            color: #1e293b;
            border-top: 1px dashed #94a3b8;
            display: inline-block;
            padding-top: 4px;
            min-width: 130px;
          }
          .approved-stamp {
            color: #047857;
            font-weight: bold;
          }
          .footer-cert {
            margin-top: 20px;
            padding-top: 8px;
            border-top: 1px solid #e2e8f0;
            display: flex;
            justify-content: space-between;
            font-size: 9px;
            color: #64748b;
          }
        </style>
      </head>
      <body>
        <table class="header-table">
          <tr>
            <td class="logo-box">
              <img src="/logo.png" alt="WCERT FSMS Logo" style="max-height: 42px; width: auto; object-fit: contain; margin: 0 auto 4px; display: block;" />
              <div class="logo-title">WCERT FSMS</div>
              <div class="logo-sub">ISO 22000:2018</div>
            </td>
            <td class="title-box">
              <div style="font-size: 9.5px; font-weight: bold; color: #475569; text-transform: uppercase;">
                ${t("docs_ext.print_fsms_header")}
              </div>
              <div class="title-main">${exportingDoc.doc_title}</div>
            </td>
            <td class="meta-box">
              <div><b>${t("docs_ext.print_code")}</b> ${exportingDoc.doc_code}</div>
              <div><b>${t("docs_ext.print_tier")}</b> ${t(`docs_ext.type_${exportingDoc.doc_type}`, { defaultValue: DOC_TYPES[exportingDoc.doc_type]?.label || exportingDoc.doc_type })}</div>
              <div><b>${t("docs_ext.print_version")}</b> v${exportingDoc.current_version}</div>
              <div><b>${t("docs_ext.print_effective_date")}</b> ${exportingDoc.effective_date || "2026-08-25"}</div>
              <div><b>${t("docs_ext.print_page")}</b> 1 / 1</div>
            </td>
          </tr>
        </table>

        <div class="meta-grid">
          <div><b>${t("docs_ext.print_owner_dept")}</b> ${exportingDoc.department || "Ban QLCL & ATTP"}</div>
          <div><b>${t("docs_ext.print_standard")}</b> ${exportingDoc.standard || "ISO 22000:2018"}</div>
        </div>

        <div class="content-body">${exportContent.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>

        <div class="signatures-container">
          <div class="sig-header">${t("docs_ext.print_sig_header")}</div>
          <table class="sig-table">
            <tr>
              <td class="sig-col">
                <div class="sig-title">${t("docs_ext.print_sig_drafter")}</div>
                <div class="sig-sub">${t("docs_ext.print_sig_drafter_sub")}</div>
                <div class="sig-space"></div>
                <div class="sig-name">${t("docs_ext.print_sig_drafter_role")}</div>
              </td>
              <td class="sig-col">
                <div class="sig-title">${t("docs_ext.print_sig_reviewer")}</div>
                <div class="sig-sub">${t("docs_ext.print_sig_reviewer_sub")}</div>
                <div class="sig-space"></div>
                <div class="sig-name">${t("docs_ext.print_sig_reviewer_role")}</div>
              </td>
              <td class="sig-col">
                <div class="sig-title">${t("docs_ext.print_sig_approver")}</div>
                <div class="sig-sub">${t("docs_ext.print_sig_approver_sub")}</div>
                <div class="sig-space"></div>
                <div class="sig-name approved-stamp">${exportingDoc.status === "APPROVED" ? t("docs_ext.print_sig_approved_stamp") : t("docs_ext.print_sig_draft_stamp")}</div>
              </td>
            </tr>
          </table>

          <div class="footer-cert">
            <div><b>WCERT FSMS CERTIFIED</b> • ISO 22000:2018 SYSTEM COMPLIANT</div>
            <div>${t("docs_ext.print_auth_code")} FSMS-${exportingDoc.doc_code}-2026</div>
          </div>
        </div>
      </body>
      </html>
    `;

    const filename = `${exportingDoc.doc_code}_${(exportingDoc.doc_title || "ISO22000").replace(/[/\\?%*:|"<>]/g, "_")}.pdf`;
    try {
      toast.info(t("docs_ext.toast_pdf_generating"));
      exportHtmlStringToPdf(htmlContent, filename);
      toast.success(t("docs_ext.toast_pdf_downloaded", { filename }));
    } catch (err) {
      console.error(err);
      printHtml(htmlContent);
    }
  };

  // Tải file Word (.doc) chuẩn hóa
  const handleDownloadDoc = () => {
    if (!exportingDoc) return;
    const docData = { ...exportingDoc, content: exportContent };
    const wordHtml = generateCleanWordDocHtml(docData, cleanTextToHtml(exportContent));
    const blob = new Blob(["\ufeff", wordHtml], {
      type: "application/msword;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${exportingDoc.doc_code}_${(exportingDoc.doc_title || "SOP").replace(/[/\\?%*:|"<>]/g, "_")}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(t("docs_ext.toast_doc_downloaded"));
  };

  // Thống kê nhanh theo cấp
  const counts = useMemo(() => {
    const total = documents.length;
    const policy = documents.filter((d) => d.doc_type === "POLICY").length;
    const manual = documents.filter((d) => d.doc_type === "MANUAL").length;
    const sop = documents.filter((d) => d.doc_type === "SOP").length;
    const wi = documents.filter((d) => d.doc_type === "WI").length;
    const form = documents.filter((d) => d.doc_type === "FORM").length;
    const record = documents.filter((d) => d.doc_type === "RECORD").length;
    const approved = documents.filter((d) => d.status === "APPROVED").length;
    const pending = documents.filter((d) => d.status === "PENDING_APPROVAL").length;
    const draft = documents.filter((d) => d.status === "DRAFT").length;
    return { total, policy, manual, sop, wi, form, record, approved, pending, draft };
  }, [documents]);

  // Đánh giá Tuân thủ ISO 22000:2018 (Mục 7.5) ĐỘNG theo dữ liệu thực tế
  const evaluateCompliance = (doc: DocumentItem) => {
    const checks = [
      {
        title: t("docs_ext.comp_id_title"),
        clause: t("docs_ext.comp_clause_752a"),
        passed: Boolean(doc.doc_code && doc.doc_title),
        desc:
          doc.doc_code && doc.doc_title
            ? t("docs_ext.comp_id_pass", { code: doc.doc_code })
            : t("docs_ext.comp_id_fail"),
      },
      {
        title: t("docs_ext.comp_dept_title"),
        clause: t("docs_ext.comp_clause_752a"),
        passed: Boolean(doc.department),
        desc: doc.department ? doc.department : t("docs_ext.comp_dept_fail"),
      },
      {
        title: t("docs_ext.comp_ver_title"),
        clause: t("docs_ext.comp_clause_752b"),
        passed: Boolean(doc.current_version),
        desc: t("docs_ext.comp_ver_desc", { version: doc.current_version || "1.0" }),
      },
      {
        title: t("docs_ext.comp_approve_title"),
        clause: t("docs_ext.comp_clause_752c"),
        passed: doc.status === "APPROVED",
        desc:
          doc.status === "APPROVED"
            ? t("docs_ext.comp_approve_pass", {
                approver: doc.approver_name || t("docs_ext.comp_default_approver"),
              })
            : doc.status === "PENDING_APPROVAL"
              ? t("docs_ext.comp_approve_pending")
              : t("docs_ext.comp_approve_draft"),
      },
      {
        title: t("docs_ext.comp_eff_title"),
        clause: t("docs_ext.comp_clause_753"),
        passed: Boolean(doc.effective_date),
        desc: doc.effective_date
          ? t("docs_ext.comp_eff_pass", { date: doc.effective_date })
          : t("docs_ext.comp_eff_fail"),
      },
      {
        title: t("docs_ext.comp_file_title"),
        clause: t("docs_ext.comp_clause_753"),
        passed: Boolean(doc.file_url && doc.file_url.trim().length > 0),
        desc: doc.file_url ? t("docs_ext.comp_file_pass") : t("docs_ext.comp_file_fail"),
      },
    ];

    const passedCount = checks.filter((c) => c.passed).length;
    const percentage = Math.round((passedCount / checks.length) * 100);

    return { checks, passedCount, total: checks.length, percentage };
  };

  const handlePrintInternalMasterList = () => {
    const html = generateMasterDocumentListHtml(documents);
    printHtml(html, "Danh_Muc_Tai_Lieu_Noi_Bo_BM03-KSTL.pdf", "landscape");
  };

  return (
    <div className="space-y-6">
      {/* Header và Nút hành động */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title={t("pages.documents.title")}
          description={t("pages.documents.description")}
        />

        {activeTab === "INTERNAL_DOCS" && (
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              onClick={() => setShowGuide(true)}
              variant="outline"
              size="sm"
              className="gap-1.5 border border-emerald-400/80 bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 text-xs font-bold shadow-sm transition-all duration-150"
            >
              <BookOpen className="h-3.5 w-3.5 transition-colors" />
              {t("docs_ext.btn_guide")}
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleOpenSopWorkflow}
              className="gap-1.5 border border-purple-400/80 bg-purple-50 text-purple-800 hover:bg-purple-600 hover:text-white hover:border-purple-600 text-xs font-bold shadow-sm transition-all duration-150"
            >
              <GitFork className="h-3.5 w-3.5 transition-colors" />
              {t("docs_ext.btn_sop_workflow")}
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handlePrintInternalMasterList}
              className="gap-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700 dark:hover:text-white text-xs font-semibold shadow-sm transition-all duration-150"
            >
              <FileDown className="h-3.5 w-3.5 transition-colors" />
              {t("docs_ext.btn_export_master_pdf")}
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchDocuments}
              disabled={loading}
              className="gap-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700 dark:hover:text-white text-xs font-semibold shadow-sm transition-all duration-150"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 transition-colors ${loading ? "animate-spin text-primary" : ""}`}
              />
              {t("docs_ext.btn_refresh")}
            </Button>

            {canEdit && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsAIAssistantOpen(true)}
                className="gap-1.5 border border-emerald-500/50 bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-600 dark:hover:text-white text-xs font-bold shadow-sm transition-all duration-150"
              >
                <Sparkles className="h-3.5 w-3.5 transition-colors" />
                {t("docs_ext.btn_ai_assistant")}
              </Button>
            )}

            {canEdit && (
              <Button
                onClick={handleOpenCreate}
                size="sm"
                className="gap-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-all duration-150"
              >
                <Plus className="h-4 w-4" />
                {t("docs_ext.btn_create_doc")}
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Navigation Tab Bar Phân hệ QT-KSTL & QT-KSHS An Giang */}
      <div className="flex items-center gap-1.5 border-b pb-1 overflow-x-auto text-xs scrollbar-thin">
        {[
          {
            id: "INTERNAL_DOCS",
            label: t("docs_ext.tab_internal_docs"),
            icon: FileText,
            badge: documents.length,
          },
          {
            id: "CHANGE_REQUESTS",
            label: t("docs_ext.tab_change_requests"),
            icon: History,
            badge:
              changeRequests.filter((c) => c.status !== "APPROVED" && c.status !== "REJECTED")
                .length || undefined,
          },
          {
            id: "DISTRIBUTIONS",
            label: t("docs_ext.tab_distributions"),
            icon: Share2,
            badge: distributions.filter((d) => !d.acknowledged).length || undefined,
          },
          {
            id: "EXTERNAL_DOCS",
            label: t("docs_ext.tab_external_docs"),
            icon: Globe,
            badge: externalDocs.length || undefined,
          },
          {
            id: "PERIODIC_REVIEWS",
            label: t("docs_ext.tab_periodic_reviews"),
            icon: Clock,
            badge:
              periodicReviews.filter(
                (p) => p.review_status === "OVERDUE" || p.review_status === "DUE_SOON",
              ).length || undefined,
          },
          {
            id: "RETENTION_RECORDS",
            label: t("docs_ext.tab_retention_records"),
            icon: Archive,
            badge: retentionRecords.length || undefined,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as DocumentSubTab)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-t-lg transition border-b-2 whitespace-nowrap ${
                isActive
                  ? "border-emerald-600 text-emerald-800 bg-emerald-50/80 font-black"
                  : "border-transparent text-slate-700 font-bold hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <Icon className={`h-4 w-4 ${isActive ? "text-emerald-700" : "text-slate-600"}`} />
              <span>{tab.label}</span>
              {typeof tab.badge === "number" && tab.badge > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                    isActive ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-800"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === "INTERNAL_DOCS" && (
        <>
          {/* Thẻ Thống kê 5 Cấp Tài liệu */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            {[
              {
                level: t("docs_ext.kpi_level_1"),
                title: t("docs_ext.kpi_title_policy"),
                count: counts.policy,

                code: "POLICY",
                tone: "border-purple-200 bg-purple-500/5 text-purple-700 dark:text-purple-300",
                badge: "bg-purple-500/10 text-purple-700",
              },
              {
                level: t("docs_ext.kpi_level_2"),
                title: t("docs_ext.kpi_title_manual"),
                count: counts.manual,
                code: "MANUAL",
                tone: "border-blue-200 bg-blue-500/5 text-blue-700 dark:text-blue-300",
                badge: "bg-blue-500/10 text-blue-700",
              },
              {
                level: t("docs_ext.kpi_level_3"),
                title: t("docs_ext.kpi_title_sop"),
                count: counts.sop,
                code: "SOP",
                tone: "border-emerald-200 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300",
                badge: "bg-emerald-500/10 text-emerald-700",
              },
              {
                level: t("docs_ext.kpi_level_4"),
                title: t("docs_ext.kpi_title_wi"),
                count: counts.wi,
                code: "WI",
                tone: "border-amber-200 bg-amber-500/5 text-amber-700 dark:text-amber-300",
                badge: "bg-amber-500/10 text-amber-700",
              },
              {
                level: t("docs_ext.kpi_level_5"),
                title: t("docs_ext.kpi_title_form"),
                count: counts.form,
                code: "FORM",
                tone: "border-sky-200 bg-sky-500/5 text-sky-700 dark:text-sky-300",
                badge: "bg-sky-500/10 text-sky-700",
              },
              {
                level: t("docs_ext.kpi_level_summary"),
                title: t("docs_ext.kpi_title_approved"),
                count: `${counts.approved}/${counts.total}`,
                code: "APPROVED",
                tone: "border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200",
                badge: "bg-emerald-600 text-white font-bold",
              },
            ].map((item) => (
              <div
                key={item.title}
                onClick={() => {
                  if (item.code === "APPROVED") {
                    setSelectedStatus(selectedStatus === "APPROVED" ? "ALL" : "APPROVED");
                  } else {
                    setSelectedType(selectedType === item.code ? "ALL" : item.code);
                  }
                }}
                className={`cursor-pointer rounded-xl border p-4 transition-all hover:shadow-sm ${item.tone} ${
                  selectedType === item.code ||
                  (item.code === "APPROVED" && selectedStatus === "APPROVED")
                    ? "ring-2 ring-primary ring-offset-1"
                    : ""
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${item.badge}`}
                  >
                    {item.level}
                  </span>
                  <span className="text-xs text-muted-foreground">ISO 22000</span>
                </div>
                <div className="mt-2.5 text-2xl font-bold">{item.count}</div>
                <div className="text-xs font-medium text-muted-foreground">{item.title}</div>
              </div>
            ))}
          </div>

          {/* Bộ lọc & Tìm kiếm - Bố cục mượt mà 1 hàng responsive */}
          <div className="space-y-3 rounded-2xl border bg-card p-3.5 shadow-sm">
            {/* Hàng 1: Tabs phân loại cấp */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
              {[
                { id: "ALL", label: t("docs_ext.tab_all") },
                { id: "POLICY", label: t("docs_ext.filter_tier_policy") },
                { id: "MANUAL", label: t("docs_ext.filter_tier_manual") },
                { id: "SOP", label: t("docs_ext.filter_tier_sop") },
                { id: "WI", label: t("docs_ext.filter_tier_wi") },
                { id: "FORM", label: t("docs_ext.filter_tier_form") },
                { id: "RECORD", label: t("docs_ext.filter_tier_record") },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setSelectedType(tab.id)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    selectedType === tab.id
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Hàng 2: Lọc Phòng ban, Trạng thái và Ô tìm kiếm */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t pt-3">
              <div className="flex flex-wrap items-center gap-2">
                {/* Lọc theo Phòng ban */}
                <div className="flex items-center gap-1 text-xs">
                  <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                  <select
                    value={selectedDept}
                    onChange={(e) => setSelectedDept(e.target.value)}
                    className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs font-medium shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                  >
                    <option value="ALL">{t("docs_ext.filter_all_depts")}</option>
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Lọc trạng thái */}
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs font-medium shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  <option value="ALL">{t("docs_ext.filter_all_statuses")}</option>
                  <option value="APPROVED">{t("docs_ext.status_approved")}</option>
                  <option value="PENDING_APPROVAL">{t("docs_ext.status_pending")}</option>
                  <option value="DRAFT">{t("docs_ext.status_draft")}</option>
                  <option value="OBSOLETE">{t("docs_ext.status_obsolete")}</option>
                </select>
              </div>

              {/* Ô tìm kiếm */}
              <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t("docs_ext.search_placeholder")}
                  className="h-8 pl-8 text-xs"
                />
              </form>
            </div>
          </div>

          {/* Bảng Danh sách Tài liệu */}
          {!loading && documents.length === 0 ? (
            <EmptyState
              icon={FileText}
              title={t("docs_ext.empty_title")}
              description={t("docs_ext.empty_desc")}
              actionLabel={t("docs_ext.empty_action")}
              onAction={handleOpenCreate}
              onGuide={() => setShowGuide(true)}
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b bg-muted/40 font-semibold text-muted-foreground">
                    <tr>
                      <th className="w-12 px-4 py-3 text-center">{t("docs_ext.col_no")}</th>
                      <th className="w-32 px-4 py-3">{t("docs_ext.col_code")}</th>
                      <th className="px-4 py-3">{t("docs_ext.col_title")}</th>
                      <th className="w-28 px-4 py-3">{t("docs_ext.col_tier")}</th>
                      <th className="w-36 px-4 py-3">{t("docs_ext.col_dept")}</th>
                      <th className="w-20 px-4 py-3 text-center">{t("docs_ext.col_version")}</th>
                      <th className="w-32 px-4 py-3">{t("docs_ext.col_status")}</th>
                      <th className="w-28 px-4 py-3">{t("docs_ext.col_effective_date")}</th>
                      <th className="w-36 px-4 py-3 text-right">{t("docs_ext.col_actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {loading && documents.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-12 text-center text-muted-foreground">
                          <div className="inline-flex items-center gap-2">
                            <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                            <span>{t("docs_ext.loading_docs")}</span>
                          </div>
                        </td>
                      </tr>
                    ) : documents.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-12 text-center text-muted-foreground">
                          <div className="flex flex-col items-center justify-center gap-2">
                            <FileText className="h-8 w-8 text-muted-foreground/50" />
                            <p className="font-medium">{t("docs_ext.no_match_title")}</p>
                            <p className="text-[11px]">{t("docs_ext.no_match_desc")}</p>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={handleOpenCreate}
                              className="mt-2 gap-1.5 text-xs"
                            >
                              <Plus className="h-3.5 w-3.5" /> {t("docs_ext.btn_create_now")}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      documents.map((doc, idx) => {
                        const typeCfg = DOC_TYPES[doc.doc_type] || DOC_TYPES.RECORD;
                        const statusCfg = STATUS_CONFIG[doc.status] || STATUS_CONFIG.DRAFT;
                        const StatusIcon = statusCfg.icon;

                        return (
                          <tr key={doc.document_id} className="transition-colors hover:bg-muted/30">
                            <td className="px-4 py-3 text-center font-medium text-muted-foreground">
                              {idx + 1}
                            </td>
                            <td className="px-4 py-3 font-semibold text-primary">
                              <div className="flex items-center gap-1.5">
                                  <button
                                  onClick={() => handleOpenExportPDF(doc)}
                                  className="font-mono font-bold text-primary hover:underline hover:text-primary/80 transition text-left"
                                  title={t("docs_ext.tooltip_view_pdf")}
                                >
                                  {doc.doc_code}
                                </button>
                                <button
                                  onClick={() => {
                                    if (
                                      doc.file_url &&
                                      !doc.file_url.includes("google.com/document/create")
                                    ) {
                                      void openDocumentAttachment(doc.file_url);
                                    } else {
                                      handleOpenExportPDF(doc);
                                    }
                                  }}
                                  title={
                                    doc.file_url
                                      ? t("docs_ext.tooltip_open_attachment")
                                      : t("docs_ext.tooltip_view_iso")
                                  }
                                  className="text-muted-foreground hover:text-primary transition p-0.5 rounded"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                </button>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <button
                                onClick={() => handleOpenExportPDF(doc)}
                                className="font-medium text-foreground hover:text-primary transition text-left block"
                                title={t("docs_ext.tooltip_view_pdf")}
                              >
                                {doc.doc_title}
                              </button>
                              {doc.standard && (
                                <div className="text-[10px] text-muted-foreground">
                                  {t("docs_ext.label_standard")}{" "}
                                  <span className="font-medium text-foreground/80">
                                    {doc.standard}
                                  </span>
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${typeCfg.bg} ${typeCfg.color}`}
                              >
                                {t(`docs_ext.type_${doc.doc_type}`, { defaultValue: typeCfg.label })}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-muted-foreground font-medium">
                              {doc.department || "Ban QLCL & ATTP"}
                            </td>
                            <td className="px-4 py-3 text-center font-semibold text-foreground">
                              v{doc.current_version}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusCfg.bg} ${statusCfg.color}`}
                              >
                                <StatusIcon className="h-3 w-3" />
                                {t(`docs_ext.status_${doc.status}`, {
                                  defaultValue: statusCfg.label,
                                })}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-muted-foreground">
                              {doc.effective_date ? (
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="h-3 w-3 text-muted-foreground/70" />
                                  {doc.effective_date}
                                </span>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1">
                                {/* Nút Xuất PDF / In văn bản */}
                                <button
                                  onClick={() => handleOpenExportPDF(doc)}
                                  title={t("docs_ext.tooltip_export_pdf")}
                                  className="rounded p-1.5 text-primary hover:bg-primary/10 transition"
                                >
                                  <FileDown className="h-3.5 w-3.5" />
                                </button>

                                {/* Nút Xem chi tiết */}
                                <button
                                  onClick={() => setViewingDoc(doc)}
                                  title={t("docs_ext.tooltip_view_detail")}
                                  className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>

                                {/* Nút Lịch sử & Sửa đổi phiên bản (ISO 22000 Cl. 7.5) */}
                                <button
                                  onClick={() => {
                                    setRevisionsDoc(doc);
                                    setRevisionInitialCR(null);
                                  }}
                                  title={t("docs_ext.tooltip_revisions")}
                                  className="rounded p-1.5 text-blue-600 hover:bg-blue-500/10 dark:text-blue-400 transition"
                                >
                                  <GitFork className="h-3.5 w-3.5" />
                                </button>

                                {/* Nút Duyệt nhanh nếu chưa duyệt (Chỉ BGĐ hoặc Admin) */}
                                {doc.status !== "APPROVED" && (isManagement || isAdmin) && (
                                  <button
                                    onClick={() => handleQuickApprove(doc)}
                                    title={t("docs_ext.tooltip_quick_approve")}
                                    className="rounded p-1.5 text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400 transition"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </button>
                                )}

                                {/* Nút Chỉnh sửa */}
                                {canEdit && (
                                  <button
                                    onClick={() => handleOpenEdit(doc)}
                                    title={t("docs_ext.tooltip_edit")}
                                    className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                )}

                                {/* Nút Xóa */}
                                {canEdit && (
                                  <button
                                    onClick={() =>
                                      setDeletingDocItem({
                                        id: doc.document_id,
                                        code: doc.doc_code,
                                        title: doc.doc_title,
                                      })
                                    }
                                    title={t("docs_ext.tooltip_delete")}
                                    className="rounded p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Footer bảng */}
              <div className="flex items-center justify-between border-t px-4 py-3 text-xs text-muted-foreground">
                <div>
                  {t("docs_ext.footer_showing")} <b>{documents.length}</b>{" "}
                  {t("docs_ext.footer_docs")}
                </div>
                <div className="text-[11px]">{t("docs_ext.footer_iso_note")}</div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Tab BM01-KSTL: Phiếu Yêu Cầu Xem Xét & Sửa Đổi Tài Liệu */}
      {activeTab === "CHANGE_REQUESTS" && (
        <ChangeRequestsTab
          changeRequests={changeRequests}
          loading={loadingCR}
          onRefresh={fetchChangeRequests}
          internalDocs={documents}
          canEdit={canEdit}
          isManagement={isManagement}
          onOpenRevision={(cr) => {
            const foundDoc = documents.find(
              (d) =>
                (cr.document_id && d.document_id === cr.document_id) ||
                (cr.doc_code && d.doc_code.toLowerCase() === cr.doc_code.toLowerCase()),
            );
            if (foundDoc) {
              setRevisionsDoc(foundDoc);
              setRevisionInitialCR(cr);
            } else {
              toast.error(
                t("docs_ext.toast_cr_doc_not_found", {
                  code: cr.doc_code || t("docs_ext.cr_related_fallback"),
                }),
              );
            }
          }}
        />
      )}

      {/* Tab BM02-KSTL: Sổ Phân Phối & Xác Nhận Thu Hồi Bản Cũ */}
      {activeTab === "DISTRIBUTIONS" && (
        <DistributionsTab
          distributions={distributions}
          loading={loadingDist}
          onRefresh={fetchDistributions}
          internalDocs={documents}
          canEdit={canEdit}
          isManagement={isManagement}
        />
      )}

      {/* Tab BM04-KSTL: Danh Mục Tài Liệu Nguồn Gốc Bên Ngoài */}
      {activeTab === "EXTERNAL_DOCS" && (
        <ExternalDocumentsTab
          externalDocs={externalDocs}
          loading={loadingExt}
          onRefresh={fetchExternalDocs}
          canEdit={canEdit}
          isManagement={isManagement}
        />
      )}

      {/* Tab BM05-KSTL: Kế Hoạch & Báo Cáo Soát Xét Định Kỳ 3 Năm */}
      {activeTab === "PERIODIC_REVIEWS" && (
        <PeriodicReviewTab
          periodicReviews={periodicReviews}
          loading={loadingPR}
          onRefresh={fetchPeriodicReviews}
          canEdit={canEdit}
          isManagement={isManagement}
          onCreateChangeRequestForDoc={() => {
            setActiveTab("CHANGE_REQUESTS");
          }}
        />
      )}

      {/* Tab BM01/BM02-KSHS: Danh Mục Kiểm Soát Hồ Sơ Lưu Trữ & Tiêu Hủy An Giang */}
      {activeTab === "RETENTION_RECORDS" && (
        <RecordsRetentionTab
          retentionRecords={retentionRecords}
          loading={loadingRetention}
          onRefresh={fetchRetentionRecords}
          canEdit={canEdit}
          isManagement={isManagement}
        />
      )}

      {/* Modal Thêm / Chỉnh Sửa Tài Liệu */}
      <Dialog
        open={isCreateOpen}
        onOpenChange={(open) => {
          setIsCreateOpen(open);
          if (!open) setEditingDoc(null);
        }}
      >
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              {editingDoc
                ? t("docs_ext.modal_edit_title", { code: editingDoc.doc_code })
                : t("docs_ext.modal_create_title")}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleFormSubmit} className="space-y-4 pt-2">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">
                  {t("docs_ext.form_doc_code")} <span className="text-destructive">*</span>
                </Label>
                <Input
                  required
                  placeholder={t("docs_ext.form_doc_code_placeholder")}
                  value={formData.doc_code}
                  onChange={(e) => setFormData({ ...formData, doc_code: e.target.value })}
                  className="h-9 text-xs font-medium uppercase"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">
                  {t("docs_ext.form_doc_tier")} <span className="text-destructive">*</span>
                </Label>
                <select
                  value={formData.doc_type}
                  onChange={(e) => {
                    const newType = e.target.value;
                    if (!editingDoc) {
                      const prefixMap: Record<string, string> = {
                        POLICY: "POL-FSMS",
                        MANUAL: "MAN-FSMS",
                        SOP: "SOP-FSMS",
                        WI: "WI-FSMS",
                        FORM: "FORM-FSMS",
                        RECORD: "REC-FSMS",
                      };
                      const prefix = prefixMap[newType] || "DOC-FSMS";
                      const countForType =
                        documents.filter((d) => d.doc_type === newType).length + 1;
                      setFormData({
                        ...formData,
                        doc_type: newType,
                        doc_code: `${prefix}-${String(countForType).padStart(2, "0")}`,
                      });
                    } else {
                      setFormData({ ...formData, doc_type: newType });
                    }
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  <option value="POLICY">{t("docs_ext.opt_policy")}</option>
                  <option value="MANUAL">{t("docs_ext.opt_manual")}</option>
                  <option value="SOP">{t("docs_ext.opt_sop")}</option>
                  <option value="WI">{t("docs_ext.opt_wi")}</option>
                  <option value="FORM">{t("docs_ext.opt_form")}</option>
                  <option value="RECORD">{t("docs_ext.opt_record")}</option>
                </select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">
                  {t("docs_ext.form_doc_title")} <span className="text-destructive">*</span>
                </Label>
                <Input
                  required
                  placeholder={t("docs_ext.form_doc_title_placeholder")}
                  value={formData.doc_title}
                  onChange={(e) => setFormData({ ...formData, doc_title: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">
                  {t("docs_ext.form_dept")} <span className="text-destructive">*</span>
                </Label>
                <select
                  value={formData.department}
                  onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  {departments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{t("docs_ext.form_standard")}</Label>
                <select
                  value={formData.standard}
                  onChange={(e) => setFormData({ ...formData, standard: e.target.value })}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  {STANDARDS.map((std) => (
                    <option key={std} value={std}>
                      {std}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{t("docs_ext.form_version")}</Label>
                <Input
                  placeholder="1.0"
                  value={formData.current_version}
                  onChange={(e) => setFormData({ ...formData, current_version: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{t("docs_ext.form_status")}</Label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  <option value="DRAFT">{t("docs_ext.opt_status_draft")}</option>
                  <option value="PENDING_APPROVAL">{t("docs_ext.opt_status_pending")}</option>
                  <option value="APPROVED">{t("docs_ext.opt_status_approved")}</option>
                  <option value="OBSOLETE">{t("docs_ext.opt_status_obsolete")}</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{t("docs_ext.form_effective_date")}</Label>
                <Input
                  type="date"
                  value={formData.effective_date}
                  onChange={(e) => setFormData({ ...formData, effective_date: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>

              {/* Link Docs ở trên */}
              <div className="space-y-1.5 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold flex items-center gap-1.5 text-primary">
                    <LinkIcon className="h-3.5 w-3.5" />
                    {t("docs_ext.form_file_url")}
                  </Label>
                  <button
                    type="button"
                    onClick={() => {
                      handleOpenExportPDF(
                        {
                          document_id: editingDoc?.document_id || "preview",
                          doc_code: formData.doc_code || "SOP-FSMS-01",
                          doc_title: formData.doc_title || t("docs_ext.default_doc_title"),
                          doc_type: formData.doc_type,
                          department: formData.department,
                          standard: formData.standard,
                          current_version: formData.current_version,
                          status: formData.status,
                          effective_date: formData.effective_date,
                        },
                        formData.content,
                      );
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:text-emerald-700 bg-emerald-500/10 hover:bg-emerald-500/20 px-2 py-0.5 rounded border border-emerald-300 dark:border-emerald-800 transition"
                  >
                    <ExternalLink className="h-3 w-3" />
                    {t("docs_ext.btn_word_editor")}
                  </button>
                </div>
                <Input
                  placeholder="https://.../documents?view=SOP-01"
                  value={formData.file_url}
                  onChange={(e) => setFormData({ ...formData, file_url: e.target.value })}
                  className="h-9 text-xs font-mono bg-muted/20"
                />
                <p className="text-[10.5px] text-muted-foreground">
                  {t("docs_ext.form_file_url_hint")}
                </p>
              </div>

              {/* Nội dung văn bản ở dưới */}
              <div className="space-y-1.5 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">
                    {t("docs_ext.form_content_label")}{" "}
                    <span className="text-primary font-normal">
                      {t("docs_ext.form_content_badge")}
                    </span>
                  </Label>
                </div>
                <textarea
                  rows={8}
                  placeholder={t("docs_ext.form_content_placeholder")}
                  value={formData.content}
                  onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                  className="w-full rounded-md border border-input bg-background p-3 font-mono text-xs leading-relaxed shadow-sm focus:outline-none focus:ring-1 focus:ring-ring resize-y"
                />
                <p className="text-[11px] text-muted-foreground">
                  {t("docs_ext.form_content_hint_prefix")}{" "}
                  <b>{t("docs_ext.form_content_hint_bold")}</b>{" "}
                  {t("docs_ext.form_content_hint_suffix")}
                </p>
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsCreateOpen(false)}
              >
                {t("docs_ext.btn_cancel")}
              </Button>
              <Button type="submit" size="sm">
                {editingDoc ? t("docs_ext.btn_save_changes") : t("docs_ext.btn_create_submit")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Xem Chi Tiết & Đánh Giá Tuân Thủ ISO 22000 (Mục 7.5) */}
      <Dialog open={!!viewingDoc} onOpenChange={() => setViewingDoc(null)}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          {viewingDoc &&
            (() => {
              const comp = evaluateCompliance(viewingDoc);
              const typeInfo = DOC_TYPES[viewingDoc.doc_type] || DOC_TYPES.RECORD;
              const statusInfo = STATUS_CONFIG[viewingDoc.status] || STATUS_CONFIG.DRAFT;
              const StatusIcon = statusInfo.icon;

              return (
                <div className="space-y-3.5">
                  <DialogHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded border px-2 py-0.5 text-xs font-semibold ${typeInfo.bg} ${typeInfo.color}`}
                        >
                          {t(`docs_ext.type_${viewingDoc.doc_type}`, {
                            defaultValue: typeInfo.label,
                          })}
                        </span>
                        <DialogTitle className="text-base font-bold text-foreground">
                          {viewingDoc.doc_code}
                        </DialogTitle>
                      </div>
                    </div>
                  </DialogHeader>

                  {/* Tiêu đề & Thông tin cơ bản */}
                  <div className="rounded-xl border bg-muted/20 p-3 space-y-1.5">
                    <div className="text-[11px] font-medium text-muted-foreground">
                      {t("docs_ext.view_doc_title_label")}
                    </div>
                    <div className="text-sm font-bold text-foreground leading-snug">
                      {viewingDoc.doc_title}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <span className="inline-flex items-center gap-1 rounded bg-background px-2 py-0.5 text-[11px] font-medium border text-muted-foreground">
                        <Building2 className="h-3 w-3 text-primary" />
                        {t("docs_ext.view_dept_label")}{" "}
                        <b className="text-foreground">
                          {viewingDoc.department || "Ban QLCL & ATTP"}
                        </b>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded bg-background px-2 py-0.5 text-[11px] font-medium border text-muted-foreground">
                        <Award className="h-3 w-3 text-primary" />
                        {t("docs_ext.view_standard_label")}{" "}
                        <b className="text-foreground">{viewingDoc.standard || "ISO 22000:2018"}</b>
                      </span>
                    </div>
                  </div>

                  {/* Bảng Metadata 4 ô */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg border bg-card p-2">
                      <div className="text-[10.5px] text-muted-foreground">
                        {t("docs_ext.view_current_version")}
                      </div>
                      <div className="mt-0.5 font-bold text-foreground">
                        v{viewingDoc.current_version}
                      </div>
                    </div>

                    <div className="rounded-lg border bg-card p-2">
                      <div className="text-[10.5px] text-muted-foreground">
                        {t("docs_ext.view_approval_status")}
                      </div>
                      <div className="mt-0.5 font-bold">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold ${statusInfo.bg} ${statusInfo.color}`}
                        >
                          <StatusIcon className="h-3 w-3" />
                          {t(`docs_ext.status_${viewingDoc.status}`, {
                            defaultValue: statusInfo.label,
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-lg border bg-card p-2">
                      <div className="text-[10.5px] text-muted-foreground">
                        {t("docs_ext.view_effective_date")}
                      </div>
                      <div className="mt-0.5 font-semibold text-foreground">
                        {viewingDoc.effective_date || t("docs_ext.view_not_set")}
                      </div>
                    </div>

                    <div className="rounded-lg border bg-card p-2">
                      <div className="text-[10.5px] text-muted-foreground">
                        {t("docs_ext.view_approver")}
                      </div>
                      <div className="mt-0.5 font-semibold text-foreground">
                        {viewingDoc.approver_name || t("docs_ext.view_default_approver")}
                      </div>
                    </div>
                  </div>

                  {/* Tệp đính kèm & Văn bản điện tử */}
                  <div className="rounded-xl border bg-primary/5 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-primary">
                      <span className="flex items-center gap-1.5">
                        <FolderOpen className="h-3.5 w-3.5" />
                        {t("docs_ext.view_attachments_title")}
                      </span>
                      <Button
                        size="sm"
                        onClick={() => {
                          setViewingDoc(null);
                          handleOpenExportPDF(viewingDoc);
                        }}
                        className="gap-1 h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        {t("docs_ext.btn_view_export_pdf")}
                      </Button>
                    </div>

                    {viewingDoc.file_url &&
                    !viewingDoc.file_url.includes("google.com/document/create") ? (
                      <div className="flex items-center justify-between gap-2 rounded-lg border bg-background p-2 shadow-sm">
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          <LinkIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
                          <span
                            className="truncate text-xs font-mono text-muted-foreground"
                            title={viewingDoc.file_url}
                          >
                            {viewingDoc.file_url}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => {
                              if (viewingDoc.file_url) {
                                navigator.clipboard.writeText(viewingDoc.file_url);
                                setIsCopiedUrl(true);
                                setTimeout(() => setIsCopiedUrl(false), 2000);
                              }
                            }}
                            title={t("docs_ext.tooltip_copy_url")}
                            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition"
                          >
                            {isCopiedUrl ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void openDocumentAttachment(viewingDoc.file_url!)}
                            className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground hover:opacity-90 transition"
                          >
                            <span>{t("docs_ext.btn_open_external")}</span>
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-dashed p-2 text-center text-xs text-muted-foreground">
                        {t("docs_ext.view_integrated_text")}
                      </div>
                    )}
                  </div>

                  {/* ĐÁNH GIÁ TUÂN THỦ ISO 22000 (MỤC 7.5) - DỮ LIỆU ĐƯỢC ĐẶT TRÊN CÙNG 1 DÒNG */}
                  <div className="rounded-xl border border-border/80 bg-card p-3 space-y-2">
                    <div className="flex items-center justify-between border-b pb-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                        <ShieldCheck className="h-4 w-4 text-emerald-600" />
                        <span>{t("docs_ext.comp_header")}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-xs font-bold text-foreground">
                          {t("docs_ext.comp_passed_summary", {
                            passed: comp.passedCount,
                            total: comp.total,
                            percentage: comp.percentage,
                          })}
                        </span>
                      </div>
                    </div>

                    {/* Thanh Progress */}
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full transition-all duration-500 ${
                          comp.percentage === 100
                            ? "bg-emerald-500"
                            : comp.percentage >= 70
                              ? "bg-amber-500"
                              : "bg-rose-500"
                        }`}
                        style={{ width: `${comp.percentage}%` }}
                      />
                    </div>

                    {/* Danh sách tiêu chí kiểm tra - MỖI TIÊU CHÍ TRÊN 1 DÒNG DUY NHẤT */}
                    <div className="space-y-1 pt-1">
                      {comp.checks.map((c, i) => (
                        <div key={i} className="flex items-center gap-2 text-xs py-0.5">
                          {c.passed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                          )}
                          <div className="flex-1 truncate text-[11.5px] leading-none">
                            <span
                              className={`font-semibold ${c.passed ? "text-foreground" : "text-amber-700 dark:text-amber-400"}`}
                            >
                              {c.title}:
                            </span>{" "}
                            <span className="text-muted-foreground">{c.desc}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <DialogFooter className="gap-2 pt-1 flex-wrap sm:flex-nowrap">
                    <Button size="sm" variant="outline" onClick={() => setViewingDoc(null)}>
                      {t("docs_ext.btn_close")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const docToExport = viewingDoc;
                        handleOpenExportPDF(docToExport);
                      }}
                      className="gap-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white text-xs font-semibold shadow-sm transition-all duration-150"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      {t("docs_ext.btn_export_pdf")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const target = viewingDoc;
                        setViewingDoc(null);
                        setRevisionsDoc(target);
                        setRevisionInitialCR(null);
                      }}
                      className="gap-1.5 border border-blue-300 text-blue-700 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-300 dark:hover:bg-blue-900/40 text-xs font-semibold shadow-sm"
                    >
                      <GitFork className="h-3.5 w-3.5" />
                      {t("docs_ext.btn_revisions_iso")}
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        const docToEdit = viewingDoc;
                        setViewingDoc(null);
                        handleOpenEdit(docToEdit);
                      }}
                    >
                      {t("docs_ext.btn_edit_doc")}
                    </Button>
                  </DialogFooter>
                </div>
              );
            })()}
        </DialogContent>
      </Dialog>

      {/* Modal Trợ lý AI Soạn thảo SOP ISO 22000 */}
      <Dialog open={isAIAssistantOpen} onOpenChange={setIsAIAssistantOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="rounded-full bg-primary/10 p-1.5 text-primary">
                <Sparkles className="h-4 w-4" />
              </div>
              <DialogTitle className="text-base font-bold">
                {t("docs_ext.ai_modal_title")}
              </DialogTitle>
            </div>
          </DialogHeader>

          <div className="space-y-4 pt-1 text-xs">
            {/* Lựa chọn mẫu nhanh */}
            <div>
              <Label className="text-xs font-semibold">
                {t("docs_ext.ai_select_topic")}
              </Label>
              <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {AI_SOP_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.code}
                    onClick={() => setSelectedAITemplateCode(tpl.code)}
                    className={`rounded-lg border p-2 text-left transition ${
                      selectedAITemplate.code === tpl.code
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-border bg-card hover:bg-muted"
                    }`}
                  >
                    <div className="text-[10px] font-bold text-primary">{tpl.code}</div>
                    <div className="line-clamp-2 mt-0.5 text-[11px] font-medium leading-tight">
                      {tpl.topic}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Chi tiết nội dung bản thảo AI tạo */}
            <div className="rounded-xl border bg-muted/20 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between border-b pb-2">
                <div>
                  <span className="rounded bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                    {selectedAITemplate.code}
                  </span>
                  <h4 className="mt-1 font-semibold text-foreground">{selectedAITemplate.title}</h4>
                </div>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(selectedAITemplate.content);
                    setIsCopiedAI(true);
                    setTimeout(() => setIsCopiedAI(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 rounded border bg-background px-2 py-1 text-[11px] font-medium shadow-sm hover:bg-muted"
                >
                  {isCopiedAI ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      <span className="text-emerald-600">{t("docs_ext.btn_copied")}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>{t("docs_ext.btn_copy_content")}</span>
                    </>
                  )}
                </button>
              </div>

              <p className="text-[11px] italic text-muted-foreground">
                {selectedAITemplate.summary}
              </p>

              <div className="max-h-56 overflow-y-auto rounded-lg border bg-background p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap">
                {selectedAITemplate.content}
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 flex-wrap sm:flex-nowrap">
            <Button variant="outline" size="sm" onClick={() => setIsAIAssistantOpen(false)}>
              {t("docs_ext.btn_close")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                handleOpenExportPDF(
                  {
                    document_id: "ai-preview",
                    doc_code: selectedAITemplate.code,
                    doc_title: selectedAITemplate.title,
                    doc_type: selectedAITemplate.type,
                    department: selectedAITemplate.department,
                    standard: selectedAITemplate.standard,
                    current_version: selectedAITemplate.version,
                    status: "DRAFT",
                    effective_date: new Date().toISOString().split("T")[0],
                  },
                  selectedAITemplate.content,
                );
              }}
              className="gap-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white text-xs font-semibold shadow-sm transition-all duration-150"
            >
              <FileDown className="h-3.5 w-3.5" />
              {t("docs_ext.btn_export_draft_pdf")}
            </Button>
            <Button
              size="sm"
              onClick={() => handleApplyAITemplate(selectedAITemplate)}
              className="gap-1.5"
            >
              <FileCheck className="h-3.5 w-3.5" />
              {t("docs_ext.btn_apply_to_form")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Soạn thảo Trực tiếp Chuẩn Word / Google Docs Clone (ISO 22000) */}
      <WordDocumentEditorModal
        open={!!exportingDoc}
        doc={exportingDoc}
        initialContent={exportContent}
        onClose={() => {
          setExportingDoc(null);
          if (wasCreateOpenBeforeExport) {
            setIsCreateOpen(true);
            setWasCreateOpenBeforeExport(false);
          }
        }}
        onSave={handleSaveWordDocument}
        onExportPDF={handleExportPDFFromEditor}
        departments={DEPARTMENTS}
      />

      {/* Modal Quản lý Phiên bản & Bản sửa đổi độc lập (ISO 22000:2018 Cl. 7.5) */}
      <DocumentRevisionsModal
        open={!!revisionsDoc}
        doc={revisionsDoc}
        onClose={() => {
          setRevisionsDoc(null);
          setRevisionInitialCR(null);
        }}
        onDocumentUpdated={() => {
          fetchDocuments();
          fetchDistributions();
        }}
        canEdit={canEdit}
        isManagement={isManagement}
        isAdmin={isAdmin}
        changeRequests={changeRequests}
        initialChangeRequest={revisionInitialCR}
      />

      {/* CSS cho In ấn & Xuất PDF A4 sắc nét */}
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #iso-printable-document, #iso-printable-document * {
            visibility: visible !important;
          }
          #iso-printable-document {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100vw !important;
            min-height: 100vh !important;
            margin: 0 !important;
            padding: 15mm 20mm !important;
            background: white !important;
            color: black !important;
            box-shadow: none !important;
            border: none !important;
            z-index: 9999999 !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>
      {/* ==================== MODAL: QUY TRÌNH PHÊ DUYỆT SOP CHUẨN ==================== */}
      {showSopWorkflowModal && sopWorkflowTemplate && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-200 p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">{sopWorkflowTemplate.title}</h3>
            <p className="text-sm text-slate-600">{sopWorkflowTemplate.description}</p>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs font-medium">
              <div className="rounded-lg border p-3 bg-slate-50">{t("docs_ext.wf_step_1")}</div>
              <div className="rounded-lg border p-3 bg-amber-50">{t("docs_ext.wf_step_2")}</div>
              <div className="rounded-lg border p-3 bg-emerald-50">{t("docs_ext.wf_step_3")}</div>
              <div className="rounded-lg border p-3 bg-slate-100">{t("docs_ext.wf_step_4")}</div>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => setShowSopWorkflowModal(false)}>
                {t("docs_ext.btn_close")}
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* Modal Xác Nhận Xóa Tài Liệu */}
      <ConfirmDialog
        isOpen={!!deletingDocItem}
        onClose={() => setDeletingDocItem(null)}
        onConfirm={() => {
          if (deletingDocItem) {
            executeDeleteDocument(deletingDocItem.id, deletingDocItem.code);
            setDeletingDocItem(null);
          }
        }}
        title={t("docs_ext.delete_confirm_title")}
        description={t("docs_ext.delete_confirm_desc", {
          code: deletingDocItem?.code || "",
          title: deletingDocItem?.title || "",
        })}
        confirmLabel={t("docs_ext.delete_confirm_btn")}
        variant="destructive"
      />

      {/* Module Guide Modal */}
      <ModuleGuideModal module="documents" isOpen={showGuide} onClose={() => setShowGuide(false)} />
    </div>
  );
}
