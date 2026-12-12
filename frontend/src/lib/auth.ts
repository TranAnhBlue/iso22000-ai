export type Role =
  | "platform_admin"
  | "tenant_admin"
  | "management"
  | "qa_lead"
  | "qc"
  | "operator"
  | "internal_auditor"
  | "trainer"
  | "pending_assignment";

export interface RoleInfo {
  id: Role;
  name: string;
  description: string;
  department: string;
}

export const ROLES: RoleInfo[] = [
  {
    id: "platform_admin",
    name: "Quản trị nền tảng",
    description: "Khởi tạo 4 DN, cấp quản trị viên DN, vận hành hạ tầng, sao lưu/phục hồi",
    department: "Quản trị nền tảng",
  },
  {
    id: "tenant_admin",
    name: "Quản trị doanh nghiệp / IT",
    description: "Quản lý người dùng, ca/dây chuyền, gán vai trò nghiệp vụ, cấu hình nguồn API",
    department: "Quản trị DN",
  },
  {
    id: "management",
    name: "Ban Giám đốc / Người ký",
    description: "Xem báo cáo toàn DN, ban hành SOP, phê duyệt CAPA, xác nhận báo cáo trước–sau",
    department: "Ban Giám đốc",
  },
  {
    id: "qa_lead",
    name: "Trưởng đội ATTP",
    description: "Quản lý PRP, kế hoạch HACCP, soát xét SOP/CAPA, duyệt ngưỡng và thẩm tra độc lập",
    department: "Ban QLCL & ATTP",
  },
  {
    id: "qc",
    name: "Cán bộ QA/QC",
    description: "Soạn SOP/checklist/kế hoạch, kiểm tra hiện trường, xác minh OCR, lập NC/CAPA",
    department: "Ban QLCL & ATTP",
  },
  {
    id: "operator",
    name: "Người vận hành",
    description: "Xem SOP hiệu lực, điền checklist PRP và số đo CCP theo ca/dây chuyền, báo NC",
    department: "Phòng Sản xuất",
  },
  {
    id: "internal_auditor",
    name: "Đánh giá viên nội bộ",
    description: "Lập kế hoạch, thực hiện đánh giá độc lập, ghi phát hiện và chuyển NC",
    department: "Đánh giá nội bộ",
  },
  {
    id: "trainer",
    name: "Phụ trách đào tạo",
    description: "Quản lý lớp học, điểm danh, đánh giá năng lực học viên",
    department: "Đào tạo",
  },
];

const SESSION_KEY = "wcert.session";
const TOKEN_KEY = "wcert.token";

export interface MembershipSummary {
  membership_id: string;
  tenant_id: string;
  tenant_code: string;
  tenant_name: string;
  status: string;
  is_default: boolean;
  roles: string[];
}

export interface AssignmentSummary {
  assignment_id: string;
  site_id?: string | null;
  line_id?: string | null;
  shift_id?: string | null;
  scope_type: string;
}

export interface Session {
  role: string;
  roles?: string[];
  permissions?: string[];
  activeTenantId?: string | null;
  memberships?: MembershipSummary[];
  assignments?: AssignmentSummary[];
  isPlatformAdmin?: boolean;
  allowedModules?: string[] | null;
  name: string;
  loggedAt: string;
  userId?: string;
  username?: string;
  department?: string;
  phone?: string;
  email?: string;
}

export function getSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function setSession(s: Session, token?: string) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  }
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(TOKEN_KEY);
}

export function getScopeKey(session?: Session | null): string {
  const s = session ?? getSession();
  const uid = s?.userId || s?.username || "anon";
  const tid = s?.activeTenantId || "no-tenant";
  return `${uid}:${tid}`;
}

export function getActiveTenantBranding(): { name: string; code: string } {
  const s = getSession();
  const active =
    s?.memberships?.find((m) => m.tenant_id === s.activeTenantId) ??
    s?.memberships?.[0];
  return {
    name: active?.tenant_name || "HỆ THỐNG QUẢN LÝ ATTP (WCERT FSMS)",
    code: active?.tenant_code || "WCERT",
  };
}

export function roleLabel(r: string | undefined): string {
  if (!r) return "Chờ phân công";
  const normalized = r.toLowerCase().trim();
  const found = ROLES.find((x) => x.id === normalized);
  if (found) return found.name;
  if (normalized === "pending_assignment") return "Chờ phân công";
  return r;
}

export type ModuleKey =
  | "auth"
  | "organization"
  | "documents"
  | "forms"
  | "prp"
  | "haccp"
  | "capa"
  | "audits"
  | "dashboard";

export type Access = "none" | "view" | "edit";

export const PERMISSIONS: Record<string, Record<ModuleKey, Access>> = {
  pending_assignment: {
    auth: "view",
    organization: "none",
    documents: "none",
    forms: "none",
    prp: "none",
    haccp: "none",
    capa: "none",
    audits: "none",
    dashboard: "none",
  },
  platform_admin: {
    auth: "edit",
    organization: "edit",
    documents: "edit",
    forms: "edit",
    prp: "edit",
    haccp: "edit",
    capa: "edit",
    audits: "edit",
    dashboard: "edit",
  },
  tenant_admin: {
    auth: "edit",
    organization: "edit",
    documents: "edit",
    forms: "edit",
    prp: "edit",
    haccp: "edit",
    capa: "edit",
    audits: "edit",
    dashboard: "edit",
  },
  management: {
    auth: "view",
    organization: "view",
    documents: "edit",
    forms: "edit",
    prp: "view",
    haccp: "view",
    capa: "edit",
    audits: "view",
    dashboard: "edit",
  },
  qa_lead: {
    auth: "view",
    organization: "view",
    documents: "edit",
    forms: "edit",
    prp: "edit",
    haccp: "edit",
    capa: "edit",
    audits: "edit",
    dashboard: "edit",
  },
  qc: {
    auth: "view",
    organization: "view",
    documents: "edit",
    forms: "edit",
    prp: "edit",
    haccp: "edit",
    capa: "edit",
    audits: "view",
    dashboard: "view",
  },
  operator: {
    auth: "view",
    organization: "none",
    documents: "view",
    forms: "view",
    prp: "edit",
    haccp: "edit",
    capa: "edit",
    audits: "none",
    dashboard: "view",
  },
  internal_auditor: {
    auth: "view",
    organization: "view",
    documents: "view",
    forms: "view",
    prp: "view",
    haccp: "view",
    capa: "edit",
    audits: "edit",
    dashboard: "view",
  },
  trainer: {
    auth: "view",
    organization: "none",
    documents: "view",
    forms: "view",
    prp: "none",
    haccp: "none",
    capa: "none",
    audits: "edit",
    dashboard: "view",
  },
};

export function hasPermission(action: string, session?: Session | null): boolean {
  const s = session ?? getSession();
  if (!s?.permissions) return false;
  return s.permissions.includes(action);
}

export function getDefaultRouteForRole(role: string | undefined): string {
  if (!role) return "/";
  const r = role.toLowerCase().trim();
  switch (r) {
    case "platform_admin":
    case "tenant_admin":
      return "/organization";
    case "management":
      return "/dashboard";
    case "qa_lead":
    case "qc":
      return "/haccp";
    case "operator":
      return "/prp";
    case "internal_auditor":
    case "trainer":
      return "/audits";
    default:
      return "/";
  }
}

export function accessFor(role: string | undefined, module: ModuleKey): Access {
  if (!role) return "none";
  const r = role.toLowerCase().trim();
  return PERMISSIONS[r]?.[module] ?? "none";
}

export function canView(role: string | undefined, module: ModuleKey): boolean {
  const session = getSession();
  if (
    !session?.isPlatformAdmin &&
    Array.isArray(session?.allowedModules) &&
    session.allowedModules.length > 0 &&
    !session.allowedModules.includes(module)
  ) {
    return false;
  }
  const roles = session?.roles?.length ? session.roles : role ? [role] : [];
  return roles.some((r) => accessFor(r, module) !== "none");
}

export function canEdit(role: string | undefined, module: ModuleKey): boolean {
  const session = getSession();
  if (
    !session?.isPlatformAdmin &&
    Array.isArray(session?.allowedModules) &&
    session.allowedModules.length > 0 &&
    !session.allowedModules.includes(module)
  ) {
    return false;
  }
  const roles = session?.roles?.length ? session.roles : role ? [role] : [];
  return roles.some((r) => accessFor(r, module) === "edit");
}
