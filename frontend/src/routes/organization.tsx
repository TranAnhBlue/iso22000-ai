import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useMemo } from "react";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { ApiConnectorsPanel } from "@/components/organization/ApiConnectorsPanel";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { CrudTable, Pill, type CrudField } from "@/components/CrudTable";
import { AutoText } from "@/lib/autoTranslate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Users,
  Shield,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Building2,
  UserCheck,
  Globe,
  AlertTriangle,
  Plus,
  Edit2,
  Trash2,
  Search,
  Printer,
  FileDown,
  CheckCircle2,
  X,
  Target,
  FileSpreadsheet,
  MessageSquare,
  ShieldCheck,
  Award,
  Phone,
  BookOpen,
  Sparkles,
  Cpu,
  FileText,
  Check,
  TrendingUp,
  Compass,
  FileCheck,
  Calendar,
} from "lucide-react";
import api, { extractApiError } from "@/lib/api";
import { initCached, isCached, setCachedApi } from "@/lib/apiCache";
import { toast } from "sonner";
import { DEFAULT_DEPARTMENTS } from "@/lib/departments";
import { useModuleAccess } from "@/lib/rbac";
import { printHtml } from "@/lib/print";
import { LOGO_BASE64 } from "@/assets/logoBase64";
import { EmptyState } from "@/components/EmptyState";
import { ModuleGuideModal } from "@/components/ModuleGuideModal";

export const Route = createFileRoute("/organization")({
  head: () => ({
    meta: [
      { title: "Bối cảnh, Tổ chức & Trao đổi thông tin – WCERT FSMS" },
      {
        name: "description",
        content:
          "Quản lý bối cảnh tổ chức, Đội ATTP, các bên quan tâm, rủi ro FSMS và sổ nhật ký trao đổi thông tin ATTP.",
      },
    ],
  }),
  component: () => (
    <AppShell module="organization">
      <Org />
    </AppShell>
  ),
});

const STANDARD_ROLES = [
  "Quản trị nền tảng",
  "Quản trị doanh nghiệp / IT",
  "Ban Giám đốc / Người ký",
  "Trưởng đội ATTP",
  "Cán bộ QA/QC",
  "Người vận hành",
  "Đánh giá viên nội bộ",
  "Phụ trách đào tạo",
];

interface CommunicationLogItem {
  id: number;
  comm_code: string;
  direction: "INTERNAL" | "EXTERNAL";
  party_type: "CUSTOMER" | "SUPPLIER" | "AUTHORITY" | "EMPLOYEE" | "COMMUNITY" | "OTHER";
  party_name: string;
  contact_person?: string;
  contact_info?: string;
  subject: string;
  content: string;
  method: "EMAIL" | "MEETING" | "DISPATCH" | "HOTLINE" | "INSPECTION" | "NOTICE" | "OTHER";
  comm_date: string;
  responsible_person: string;
  response_content?: string;
  response_date?: string;
  action_required: boolean;
  action_details?: string;
  status: "OPEN" | "IN_PROGRESS" | "CLOSED";
  notes?: string;
  created_at?: string;
}

interface FoodSafetyTeamMemberItem {
  id: any;
  user_id?: any;
  full_name: string;
  role: string;
  department: string;
  job_title: string;
  decision_number: string;
  decision_date: string;
  qualification?: string;
  responsibilities?: string;
  phone?: string;
  email?: string;
  status: "ACTIVE" | "INACTIVE" | string;
  created_at?: string;
}

interface InterestedPartyItem {
  id: number;
  party_name: string;
  party_type: "INTERNAL" | "EXTERNAL";
  needs_and_expectations: string;
  statutory_requirements?: string;
  monitoring_method?: string;
  review_frequency?: string;
  responsible_role?: string;
  status: string;
}

interface ContextRiskItem {
  id: number;
  code: string;
  issue_category: "INTERNAL" | "EXTERNAL";
  issue_description: string;
  interested_party_id?: number;
  party_name?: string;
  risk_description: string;
  opportunity_description?: string;
  likelihood: number;
  severity: number;
  risk_score: number;
  treatment_strategy: "MITIGATE" | "ACCEPT" | "AVOID" | "TRANSFER";
  action_plan: string;
  responsible_role?: string;
  target_date?: string;
  status: "IDENTIFIED" | "TREATING" | "CONTROLLED" | "CLOSED";
  residual_likelihood?: number;
  residual_severity?: number;
  residual_risk_score?: number;
}

interface QualityObjectiveItem {
  id: number;
  objective_code: string;
  metric_name: string;
  clause_reference?: string;
  department?: string;
  target_year: number;
  target_value: number;
  actual_value?: number;
  unit?: string;
  status: "ON_TRACK" | "ACHIEVED" | "AT_RISK" | "BEHIND" | string;
  action_plan?: string;
  responsible_person?: string;
  created_at?: string;
  updated_at?: string;
}

function getContextRiskBadge(score: number, t: TFunction) {
  if (score >= 12) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-300">
        {t("org_ext.risk_very_high", { score })}
      </span>
    );
  }
  if (score >= 6) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300">
        {t("org_ext.risk_medium", { score })}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
      {t("org_ext.risk_low", { score })}
    </span>
  );
}

function Org() {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith("en");
  const { canEdit, isPlatformAdmin, isTenantAdmin } = useModuleAccess();
  const [activeTab, setActiveTab] = useState<
    | "users"
    | "depts"
    | "tenants"
    | "parties"
    | "risks"
    | "communications"
    | "food_safety_team"
    | "connectors"
  >(isPlatformAdmin ? "tenants" : isTenantAdmin ? "users" : "food_safety_team");
  const [tenants, setTenants] = useState<any[]>([]);
  const [sectors, setSectors] = useState<any[]>([]);
  const [sectorModalOpen, setSectorModalOpen] = useState(false);
  const [editingSector, setEditingSector] = useState<any | null>(null);
  const [sectorForm, setSectorForm] = useState({
    sector_code: "",
    sector_name: "",
    description: "",
    default_iso_scope: "",
  });
  const [tenantModalOpen, setTenantModalOpen] = useState(false);
  const [tenantForm, setTenantForm] = useState({
    tenant_code: "",
    tenant_name: "",
    sector_id: "",
    tax_code: "",
    address: "",
    iso_scope: "",
  });
  const [assignAdminTenant, setAssignAdminTenant] = useState<any | null>(null);
  const [assignAdminUserId, setAssignAdminUserId] = useState("");
  const [viewingUser, setViewingUser] = useState<any | null>(null);
  const [userTenantFilter, setUserTenantFilter] = useState<string>("ALL");
  const [objectives, setObjectives] = useState<QualityObjectiveItem[]>(() =>
    initCached("/dashboard/quality-objectives", []),
  );
  const [depts, setDepts] = useState<any[]>(() => initCached("/organization/departments", []));
  const [users, setUsers] = useState<any[]>(() => initCached("/organization/users", []));
  const [parties, setParties] = useState<InterestedPartyItem[]>(() =>
    initCached("/organization/interested-parties", []),
  );
  const [risks, setRisks] = useState<ContextRiskItem[]>(() =>
    initCached("/organization/context-risks", []),
  );
  const [communications, setCommunications] = useState<CommunicationLogItem[]>(() =>
    initCached("/organization/communications", []),
  );
  const [fstMembers, setFstMembers] = useState<FoodSafetyTeamMemberItem[]>(() =>
    initCached("/organization/food-safety-team-normalized", []),
  );
  const [contextStats, setContextStats] = useState<any>(() =>
    initCached("/organization/context-stats", {
      total_parties: 0,
      internal_parties: 0,
      external_parties: 0,
      total_risks: 0,
      high_risks: 0,
      controlled_risks: 0,
    }),
  );
  const [loading, setLoading] = useState(() => !isCached("/organization/departments"));

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState("");
  const [partyTypeFilter, setPartyTypeFilter] = useState<"ALL" | "INTERNAL" | "EXTERNAL">("ALL");
  const [riskCategoryFilter, setRiskCategoryFilter] = useState<"ALL" | "INTERNAL" | "EXTERNAL">(
    "ALL",
  );

  // Communications Filter & Modals
  const [commSearch, setCommSearch] = useState("");
  const [commDirectionFilter, setCommDirectionFilter] = useState<"ALL" | "INTERNAL" | "EXTERNAL">(
    "ALL",
  );
  const [commStatusFilter, setCommStatusFilter] = useState<
    "ALL" | "OPEN" | "IN_PROGRESS" | "CLOSED"
  >("ALL");
  const [commModalOpen, setCommModalOpen] = useState(false);
  const [editingComm, setEditingComm] = useState<CommunicationLogItem | null>(null);
  const [commForm, setCommForm] = useState<any>({
    comm_code: "",
    direction: "EXTERNAL",
    party_type: "CUSTOMER",
    party_name: "",
    contact_person: "",
    contact_info: "",
    subject: "",
    content: "",
    method: "EMAIL",
    comm_date: new Date().toISOString().split("T")[0],
    responsible_person: "Ban QLCL & ATTP",
    response_content: "",
    response_date: "",
    action_required: false,
    action_details: "",
    status: "OPEN",
    notes: "",
  });

  // Food Safety Team Filter & Modals
  const [showGuide, setShowGuide] = useState(false);
  const [fstSearch, setFstSearch] = useState("");
  const [fstRoleFilter, setFstRoleFilter] = useState<
    "ALL" | "Đội trưởng" | "Đội phó" | "Thư ký" | "Đội viên"
  >("ALL");
  const [fstModalOpen, setFstModalOpen] = useState(false);
  const [editingFst, setEditingFst] = useState<FoodSafetyTeamMemberItem | null>(null);
  const [fstForm, setFstForm] = useState<any>({
    full_name: "",
    role: "Đội viên",
    department: "Phòng QLCL & ATTP",
    job_title: "Chuyên viên QLCL",
    decision_number: "02/QĐ-ATTP-2026",
    decision_date: "2026-01-15",
    qualification: "Kỹ sư Công nghệ Thực phẩm",
    responsibilities: "",
    phone: "",
    email: "",
    status: "ACTIVE",
  });

  // Modals
  const [partyModalOpen, setPartyModalOpen] = useState(false);
  const [editingParty, setEditingParty] = useState<InterestedPartyItem | null>(null);
  const [partyForm, setPartyForm] = useState<any>({
    party_name: "",
    party_type: "EXTERNAL",
    needs_and_expectations: "",
    statutory_requirements: "",
    monitoring_method: "",
    review_frequency: "6 tháng/lần",
    responsible_role: "Ban QLCL & ATTP",
    status: "ACTIVE",
  });

  const [riskModalOpen, setRiskModalOpen] = useState(false);
  const [editingRisk, setEditingRisk] = useState<ContextRiskItem | null>(null);
  const [riskForm, setRiskForm] = useState<any>({
    code: "",
    issue_category: "EXTERNAL",
    issue_description: "",
    interested_party_id: "",
    risk_description: "",
    opportunity_description: "",
    likelihood: 2,
    severity: 3,
    treatment_strategy: "MITIGATE",
    action_plan: "",
    responsible_role: "Ban QLCL & ATTP",
    target_date: "",
    status: "TREATING",
    residual_likelihood: 1,
    residual_severity: 2,
  });

  // Phân trang User
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [deptRes, userRes, partiesRes, risksRes, statsRes, commRes, fstRes, objRes] =
        await Promise.all([
          api.get("/organization/departments"),
          api.get(isPlatformAdmin ? "/organization/users?tenant_id=ALL" : "/organization/users"),
          api.get("/organization/interested-parties"),
          api.get("/organization/context-risks"),
          api.get("/organization/context-stats"),
          api.get("/organization/communications"),
          api.get("/organization/food-safety-team"),
          api.get("/dashboard/quality-objectives"),
        ]);
      setDepts(deptRes.data);
      setUsers(userRes.data);
      setParties(partiesRes.data);
      setRisks(risksRes.data);
      setContextStats(statsRes.data);
      setCommunications(commRes.data);
      setObjectives(objRes.data || []);

      const roleMap: Record<string, string> = {
        TEAM_LEADER: "Đội trưởng",
        VICE_LEADER: "Đội phó",
        SECRETARY: "Thư ký",
        MEMBER: "Đội viên",
      };
      const normalizedFst = (fstRes.data || []).map((m: any) => {
        const rawRole = m.role_in_team || m.role || "Đội viên";
        const roleLabel = roleMap[rawRole] || rawRole;
        return {
          ...m,
          id: m.member_id || m.id,
          full_name: m.member_name || m.full_name || "",
          role: roleLabel,
          department: m.department || "",
          job_title: m.current_position || m.job_title || "",
          qualification: m.qualification_and_training || m.qualification || "",
          responsibilities: m.responsibility_description || m.responsibilities || "",
          decision_number: m.appointment_decision_code || m.decision_number || "02/QĐ-ATTP-2026",
          decision_date: m.appointment_date || m.decision_date || "",
          phone: m.phone || "",
          email: m.email || "",
          status: m.status || "ACTIVE",
        };
      });
      setFstMembers(normalizedFst);
      setCachedApi("/organization/food-safety-team-normalized", normalizedFst);

      if (isPlatformAdmin) {
        try {
          const [tenantsRes, sectorsRes] = await Promise.all([
            api.get("/organization/tenants"),
            api.get("/organization/sectors?include_inactive=true"),
          ]);
          setTenants(tenantsRes.data || []);
          setSectors(Array.isArray(sectorsRes.data) ? sectorsRes.data : []);
        } catch {
          setTenants([]);
          setSectors([]);
        }
      }
    } catch (err) {
      console.error("Lỗi tải dữ liệu tổ chức:", err);
      toast.error(t("org_ext.err_fetch"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const totalUsers = users.length;
  const deptNames = useMemo(() => {
    const list = depts.map((d) => d.name);
    return list.length > 0 ? list : DEFAULT_DEPARTMENTS;
  }, [depts]);

  // Cấu hình Fields cho Phòng ban
  const deptFields: CrudField[] = [
    { key: "name", label: t("org_ext.dept_name"), required: true },
    {
      key: "count",
      label: t("org_ext.dept_count"),
      hideInForm: true,
      render: (v: number) => (
        <span className="inline-flex items-center rounded-md bg-muted px-2.5 py-1 font-semibold text-foreground">
          {t("org_ext.dept_members_count", { count: v || 0 })}
        </span>
      ),
    },
  ];

  // Cấu hình Fields cho Người dùng
  const userFields: CrudField[] = [
    {
      key: "name",
      label: t("org_ext.user_full_name"),
      required: true,
      validate: (v) =>
        String(v || "").trim().length < 2 ? t("org_ext.user_full_name_err") : null,
    },
    {
      key: "username",
      label: t("org_ext.user_username"),
      required: true,
      validate: (v) =>
        !/^[a-zA-Z0-9_.-]{3,50}$/.test(String(v || "").trim())
          ? t("org_ext.user_username_err")
          : null,
    },
    {
      key: "password",
      label: t("org_ext.user_password"),
      type: "password",
      placeholder: t("org_ext.user_password_placeholder"),
      hideInTable: true,
      hideOnEdit: true,
      passwordChecklist: true,
    },
    { key: "dept", label: t("org_ext.user_dept"), type: "select", options: deptNames, hideInTable: true },
    {
      key: "role",
      label: t("org_ext.user_role"),
      type: "select",
      options: STANDARD_ROLES,
      render: (v: string, row: any) => {
        const code = String(row?.role_code || v || "").toLowerCase().trim();
        const roleLabels: Record<string, string> = isEn
          ? {
              platform_admin: "Platform Admin",
              tenant_admin: "Enterprise Admin",
              admin: "Enterprise Admin",
              management: "Executive Management",
              qa_lead: "QA / FSMS Team Lead",
              qc: "QC Inspector",
              operator: "Line Operator",
              internal_auditor: "Internal Auditor",
              trainer: "Training Coordinator",
              user: "Staff",
            }
          : {
              platform_admin: "Admin Tổng",
              tenant_admin: "Admin Doanh nghiệp",
              admin: "Admin Doanh nghiệp",
              management: "Ban Giám Đốc",
              qa_lead: "Trưởng nhóm ATTP / QA",
              qc: "Nhân viên QC",
              operator: "Nhân viên vận hành",
              internal_auditor: "Đánh giá viên nội bộ",
              trainer: "Phụ trách đào tạo",
              user: "Nhân viên",
            };
        return (
          <span className="inline-flex items-center rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
            {roleLabels[code] || v || "—"}
          </span>
        );
      },
    },
    {
      key: "tenant_code",
      label: t("org_ext.user_tenant"),
      hideInForm: true,
      render: (_v: any, row: any) =>
        row.tenant_code ? (
          <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 border border-emerald-200 whitespace-nowrap">
            {row.tenant_code} — <AutoText text={row.tenant_name} />
          </span>
        ) : (
          <span className="inline-flex items-center rounded-md bg-purple-50 px-2 py-0.5 text-xs font-semibold text-purple-700 border border-purple-200 whitespace-nowrap">
            {t("org_ext.user_platform_admin")}
          </span>
        ),
    },
    {
      key: "email",
      label: t("org_ext.user_email"),
      hideInTable: true,
      validate: (v) => {
        const s = String(v || "").trim();
        return s && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s) ? t("org_ext.user_email_err") : null;
      },
    },
    {
      key: "phone",
      label: t("org_ext.user_phone"),
      hideInTable: true,
      validate: (v) => {
        const s = String(v || "").trim();
        return s && !/^[0-9+\-\s]{8,20}$/.test(s) ? t("org_ext.user_phone_err") : null;
      },
    },
    {
      key: "status",
      label: t("org_ext.user_status"),
      type: "select",
      hideInTable: true,
      options: ["Chờ duyệt", "Hoạt động", "Khoá"],
      render: (v: string) => (
        <Pill
          value={
            v === "Hoạt động"
              ? t("org_ext.status_active")
              : v === "Chờ duyệt"
                ? t("org_ext.status_pending")
                : t("org_ext.status_locked")
          }
          tone={
            v === "Hoạt động"
              ? "bg-emerald-500/10 text-emerald-700"
              : v === "Chờ duyệt"
                ? "bg-amber-500/10 text-amber-700"
                : "bg-rose-500/10 text-rose-700"
          }
        />
      ),
    },
    {
      key: "allowed_modules",
      label: isEn ? "Allowed Modules" : "Phân hệ được phép sử dụng",
      type: "multiselect",
      hideInTable: true,
      options: ["dashboard", "organization", "documents", "forms", "prp", "haccp", "capa", "audits"],
      optionLabels: isEn
        ? {
            dashboard: "Dashboard & Alerts",
            organization: "Organization & FS Team",
            documents: "Documents & Records",
            forms: "Dynamic Forms",
            prp: "PRP / GMP / SSOP",
            haccp: "HACCP & CCP Monitoring",
            capa: "NC & CAPA",
            audits: "Audits & Training",
          }
        : {
            dashboard: "Dashboard & Cảnh báo",
            organization: "Tổ chức & Đội ATTP",
            documents: "Tài liệu & Hồ sơ",
            forms: "Biểu mẫu",
            prp: "PRP / GMP / SSOP",
            haccp: "HACCP & Giám sát CCP",
            capa: "NC & CAPA",
            audits: "Đánh giá & Đào tạo",
          },
      helperText: isEn
        ? "Leave all unchecked = full access per default role. Check specific modules to restrict this account."
        : "Bỏ trống tất cả = Toàn quyền theo vai trò mặc định. Chọn cụ thể các phân hệ để giới hạn gói sử dụng cho tài khoản này.",
    },
  ];

  const filteredUsers = useMemo(() => {
    if (userTenantFilter === "ALL") return users;
    if (userTenantFilter === "PLATFORM") return users.filter((u) => !u.tenant_id);
    return users.filter((u) => u.tenant_id === userTenantFilter);
  }, [users, userTenantFilter]);

  const totalPages = Math.ceil(filteredUsers.length / pageSize) || 1;
  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, currentPage, pageSize]);

  // Handlers Phòng ban
  const handleCreateDept = async (row: Record<string, any>) => {
    try {
      await api.post("/organization/departments", row);
      toast.success(t("org_ext.toast_dept_created"));
      fetchData();
    } catch (err: any) {
      toast.error(extractApiError(err, t("org_ext.toast_dept_create_err")));
    }
  };

  const handleUpdateDept = async (id: string, patch: Record<string, any>) => {
    try {
      await api.put(`/organization/departments/${id}`, patch);
      toast.success(t("org_ext.toast_dept_updated"));
      fetchData();
    } catch (err: any) {
      toast.error(extractApiError(err, t("org_ext.toast_dept_update_err")));
    }
  };

  const handleDeleteDept = async (id: string) => {
    try {
      await api.delete(`/organization/departments/${id}`);
      toast.success(t("org_ext.toast_dept_deleted"));
      fetchData();
    } catch (err: any) {
      toast.error(extractApiError(err, t("org_ext.toast_dept_delete_err")));
    }
  };

  // Handlers Người dùng
  const handleCreateUser = async (row: Record<string, any>) => {
    const cleanName = String(row.name || "").trim();
    const cleanUsername = String(row.username || "").trim();
    const cleanEmail = String(row.email || "").trim();
    const cleanPhone = String(row.phone || "").trim();
    const cleanPassword = String(row.password || "").trim();

    if (cleanName.length < 2) {
      toast.error(t("org_ext.toast_user_name_min"));
      return;
    }
    if (!/^[a-zA-Z0-9_.-]{3,50}$/.test(cleanUsername)) {
      toast.error(t("org_ext.toast_user_username_fmt"));
      return;
    }
    if (cleanEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      toast.error(t("org_ext.toast_user_email_fmt"));
      return;
    }
    if (cleanPhone && !/^[0-9+\-\s]{8,20}$/.test(cleanPhone)) {
      toast.error(t("org_ext.toast_user_phone_fmt"));
      return;
    }
    if (cleanPassword && cleanPassword.length < 10) {
      toast.error(t("org_ext.toast_user_pw_min"));
      return;
    }

    try {
      const res = await api.post("/organization/users", {
        ...row,
        name: cleanName,
        username: cleanUsername,
        password: cleanPassword || undefined,
        email: cleanEmail || undefined,
        phone: cleanPhone || undefined,
        dept: row.dept || "Chưa phân bổ",
        role_code: row.role_code || row.role || "operator",
      });
      const created = res.data;
      if (created?.temporary_password) {
        toast.success(
          t("org_ext.toast_user_created_temp", {
            username: created.username,
            password: created.temporary_password,
          }),
          { duration: 15000 },
        );
      } else {
        toast.success(t("org_ext.toast_user_created"));
      }
      fetchData();
    } catch (err: any) {
      toast.error(extractApiError(err, t("org_ext.toast_user_create_err")));
    }
  };

  const handleUpdateUser = async (id: string, patch: Record<string, any>) => {
    try {
      await api.put(`/organization/users/${id}`, {
        ...patch,
        role_code: patch.role_code || patch.role,
      });
      toast.success(t("org_ext.toast_user_updated"));
      fetchData();
    } catch (err: any) {
      toast.error(extractApiError(err, t("org_ext.toast_user_update_err")));
    }
  };

  const handleDeleteUser = async (id: string) => {
    try {
      await api.delete(`/organization/users/${id}`);
      toast.success(t("org_ext.toast_user_deleted"));
      fetchData();
    } catch (err: any) {
      toast.error(extractApiError(err, t("org_ext.toast_user_delete_err")));
    }
  };

  // HANDLERS CÁC BÊN QUAN TÂM
  const openNewParty = () => {
    setEditingParty(null);
    setPartyForm({
      party_name: "",
      party_type: "EXTERNAL",
      needs_and_expectations: "",
      statutory_requirements: "",
      monitoring_method: "",
      review_frequency: "6 tháng/lần",
      responsible_role: "Ban QLCL & ATTP",
      status: "ACTIVE",
    });
    setPartyModalOpen(true);
  };

  const openEditParty = (p: InterestedPartyItem) => {
    setEditingParty(p);
    setPartyForm({
      party_name: p.party_name,
      party_type: p.party_type,
      needs_and_expectations: p.needs_and_expectations,
      statutory_requirements: p.statutory_requirements || "",
      monitoring_method: p.monitoring_method || "",
      review_frequency: p.review_frequency || "Hàng năm",
      responsible_role: p.responsible_role || "Ban QLCL & ATTP",
      status: p.status,
    });
    setPartyModalOpen(true);
  };

  const handleSaveParty = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingParty) {
        await api.put(`/organization/interested-parties/${editingParty.id}`, partyForm);
        toast.success(t("org_ext.toast_party_updated"));
      } else {
        await api.post("/organization/interested-parties", partyForm);
        toast.success(t("org_ext.toast_party_created"));
      }
      setPartyModalOpen(false);
      fetchData();
    } catch (err: any) {
      toast.error(extractApiError(err, t("org_ext.toast_party_save_err")));
    }
  };

  const handleDeleteParty = async (id: number) => {
    if (!confirm(t("org_ext.confirm_party_delete"))) return;
    try {
      await api.delete(`/organization/interested-parties/${id}`);
      toast.success(t("org_ext.toast_party_deleted"));
      fetchData();
    } catch (err: any) {
      toast.error(extractApiError(err, t("org_ext.toast_delete_err")));
    }
  };

  // HANDLERS RỦI RO BỐI CẢNH
  const openNewRisk = () => {
    setEditingRisk(null);
    setRiskForm({
      code: `CR-${String(risks.length + 1).padStart(2, "0")}`,
      issue_category: "EXTERNAL",
      issue_description: "",
      interested_party_id: parties.length > 0 ? String(parties[0].id) : "",
      risk_description: "",
      opportunity_description: "",
      likelihood: 2,
      severity: 3,
      treatment_strategy: "MITIGATE",
      action_plan: "",
      responsible_role: "Ban QLCL & ATTP",
      target_date: "",
      status: "TREATING",
      residual_likelihood: 1,
      residual_severity: 2,
    });
    setRiskModalOpen(true);
  };

  const openEditRisk = (r: ContextRiskItem) => {
    setEditingRisk(r);
    setRiskForm({
      code: r.code,
      issue_category: r.issue_category,
      issue_description: r.issue_description,
      interested_party_id: r.interested_party_id ? String(r.interested_party_id) : "",
      risk_description: r.risk_description,
      opportunity_description: r.opportunity_description || "",
      likelihood: r.likelihood,
      severity: r.severity,
      treatment_strategy: r.treatment_strategy,
      action_plan: r.action_plan,
      responsible_role: r.responsible_role || "",
      target_date: r.target_date || "",
      status: r.status,
      residual_likelihood: r.residual_likelihood || 1,
      residual_severity: r.residual_severity || 2,
    });
    setRiskModalOpen(true);
  };

  const handleSaveRisk = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...riskForm,
        interested_party_id: riskForm.interested_party_id
          ? Number(riskForm.interested_party_id)
          : null,
        likelihood: Number(riskForm.likelihood),
        severity: Number(riskForm.severity),
        residual_likelihood: Number(riskForm.residual_likelihood),
        residual_severity: Number(riskForm.residual_severity),
        target_date: riskForm.target_date || null,
      };

      if (editingRisk) {
        await api.put(`/organization/context-risks/${editingRisk.id}`, payload);
        toast.success(t("org_ext.toast_risk_updated"));
      } else {
        await api.post("/organization/context-risks", payload);
        toast.success(t("org_ext.toast_risk_created"));
      }
      setRiskModalOpen(false);
      fetchData();
    } catch (err: any) {
      toast.error(extractApiError(err, t("org_ext.toast_risk_save_err")));
    }
  };

  const handleDeleteRisk = async (id: number) => {
    if (!confirm(t("org_ext.confirm_risk_delete"))) return;
    try {
      await api.delete(`/organization/context-risks/${id}`);
      toast.success(t("org_ext.toast_risk_deleted"));
      fetchData();
    } catch (err: any) {
      toast.error(extractApiError(err, t("org_ext.toast_delete_err")));
    }
  };

  // HANDLERS TRAO ĐỔI THÔNG TIN ATTP
  const openNewComm = () => {
    setEditingComm(null);
    const codeNum = communications.length + 1;
    setCommForm({
      comm_code: `COMM-2026-${String(codeNum).padStart(3, "0")}`,
      direction: "EXTERNAL",
      party_type: "CUSTOMER",
      party_name: "",
      contact_person: "",
      contact_info: "",
      subject: "",
      content: "",
      method: "EMAIL",
      comm_date: new Date().toISOString().split("T")[0],
      responsible_person: "Ban QLCL & ATTP",
      response_content: "",
      response_date: "",
      action_required: false,
      action_details: "",
      status: "OPEN",
      notes: "",
    });
    setCommModalOpen(true);
  };

  const openEditComm = (c: CommunicationLogItem) => {
    setEditingComm(c);
    setCommForm({
      comm_code: c.comm_code,
      direction: c.direction,
      party_type: c.party_type,
      party_name: c.party_name,
      contact_person: c.contact_person || "",
      contact_info: c.contact_info || "",
      subject: c.subject,
      content: c.content,
      method: c.method,
      comm_date: c.comm_date,
      responsible_person: c.responsible_person,
      response_content: c.response_content || "",
      response_date: c.response_date || "",
      action_required: c.action_required,
      action_details: c.action_details || "",
      status: c.status,
      notes: c.notes || "",
    });
    setCommModalOpen(true);
  };

  const handleSaveComm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...commForm,
        response_date: commForm.response_date || null,
      };
      if (editingComm) {
        await api.put(`/organization/communications/${editingComm.id}`, payload);
        toast.success(t("org_ext.toast_comm_updated"));
      } else {
        await api.post("/organization/communications", payload);
        toast.success(t("org_ext.toast_comm_created"));
      }
      setCommModalOpen(false);
      fetchData();
    } catch (err: any) {
      toast.error(extractApiError(err, t("org_ext.toast_comm_save_err")));
    }
  };

  const handleDeleteComm = async (id: number) => {
    if (!confirm(t("org_ext.confirm_comm_delete"))) return;
    try {
      await api.delete(`/organization/communications/${id}`);
      toast.success(t("org_ext.toast_comm_deleted"));
      fetchData();
    } catch (err: any) {
      toast.error(extractApiError(err, t("org_ext.toast_delete_err")));
    }
  };

  // HANDLERS ĐỘI AN TOÀN THỰC PHẨM (QĐ 02)
  const openNewFst = () => {
    setEditingFst(null);
    setFstForm({
      full_name: "",
      role: "Đội viên",
      department: "Phòng QLCL & ATTP",
      job_title: "Chuyên viên QLCL",
      decision_number: "02/QĐ-ATTP-2026",
      decision_date: "2026-01-15",
      qualification: "Kỹ sư Công nghệ Thực phẩm",
      responsibilities: "",
      phone: "",
      email: "",
      status: "ACTIVE",
    });
    setFstModalOpen(true);
  };

  const openEditFst = (m: FoodSafetyTeamMemberItem) => {
    setEditingFst(m);
    setFstForm({
      full_name: m.full_name,
      role: m.role,
      department: m.department,
      job_title: m.job_title,
      decision_number: m.decision_number,
      decision_date: m.decision_date,
      qualification: m.qualification || "",
      responsibilities: m.responsibilities || "",
      phone: m.phone || "",
      email: m.email || "",
      status: m.status,
    });
    setFstModalOpen(true);
  };

  const handleSaveFst = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        member_name: fstForm.full_name,
        full_name: fstForm.full_name,
        role_in_team:
          fstForm.role === "Đội trưởng"
            ? "TEAM_LEADER"
            : fstForm.role === "Đội phó"
              ? "VICE_LEADER"
              : fstForm.role === "Thư ký"
                ? "SECRETARY"
                : "MEMBER",
        role: fstForm.role,
        department: fstForm.department,
        current_position: fstForm.job_title,
        job_title: fstForm.job_title,
        qualification_and_training: fstForm.qualification,
        qualification: fstForm.qualification,
        responsibility_description: fstForm.responsibilities,
        responsibilities: fstForm.responsibilities,
        appointment_decision_code: fstForm.decision_number,
        decision_number: fstForm.decision_number,
        appointment_date: fstForm.decision_date,
        decision_date: fstForm.decision_date,
        phone: fstForm.phone,
        email: fstForm.email,
        status: fstForm.status,
      };

      if (editingFst) {
        await api.put(`/organization/food-safety-team/${editingFst.id}`, payload);
        toast.success(t("org_ext.toast_fst_updated"));
      } else {
        await api.post("/organization/food-safety-team", payload);
        toast.success(t("org_ext.toast_fst_created"));
      }
      setFstModalOpen(false);
      fetchData();
    } catch (err: any) {
      toast.error(extractApiError(err, t("org_ext.toast_fst_save_err")));
    }
  };

  const handleDeleteFst = async (id: any) => {
    if (!confirm(t("org_ext.confirm_fst_delete"))) return;
    try {
      await api.delete(`/organization/food-safety-team/${id}`);
      toast.success(t("org_ext.toast_fst_deleted"));
      fetchData();
    } catch (err: any) {
      toast.error(extractApiError(err, t("org_ext.toast_delete_err")));
    }
  };

  // IN QUYẾT ĐỊNH THÀNH LẬP ĐỘI ATTP (THEO TÀI LIỆU GỐC QĐ 02 - BM-FST-01)
  const handlePrintFSTDecision = () => {
    const activeMembers = fstMembers.filter((m) => m.status === "ACTIVE");
    const html = `
      <div style="font-family: 'Times New Roman', Times, serif; color: #111; line-height: 1.45; padding: 25px 35px;">
        <table style="width: 100%; border-collapse: collapse; text-align: center; margin-bottom: 20px;">
          <tr>
            <td style="width: 45%; vertical-align: top;">
              <strong>CÔNG TY TNHH SẢN XUẤT THƯƠNG MẠI TIẾN ANH</strong><br/>
              <span style="font-size: 11pt;">Số: 02/QĐ-ATTP-2026</span>
            </td>
            <td style="width: 55%; vertical-align: top;">
              <strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong><br/>
              <strong>Độc lập - Tự do - Hạnh phúc</strong><br/>
              <div style="margin: 3px auto; width: 140px; border-bottom: 1px solid #111;"></div>
              <span style="font-size: 10.5pt; font-style: italic;">TP. Long Xuyên, ngày 15 tháng 01 năm 2026</span>
            </td>
          </tr>
        </table>

        <div style="text-align: center; margin-bottom: 20px;">
          <h2 style="font-size: 15pt; font-weight: bold; margin: 0 0 4px 0; text-transform: uppercase;">QUYẾT ĐỊNH</h2>
          <h3 style="font-size: 13pt; font-weight: bold; margin: 0;">V/v Thành lập & Phân công nhiệm vụ Đội An toàn thực phẩm</h3>
          <p style="font-style: italic; font-size: 11pt; margin-top: 4px;">(Theo yêu cầu tiêu chuẩn TCVN ISO 22000:2018 - Điều khoản 5.3)</p>
        </div>

        <div style="font-size: 11pt; text-align: justify; margin-bottom: 15px;">
          <p style="margin: 4px 0;"><strong>GIÁM ĐỐC CÔNG TY TNHH SẢN XUẤT THƯƠNG MẠI TIẾN ANH</strong></p>
          <p style="margin: 4px 0;"><em>- Căn cứ vào Điều lệ tổ chức và hoạt động của Công ty TNHH SX TM Tiến Anh;</em></p>
          <p style="margin: 4px 0;"><em>- Căn cứ yêu cầu của tiêu chuẩn Hệ thống quản lý an toàn thực phẩm ISO 22000:2018;</em></p>
          <p style="margin: 4px 0;"><em>- Xét năng lực chuyên môn của cán bộ, nhân viên và đề nghị của Trưởng ban QLCL;</em></p>
        </div>

        <div style="text-align: center; font-weight: bold; font-size: 12pt; margin: 12px 0;">QUYẾT ĐỊNH:</div>

        <div style="font-size: 11pt; text-align: justify;">
          <p style="margin: 6px 0;"><strong>Điều 1.</strong> Thành lập <strong>Đội An toàn thực phẩm (Food Safety Team)</strong> của Công ty gồm các Ông/Bà có tên trong danh sách sau:</p>
        </div>

        <table style="width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 10.5pt;" border="1" cellpadding="6">
          <thead>
            <tr style="background-color: #f2f2f2; text-align: center; font-weight: bold;">
              <th style="width: 6%;">STT</th>
              <th style="width: 22%;">Họ và tên</th>
              <th style="width: 16%;">Chức danh trong Đội</th>
              <th style="width: 22%;">Chức vụ / Phòng ban</th>
              <th style="width: 34%;">Nhiệm vụ phân công chính</th>
            </tr>
          </thead>
          <tbody>
            ${activeMembers
              .map(
                (m, idx) => `
              <tr>
                <td style="text-align: center;">${idx + 1}</td>
                <td style="font-weight: bold;">${m.full_name}</td>
                <td style="text-align: center; font-weight: bold; color: ${
                  m.role === "Đội trưởng" ? "#b91c1c" : m.role === "Thư ký" ? "#6b21a8" : "#047857"
                };">
                  ${m.role}
                </td>
                <td>${m.job_title} - ${m.department}</td>
                <td>${m.responsibilities || "--"}</td>
              </tr>
            `,
              )
              .join("")}
          </tbody>
        </table>

        <div style="font-size: 11pt; text-align: justify; margin-top: 14px;">
          <p style="margin: 6px 0;"><strong>Điều 2. Trách nhiệm và quyền hạn của Đội An toàn thực phẩm:</strong></p>
          <p style="margin: 3px 0 3px 15px;">1. Quản lý, thiết lập, thực hiện, duy trì và cập nhật Hệ thống Quản lý An toàn thực phẩm ISO 22000:2018.</p>
          <p style="margin: 3px 0 3px 15px;">2. Tổ chức phân tích mối nguy, nhận diện và thẩm tra các điểm kiểm soát tới hạn (CCP) và các chương trình tiên quyết (PRP/OPRP).</p>
          <p style="margin: 3px 0 3px 15px;">3. Đội trưởng Đội ATTP có trách nhiệm báo cáo trực tiếp cho Giám đốc về hiệu lực và tính phù hợp của hệ thống FSMS.</p>
          <p style="margin: 6px 0;"><strong>Điều 3.</strong> Quyết định này có hiệu lực kể từ ngày ký. Các phòng ban chức năng và các Ông/Bà có tên tại Điều 1 chịu trách nhiệm thi hành quyết định này.</p>
        </div>

        <table style="width: 100%; border-collapse: collapse; margin-top: 30px; font-size: 11pt;">
          <tr>
            <td style="width: 50%; vertical-align: top;">
              <strong><em>Nơi nhận:</em></strong><br/>
              <span style="font-size: 10pt;">- Như Điều 3;</span><br/>
              <span style="font-size: 10pt;">- Ban Giám Đốc (để b/c);</span><br/>
              <span style="font-size: 10pt;">- Lưu: VP, QLCL.</span>
            </td>
            <td style="width: 50%; text-align: center; vertical-align: top;">
              <strong>TỔNG GIÁM ĐỐC</strong><br/>
              <span style="font-size: 10pt; font-style: italic;">(Ký, đóng dấu và ghi rõ họ tên)</span>
              <div style="height: 65px;"></div>
              <strong>NGUYỄN VĂN AN</strong>
            </td>
          </tr>
        </table>
      </div>
    `;
    printHtml(html);
  };

  // IN SỔ NHẬT KÝ TRAO ĐỔI THÔNG TIN ATTP (BM-COMM-01)
  const handlePrintCommunications = () => {
    const html = `
      <div style="font-family: 'Times New Roman', serif; font-size: 11pt; line-height: 1.4; color: #111; padding: 20px;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
          <tr>
            <td style="width: 28%; text-align: left; border: 1px solid #333; padding: 6px 10px;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <img src="${LOGO_BASE64}" style="height: 42px; width: auto; object-fit: contain;" alt="Logo" />
                <div>
                  <div style="font-weight: 800; font-size: 10.5px; text-transform: uppercase; color: #0f172a; line-height: 1.25;">CÔNG TY CP CHẾ BIẾN THỰC PHẨM WCERT</div>
                  <div style="font-size: 8pt; color: #475569; margin-top: 2px;">Ban Quản lý CL & ATTP (FSMS)</div>
                </div>
              </div>
            </td>
            <td style="width: 48%; text-align: center; border: 1px solid #333; padding: 6px;">
              <strong style="font-size: 12.5pt; text-transform: uppercase;">SỔ NHẬT KÝ TRAO ĐỔI THÔNG TIN ATTP</strong><br/>
              <span style="font-size: 9.5pt; font-weight: bold; color: #475569;">(Căn cứ Điều 7.4 Tiêu chuẩn ISO 22000:2018)</span>
            </td>
            <td style="width: 24%; border: 1px solid #333; padding: 6px; font-size: 8.5pt;">
              Biểu mẫu: <strong>BM-COMM-01</strong><br/>
              Tiêu chuẩn: <strong>ISO 22000:2018</strong><br/>
              Lần ban hành: <strong>02/2026</strong>
            </td>
          </tr>
        </table>

        <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 10pt;" border="1" cellpadding="5">
          <thead>
            <tr style="background-color: #f1f5f9; text-align: center; font-weight: bold;">
              <th style="width: 5%;">STT</th>
              <th style="width: 11%;">Mã / Ngày</th>
              <th style="width: 10%;">Hướng / Đối tượng</th>
              <th style="width: 15%;">Tên đối tác / Liên hệ</th>
              <th style="width: 25%;">Chủ đề & Nội dung trao đổi</th>
              <th style="width: 10%;">Hình thức</th>
              <th style="width: 16%;">Phản hồi / Hành động khắc phục</th>
              <th style="width: 8%;">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            ${communications
              .map(
                (c, idx) => `
              <tr>
                <td style="text-align: center;">${idx + 1}</td>
                <td style="text-align: center;">
                  <strong>${c.comm_code}</strong><br/>
                  <span style="color: #64748b; font-size: 9pt;">${c.comm_date}</span>
                </td>
                <td style="text-align: center;">
                  <strong>${c.direction === "INTERNAL" ? "Nội bộ" : "Bên ngoài"}</strong><br/>
                  <span style="font-size: 8.5pt;">(${c.party_type})</span>
                </td>
                <td>
                  <strong>${c.party_name}</strong><br/>
                  <span style="font-size: 8.5pt; color: #475569;">${c.contact_person || ""} ${c.contact_info || ""}</span>
                </td>
                <td>
                  <strong>${c.subject}</strong>
                  <div style="font-size: 9pt; color: #334155; margin-top: 2px;">${c.content}</div>
                </td>
                <td style="text-align: center;">${c.method}</td>
                <td>
                  ${c.response_content ? `<div style="color: #047857;"><strong>Phản hồi:</strong> ${c.response_content}</div>` : "--"}
                  ${c.action_required ? `<div style="color: #b91c1c; margin-top: 2px;"><strong>Cần xử lý:</strong> ${c.action_details || "Có"}</div>` : ""}
                </td>
                <td style="text-align: center; font-weight: bold;">
                  ${c.status === "CLOSED" ? "<span style='color: #047857;'>Đã đóng</span>" : c.status === "IN_PROGRESS" ? "<span style='color: #d97706;'>Đang xử lý</span>" : "<span style='color: #2563eb;'>Mở</span>"}
                </td>
              </tr>
            `,
              )
              .join("")}
          </tbody>
        </table>

        <table style="width: 100%; border-collapse: collapse; margin-top: 25px; text-align: center;">
          <tr>
            <td style="width: 50%; vertical-align: top;">
              <strong>NGƯỜI LẬP SỔ / PHỤ TRÁCH</strong><br/>
              <span style="font-size: 10pt; font-style: italic;">(Ký & ghi rõ họ tên)</span>
              <div style="height: 55px;"></div>
              <strong>Ban QLCL & ATTP</strong>
            </td>
            <td style="width: 50%; vertical-align: top;">
              <strong>ĐỘI TRƯỞNG ĐỘI ATTP PHÊ DUYỆT</strong><br/>
              <span style="font-size: 10pt; font-style: italic;">(Ký & ghi rõ họ tên)</span>
              <div style="height: 55px;"></div>
              <strong>Đội Trưởng FS Team</strong>
            </td>
          </tr>
        </table>
      </div>
    `;
    printHtml(html);
  };

  // IN PHỤ LỤC 1: BẢNG THEO DÕI BỐI CẢNH VÀ CÁC BÊN QUAN TÂM
  const handlePrintParties = () => {
    const html = `
      <div style="font-family: 'Times New Roman', serif; font-size: 12pt; line-height: 1.4; color: #111; padding: 20px;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
          <tr>
            <td style="width: 28%; text-align: left; border: 1px solid #333; padding: 6px 10px;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <img src="${LOGO_BASE64}" style="height: 42px; width: auto; object-fit: contain;" alt="Logo" />
                <div>
                  <div style="font-weight: 800; font-size: 10.5px; text-transform: uppercase; color: #0f172a; line-height: 1.25;">CÔNG TY CP CHẾ BIẾN THỰC PHẨM WCERT</div>
                  <div style="font-size: 8pt; color: #475569; margin-top: 2px;">Ban Quản lý CL & ATTP (FSMS)</div>
                </div>
              </div>
            </td>
            <td style="width: 48%; text-align: center; border: 1px solid #333; padding: 6px;">
              <strong style="font-size: 12.5pt; text-transform: uppercase;">BẢNG THEO DÕI BỐI CẢNH VÀ CÁC BÊN QUAN TÂM</strong><br/>
              <span style="font-size: 9.5pt; font-weight: bold; color: #475569;">(Căn cứ Điều 4.1 & 4.2 Tiêu chuẩn ISO 22000:2018)</span>
            </td>
            <td style="width: 24%; border: 1px solid #333; padding: 6px; font-size: 8.5pt;">
              Biểu mẫu: <strong>BM-CTX-01</strong><br/>
              Tiêu chuẩn: <strong>ISO 22000:2018</strong><br/>
              Lần ban hành: <strong>02/2026</strong>
            </td>
          </tr>
        </table>

        <div style="text-align: center; margin-bottom: 16px;">
          <h2 style="margin: 0; font-size: 15pt; text-transform: uppercase;">
            PHỤ LỤC 1: DANH MỤC CÁC BÊN QUAN TÂM & NHU CẦU KỲ VỌNG AN TOÀN THỰC PHẨM
          </h2>
        </div>

        <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 10.5pt;" border="1">
          <thead>
            <tr style="background-color: #f1f5f9; text-align: center;">
              <th style="padding: 6px; width: 5%;">STT</th>
              <th style="padding: 6px; width: 22%;">Bên quan tâm</th>
              <th style="padding: 6px; width: 10%;">Phân loại</th>
              <th style="padding: 6px; width: 25%;">Nhu cầu & Kỳ vọng ATTP</th>
              <th style="padding: 6px; width: 18%;">Yêu cầu luật định liên quan</th>
              <th style="padding: 6px; width: 12%;">Phương pháp & Tần suất</th>
              <th style="padding: 6px; width: 8%;">Phụ trách</th>
            </tr>
          </thead>
          <tbody>
            ${parties
              .map(
                (p, idx) => `
              <tr>
                <td style="text-align: center; padding: 6px;">${idx + 1}</td>
                <td style="padding: 6px;"><strong>${p.party_name}</strong></td>
                <td style="text-align: center; padding: 6px;">${p.party_type === "INTERNAL" ? "Nội bộ" : "Bên ngoài"}</td>
                <td style="padding: 6px;">${p.needs_and_expectations}</td>
                <td style="padding: 6px;">${p.statutory_requirements || "--"}</td>
                <td style="padding: 6px;">${p.monitoring_method || "--"} (${p.review_frequency})</td>
                <td style="text-align: center; padding: 6px;">${p.responsible_role}</td>
              </tr>
            `,
              )
              .join("")}
          </tbody>
        </table>

        <table style="width: 100%; border-collapse: collapse; margin-top: 30px; text-align: center;">
          <tr>
            <td style="width: 50%; vertical-align: top;">
              <strong>NGƯỜI SOẠN THẢO / TRƯỞNG BAN ATTP</strong><br/>
              <span style="font-size: 10pt; font-style: italic;">(Ký & ghi rõ họ tên)</span>
              <div style="height: 60px;"></div>
              <strong>Ban QLCL & ATTP</strong>
            </td>
            <td style="width: 50%; vertical-align: top;">
              <strong>BAN GIÁM ĐỐC PHÊ DUYỆT</strong><br/>
              <span style="font-size: 10pt; font-style: italic;">(Ký, đóng dấu)</span>
              <div style="height: 60px;"></div>
              <strong>Tổng Giám Đốc</strong>
            </td>
          </tr>
        </table>
      </div>
    `;
    printHtml(html);
  };

  // IN PHỤ LỤC 2 & 4: PHIẾU XÁC ĐỊNH VÀ ĐÁNH GIÁ RỦI RO BỐI CẢNH
  const handlePrintRisks = () => {
    const html = `
      <div style="font-family: 'Times New Roman', serif; font-size: 11pt; line-height: 1.35; color: #111; padding: 20px;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
          <tr>
            <td style="width: 28%; text-align: left; border: 1px solid #333; padding: 6px 10px;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <img src="${LOGO_BASE64}" style="height: 42px; width: auto; object-fit: contain;" alt="Logo" />
                <div>
                  <div style="font-weight: 800; font-size: 10.5px; text-transform: uppercase; color: #0f172a; line-height: 1.25;">CÔNG TY CP CHẾ BIẾN THỰC PHẨM WCERT</div>
                  <div style="font-size: 8pt; color: #475569; margin-top: 2px;">Ban Quản lý CL & ATTP (FSMS)</div>
                </div>
              </div>
            </td>
            <td style="width: 48%; text-align: center; border: 1px solid #333; padding: 6px;">
              <strong style="font-size: 12.5pt; text-transform: uppercase;">PHIẾU XÁC ĐỊNH VÀ ĐÁNH GIÁ RỦI RO BỐI CẢNH</strong><br/>
              <span style="font-size: 9.5pt; font-weight: bold; color: #475569;">(Căn cứ Điều 6.1 & 4.1 Tiêu chuẩn ISO 22000:2018)</span>
            </td>
            <td style="width: 24%; border: 1px solid #333; padding: 6px; font-size: 8.5pt;">
              Biểu mẫu: <strong>BM-CTX-02</strong><br/>
              Tiêu chuẩn: <strong>ISO 22000:2018</strong><br/>
              Lần ban hành: <strong>02/2026</strong>
            </td>
          </tr>
        </table>

        <div style="text-align: center; margin-bottom: 16px;">
          <h2 style="margin: 0; font-size: 15pt; text-transform: uppercase;">
            PHỤ LỤC 2 & 4: MA TRẬN RỦI RO BỐI CẢNH & KẾ HOẠCH HÀNH ĐỘNG KIỂM SOÁT
          </h2>
          <div style="font-size: 10pt; font-style: italic; margin-top: 4px;">
            Ma trận: Khả năng xảy ra (L: 1-5) x Mức độ nghiêm trọng (S: 1-5) = Điểm rủi ro (R: 1-25)
          </div>
        </div>

        <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 9.5pt;" border="1">
          <thead>
            <tr style="background-color: #f1f5f9; text-align: center;">
              <th style="padding: 5px; width: 6%;">Mã số</th>
              <th style="padding: 5px; width: 8%;">Bối cảnh</th>
              <th style="padding: 5px; width: 18%;">Vấn đề bối cảnh & Rủi ro ATTP</th>
              <th style="padding: 5px; width: 14%;">Cơ hội cải tiến</th>
              <th style="padding: 5px; width: 7%;">L x S = R</th>
              <th style="padding: 5px; width: 9%;">Chiến lược</th>
              <th style="padding: 5px; width: 22%;">Kế hoạch hành động kiểm soát</th>
              <th style="padding: 5px; width: 8%;">Rủi ro dư</th>
              <th style="padding: 5px; width: 8%;">Thời hạn</th>
            </tr>
          </thead>
          <tbody>
            ${risks
              .map(
                (r) => `
              <tr>
                <td style="text-align: center; padding: 5px; font-weight: bold;">${r.code}</td>
                <td style="text-align: center; padding: 5px;">${r.issue_category === "INTERNAL" ? "Nội bộ" : "Bên ngoài"}</td>
                <td style="padding: 5px;">
                  <div style="font-weight: bold;">${r.issue_description}</div>
                  <div style="color: #b91c1c; margin-top: 2px;">R: ${r.risk_description}</div>
                </td>
                <td style="padding: 5px; color: #047857;">${r.opportunity_description || "--"}</td>
                <td style="text-align: center; padding: 5px; font-weight: bold;">
                  ${r.likelihood} x ${r.severity} = <span style="color: ${r.risk_score >= 12 ? "#b91c1c" : "#111"};">${r.risk_score}</span>
                </td>
                <td style="text-align: center; padding: 5px;">${r.treatment_strategy}</td>
                <td style="padding: 5px;">${r.action_plan}</td>
                <td style="text-align: center; padding: 5px; font-weight: bold; color: #047857;">
                  ${r.residual_risk_score ? `${r.residual_likelihood}x${r.residual_severity}=${r.residual_risk_score}` : "--"}
                </td>
                <td style="text-align: center; padding: 5px;">${r.target_date || "--"}</td>
              </tr>
            `,
              )
              .join("")}
          </tbody>
        </table>

        <table style="width: 100%; border-collapse: collapse; margin-top: 25px; text-align: center;">
          <tr>
            <td style="width: 50%; vertical-align: top;">
              <strong>TRƯỞNG ĐOÀN ĐÁNH GIÁ RỦI RO</strong><br/>
              <span style="font-size: 10pt; font-style: italic;">(Ký & ghi rõ họ tên)</span>
              <div style="height: 55px;"></div>
              <strong>Đội Trưởng HACCP / Ban QLCL</strong>
            </td>
            <td style="width: 50%; vertical-align: top;">
              <strong>TỔNG GIÁM ĐỐC PHÊ DUYỆT</strong><br/>
              <span style="font-size: 10pt; font-style: italic;">(Ký, đóng dấu)</span>
              <div style="height: 55px;"></div>
              <strong>Ban Giám Đốc</strong>
            </td>
          </tr>
        </table>
      </div>
    `;
    printHtml(html);
  };

  // IN CHÍNH SÁCH VÀ MỤC TIÊU ATTP (TÀI LIỆU 01-CS, 02-MT, 03-BM03, 04-PHẠM VI)
  const handlePrintPolicy = () => {
    const html = `
      <div style="font-family: 'Times New Roman', Times, serif; color: #111; line-height: 1.5; padding: 25px 35px;">
        <table style="width: 100%; border-collapse: collapse; text-align: center; margin-bottom: 20px;">
          <tr>
            <td style="width: 45%; vertical-align: top;">
              <strong>CÔNG TY TNHH SẢN XUẤT THƯƠNG MẠI TIẾN ANH</strong><br/>
              <span style="font-size: 11pt;">Số: 01/CS-ATTP-2026 & 02/MT-ATTP-2026</span>
            </td>
            <td style="width: 55%; vertical-align: top;">
              <strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong><br/>
              <strong>Độc lập - Tự do - Hạnh phúc</strong><br/>
              <div style="margin: 3px auto; width: 140px; border-bottom: 1px solid #111;"></div>
              <span style="font-size: 10.5pt; font-style: italic;">TP. Long Xuyên, ngày 15 tháng 01 năm 2026</span>
            </td>
          </tr>
        </table>

        <div style="text-align: center; margin-bottom: 25px;">
          <h2 style="font-size: 15pt; font-weight: bold; margin: 0 0 6px 0; text-transform: uppercase;">CHÍNH SÁCH VÀ MỤC TIÊU AN TOÀN THỰC PHẨM NĂM 2026</h2>
          <p style="font-style: italic; font-size: 11pt; margin: 0;">(Ban hành kèm theo Hệ thống Quản lý ATTP TCVN ISO 22000:2018 - Điều khoản 5.2, 6.2 & 4.3)</p>
        </div>

        <div style="margin-bottom: 25px;">
          <h3 style="font-size: 12.5pt; font-weight: bold; text-transform: uppercase; color: #065f46; border-bottom: 1.5px solid #065f46; padding-bottom: 4px; margin-bottom: 10px;">
            PHẦN I: CHÍNH SÁCH AN TOÀN THỰC PHẨM (MÃ HIỆU: CS-ATTP)
          </h3>
          <p style="text-align: justify; font-size: 11pt; margin-bottom: 10px;">
            Công ty TNHH Sản Xuất Thương Mại Tiến Anh nhận thức sâu sắc rằng an toàn thực phẩm là sự sống còn của doanh nghiệp, là uy tín thương hiệu và trách nhiệm cao nhất đối với sức khỏe của người tiêu dùng trong nước và quốc tế. Ban Lãnh đạo cam kết:
          </p>
          <div style="font-size: 11pt; padding-left: 10px;">
            <p style="margin: 6px 0;"><strong>1. Tuân thủ luật định:</strong> Nghiêm chỉnh chấp hành Luật An toàn Thực phẩm số 55/2010/QH12, các Nghị định của Chính phủ, Thông tư hướng dẫn của Bộ Nông nghiệp & PTNT, Bộ Y tế và các quy định của thị trường nhập khẩu.</p>
            <p style="margin: 6px 0;"><strong>2. Duy trì & Cải tiến hệ thống:</strong> Xây dựng, vận hành, kiểm soát chặt chẽ và không ngừng cải tiến liên tục Hệ thống quản lý an toàn thực phẩm theo tiêu chuẩn quốc tế <strong>ISO 22000:2018</strong>.</p>
            <p style="margin: 6px 0;"><strong>3. Nâng cao năng lực nhân sự:</strong> 100% cán bộ công nhân viên được đào tạo định kỳ, am hiểu quy trình kỹ thuật, nắm vững các quy phạm thực hành chuẩn (PRP), chương trình tiên quyết thực hành (OPRP) và giám sát chặt chẽ các điểm kiểm soát tới hạn (CCP).</p>
            <p style="margin: 6px 0;"><strong>4. Trao đổi thông tin hiệu quả:</strong> Thiết lập mối quan hệ hợp tác và kênh trao đổi thông tin 2 chiều minh bạch, kịp thời với khách hàng, nhà cung cấp, cơ quan thẩm quyền và đối tác trong toàn bộ chuỗi cung ứng thực phẩm.</p>
            <p style="margin: 6px 0;"><strong>5. Đảm bảo nguồn lực toàn diện:</strong> Đầu tư cơ sở vật chất, hệ thống kho lạnh đạt chuẩn (-18°C đến -22°C), máy dò kim loại, trang thiết bị kiểm nghiệm và nguồn lực tài chính tối ưu nhất để đảm bảo an toàn tuyệt đối cho từng lô sản phẩm xuất xưởng.</p>
          </div>
          <div style="margin-top: 10px; background-color: #f8fafc; border: 1px dashed #94a3b8; padding: 10px; font-size: 10.5pt;">
            <strong>* Phạm vi áp dụng (Tài liệu 04-Phạm vi):</strong> Sơ chế, cấp đông (IQF, cấp đông tiếp xúc), đóng gói, dán nhãn và bảo quản các sản phẩm cá tra/basa phi lê đông lạnh tại Nhà máy chế biến và hệ thống Kho lạnh 1 & 2 của Công ty TNHH SX TM Tiến Anh.
          </div>
        </div>

        <div style="margin-bottom: 25px;">
          <h3 style="font-size: 12.5pt; font-weight: bold; text-transform: uppercase; color: #065f46; border-bottom: 1.5px solid #065f46; padding-bottom: 4px; margin-bottom: 10px;">
            PHẦN II: MỤC TIÊU VÀ KẾ HOẠCH THỰC HIỆN MỤC TIÊU ATTP NĂM 2026 (BIỂU MẪU BM 03)
          </h3>
          <p style="text-align: justify; font-size: 11pt; margin-bottom: 10px;">
            Căn cứ Chính sách ATTP, Ban Giám đốc thiết lập và phân công theo dõi việc thực hiện 4 Mục tiêu đo lường được cho năm 2026 như sau:
          </p>
          <table style="width: 100%; border-collapse: collapse; font-size: 10pt;" border="1" cellpadding="6">
            <thead>
              <tr style="background-color: #f1f5f9; text-align: center; font-weight: bold;">
                <th style="width: 6%;">STT</th>
                <th style="width: 12%;">Mã mục tiêu</th>
                <th style="width: 25%;">Chỉ tiêu mục tiêu</th>
                <th style="width: 10%;">Kế hoạch</th>
                <th style="width: 10%;">Hiện tại</th>
                <th style="width: 15%;">Bộ phận phụ trách</th>
                <th style="width: 12%;">Người chịu trách nhiệm</th>
                <th style="width: 10%;">Đánh giá</th>
              </tr>
            </thead>
            <tbody>
              ${objectives
                .map(
                  (obj, idx) => `
                <tr>
                  <td style="text-align: center;">${idx + 1}</td>
                  <td style="text-align: center; font-weight: bold;">${obj.objective_code}</td>
                  <td><strong>${obj.metric_name}</strong><br/><span style="font-size: 9pt; color: #475569;">Đ.Khoản: ${obj.clause_reference || "6.2"}</span></td>
                  <td style="text-align: center; font-weight: bold;">${obj.target_value}${obj.unit ? " " + obj.unit : ""}</td>
                  <td style="text-align: center; font-weight: bold; color: ${obj.status === "ACHIEVED" ? "#047857" : "#0284c7"};">${obj.actual_value !== undefined ? obj.actual_value : "-"}${obj.unit ? " " + obj.unit : ""}</td>
                  <td>${obj.department || "Ban QLCL"}</td>
                  <td>${obj.responsible_person || "Trưởng bộ phận"}</td>
                  <td style="text-align: center; font-weight: bold;">${obj.status === "ACHIEVED" ? "ĐẠT" : obj.status === "ON_TRACK" ? "ĐÚNG TIẾN ĐỘ" : "CẦN LƯU Ý"}</td>
                </tr>
                <tr>
                  <td colspan="8" style="background-color: #f8fafc; font-size: 9pt; padding: 4px 8px;">
                    <strong>Biện pháp thực hiện & Cách đo lường:</strong> ${obj.action_plan || "Theo dõi định kỳ hàng tháng/quý"}
                  </td>
                </tr>
              `,
                )
                .join("")}
            </tbody>
          </table>
        </div>

        <table style="width: 100%; border-collapse: collapse; margin-top: 30px; text-align: center;">
          <tr>
            <td style="width: 50%; vertical-align: top;">
              <strong>ĐẠI DIỆN LÃNH ĐẠO VỀ FSMS</strong><br/>
              <span style="font-size: 10pt; font-style: italic;">(Ký & ghi rõ họ tên)</span>
              <div style="height: 60px;"></div>
              <strong>ĐỘI TRƯỞNG ĐỘI ATTP</strong>
            </td>
            <td style="width: 50%; vertical-align: top;">
              <strong>TỔNG GIÁM ĐỐC PHÊ DUYỆT</strong><br/>
              <span style="font-size: 10pt; font-style: italic;">(Ký tên & đóng dấu)</span>
              <div style="height: 60px;"></div>
              <strong>VÕ VĂN TIẾN</strong>
            </td>
          </tr>
        </table>
      </div>
    `;
    printHtml(html);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("pages.organization.title")}
        description={t("pages.organization.description")}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowGuide(true)}
              className="gap-2 border border-emerald-400/80 text-emerald-800 bg-emerald-50 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 font-bold text-xs shadow-sm transition-all duration-150"
            >
              <BookOpen className="h-4 w-4 transition-colors" />
              {t("org_ext.btn_guide")}
            </Button>
            {activeTab === "food_safety_team" && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handlePrintFSTDecision}
                  className="gap-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white text-xs font-semibold shadow-sm transition-all duration-150"
                >
                  <FileDown className="h-4 w-4" /> {t("org_ext.btn_export_fst")}
                </Button>
                {canEdit && (
                  <Button
                    size="sm"
                    onClick={openNewFst}
                    className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm"
                  >
                    <Plus className="h-4 w-4" /> {t("org_ext.btn_add_fst")}
                  </Button>
                )}
              </>
            )}
            {activeTab === "communications" && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handlePrintCommunications}
                  className="gap-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white text-xs font-semibold shadow-sm transition-all duration-150"
                >
                  <FileDown className="h-4 w-4" /> {t("org_ext.btn_export_comm")}
                </Button>
                {canEdit && (
                  <Button
                    size="sm"
                    onClick={openNewComm}
                    className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm"
                  >
                    <Plus className="h-4 w-4" /> {t("org_ext.btn_add_comm")}
                  </Button>
                )}
              </>
            )}
            {activeTab === "parties" && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handlePrintParties}
                  className="gap-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white text-xs font-semibold shadow-sm transition-all duration-150"
                >
                  <FileDown className="h-4 w-4" /> {t("org_ext.btn_export_parties")}
                </Button>
                {canEdit && (
                  <Button
                    size="sm"
                    onClick={openNewParty}
                    className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm"
                  >
                    <Plus className="h-4 w-4" /> {t("org_ext.btn_add_party")}
                  </Button>
                )}
              </>
            )}
            {activeTab === "risks" && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handlePrintRisks}
                  className="gap-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white text-xs font-semibold shadow-sm transition-all duration-150"
                >
                  <FileDown className="h-4 w-4" /> {t("org_ext.btn_export_risks")}
                </Button>
                {canEdit && (
                  <Button
                    size="sm"
                    onClick={openNewRisk}
                    className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm"
                  >
                    <Plus className="h-4 w-4" /> {t("org_ext.btn_add_risk")}
                  </Button>
                )}
              </>
            )}
          </div>
        }
      />

      {/* KPI Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Kpi
          icon={<Award className="h-5 w-5 text-emerald-600" />}
          v={String(objectives.length || 4)}
          l={t("org.kpi_obj")}
          sub={t("org_ext.kpi_obj_sub", {
            count: objectives.filter((o) => o.status === "ACHIEVED").length,
          })}
        />
        <Kpi
          icon={<ShieldCheck className="h-5 w-5 text-blue-600" />}
          v={String(fstMembers.filter((m) => m.status === "ACTIVE").length)}
          l={t("org.kpi_fst")}
          sub={t("org_ext.kpi_fst_sub", {
            count: fstMembers.filter((m) => m.role === "Đội trưởng").length,
          })}
        />
        <Kpi
          icon={<Globe className="h-5 w-5 text-teal-600" />}
          v={String(contextStats.total_parties)}
          l={t("org.kpi_parties")}
          sub={t("org_ext.kpi_parties_sub", {
            internal: contextStats.internal_parties,
            external: contextStats.external_parties,
          })}
        />
        <Kpi
          icon={<MessageSquare className="h-5 w-5 text-purple-600" />}
          v={String(communications.length)}
          l={t("org.kpi_comm")}
          sub={t("org_ext.kpi_comm_sub", {
            open: communications.filter((c) => c.status === "OPEN").length,
            action: communications.filter((c) => c.action_required).length,
          })}
        />
      </div>

      {/* 4 Nhóm Tab Hiện Đại (Không bị che khuất, tự động xuống dòng responsive) */}
      <div className="space-y-3">
        {/* Nhóm danh mục chính (Category Pills) — Sắp xếp theo luồng thiết lập hệ thống */}
        <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 dark:bg-slate-800/80 rounded-xl border border-slate-200/80 dark:border-slate-700/60 shadow-inner">
          {isPlatformAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab("tenants")}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all duration-150 ${
                activeTab === "tenants"
                  ? "bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-400 shadow-sm border border-slate-200/60 dark:border-slate-700 font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50"
              }`}
            >
              <Building2 className="h-4 w-4 text-amber-600 shrink-0" />
              <span>{t("org.tab_tenants")}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-mono font-medium">
                {t("org_ext.tab_tenants_badge")}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (activeTab !== "users" && activeTab !== "depts") {
                setActiveTab("users");
              }
            }}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all duration-150 ${
              activeTab === "users" || activeTab === "depts"
                ? "bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-400 shadow-sm border border-slate-200/60 dark:border-slate-700 font-bold"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50"
            }`}
          >
            <Users className="h-4 w-4 text-purple-600 shrink-0" />
            <span>{t("org.tab_hr")}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (activeTab !== "food_safety_team" && activeTab !== "communications") {
                setActiveTab("food_safety_team");
              }
            }}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all duration-150 ${
              activeTab === "food_safety_team" || activeTab === "communications"
                ? "bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-400 shadow-sm border border-slate-200/60 dark:border-slate-700 font-bold"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50"
            }`}
          >
            <ShieldCheck className="h-4 w-4 text-blue-600 shrink-0" />
            <span>{t("org.tab_fst")}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (activeTab !== "parties" && activeTab !== "risks") {
                setActiveTab("parties");
              }
            }}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all duration-150 ${
              activeTab === "parties" || activeTab === "risks"
                ? "bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-400 shadow-sm border border-slate-200/60 dark:border-slate-700 font-bold"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50"
            }`}
          >
            <Compass className="h-4 w-4 text-teal-600 shrink-0" />
            <span>{t("org_ext.tab_context_risks")}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("connectors")}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all duration-150 ${
              activeTab === "connectors"
                ? "bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-400 shadow-sm border border-slate-200/60 dark:border-slate-700 font-bold"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50"
            }`}
          >
            <Cpu className="h-4 w-4 text-blue-600 shrink-0" />
            <span>{t("org_ext.tab_connectors")}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
              Coming Soon
            </span>
          </button>
        </div>

        {/* Sub-tabs điều hướng chi tiết khi chọn nhóm */}
        {(activeTab === "parties" || activeTab === "risks") && (
          <div className="flex items-center gap-2 pl-1 border-b border-slate-200 dark:border-slate-700 pb-2">
            <button
              onClick={() => setActiveTab("parties")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                activeTab === "parties"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              {t("org_ext.subtab_parties")}
              <span className="ml-1 text-[10px] px-1.5 py-0.2 rounded-full bg-black/15 font-mono">
                {parties.length}
              </span>
            </button>
            <button
              onClick={() => setActiveTab("risks")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                activeTab === "risks"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
              }`}
            >
              <Target className="h-3.5 w-3.5" />
              {t("org_ext.subtab_risks")}
              <span className="ml-1 text-[10px] px-1.5 py-0.2 rounded-full bg-black/15 font-mono">
                {risks.length}
              </span>
            </button>
          </div>
        )}

        {(activeTab === "food_safety_team" || activeTab === "communications") && (
          <div className="flex items-center gap-2 pl-1 border-b border-slate-200 dark:border-slate-700 pb-2">
            <button
              onClick={() => setActiveTab("food_safety_team")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                activeTab === "food_safety_team"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {t("org_ext.subtab_fst")}
              <span className="ml-1 text-[10px] px-1.5 py-0.2 rounded-full bg-black/15 font-mono">
                {fstMembers.length}
              </span>
            </button>
            <button
              onClick={() => setActiveTab("communications")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                activeTab === "communications"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              {t("org_ext.subtab_comm")}
              <span className="ml-1 text-[10px] px-1.5 py-0.2 rounded-full bg-black/15 font-mono">
                {communications.length}
              </span>
            </button>
          </div>
        )}

        {(activeTab === "users" || activeTab === "depts") && (
          <div className="flex items-center gap-2 pl-1 border-b border-slate-200 dark:border-slate-700 pb-2">
            <button
              onClick={() => setActiveTab("users")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                activeTab === "users"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              {t("org_ext.subtab_users")}
              <span className="ml-1 text-[10px] px-1.5 py-0.2 rounded-full bg-black/15 font-mono">
                {users.length}
              </span>
            </button>
            <button
              onClick={() => setActiveTab("depts")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                activeTab === "depts"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              {t("org_ext.subtab_depts")}
              <span className="ml-1 text-[10px] px-1.5 py-0.2 rounded-full bg-black/15 font-mono">
                {depts.length}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* TAB: CHÍNH SÁCH & MỤC TIÊU ATTP (ISO 22000 ĐIỀU 5.2, 6.2 & 4.3) */}
      {/* TAB KẾT NỐI API / CẢM BIẾN (AG-04) */}
      {activeTab === "connectors" && <ApiConnectorsPanel canEdit={canEdit} />}

      {/* TAB TENANTS (CHỈ ADMIN TỔNG) */}
      {activeTab === "tenants" && isPlatformAdmin && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Building2 className="h-5 w-5 text-amber-600" />
                {t("org_ext.tenants_title")}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {t("org_ext.tenants_desc")}
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => setTenantModalOpen(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              {t("org_ext.tenants_btn_new")}
            </Button>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-left">{t("org_ext.tenants_col_code")}</th>
                  <th className="px-4 py-3 text-left">{t("org_ext.tenants_col_name")}</th>
                  <th className="px-4 py-3 text-left">{t("org_ext.tenants_col_tax")}</th>
                  <th className="px-4 py-3 text-left">{t("org_ext.tenants_col_scope")}</th>
                  <th className="px-4 py-3 text-left">{t("org_ext.tenants_col_status")}</th>
                  <th className="px-4 py-3 text-right">{t("org_ext.tenants_col_actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {tenants.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      {t("org_ext.tenants_empty")}
                    </td>
                  </tr>
                ) : (
                  tenants.map((tn) => (
                    <tr key={tn.tenant_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {tn.tenant_code}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                        <div>
                          <AutoText text={tn.tenant_name} />
                        </div>
                        {tn.sector_name && (
                          <span className="mt-1 inline-flex items-center rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            <AutoText text={tn.sector_name} />
                          </span>
                        )}
                        {tn.address && (
                          <div className="text-xs text-slate-500 mt-0.5">
                            <AutoText text={tn.address} />
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {tn.tax_code || "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 max-w-sm whitespace-normal break-words">
                        {tn.iso_scope ? <AutoText text={tn.iso_scope} /> : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <Pill
                          value={
                            tn.status === "ACTIVE"
                              ? t("org_ext.tenants_status_active")
                              : t("org_ext.tenants_status_locked")
                          }
                          tone={
                            tn.status === "ACTIVE"
                              ? "bg-emerald-500/10 text-emerald-700"
                              : "bg-rose-500/10 text-rose-700"
                          }
                        />
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setAssignAdminTenant(tn);
                            setAssignAdminUserId("");
                          }}
                        >
                          <Shield className="h-3.5 w-3.5 mr-1" />
                          {t("org_ext.tenants_btn_assign_admin")}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            const nextStatus = tn.status === "ACTIVE" ? "LOCKED" : "ACTIVE";
                            try {
                              await api.patch(`/organization/tenants/${tn.tenant_id}`, {
                                status: nextStatus,
                              });
                              toast.success(
                                nextStatus === "LOCKED"
                                  ? t("org_ext.tenants_toast_locked", { code: tn.tenant_code })
                                  : t("org_ext.tenants_toast_unlocked", { code: tn.tenant_code }),
                              );
                              fetchData();
                            } catch (err: any) {
                              toast.error(extractApiError(err, t("org_ext.tenants_toast_status_err")));
                            }
                          }}
                        >
                          {tn.status === "ACTIVE"
                            ? t("org_ext.tenants_btn_lock")
                            : t("org_ext.tenants_btn_unlock")}
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {tenantModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 w-full max-w-md p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-base">{t("org_ext.tenants_modal_create_title")}</h4>
                  <button onClick={() => setTenantModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="space-y-3 text-sm">
                  <div>
                    <label className="block text-xs font-medium mb-1">{t("org_ext.tenants_label_code")}</label>
                    <Input
                      placeholder={t("org_ext.tenants_ph_code")}
                      value={tenantForm.tenant_code}
                      onChange={(e) => setTenantForm({ ...tenantForm, tenant_code: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">{t("org_ext.tenants_label_name")}</label>
                    <Input
                      placeholder={t("org_ext.tenants_ph_name")}
                      value={tenantForm.tenant_name}
                      onChange={(e) => setTenantForm({ ...tenantForm, tenant_name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      {isEn ? "Production Sector" : "Lĩnh vực sản xuất"}
                    </label>
                    <select
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm"
                      value={tenantForm.sector_id}
                      onChange={(e) => {
                        const secId = e.target.value;
                        const matched = sectors.find((s) => s.sector_id === secId);
                        setTenantForm({
                          ...tenantForm,
                          sector_id: secId,
                          iso_scope:
                            !tenantForm.iso_scope && matched?.default_iso_scope
                              ? matched.default_iso_scope
                              : tenantForm.iso_scope,
                        });
                      }}
                    >
                      <option value="">
                        {isEn ? "-- Select production sector --" : "-- Chọn lĩnh vực sản xuất --"}
                      </option>
                      {sectors.map((s) => (
                        <option key={s.sector_id} value={s.sector_id}>
                          {s.sector_name} ({s.sector_code})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">{t("org_ext.tenants_label_tax")}</label>
                    <Input
                      placeholder={t("org_ext.tenants_ph_tax")}
                      value={tenantForm.tax_code}
                      onChange={(e) => setTenantForm({ ...tenantForm, tax_code: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">{t("org_ext.tenants_label_address")}</label>
                    <Input
                      placeholder={t("org_ext.tenants_ph_address")}
                      value={tenantForm.address}
                      onChange={(e) => setTenantForm({ ...tenantForm, address: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">{t("org_ext.tenants_label_scope")}</label>
                    <Input
                      placeholder={t("org_ext.tenants_ph_scope")}
                      value={tenantForm.iso_scope}
                      onChange={(e) => setTenantForm({ ...tenantForm, iso_scope: e.target.value })}
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="outline" size="sm" onClick={() => setTenantModalOpen(false)}>
                    {t("org_ext.tenants_btn_cancel")}
                  </Button>
                  <Button
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={async () => {
                      if (!tenantForm.tenant_code.trim() || !tenantForm.tenant_name.trim()) {
                        toast.error(t("org_ext.tenants_err_required"));
                        return;
                      }
                      try {
                        await api.post("/organization/tenants", {
                          ...tenantForm,
                          sector_id: tenantForm.sector_id || null,
                        });
                        toast.success(t("org_ext.tenants_toast_created"));
                        setTenantModalOpen(false);
                        setTenantForm({
                          tenant_code: "",
                          tenant_name: "",
                          sector_id: "",
                          tax_code: "",
                          address: "",
                          iso_scope: "",
                        });
                        fetchData();
                      } catch (err: any) {
                        toast.error(extractApiError(err, t("org_ext.tenants_err_create")));
                      }
                    }}
                  >
                    {t("org_ext.tenants_btn_submit_create")}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {assignAdminTenant && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 w-full max-w-md p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-base">
                    {t("org_ext.tenants_modal_assign_title", { code: assignAdminTenant.tenant_code })}
                  </h4>
                  <button onClick={() => setAssignAdminTenant(null)} className="text-slate-400 hover:text-slate-600">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="space-y-2 text-sm">
                  <label className="block text-xs font-medium">{t("org_ext.tenants_label_select_user")}</label>
                  <select
                    className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                    value={assignAdminUserId}
                    onChange={(e) => setAssignAdminUserId(e.target.value)}
                  >
                    <option value="">{t("org_ext.tenants_select_user_ph")}</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.username} ({u.full_name || u.email || u.role})
                      </option>
                    ))}
                  </select>
                </div>
                {(() => {
                  const assignedAdmins = users.filter(
                    (u) =>
                      u.tenant_id === assignAdminTenant.tenant_id &&
                      (u.role_code === "tenant_admin" || u.role_code === "ADMIN"),
                  );
                  return (
                    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-3 space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        {isEn
                          ? `Assigned Enterprise Admins (${assignedAdmins.length})`
                          : `Tài khoản đã gán Admin DN (${assignedAdmins.length})`}
                      </div>
                      {assignedAdmins.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          {isEn
                            ? "No accounts assigned as Enterprise Admin for this enterprise yet."
                            : "Chưa có tài khoản nào được gán làm Admin cho doanh nghiệp này."}
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-36 overflow-y-auto">
                          {assignedAdmins.map((ad) => (
                            <div
                              key={ad.id}
                              className="flex items-center justify-between gap-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                  {ad.name}
                                </span>{" "}
                                <span className="font-mono text-[11px] text-slate-500">
                                  @{ad.username}
                                </span>
                              </div>
                              <span className="shrink-0 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold">
                                {ad.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="outline" size="sm" onClick={() => setAssignAdminTenant(null)}>
                    {t("org_ext.tenants_btn_cancel")}
                  </Button>
                  <Button
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={async () => {
                      if (!assignAdminUserId) {
                        toast.error(t("org_ext.tenants_err_select_user"));
                        return;
                      }
                      try {
                        await api.post(`/organization/tenants/${assignAdminTenant.tenant_id}/admin`, {
                          user_id: assignAdminUserId,
                        });
                        toast.success(
                          t("org_ext.tenants_toast_assigned", { code: assignAdminTenant.tenant_code }),
                        );
                        setAssignAdminTenant(null);
                        fetchData();
                      } catch (err: any) {
                        toast.error(extractApiError(err, t("org_ext.tenants_err_assign")));
                      }
                    }}
                  >
                    {t("org_ext.tenants_btn_confirm_assign")}
                  </Button>
                </div>
              </div>
            </div>
          )}
          {/* Quản lý Danh mục Lĩnh vực sản xuất (Admin Tổng) */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isEn ? "Production Sectors Catalog (Platform Admin)" : "Danh mục Lĩnh vực Sản xuất (Admin Tổng)"}
                </h4>
                <p className="text-xs text-slate-500">
                  {isEn
                    ? "Manage food production sectors & default ISO 22000 scopes without hardcoding."
                    : "Quản lý danh mục lĩnh vực sản xuất và phạm vi ISO 22000 mặc định để tái sử dụng khi tạo doanh nghiệp mới."}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setEditingSector(null);
                  setSectorForm({
                    sector_code: "",
                    sector_name: "",
                    description: "",
                    default_iso_scope: "",
                  });
                  setSectorModalOpen(true);
                }}
                className="gap-1.5 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                {isEn ? "Add Sector" : "Thêm lĩnh vực"}
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {sectors.map((sec) => (
                <div
                  key={sec.sector_id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                        {sec.sector_code}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        <AutoText text={sec.sector_name} />
                      </span>
                    </div>
                    {sec.description && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        <AutoText text={sec.description} />
                      </p>
                    )}
                    {sec.default_iso_scope && (
                      <p className="text-[11px] text-slate-500 italic">
                        {isEn ? "Default scope:" : "Phạm vi mẫu:"} <AutoText text={sec.default_iso_scope} />
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSector(sec);
                        setSectorForm({
                          sector_code: sec.sector_code,
                          sector_name: sec.sector_name,
                          description: sec.description || "",
                          default_iso_scope: sec.default_iso_scope || "",
                        });
                        setSectorModalOpen(true);
                      }}
                      className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                      title={isEn ? "Edit" : "Sửa"}
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(isEn ? `Delete sector ${sec.sector_name}?` : `Xóa lĩnh vực ${sec.sector_name}?`)) return;
                        try {
                          await api.delete(`/organization/sectors/${sec.sector_id}`);
                          toast.success(isEn ? "Sector deleted" : "Đã xóa lĩnh vực sản xuất");
                          fetchData();
                        } catch (err: any) {
                          toast.error(extractApiError(err, isEn ? "Failed to delete sector" : "Không thể xóa lĩnh vực"));
                        }
                      }}
                      className="rounded p-1 text-slate-500 hover:bg-rose-100 hover:text-rose-700"
                      title={isEn ? "Delete" : "Xóa"}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {sectorModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 w-full max-w-md p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-base">
                    {editingSector
                      ? isEn ? "Edit Production Sector" : "Chỉnh sửa Lĩnh vực Sản xuất"
                      : isEn ? "Create Production Sector" : "Thêm Lĩnh vực Sản xuất Mới"}
                  </h4>
                  <button onClick={() => setSectorModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="space-y-3 text-sm">
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      {isEn ? "Sector Code *" : "Mã lĩnh vực *"}
                    </label>
                    <Input
                      disabled={!!editingSector}
                      placeholder="VD: SECTOR-DAIRY"
                      value={sectorForm.sector_code}
                      onChange={(e) => setSectorForm({ ...sectorForm, sector_code: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      {isEn ? "Sector Name *" : "Tên lĩnh vực *"}
                    </label>
                    <Input
                      placeholder="VD: Sữa & Đồ uống"
                      value={sectorForm.sector_name}
                      onChange={(e) => setSectorForm({ ...sectorForm, sector_name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      {isEn ? "Description" : "Mô tả ngắn"}
                    </label>
                    <Input
                      placeholder="VD: Chế biến sữa thanh trùng, tiệt trùng..."
                      value={sectorForm.description}
                      onChange={(e) => setSectorForm({ ...sectorForm, description: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      {isEn ? "Default ISO 22000 Scope" : "Phạm vi ISO 22000 mặc định"}
                    </label>
                    <Input
                      placeholder="VD: Sản xuất & đóng gói sản phẩm từ sữa"
                      value={sectorForm.default_iso_scope}
                      onChange={(e) => setSectorForm({ ...sectorForm, default_iso_scope: e.target.value })}
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="outline" size="sm" onClick={() => setSectorModalOpen(false)}>
                    {isEn ? "Cancel" : "Hủy"}
                  </Button>
                  <Button
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={async () => {
                      if (!sectorForm.sector_code.trim() || !sectorForm.sector_name.trim()) {
                        toast.error(isEn ? "Sector code and name are required." : "Vui lòng nhập mã và tên lĩnh vực.");
                        return;
                      }
                      try {
                        if (editingSector) {
                          await api.put(`/organization/sectors/${editingSector.sector_id}`, {
                            sector_name: sectorForm.sector_name.trim(),
                            description: sectorForm.description.trim() || null,
                            default_iso_scope: sectorForm.default_iso_scope.trim() || null,
                          });
                          toast.success(isEn ? "Sector updated" : "Đã cập nhật lĩnh vực sản xuất");
                        } else {
                          await api.post("/organization/sectors", {
                            sector_code: sectorForm.sector_code.trim(),
                            sector_name: sectorForm.sector_name.trim(),
                            description: sectorForm.description.trim() || null,
                            default_iso_scope: sectorForm.default_iso_scope.trim() || null,
                          });
                          toast.success(isEn ? "Sector created" : "Đã thêm lĩnh vực sản xuất mới");
                        }
                        setSectorModalOpen(false);
                        fetchData();
                      } catch (err: any) {
                        toast.error(extractApiError(err, isEn ? "Failed to save sector" : "Không thể lưu lĩnh vực"));
                      }
                    }}
                  >
                    {isEn ? "Save" : "Lưu"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 1: USERS */}
      {activeTab === "users" && (
        <div className="space-y-4">
          {isPlatformAdmin && tenants.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Building2 className="h-4 w-4 text-emerald-600" />
                <span>{t("org.filter_tenant_label")}</span>
              </div>
              <select
                value={userTenantFilter}
                onChange={(e) => {
                  setUserTenantFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value="ALL">{t("org.all_tenants", { count: users.length })}</option>
                <option value="PLATFORM">{t("org.platform_scope")}</option>
                {tenants.map((tn) => (
                  <option key={tn.tenant_id} value={tn.tenant_id}>
                    {tn.tenant_code} — {tn.tenant_name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <CrudTable
            title={t("org_ext.users_table_title")}
            fields={userFields}
            rows={paginatedUsers}
            onCreate={handleCreateUser}
            onUpdate={handleUpdateUser}
            onDelete={handleDeleteUser}
            onView={(row) => setViewingUser(row)}
            addLabel={t("org_ext.users_add_label")}
            canEdit={canEdit}
          />

          {/* Modal Xem chi tiết tài khoản (Eye icon) */}
          {viewingUser && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl max-w-lg w-full p-5 space-y-4 border border-slate-200 dark:border-slate-700">
                <div className="flex items-center justify-between border-b pb-3">
                  <div>
                    <h3 className="text-base font-bold text-foreground">{viewingUser.name}</h3>
                    <p className="text-xs font-mono text-muted-foreground">@{viewingUser.username}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewingUser(null)}
                    className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-muted-foreground block">{isEn ? "Role" : "Vai trò"}</span>
                    <span className="font-semibold text-foreground">
                      {(isEn
                        ? ({
                            platform_admin: "Platform Admin",
                            tenant_admin: "Enterprise Admin",
                            admin: "Enterprise Admin",
                            management: "Executive Management",
                            qa_lead: "QA / FSMS Team Lead",
                            qc: "QC Inspector",
                            operator: "Line Operator",
                            internal_auditor: "Internal Auditor",
                            trainer: "Training Coordinator",
                          } as Record<string, string>)
                        : ({
                            platform_admin: "Admin Tổng",
                            tenant_admin: "Admin Doanh nghiệp",
                            admin: "Admin Doanh nghiệp",
                            management: "Ban Giám Đốc",
                            qa_lead: "Trưởng nhóm ATTP / QA",
                            qc: "Nhân viên QC",
                            operator: "Nhân viên vận hành",
                            internal_auditor: "Đánh giá viên nội bộ",
                            trainer: "Phụ trách đào tạo",
                          } as Record<string, string>)
                      )[String(viewingUser.role_code || "").toLowerCase()] || viewingUser.role}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">{isEn ? "Status" : "Trạng thái"}</span>
                    <span className="font-semibold text-foreground">{viewingUser.status}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">{isEn ? "Department" : "Phòng ban"}</span>
                    <span className="font-semibold text-foreground">
                      {viewingUser.dept ? <AutoText text={viewingUser.dept} /> : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">{isEn ? "Enterprise" : "Doanh nghiệp"}</span>
                    <span className="font-semibold text-foreground">
                      {viewingUser.tenant_code ? (
                        <>
                          {viewingUser.tenant_code} — <AutoText text={viewingUser.tenant_name} />
                        </>
                      ) : (
                        isEn ? "Platform Administration" : "Quản trị Nền tảng"
                      )}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Email</span>
                    <span className="font-semibold text-foreground">{viewingUser.email || "—"}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">{isEn ? "Phone" : "Số điện thoại"}</span>
                    <span className="font-semibold text-foreground">{viewingUser.phone || "—"}</span>
                  </div>
                  <div className="col-span-2 pt-1 border-t">
                    <span className="text-muted-foreground block mb-1.5">
                      {isEn ? "Allowed Modules" : "Phân hệ được phép sử dụng"}
                    </span>
                    {Array.isArray(viewingUser.allowed_modules) && viewingUser.allowed_modules.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {viewingUser.allowed_modules.map((m: string) => (
                          <span
                            key={m}
                            className="inline-flex items-center rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold"
                          >
                            {m}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="inline-flex items-center rounded-md bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 text-[11px] font-semibold">
                        {isEn ? "Full access per default role" : "Toàn quyền theo vai trò mặc định"}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex justify-end pt-2">
                  <Button variant="outline" size="sm" onClick={() => setViewingUser(null)}>
                    {isEn ? "Close" : "Đóng"}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Phân trang */}
          <div className="flex flex-col items-center justify-between gap-4 rounded-xl border bg-card p-3 sm:flex-row">
            <div className="text-xs text-slate-700 font-medium">
              {t("org_ext.pagination_showing")} <b>{filteredUsers.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}</b> -{" "}
              <b>{Math.min(currentPage * pageSize, filteredUsers.length)}</b> {t("org_ext.pagination_of")}{" "}
              <b>{filteredUsers.length}</b> {t("org_ext.pagination_accounts")}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-700 font-bold">
                {t("org_ext.pagination_rows_per_page")}
              </span>
              <select
                className="h-8 rounded-md border border-slate-300 bg-white text-slate-900 font-semibold px-2 text-xs shadow-2xs"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
              </select>

              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="grid h-8 w-8 place-items-center rounded-md border bg-background hover:bg-muted disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs font-medium">
                {t("org_ext.pagination_page", { current: currentPage, total: totalPages })}
              </span>
              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="grid h-8 w-8 place-items-center rounded-md border bg-background hover:bg-muted disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DEPARTMENTS */}
      {activeTab === "depts" && (
        <div className="space-y-4">
          <CrudTable
            title={t("org_ext.depts_table_title")}
            fields={deptFields}
            rows={depts}
            onCreate={handleCreateDept}
            onUpdate={handleUpdateDept}
            onDelete={handleDeleteDept}
            addLabel={t("org_ext.depts_add_label")}
            canEdit={canEdit}
          />
        </div>
      )}

      {/* TAB: FOOD SAFETY TEAM (QĐ 02) */}
      {activeTab === "food_safety_team" && (
        <div className="space-y-4">
          {/* Decision header banner */}
          <div className="rounded-xl border border-emerald-200 bg-linear-to-r from-emerald-50 via-teal-50 to-white p-4 shadow-xs">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-xs font-bold text-white uppercase">
                    {t("org_ext.fst_banner_code")}
                  </span>
                  <span className="text-xs text-slate-500 font-medium">
                    {t("org_ext.fst_banner_meta")}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-1">
                  {t("org_ext.fst_banner_title")}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {t("org_ext.fst_banner_desc_prefix")}{" "}
                  <b>{t("org_ext.fst_banner_role_leader")}</b>,{" "}
                  <b>{t("org_ext.fst_banner_role_secretary")}</b>,{" "}
                  <b>{t("org_ext.fst_banner_role_member")}</b>.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handlePrintFSTDecision}
                  className="gap-1.5 text-slate-700 bg-white"
                >
                  <FileDown className="h-4 w-4" /> {t("org_ext.fst_btn_export")}
                </Button>
                {canEdit && (
                  <Button
                    size="sm"
                    onClick={openNewFst}
                    className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <Plus className="h-4 w-4" /> {t("org_ext.fst_btn_add")}
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Filter & Search */}
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-slate-50 p-3 rounded-lg border border-slate-200">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder={t("org_ext.fst_search_ph")}
                value={fstSearch}
                onChange={(e) => setFstSearch(e.target.value)}
                className="pl-9 h-9 bg-white"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
              {(["ALL", "Đội trưởng", "Đội phó", "Thư ký", "Đội viên"] as const).map((r) => (
                <Button
                  key={r}
                  variant={fstRoleFilter === r ? "default" : "outline"}
                  size="sm"
                  onClick={() => setFstRoleFilter(r)}
                  className={fstRoleFilter === r ? "bg-emerald-600 text-white" : ""}
                >
                  {r === "ALL"
                    ? t("org_ext.fst_filter_all")
                    : r === "Đội trưởng"
                      ? t("org_ext.fst_role_leader")
                      : r === "Đội phó"
                        ? t("org_ext.fst_role_vice")
                        : r === "Thư ký"
                          ? t("org_ext.fst_role_secretary")
                          : t("org_ext.fst_role_member")}
                </Button>
              ))}
            </div>
          </div>

          {fstMembers.length === 0 ? (
            <EmptyState
              loading={loading && fstMembers.length === 0}
              icon={ShieldCheck}
              title={t("org_ext.fst_empty_title")}
              description={t("org_ext.fst_empty_desc")}
              actionLabel={t("org_ext.fst_empty_action")}
              onAction={openNewFst}
              onOpenGuide={() => setShowGuide(true)}
            />
          ) : (
            /* Members Table */
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 w-12 text-center">{t("org_ext.fst_col_no")}</th>
                    <th className="py-3 px-4">{t("org_ext.fst_col_name")}</th>
                    <th className="py-3 px-4 text-center">{t("org_ext.fst_col_role")}</th>
                    <th className="py-3 px-4">{t("org_ext.fst_col_position")}</th>
                    <th className="py-3 px-4">{t("org_ext.fst_col_qual")}</th>
                    <th className="py-3 px-4">{t("org_ext.fst_col_resp")}</th>
                    <th className="py-3 px-4">{t("org_ext.fst_col_contact")}</th>
                    <th className="py-3 px-4 text-center">{t("org_ext.fst_col_status")}</th>
                    <th className="py-3 px-4 text-right">{t("org_ext.fst_col_actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fstMembers
                    .filter((m) => {
                      const matchSearch =
                        !fstSearch ||
                        m.full_name.toLowerCase().includes(fstSearch.toLowerCase()) ||
                        m.department.toLowerCase().includes(fstSearch.toLowerCase()) ||
                        (m.responsibilities &&
                          m.responsibilities.toLowerCase().includes(fstSearch.toLowerCase()));
                      const matchRole = fstRoleFilter === "ALL" || m.role === fstRoleFilter;
                      return matchSearch && matchRole;
                    })
                    .map((m, idx) => (
                      <tr key={m.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-3 px-4 text-center text-xs text-slate-500">{idx + 1}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{m.full_name}</td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                              m.role === "Đội trưởng"
                                ? "bg-rose-100 text-rose-800 border-rose-200"
                                : m.role === "Đội phó"
                                  ? "bg-amber-100 text-amber-800 border-amber-200"
                                  : m.role === "Thư ký"
                                    ? "bg-purple-100 text-purple-800 border-purple-200"
                                    : "bg-blue-100 text-blue-800 border-blue-200"
                            }`}
                          >
                            {m.role === "Đội trưởng"
                              ? t("org_ext.fst_role_leader")
                              : m.role === "Đội phó"
                                ? t("org_ext.fst_role_vice")
                                : m.role === "Thư ký"
                                  ? t("org_ext.fst_role_secretary")
                                  : t("org_ext.fst_role_member")}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-800">{m.job_title}</div>
                          <div className="text-xs text-slate-500">{m.department}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {m.qualification || "--"}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 max-w-xs">
                          {m.responsibilities || "--"}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500">
                          {m.phone && <div>📞 {m.phone}</div>}
                          {m.email && <div>✉️ {m.email}</div>}
                          {!m.phone && !m.email && "--"}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                              m.status === "ACTIVE"
                                ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                : "bg-slate-100 text-slate-600 border border-slate-200"
                            }`}
                          >
                            {m.status === "ACTIVE"
                              ? t("org_ext.fst_status_active")
                              : t("org_ext.fst_status_inactive")}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {canEdit && (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-slate-600"
                                onClick={() => openEditFst(m)}
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-rose-600"
                                onClick={() => handleDeleteFst(m.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: INTERESTED PARTIES */}
      {activeTab === "parties" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-slate-50 p-3 rounded-lg border border-slate-200">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder={t("org_ext.parties_search_ph")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-9 bg-white"
              />
            </div>
            <div className="flex items-center gap-1.5 w-full sm:w-auto">
              <Button
                variant={partyTypeFilter === "ALL" ? "default" : "outline"}
                size="sm"
                onClick={() => setPartyTypeFilter("ALL")}
                className={partyTypeFilter === "ALL" ? "bg-emerald-600 text-white" : ""}
              >
                {t("org_ext.parties_filter_all")}
              </Button>
              <Button
                variant={partyTypeFilter === "INTERNAL" ? "default" : "outline"}
                size="sm"
                onClick={() => setPartyTypeFilter("INTERNAL")}
                className={partyTypeFilter === "INTERNAL" ? "bg-emerald-600 text-white" : ""}
              >
                {t("org_ext.parties_filter_internal")}
              </Button>
              <Button
                variant={partyTypeFilter === "EXTERNAL" ? "default" : "outline"}
                size="sm"
                onClick={() => setPartyTypeFilter("EXTERNAL")}
                className={partyTypeFilter === "EXTERNAL" ? "bg-emerald-600 text-white" : ""}
              >
                {t("org_ext.parties_filter_external")}
              </Button>
            </div>
          </div>

          {parties.length === 0 ? (
            <EmptyState
              loading={loading && parties.length === 0}
              icon={Globe}
              title={t("org_ext.parties_empty_title")}
              description={t("org_ext.parties_empty_desc")}
              actionLabel={t("org_ext.parties_empty_action")}
              onAction={openNewParty}
              onOpenGuide={() => setShowGuide(true)}
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">{t("org_ext.parties_col_name")}</th>
                    <th className="py-3 px-4">{t("org_ext.parties_col_type")}</th>
                    <th className="py-3 px-4">{t("org_ext.parties_col_needs")}</th>
                    <th className="py-3 px-4">{t("org_ext.parties_col_statutory")}</th>
                    <th className="py-3 px-4">{t("org_ext.parties_col_method")}</th>
                    <th className="py-3 px-4">{t("org_ext.parties_col_owner")}</th>
                    <th className="py-3 px-4 text-right">{t("org_ext.parties_col_actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parties
                    .filter((p) => {
                      const matchesType =
                        partyTypeFilter === "ALL" || p.party_type === partyTypeFilter;
                      const q = searchQuery.toLowerCase();
                      const matchesQ =
                        !searchQuery ||
                        p.party_name.toLowerCase().includes(q) ||
                        p.needs_and_expectations.toLowerCase().includes(q) ||
                        (p.statutory_requirements &&
                          p.statutory_requirements.toLowerCase().includes(q));
                      return matchesType && matchesQ;
                    })
                    .map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-bold text-slate-900 max-w-xs">
                          {p.party_name}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                              p.party_type === "INTERNAL"
                                ? "bg-blue-50 text-blue-700 border border-blue-200"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            }`}
                          >
                            {p.party_type === "INTERNAL"
                              ? t("org_ext.parties_type_internal")
                              : t("org_ext.parties_type_external")}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 max-w-sm">
                          {p.needs_and_expectations}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 font-mono max-w-xs">
                          {p.statutory_requirements || "--"}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          <div>{p.monitoring_method || "--"}</div>
                          <span className="text-[11px] font-semibold text-emerald-700">
                            ({p.review_frequency})
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-slate-700">
                          {p.responsible_role}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {canEdit && (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-slate-600"
                                onClick={() => openEditParty(p)}
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-rose-600"
                                onClick={() => handleDeleteParty(p.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: CONTEXT RISKS */}
      {activeTab === "risks" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-slate-50 p-3 rounded-lg border border-slate-200">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder={t("org_ext.risks_search_ph")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-9 bg-white"
              />
            </div>
            <div className="flex items-center gap-1.5 w-full sm:w-auto">
              <Button
                variant={riskCategoryFilter === "ALL" ? "default" : "outline"}
                size="sm"
                onClick={() => setRiskCategoryFilter("ALL")}
                className={riskCategoryFilter === "ALL" ? "bg-emerald-600 text-white" : ""}
              >
                {t("org_ext.risks_filter_all")}
              </Button>
              <Button
                variant={riskCategoryFilter === "INTERNAL" ? "default" : "outline"}
                size="sm"
                onClick={() => setRiskCategoryFilter("INTERNAL")}
                className={riskCategoryFilter === "INTERNAL" ? "bg-emerald-600 text-white" : ""}
              >
                {t("org_ext.risks_filter_internal")}
              </Button>
              <Button
                variant={riskCategoryFilter === "EXTERNAL" ? "default" : "outline"}
                size="sm"
                onClick={() => setRiskCategoryFilter("EXTERNAL")}
                className={riskCategoryFilter === "EXTERNAL" ? "bg-emerald-600 text-white" : ""}
              >
                {t("org_ext.risks_filter_external")}
              </Button>
            </div>
          </div>

          {risks.length === 0 ? (
            <EmptyState
              loading={loading && risks.length === 0}
              icon={Target}
              title={t("org_ext.risks_empty_title")}
              description={t("org_ext.risks_empty_desc")}
              actionLabel={t("org_ext.risks_empty_action")}
              onAction={openNewRisk}
              onOpenGuide={() => setShowGuide(true)}
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-3">{t("org_ext.risks_col_code")}</th>
                    <th className="py-3 px-3">{t("org_ext.risks_col_context")}</th>
                    <th className="py-3 px-3">{t("org_ext.risks_col_issue")}</th>
                    <th className="py-3 px-3">{t("org_ext.risks_col_opp")}</th>
                    <th className="py-3 px-3 text-center">{t("org_ext.risks_col_matrix")}</th>
                    <th className="py-3 px-3">{t("org_ext.risks_col_strategy")}</th>
                    <th className="py-3 px-3">{t("org_ext.risks_col_plan")}</th>
                    <th className="py-3 px-3 text-center">{t("org_ext.risks_col_residual")}</th>
                    <th className="py-3 px-3 text-right">{t("org_ext.risks_col_actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {risks
                    .filter((r) => {
                      const matchesCat =
                        riskCategoryFilter === "ALL" || r.issue_category === riskCategoryFilter;
                      const q = searchQuery.toLowerCase();
                      const matchesQ =
                        !searchQuery ||
                        r.code.toLowerCase().includes(q) ||
                        r.issue_description.toLowerCase().includes(q) ||
                        r.risk_description.toLowerCase().includes(q) ||
                        r.action_plan.toLowerCase().includes(q);
                      return matchesCat && matchesQ;
                    })
                    .map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3 font-mono font-bold text-slate-800">{r.code}</td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              r.issue_category === "INTERNAL"
                                ? "bg-blue-50 text-blue-700 border border-blue-200"
                                : "bg-purple-50 text-purple-700 border border-purple-200"
                            }`}
                          >
                            {r.issue_category === "INTERNAL"
                              ? t("org_ext.parties_type_internal")
                              : t("org_ext.parties_type_external")}
                          </span>
                        </td>
                        <td className="py-3 px-3 max-w-xs">
                          <div className="font-semibold text-slate-900 text-xs">
                            {r.issue_description}
                          </div>
                          <div className="text-xs text-rose-700 mt-0.5">
                            {t("org_ext.risks_risk_prefix")} {r.risk_description}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs text-emerald-800 max-w-xs">
                          {r.opportunity_description || "--"}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="text-xs font-semibold">
                            {r.likelihood} × {r.severity}
                          </div>
                          <div className="mt-0.5">{getContextRiskBadge(r.risk_score, t)}</div>
                        </td>
                        <td className="py-3 px-3 text-xs font-bold text-slate-700">
                          {r.treatment_strategy}
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-700 max-w-sm">
                          <div>{r.action_plan}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {t("org_ext.risks_due_prefix")}{" "}
                            <strong>{r.target_date || "--"}</strong> ·{" "}
                            {t("org_ext.risks_owner_prefix")}{" "}
                            <strong>{r.responsible_role}</strong>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center text-xs">
                          {r.residual_risk_score ? (
                            <span className="font-bold text-emerald-700">
                              {r.residual_likelihood}×{r.residual_severity} ={" "}
                              {r.residual_risk_score}
                            </span>
                          ) : (
                            "--"
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          {canEdit && (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-slate-600"
                                onClick={() => openEditRisk(r)}
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-rose-600"
                                onClick={() => handleDeleteRisk(r.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: COMMUNICATIONS LOG */}
      {activeTab === "communications" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-slate-50 p-3 rounded-lg border border-slate-200">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder={t("org_ext.comm_search_ph")}
                value={commSearch}
                onChange={(e) => setCommSearch(e.target.value)}
                className="pl-9 h-9 bg-white"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
              <div className="flex items-center gap-1 border-r pr-2">
                {(["ALL", "INTERNAL", "EXTERNAL"] as const).map((d) => (
                  <Button
                    key={d}
                    variant={commDirectionFilter === d ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCommDirectionFilter(d)}
                    className={commDirectionFilter === d ? "bg-emerald-600 text-white" : ""}
                  >
                    {d === "ALL"
                      ? t("org_ext.comm_dir_all")
                      : d === "INTERNAL"
                        ? t("org_ext.comm_dir_internal")
                        : t("org_ext.comm_dir_external")}
                  </Button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                {(["ALL", "OPEN", "IN_PROGRESS", "CLOSED"] as const).map((s) => (
                  <Button
                    key={s}
                    variant={commStatusFilter === s ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCommStatusFilter(s)}
                    className={commStatusFilter === s ? "bg-emerald-600 text-white" : ""}
                  >
                    {s === "ALL"
                      ? t("org_ext.comm_status_all")
                      : s === "OPEN"
                        ? t("org_ext.comm_status_open")
                        : s === "IN_PROGRESS"
                          ? t("org_ext.comm_status_in_progress")
                          : t("org_ext.comm_status_closed")}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          {communications.length === 0 ? (
            <EmptyState
              loading={loading && communications.length === 0}
              icon={MessageSquare}
              title={t("org_ext.comm_empty_title")}
              description={t("org_ext.comm_empty_desc")}
              actionLabel={t("org_ext.comm_empty_action")}
              onAction={openNewComm}
              onOpenGuide={() => setShowGuide(true)}
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 w-12 text-center">{t("org_ext.comm_col_no")}</th>
                    <th className="py-3 px-4">{t("org_ext.comm_col_code_date")}</th>
                    <th className="py-3 px-4 text-center">{t("org_ext.comm_col_dir_type")}</th>
                    <th className="py-3 px-4">{t("org_ext.comm_col_party")}</th>
                    <th className="py-3 px-4">{t("org_ext.comm_col_subject")}</th>
                    <th className="py-3 px-4 text-center">{t("org_ext.comm_col_method")}</th>
                    <th className="py-3 px-4">{t("org_ext.comm_col_response")}</th>
                    <th className="py-3 px-4 text-center">{t("org_ext.comm_col_status")}</th>
                    <th className="py-3 px-4 text-right">{t("org_ext.comm_col_actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {communications
                    .filter((c) => {
                      const q = commSearch.toLowerCase();
                      const matchQ =
                        !commSearch ||
                        c.comm_code.toLowerCase().includes(q) ||
                        c.subject.toLowerCase().includes(q) ||
                        c.party_name.toLowerCase().includes(q) ||
                        c.content.toLowerCase().includes(q) ||
                        (c.contact_person && c.contact_person.toLowerCase().includes(q));
                      const matchDir =
                        commDirectionFilter === "ALL" || c.direction === commDirectionFilter;
                      const matchStatus =
                        commStatusFilter === "ALL" || c.status === commStatusFilter;
                      return matchQ && matchDir && matchStatus;
                    })
                    .map((c, idx) => (
                      <tr key={c.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-3 px-4 text-center text-xs text-slate-500">{idx + 1}</td>
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-slate-900 text-xs">
                            {c.comm_code}
                          </div>
                          <div className="text-xs text-slate-500">{c.comm_date}</div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                              c.direction === "INTERNAL"
                                ? "bg-blue-50 text-blue-700 border-blue-200"
                                : "bg-purple-50 text-purple-700 border-purple-200"
                            }`}
                          >
                            {c.direction === "INTERNAL"
                              ? t("org_ext.comm_dir_internal")
                              : t("org_ext.comm_dir_external")}
                          </span>
                          <div className="text-[10px] text-slate-500 mt-0.5 uppercase font-medium">
                            {c.party_type}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{c.party_name}</div>
                          {(c.contact_person || c.contact_info) && (
                            <div className="text-xs text-slate-500">
                              {c.contact_person} {c.contact_info ? `(${c.contact_info})` : ""}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="font-medium text-slate-900 text-xs">{c.subject}</div>
                          <div className="text-xs text-slate-600 whitespace-normal mt-0.5">
                            {c.content}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center text-xs font-medium text-slate-700">
                          <span className="inline-block bg-slate-100 px-2 py-0.5 rounded border border-slate-200 text-[11px]">
                            {c.method}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs max-w-xs">
                          {c.response_content ? (
                            <div className="text-emerald-700">
                              <span className="font-semibold">{t("org_ext.comm_response_prefix")}</span>{" "}
                              {c.response_content}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">
                              {t("org_ext.comm_no_response")}
                            </span>
                          )}
                          {c.action_required && (
                            <div className="mt-1 text-rose-700 font-semibold flex items-center gap-1">
                              <AlertTriangle className="h-3 w-3 inline" />
                              {c.action_details || t("org_ext.comm_action_needed")}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                              c.status === "CLOSED"
                                ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                : c.status === "IN_PROGRESS"
                                  ? "bg-amber-100 text-amber-800 border border-amber-200"
                                  : "bg-blue-100 text-blue-800 border border-blue-200"
                            }`}
                          >
                            {c.status === "CLOSED"
                              ? t("org_ext.comm_status_closed")
                              : c.status === "IN_PROGRESS"
                                ? t("org_ext.comm_status_in_progress")
                                : t("org_ext.comm_status_open")}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {canEdit && (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-slate-600"
                                onClick={() => openEditComm(c)}
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-rose-600"
                                onClick={() => handleDeleteComm(c.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MODAL: ADD/EDIT INTERESTED PARTY */}
      {partyModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg text-slate-900">
                {editingParty ? t("org_ext.party_modal_edit") : t("org_ext.party_modal_add")}
              </h3>
              <button
                onClick={() => setPartyModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveParty} className="space-y-3.5 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.party_label_type")}
                  </label>
                  <select
                    className="w-full border rounded-md p-2 bg-white text-sm"
                    value={partyForm.party_type}
                    onChange={(e) => setPartyForm({ ...partyForm, party_type: e.target.value })}
                  >
                    <option value="EXTERNAL">{t("org_ext.party_opt_external")}</option>
                    <option value="INTERNAL">{t("org_ext.party_opt_internal")}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.party_label_freq")}
                  </label>
                  <select
                    className="w-full border rounded-md p-2 bg-white text-sm"
                    value={partyForm.review_frequency}
                    onChange={(e) =>
                      setPartyForm({ ...partyForm, review_frequency: e.target.value })
                    }
                  >
                    <option value="Hàng quý">{t("org_ext.party_freq_quarterly")}</option>
                    <option value="6 tháng/lần">{t("org_ext.party_freq_semiannual")}</option>
                    <option value="Hàng năm">{t("org_ext.party_freq_annual")}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("org_ext.party_label_name")}
                </label>
                <Input
                  required
                  placeholder={t("org_ext.party_ph_name")}
                  value={partyForm.party_name}
                  onChange={(e) => setPartyForm({ ...partyForm, party_name: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("org_ext.party_label_needs")}
                </label>
                <textarea
                  required
                  rows={3}
                  className="w-full border rounded-md p-2 text-xs"
                  placeholder={t("org_ext.party_ph_needs")}
                  value={partyForm.needs_and_expectations}
                  onChange={(e) =>
                    setPartyForm({ ...partyForm, needs_and_expectations: e.target.value })
                  }
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("org_ext.party_label_statutory")}
                </label>
                <Input
                  placeholder={t("org_ext.party_ph_statutory")}
                  value={partyForm.statutory_requirements}
                  onChange={(e) =>
                    setPartyForm({ ...partyForm, statutory_requirements: e.target.value })
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.party_label_method")}
                  </label>
                  <Input
                    placeholder={t("org_ext.party_ph_method")}
                    value={partyForm.monitoring_method}
                    onChange={(e) =>
                      setPartyForm({ ...partyForm, monitoring_method: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.party_label_owner")}
                  </label>
                  <Input
                    placeholder={t("org_ext.party_ph_owner")}
                    value={partyForm.responsible_role}
                    onChange={(e) =>
                      setPartyForm({ ...partyForm, responsible_role: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <Button type="button" variant="outline" onClick={() => setPartyModalOpen(false)}>
                  {t("org_ext.btn_cancel")}
                </Button>
                <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700">
                  {t("org_ext.party_btn_save")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD/EDIT CONTEXT RISK */}
      {riskModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg text-slate-900">
                {editingRisk ? t("org_ext.risk_modal_edit") : t("org_ext.risk_modal_add")}
              </h3>
              <button
                onClick={() => setRiskModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRisk} className="space-y-3.5 text-sm">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.risk_label_code")}
                  </label>
                  <Input
                    required
                    placeholder="CR-01"
                    value={riskForm.code}
                    onChange={(e) => setRiskForm({ ...riskForm, code: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.risk_label_cat")}
                  </label>
                  <select
                    className="w-full border rounded-md p-2 bg-white text-sm"
                    value={riskForm.issue_category}
                    onChange={(e) => setRiskForm({ ...riskForm, issue_category: e.target.value })}
                  >
                    <option value="EXTERNAL">{t("org_ext.risk_opt_external")}</option>
                    <option value="INTERNAL">{t("org_ext.risk_opt_internal")}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.risk_label_strategy")}
                  </label>
                  <select
                    className="w-full border rounded-md p-2 bg-white text-sm"
                    value={riskForm.treatment_strategy}
                    onChange={(e) =>
                      setRiskForm({ ...riskForm, treatment_strategy: e.target.value })
                    }
                  >
                    <option value="MITIGATE">{t("org_ext.risk_strat_mitigate")}</option>
                    <option value="ACCEPT">{t("org_ext.risk_strat_accept")}</option>
                    <option value="AVOID">{t("org_ext.risk_strat_avoid")}</option>
                    <option value="TRANSFER">{t("org_ext.risk_strat_transfer")}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("org_ext.risk_label_issue")}
                </label>
                <Input
                  required
                  placeholder={t("org_ext.risk_ph_issue")}
                  value={riskForm.issue_description}
                  onChange={(e) => setRiskForm({ ...riskForm, issue_description: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.risk_label_desc")}
                  </label>
                  <textarea
                    required
                    rows={2}
                    className="w-full border rounded-md p-2 text-xs"
                    placeholder={t("org_ext.risk_ph_desc")}
                    value={riskForm.risk_description}
                    onChange={(e) => setRiskForm({ ...riskForm, risk_description: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.risk_label_opp")}
                  </label>
                  <textarea
                    rows={2}
                    className="w-full border rounded-md p-2 text-xs"
                    placeholder={t("org_ext.risk_ph_opp")}
                    value={riskForm.opportunity_description}
                    onChange={(e) =>
                      setRiskForm({ ...riskForm, opportunity_description: e.target.value })
                    }
                  />
                </div>
              </div>

              {/* Ma trận L x S */}
              <div className="p-3 bg-slate-50 border rounded-lg">
                <div className="text-xs font-bold text-slate-700 mb-2">
                  {t("org_ext.risk_matrix_title")}
                </div>
                <div className="grid grid-cols-3 gap-3 items-center">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      {t("org_ext.risk_label_l")}
                    </label>
                    <select
                      className="w-full border rounded p-1.5 bg-white text-xs"
                      value={riskForm.likelihood}
                      onChange={(e) =>
                        setRiskForm({ ...riskForm, likelihood: Number(e.target.value) })
                      }
                    >
                      <option value={1}>{t("org_ext.risk_l_1")}</option>
                      <option value={2}>{t("org_ext.risk_l_2")}</option>
                      <option value={3}>{t("org_ext.risk_l_3")}</option>
                      <option value={4}>{t("org_ext.risk_l_4")}</option>
                      <option value={5}>{t("org_ext.risk_l_5")}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      {t("org_ext.risk_label_s")}
                    </label>
                    <select
                      className="w-full border rounded p-1.5 bg-white text-xs"
                      value={riskForm.severity}
                      onChange={(e) =>
                        setRiskForm({ ...riskForm, severity: Number(e.target.value) })
                      }
                    >
                      <option value={1}>{t("org_ext.risk_s_1")}</option>
                      <option value={2}>{t("org_ext.risk_s_2")}</option>
                      <option value={3}>{t("org_ext.risk_s_3")}</option>
                      <option value={4}>{t("org_ext.risk_s_4")}</option>
                      <option value={5}>{t("org_ext.risk_s_5")}</option>
                    </select>
                  </div>
                  <div className="text-center">
                    <div className="text-[11px] text-slate-500 font-medium">
                      {t("org_ext.risk_score_label")}
                    </div>
                    <div className="mt-1">
                      {getContextRiskBadge(riskForm.likelihood * riskForm.severity, t)}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("org_ext.risk_label_plan")}
                </label>
                <textarea
                  required
                  rows={3}
                  className="w-full border rounded-md p-2 text-xs"
                  placeholder={t("org_ext.risk_ph_plan")}
                  value={riskForm.action_plan}
                  onChange={(e) => setRiskForm({ ...riskForm, action_plan: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.risk_label_owner")}
                  </label>
                  <Input
                    value={riskForm.responsible_role}
                    onChange={(e) => setRiskForm({ ...riskForm, responsible_role: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.risk_label_due")}
                  </label>
                  <Input
                    type="date"
                    value={riskForm.target_date}
                    onChange={(e) => setRiskForm({ ...riskForm, target_date: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 p-3 bg-emerald-50/50 border border-emerald-100 rounded-lg">
                <div>
                  <label className="block text-[11px] text-emerald-800 mb-1 font-semibold">
                    {t("org_ext.risk_label_res_l")}
                  </label>
                  <select
                    className="w-full border rounded p-1.5 bg-white text-xs"
                    value={riskForm.residual_likelihood}
                    onChange={(e) =>
                      setRiskForm({ ...riskForm, residual_likelihood: Number(e.target.value) })
                    }
                  >
                    <option value={1}>{t("org_ext.risk_l_1")}</option>
                    <option value={2}>{t("org_ext.risk_l_2")}</option>
                    <option value={3}>{t("org_ext.risk_l_3")}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-emerald-800 mb-1 font-semibold">
                    {t("org_ext.risk_label_res_s")}
                  </label>
                  <select
                    className="w-full border rounded p-1.5 bg-white text-xs"
                    value={riskForm.residual_severity}
                    onChange={(e) =>
                      setRiskForm({ ...riskForm, residual_severity: Number(e.target.value) })
                    }
                  >
                    <option value={1}>{t("org_ext.risk_s_1")}</option>
                    <option value={2}>{t("org_ext.risk_s_2")}</option>
                    <option value={3}>{t("org_ext.risk_s_3")}</option>
                  </select>
                </div>
                <div className="text-center pt-2">
                  <div className="text-[11px] text-emerald-800 font-semibold">
                    {t("org_ext.risk_res_score_label")}
                  </div>
                  <div className="font-bold text-emerald-700 mt-1">
                    {t("org_ext.risk_res_points", {
                      score: riskForm.residual_likelihood * riskForm.residual_severity,
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <Button type="button" variant="outline" onClick={() => setRiskModalOpen(false)}>
                  {t("org_ext.btn_cancel")}
                </Button>
                <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700">
                  {t("org_ext.risk_btn_save")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD/EDIT COMMUNICATIONS LOG */}
      {commModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg text-slate-900">
                {editingComm ? t("org_ext.comm_modal_edit") : t("org_ext.comm_modal_add")}
              </h3>
              <button
                onClick={() => setCommModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveComm} className="space-y-3.5 text-sm">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.comm_label_code")}
                  </label>
                  <Input
                    required
                    value={commForm.comm_code}
                    onChange={(e) => setCommForm({ ...commForm, comm_code: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.comm_label_dir")}
                  </label>
                  <select
                    className="w-full border rounded-md p-2 bg-white text-sm"
                    value={commForm.direction}
                    onChange={(e) => setCommForm({ ...commForm, direction: e.target.value })}
                  >
                    <option value="EXTERNAL">{t("org_ext.comm_opt_dir_ext")}</option>
                    <option value="INTERNAL">{t("org_ext.comm_opt_dir_int")}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.comm_label_party_type")}
                  </label>
                  <select
                    className="w-full border rounded-md p-2 bg-white text-sm"
                    value={commForm.party_type}
                    onChange={(e) => setCommForm({ ...commForm, party_type: e.target.value })}
                  >
                    <option value="CUSTOMER">{t("org_ext.comm_opt_customer")}</option>
                    <option value="SUPPLIER">{t("org_ext.comm_opt_supplier")}</option>
                    <option value="AUTHORITY">{t("org_ext.comm_opt_authority")}</option>
                    <option value="EMPLOYEE">{t("org_ext.comm_opt_employee")}</option>
                    <option value="COMMUNITY">{t("org_ext.comm_opt_community")}</option>
                    <option value="OTHER">{t("org_ext.comm_opt_other")}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.comm_label_party_name")}
                  </label>
                  <Input
                    required
                    placeholder={t("org_ext.comm_ph_party_name")}
                    value={commForm.party_name}
                    onChange={(e) => setCommForm({ ...commForm, party_name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.comm_label_contact")}
                  </label>
                  <Input
                    placeholder={t("org_ext.comm_ph_contact")}
                    value={commForm.contact_person}
                    onChange={(e) => setCommForm({ ...commForm, contact_person: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("org_ext.comm_label_subject")}
                </label>
                <Input
                  required
                  placeholder={t("org_ext.comm_ph_subject")}
                  value={commForm.subject}
                  onChange={(e) => setCommForm({ ...commForm, subject: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("org_ext.comm_label_content")}
                </label>
                <textarea
                  required
                  rows={3}
                  className="w-full border rounded-md p-2 text-xs"
                  placeholder={t("org_ext.comm_ph_content")}
                  value={commForm.content}
                  onChange={(e) => setCommForm({ ...commForm, content: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.comm_label_method")}
                  </label>
                  <select
                    className="w-full border rounded-md p-2 bg-white text-sm"
                    value={commForm.method}
                    onChange={(e) => setCommForm({ ...commForm, method: e.target.value })}
                  >
                    <option value="EMAIL">{t("org_ext.comm_opt_email")}</option>
                    <option value="DISPATCH">{t("org_ext.comm_opt_dispatch")}</option>
                    <option value="MEETING">{t("org_ext.comm_opt_meeting")}</option>
                    <option value="HOTLINE">{t("org_ext.comm_opt_hotline")}</option>
                    <option value="INSPECTION">{t("org_ext.comm_opt_inspection")}</option>
                    <option value="NOTICE">{t("org_ext.comm_opt_notice")}</option>
                    <option value="OTHER">{t("org_ext.comm_opt_other_method")}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.comm_label_date")}
                  </label>
                  <Input
                    type="date"
                    required
                    value={commForm.comm_date}
                    onChange={(e) => setCommForm({ ...commForm, comm_date: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.comm_label_owner")}
                  </label>
                  <Input
                    required
                    value={commForm.responsible_person}
                    onChange={(e) =>
                      setCommForm({ ...commForm, responsible_person: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="p-3 bg-slate-50 border rounded-lg space-y-3">
                <div className="font-semibold text-xs text-slate-700">
                  {t("org_ext.comm_section_response")}
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t("org_ext.comm_label_resp_content")}
                    </label>
                    <textarea
                      rows={2}
                      className="w-full border rounded-md p-2 text-xs bg-white"
                      placeholder={t("org_ext.comm_ph_resp_content")}
                      value={commForm.response_content}
                      onChange={(e) =>
                        setCommForm({ ...commForm, response_content: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t("org_ext.comm_label_resp_date")}
                    </label>
                    <Input
                      type="date"
                      value={commForm.response_date}
                      onChange={(e) => setCommForm({ ...commForm, response_date: e.target.value })}
                      className="bg-white"
                    />
                    <div className="mt-3">
                      <label className="flex items-center gap-2 text-xs font-semibold text-rose-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={commForm.action_required}
                          onChange={(e) =>
                            setCommForm({ ...commForm, action_required: e.target.checked })
                          }
                          className="rounded border-slate-300 text-rose-600 h-4 w-4"
                        />
                        {t("org_ext.comm_label_action_req")}
                      </label>
                    </div>
                  </div>
                </div>

                {commForm.action_required && (
                  <div>
                    <label className="block text-xs font-semibold text-rose-800 mb-1">
                      {t("org_ext.comm_label_action_details")}
                    </label>
                    <Input
                      placeholder={t("org_ext.comm_ph_action_details")}
                      value={commForm.action_details}
                      onChange={(e) => setCommForm({ ...commForm, action_details: e.target.value })}
                      className="bg-white border-rose-200"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.comm_label_status")}
                  </label>
                  <select
                    className="w-full border rounded-md p-2 bg-white text-sm"
                    value={commForm.status}
                    onChange={(e) => setCommForm({ ...commForm, status: e.target.value })}
                  >
                    <option value="OPEN">{t("org_ext.comm_opt_open")}</option>
                    <option value="IN_PROGRESS">{t("org_ext.comm_opt_in_progress")}</option>
                    <option value="CLOSED">{t("org_ext.comm_opt_closed")}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.comm_label_notes")}
                  </label>
                  <Input
                    placeholder={t("org_ext.comm_ph_notes")}
                    value={commForm.notes}
                    onChange={(e) => setCommForm({ ...commForm, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <Button type="button" variant="outline" onClick={() => setCommModalOpen(false)}>
                  {t("org_ext.btn_cancel")}
                </Button>
                <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white">
                  {t("org_ext.comm_btn_save")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD/EDIT FOOD SAFETY TEAM MEMBER */}
      {fstModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-bold text-lg text-slate-900">
                  {editingFst ? t("org_ext.fst_modal_edit") : t("org_ext.fst_modal_add")}
                </h3>
                <p className="text-xs text-slate-500">{t("org_ext.fst_modal_sub")}</p>
              </div>
              <button
                onClick={() => setFstModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveFst} className="space-y-3.5 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("org_ext.fst_label_name")}
                </label>
                <Input
                  required
                  placeholder={t("org_ext.fst_ph_name")}
                  value={fstForm.full_name}
                  onChange={(e) => setFstForm({ ...fstForm, full_name: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.fst_label_role")}
                  </label>
                  <select
                    className="w-full border rounded-md p-2 bg-white text-sm font-semibold"
                    value={fstForm.role}
                    onChange={(e) => setFstForm({ ...fstForm, role: e.target.value })}
                  >
                    <option value="Đội trưởng">{t("org_ext.fst_opt_leader")}</option>
                    <option value="Đội phó">{t("org_ext.fst_opt_vice")}</option>
                    <option value="Thư ký">{t("org_ext.fst_opt_secretary")}</option>
                    <option value="Đội viên">{t("org_ext.fst_opt_member")}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.fst_label_status")}
                  </label>
                  <select
                    className="w-full border rounded-md p-2 bg-white text-sm"
                    value={fstForm.status}
                    onChange={(e) => setFstForm({ ...fstForm, status: e.target.value })}
                  >
                    <option value="ACTIVE">{t("org_ext.fst_opt_active")}</option>
                    <option value="INACTIVE">{t("org_ext.fst_opt_inactive")}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.fst_label_dept")}
                  </label>
                  <Input
                    required
                    placeholder={t("org_ext.fst_ph_dept")}
                    value={fstForm.department}
                    onChange={(e) => setFstForm({ ...fstForm, department: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.fst_label_job")}
                  </label>
                  <Input
                    required
                    placeholder={t("org_ext.fst_ph_job")}
                    value={fstForm.job_title}
                    onChange={(e) => setFstForm({ ...fstForm, job_title: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.fst_label_dec_num")}
                  </label>
                  <Input
                    value={fstForm.decision_number}
                    onChange={(e) => setFstForm({ ...fstForm, decision_number: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.fst_label_dec_date")}
                  </label>
                  <Input
                    type="date"
                    value={fstForm.decision_date}
                    onChange={(e) => setFstForm({ ...fstForm, decision_date: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("org_ext.fst_label_qual")}
                </label>
                <Input
                  placeholder={t("org_ext.fst_ph_qual")}
                  value={fstForm.qualification}
                  onChange={(e) => setFstForm({ ...fstForm, qualification: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("org_ext.fst_label_resp")}
                </label>
                <textarea
                  rows={3}
                  className="w-full border rounded-md p-2 text-xs"
                  placeholder={t("org_ext.fst_ph_resp")}
                  value={fstForm.responsibilities}
                  onChange={(e) => setFstForm({ ...fstForm, responsibilities: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.fst_label_phone")}
                  </label>
                  <Input
                    placeholder="0908 xxx xxx"
                    value={fstForm.phone}
                    onChange={(e) => setFstForm({ ...fstForm, phone: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("org_ext.fst_label_email")}
                  </label>
                  <Input
                    type="email"
                    placeholder="email@company.com"
                    value={fstForm.email}
                    onChange={(e) => setFstForm({ ...fstForm, email: e.target.value })}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <Button type="button" variant="outline" onClick={() => setFstModalOpen(false)}>
                  {t("org_ext.btn_cancel")}
                </Button>
                <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white">
                  {t("org_ext.fst_btn_save")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ModuleGuideModal
        module="organization"
        isOpen={showGuide}
        onClose={() => setShowGuide(false)}
      />
    </div>
  );
}

function Kpi({ icon, v, l, sub }: { icon: React.ReactNode; v: string; l: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex items-center justify-between">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
          {icon}
        </div>
        <div className="text-2xl font-bold text-slate-800">{v}</div>
      </div>
      <div className="mt-2 text-xs font-semibold uppercase tracking-wider text-slate-600">{l}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}
