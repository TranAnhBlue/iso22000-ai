import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  canView,
  clearSession,
  getSession,
  getToken,
  roleLabel,
  setSession,
  type ModuleKey,
  type Session,
} from "@/lib/auth";
import { ModuleAccessProvider } from "@/lib/rbac";
import { AutoText } from "@/lib/autoTranslate";
import logoImg from "@/assets/logo.png";
import api from "@/lib/api";
import { clearApiCache, warmFSMSCache } from "@/lib/apiCache";
import {
  flushOfflineQueue,
  getOfflineQueue,
  removeOfflineItem,
  syncOfflineItem,
  type OfflineQueueItem,
} from "@/lib/offlineQueue";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "sonner";
import {
  LayoutDashboard,
  FileText,
  ShieldAlert,
  ClipboardCheck,
  Users,
  GraduationCap,
  Wrench,
  Package,
  ShoppingCart,
  AlertTriangle,
  LogOut,
  Lock,
  Sparkles,
  Bell,
  Menu,
  X,
  QrCode,
  Layers,
  CheckCircle2,
  ChevronRight,
  Flame,
  Clock,
  UserCheck,
  Building2,
  ExternalLink,
  Phone,
  Siren,
  GitCompare,
  Truck,
  RefreshCw,
} from "lucide-react";
import { AIChatWidget } from "@/components/AIChatWidget";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";

interface RoleQuickLink {
  to: string;
  label: string;
  sublabel: string;
  icon: any;
  tone: string;
}

function getRoleQuickLinks(role: string, t: TFunction): RoleQuickLink[] {
  const r = (role || "").toLowerCase();
  // 1. Ban Giám Đốc / Người ký
  if (["management"].includes(r)) {
    return [
      {
        to: "/dashboard",
        label: t("quick_links.mgmt_dash"),
        sublabel: t("quick_links.mgmt_dash_sub"),
        icon: LayoutDashboard,
        tone: "text-emerald-600 bg-emerald-50 hover:bg-emerald-100/80 border-emerald-200/60",
      },
      {
        to: "/documents",
        label: t("quick_links.mgmt_docs"),
        sublabel: t("quick_links.mgmt_docs_sub"),
        icon: FileText,
        tone: "text-blue-600 bg-blue-50 hover:bg-blue-100/80 border-blue-200/60",
      },
      {
        to: "/capa",
        label: t("quick_links.mgmt_capa"),
        sublabel: t("quick_links.mgmt_capa_sub"),
        icon: AlertTriangle,
        tone: "text-amber-600 bg-amber-50 hover:bg-amber-100/80 border-amber-200/60",
      },
      {
        to: "/audits",
        label: t("quick_links.mgmt_audits"),
        sublabel: t("quick_links.mgmt_audits_sub"),
        icon: GraduationCap,
        tone: "text-purple-600 bg-purple-50 hover:bg-purple-100/80 border-purple-200/60",
      },
    ];
  }
  // 2. Quản trị nền tảng & Quản trị DN
  if (["platform_admin", "tenant_admin"].includes(r)) {
    return [
      {
        to: "/organization",
        label: t("quick_links.admin_org"),
        sublabel: t("quick_links.admin_org_sub"),
        icon: Building2,
        tone: "text-purple-600 bg-purple-50 hover:bg-purple-100/80 border-purple-200/60",
      },
    ];
  }
  // 3. Trưởng đội ATTP / QA/QC
  if (["qa_lead", "qc"].includes(r)) {
    return [
      {
        to: "/haccp",
        label: t("quick_links.qa_haccp"),
        sublabel: t("quick_links.qa_haccp_sub"),
        icon: ShieldAlert,
        tone: "text-rose-600 bg-rose-50 hover:bg-rose-100/80 border-rose-200/60",
      },
      {
        to: "/prp",
        label: t("quick_links.qa_prp"),
        sublabel: t("quick_links.qa_prp_sub"),
        icon: ClipboardCheck,
        tone: "text-emerald-600 bg-emerald-50 hover:bg-emerald-100/80 border-emerald-200/60",
      },
      {
        to: "/capa",
        label: t("quick_links.qa_capa"),
        sublabel: t("quick_links.qa_capa_sub"),
        icon: AlertTriangle,
        tone: "text-amber-600 bg-amber-50 hover:bg-amber-100/80 border-amber-200/60",
      },
      {
        to: "/documents",
        label: t("quick_links.qa_docs"),
        sublabel: t("quick_links.qa_docs_sub"),
        icon: FileText,
        tone: "text-blue-600 bg-blue-50 hover:bg-blue-100/80 border-blue-200/60",
      },
    ];
  }
  // 4. Người vận hành
  if (["operator"].includes(r)) {
    return [
      {
        to: "/prp",
        label: t("quick_links.op_prp"),
        sublabel: t("quick_links.op_prp_sub"),
        icon: ClipboardCheck,
        tone: "text-emerald-600 bg-emerald-50 hover:bg-emerald-100/80 border-emerald-200/60",
      },
      {
        to: "/haccp",
        label: t("quick_links.op_haccp"),
        sublabel: t("quick_links.op_haccp_sub"),
        icon: Flame,
        tone: "text-rose-600 bg-rose-50 hover:bg-rose-100/80 border-rose-200/60",
      },
      {
        to: "/documents",
        label: t("quick_links.qa_docs"),
        sublabel: t("quick_links.qa_docs_sub"),
        icon: FileText,
        tone: "text-blue-600 bg-blue-50 hover:bg-blue-100/80 border-blue-200/60",
      },
      {
        to: "/capa",
        label: t("quick_links.qa_capa"),
        sublabel: t("quick_links.qa_capa_sub"),
        icon: AlertTriangle,
        tone: "text-amber-600 bg-amber-50 hover:bg-amber-100/80 border-amber-200/60",
      },
    ];
  }
  // 5. Đánh giá viên & Phụ trách đào tạo
  if (["internal_auditor", "trainer"].includes(r)) {
    return [
      {
        to: "/audits",
        label: t("quick_links.mgmt_audits"),
        sublabel: t("quick_links.mgmt_audits_sub"),
        icon: GraduationCap,
        tone: "text-blue-600 bg-blue-50 hover:bg-blue-100/80 border-blue-200/60",
      },
      {
        to: "/documents",
        label: t("quick_links.qa_docs"),
        sublabel: t("quick_links.qa_docs_sub"),
        icon: FileText,
        tone: "text-purple-600 bg-purple-50 hover:bg-purple-100/80 border-purple-200/60",
      },
    ];
  }
  // Chờ phân công
  return [];
}

const NAV = [
  { to: "/dashboard", label: "Dashboard & Cảnh báo", icon: LayoutDashboard, module: "dashboard" as ModuleKey },
  {
    to: "/organization",
    label: "Tổ chức & Đội ATTP",
    icon: Users,
    module: "organization" as ModuleKey,
  },
  { to: "/documents", label: "Tài liệu & Hồ sơ", icon: FileText, module: "documents" as ModuleKey },
  { to: "/prp", label: "PRP / GMP / SSOP", icon: ClipboardCheck, module: "prp" as ModuleKey },
  { to: "/haccp", label: "HACCP & Giám sát CCP", icon: ShieldAlert, module: "haccp" as ModuleKey },
  { to: "/capa", label: "NC & CAPA", icon: AlertTriangle, module: "capa" as ModuleKey },
  {
    to: "/audits",
    label: "Đánh giá & Đào tạo",
    icon: GraduationCap,
    module: "audits" as ModuleKey,
  },
  { to: "/forms", label: "Biểu mẫu & Form Builder", icon: ClipboardCheck, module: "forms" as ModuleKey },
] as const;

interface ExecutiveAlert {
  alert_id: string;
  category: string;
  severity: "CRITICAL" | "WARNING" | "INFO";
  title: string;
  description: string;
  action_url: string;
  timestamp: string;
}

export function AppShell({ children, module }: { children: ReactNode; module?: ModuleKey }) {
  const { t } = useTranslation();
  const [session, setS] = useState<Session | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileForm, setProfileForm] = useState({ full_name: "", email: "", phone: "" });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [alerts, setAlerts] = useState<ExecutiveAlert[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);
  const [userPopoverOpen, setUserPopoverOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() =>
    getOfflineQueue().filter((i) => i.status !== "synced").length,
  );
  const [queueItems, setQueueItems] = useState<OfflineQueueItem[]>(() =>
    getOfflineQueue().filter((i) => i.status !== "synced"),
  );
  const [syncingQueue, setSyncingQueue] = useState(false);
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    const s = getSession();
    if (!s) {
      navigate({ to: "/" });
      return;
    }
    // Không giữ phiên localStorage cũ nếu JWT đã bị xoá/hết hạn. Nếu không,
    // AppShell vẫn poll cảnh báo và tạo 401 liên tục.
    if (!getToken()) {
      clearSession();
      navigate({ to: "/", replace: true });
      return;
    }
    setS(s);

    // Tự động đồng bộ chính xác dữ liệu từ CSDL (SĐT, phòng ban, vai trò thực tế)
    if (s.userId) {
      api
        .get(`/auth/me?user_id=${s.userId}`)
        .then((res) => {
          const data = res.data;
          const latest = getSession() || s;
          const updatedSession: Session = {
            ...latest,
            role: data.role,
            roles: data.roles ?? latest.roles,
            permissions: data.permissions ?? latest.permissions,
            allowedModules: data.allowed_modules ?? null,
            name: data.full_name,
            department: data.department,
            username: data.username,
            phone: data.phone || undefined,
            email: data.email || undefined,
          };
          setSession(updatedSession, data.access_token);
          setS(updatedSession);
        })
        .catch((err) => {
          console.warn("Could not sync session from /auth/me:", err);
        });
    }
  }, [navigate]);

  // Quản lý trạng thái đã đọc của thông báo trong localStorage
  const getReadAlertIds = (): Set<string> => {
    try {
      const raw = localStorage.getItem("wcert.read_alerts");
      return raw ? new Set(JSON.parse(raw)) : new Set();
    } catch {
      return new Set();
    }
  };

  // Tải danh sách thông báo cảnh báo thời gian thực từ CSDL theo vai trò (Role-specific)
  useEffect(() => {
    if (!session) return;
    const fetchAlerts = async () => {
      // Token có thể bị interceptor xoá sau khi hết hạn trong lúc đang mở trang.
      // Dừng poll thay vì lặp lại request 401 mỗi 45 giây.
      if (!getToken()) {
        setAlerts([]);
        setUnreadCount(0);
        return;
      }
      try {
        const [alertsRes, readIdsRes] = await Promise.allSettled([
          api.get<ExecutiveAlert[]>(
            `/dashboard/executive-alerts?role=${encodeURIComponent(session.role)}`,
          ),
          api.get<string[]>("/dashboard/alerts/read-ids").catch(() => ({ data: [] as string[] })),
        ]);

        const localReadIds = getReadAlertIds();
        if (readIdsRes.status === "fulfilled" && Array.isArray(readIdsRes.value.data)) {
          readIdsRes.value.data.forEach((id) => localReadIds.add(id));
          try {
            localStorage.setItem("wcert.read_alerts", JSON.stringify(Array.from(localReadIds)));
          } catch {
            // Storage can be unavailable in restricted browser contexts.
          }
        }

        if (alertsRes.status === "fulfilled" && Array.isArray(alertsRes.value.data)) {
          setAlerts(alertsRes.value.data);
          const unread = alertsRes.value.data.filter(
            (a) => !localReadIds.has(a.alert_id || a.title),
          ).length;
          setUnreadCount(unread);
        }
      } catch {
        setAlerts([]);
        setUnreadCount(0);
      }
    };

    fetchAlerts();
    warmFSMSCache(api);
    const interval = setInterval(fetchAlerts, 45000); // Tự động làm mới mỗi 45s
    return () => clearInterval(interval);
  }, [session]);

  // Đóng mobile drawer khi chuyển trang
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  // Theo dõi trạng thái mạng & hàng đợi đồng bộ ngoại tuyến
  useEffect(() => {
    const refreshSyncState = () => {
      setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
      const active = getOfflineQueue().filter((i) => i.status !== "synced");
      setQueueItems(active);
      setPendingSyncCount(active.length);
    };
    const handleOnline = async () => {
      refreshSyncState();
      const pending = getOfflineQueue().filter((i) => i.status !== "synced").length;
      if (pending > 0) {
        setSyncingQueue(true);
        try {
          await flushOfflineQueue();
          toast.success(`Đã tự động đồng bộ ${pending} phiếu ngoại tuyến lên máy chủ.`);
        } catch {
          // ignore
        } finally {
          setSyncingQueue(false);
          refreshSyncState();
        }
      }
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", refreshSyncState);
    window.addEventListener("wcert-offline-queue-changed", refreshSyncState);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", refreshSyncState);
      window.removeEventListener("wcert-offline-queue-changed", refreshSyncState);
    };
  }, []);

  if (!session) {
    return (
      <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">
        {t("shell_ext.loading_session")}
      </div>
    );
  }

  const logout = () => {
    clearSession();
    toast.success(t("shell_ext.logout_success"));
    navigate({ to: "/" });
  };

  const handleMarkSingleRead = async (alertId: string) => {
    const existing = getReadAlertIds();
    existing.add(alertId);
    try {
      localStorage.setItem("wcert.read_alerts", JSON.stringify(Array.from(existing)));
    } catch {
      // Keep the in-memory read state when browser storage is unavailable.
    }
    setUnreadCount((prev) => Math.max(0, prev - 1));
    try {
      await api.post("/dashboard/alerts/mark-read", { alert_id: alertId });
    } catch (e) {
      console.warn("Could not sync single alert read status to server:", e);
    }
  };

  const handleMarkAllRead = async () => {
    const allIds = alerts.map((a) => a.alert_id || a.title);
    const existing = getReadAlertIds();
    allIds.forEach((id) => existing.add(id));
    try {
      localStorage.setItem("wcert.read_alerts", JSON.stringify(Array.from(existing)));
    } catch {
      // Keep the in-memory read state when browser storage is unavailable.
    }
    setUnreadCount(0);
    try {
      await api.post("/dashboard/alerts/mark-read", { alert_ids: allIds });
    } catch (e) {
      console.warn("Could not sync mark-all-read status to server:", e);
    }
    toast.success(t("shell_ext.mark_all_read_success"));
  };

  const openProfile = async () => {
    setUserPopoverOpen(false);
    setProfileForm({
      full_name: session.name || "",
      email: session.email || "",
      phone: session.phone || "",
    });
    setProfileOpen(true);
    try {
      const res = await api.get("/auth/me");
      const data = res.data;
      setProfileForm({
        full_name: data.full_name || "",
        email: data.email || "",
        phone: data.phone || "",
      });
    } catch {
      toast.error(t("shell_ext.profile_load_error"));
    }
  };

  const saveProfile = async () => {
    if (!session) return;
    setProfileSaving(true);
    try {
      const res = await api.patch("/auth/me", profileForm);
      const data = res.data;
      const updatedSession: Session = {
        ...session,
        name: data.full_name,
        username: data.username,
        role: data.role,
        department: data.department,
        phone: data.phone || undefined,
        email: data.email || undefined,
      };
      setSession(updatedSession, data.access_token);
      setS(updatedSession);
      setProfileOpen(false);
      toast.success(t("shell_ext.profile_update_success"));
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || t("shell_ext.profile_update_error"));
    } finally {
      setProfileSaving(false);
    }
  };

  // Lấy ký tự viết tắt đại diện cho avatar
  const getAvatarInitials = (name?: string, role?: string) => {
    if (name && name.trim().length > 0) {
      const parts = name.trim().split(" ");
      if (parts.length >= 2) {
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
      }
      return name.slice(0, 2).toUpperCase();
    }
    return (role || "US").slice(0, 2).toUpperCase();
  };
  const handleCheckRoleUpdate = () => {
    setChecking(true);
    window.location.reload();
  };

  // MÀN HÌNH CHẶN KHI TÀI KHOẢN CHƯA ĐƯỢC PHÂN QUYỀN (ROLE = user)
  if (session.role === "user") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-muted/40 p-4 sm:p-6 text-center">
        <div className="max-w-md rounded-2xl border bg-card p-6 sm:p-8 shadow-sm">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-amber-500/10 text-amber-600">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <h2 className="mt-4 text-xl sm:text-2xl font-bold tracking-tight">
            {t("shell_ext.unassigned_title")}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("shell_ext.unassigned_greeting")} <b>{session.name}</b>, {t("shell_ext.unassigned_desc")}
          </p>
          <div className="mt-4 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
            {t("shell_ext.unassigned_contact_prefix")} <b>{t("shell_ext.unassigned_contact_admin")}</b>{" "}
            {t("shell_ext.unassigned_contact_suffix")}
          </div>

          <div className="mt-6 flex flex-col gap-2">
            <Button onClick={handleCheckRoleUpdate} disabled={checking} className="w-full gap-2">
              <RefreshCw className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} />
              {checking ? t("shell_ext.checking_role") : t("shell_ext.recheck_role")}
            </Button>
            <Button variant="outline" onClick={logout} className="w-full gap-2">
              <LogOut className="h-4 w-4" />
              {t("common.logout")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const allowed = NAV.filter((item) => canView(session.role, item.module));
  const denied = module ? !canView(session.role, module) : false;

  return (
    <div className="min-h-screen bg-muted/30">
      {/* SIDEBAR DESKTOP */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-sidebar lg:flex">
        <div className="flex h-16 items-center gap-3 border-b px-5">
          <img src={logoImg} alt="WCERT" className="h-10 w-auto object-contain" />
          <div className="flex flex-col">
            <span className="text-sm font-bold tracking-tight text-emerald-800 leading-tight">
              WCERT FSMS
            </span>
            <span className="text-[10px] text-emerald-700 font-bold">ISO 22000:2018</span>
          </div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {allowed.map((item) => {
            const active = pathname === item.to;
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                preload="intent"
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                  active
                    ? "bg-emerald-600 text-white shadow-sm font-bold"
                    : "text-slate-800 font-semibold hover:bg-emerald-50 hover:text-emerald-950"
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? "text-white" : "text-slate-600"}`} />
                <span className="truncate">{t(`nav.${item.module}`)}</span>
              </Link>
            );
          })}
        </nav>
        <div className="border-t p-3">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("open-ai-chat"))}
            className="w-full text-left rounded-xl bg-gradient-to-br from-primary/10 via-primary/5 to-emerald-500/10 hover:from-primary/15 hover:to-emerald-500/15 border border-primary/20 p-3 text-xs transition cursor-pointer group shadow-xs hover:shadow-sm"
          >
            <div className="flex items-center justify-between font-bold text-emerald-800">
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-600 animate-pulse" /> {t("shell.ai_assistant")}
              </span>
              <span className="text-[10px] bg-emerald-600 text-white px-2 py-0.5 rounded-full font-bold shadow-xs group-hover:scale-105 transition">
                {t("shell.open_chat")}
              </span>
            </div>
            <p className="mt-1 text-slate-700 font-medium line-clamp-2 text-[11px]">
              {t("shell.ai_ready")}
            </p>
          </button>
        </div>
      </aside>

      {/* MOBILE DRAWER OVERLAY & SIDEBAR */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileMenuOpen(false)}
          />
          {/* Slide-out Panel */}
          <aside className="fixed inset-y-0 left-0 z-50 flex w-4/5 max-w-xs flex-col border-r bg-sidebar shadow-2xl animate-in slide-in-from-left duration-200">
            <div className="flex h-16 items-center justify-between border-b px-4">
              <div className="flex items-center gap-2.5">
                <img src={logoImg} alt="WCERT" className="h-9 w-auto object-contain" />
                <div className="flex flex-col">
                  <span className="text-sm font-bold tracking-tight text-emerald-800 leading-tight">
                    WCERT FSMS
                  </span>
                  <span className="text-[10px] text-emerald-700 font-bold">ISO 22000:2018</span>
                </div>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-700 hover:bg-sidebar-accent hover:text-slate-900"
                aria-label={t("shell_ext.close_menu")}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* User badge on mobile drawer */}
            <div className="border-b bg-muted/40 p-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center text-sm shadow-sm shrink-0">
                  {getAvatarInitials(session.name, session.role)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-foreground truncate">
                    <AutoText text={session.name} />
                  </div>
                  <div className="text-xs font-semibold text-emerald-700 truncate">
                    {t(`roles.${session.role}`, { defaultValue: roleLabel(session.role) })}
                  </div>
                  <div className="text-[11px] text-muted-foreground truncate">
                    {session.department ? <AutoText text={session.department} /> : t("shell_ext.default_dept")}
                  </div>
                  <div className="text-[11px] text-emerald-700 font-mono font-medium flex items-center gap-1 mt-0.5">
                    <Phone className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
                    <span>
                      {session.phone && session.phone.trim() ? session.phone : t("shell.not_updated")}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {allowed.map((item) => {
                const active = pathname === item.to;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    preload="intent"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                      active
                        ? "bg-primary text-primary-foreground shadow-sm font-medium"
                        : "text-sidebar-foreground hover:bg-sidebar-accent"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{t(`nav.${item.module}`)}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="border-t p-3 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  window.dispatchEvent(new CustomEvent("open-ai-chat"));
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-primary/20 bg-primary/10 py-2 text-xs font-semibold text-primary hover:bg-primary/20 transition"
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-600 animate-pulse" /> {t("shell_ext.open_ai_assistant")}
              </button>
              <button
                onClick={logout}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 py-2 text-xs font-medium text-destructive hover:bg-destructive/10"
              >
                <LogOut className="h-3.5 w-3.5" /> {t("common.logout")}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* MAIN CONTENT AREA */}
      <div className="lg:pl-64 flex flex-col min-h-screen">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b bg-background/95 px-4 sm:px-6 backdrop-blur">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {/* Mobile Hamburger Button */}
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-foreground hover:bg-muted lg:hidden"
              aria-label={t("shell.open_menu")}
            >
              <Menu className="h-5 w-5" />
            </button>
            <img
              src={logoImg}
              alt="WCERT"
              className="h-8 w-auto object-contain lg:hidden shrink-0"
            />
            <div className="min-w-0 flex flex-col sm:flex-row sm:items-center sm:gap-2">
              <h1 className="text-xs sm:text-sm font-bold md:text-base truncate text-slate-800">
                WCERT FSMS
              </h1>
              <span className="hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 text-[11px] font-semibold">
                <CheckCircle2 className="h-3 w-3" /> ISO 22000:2018
              </span>
              {session?.isPlatformAdmin ? (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-[11px] font-semibold text-purple-700 whitespace-nowrap">
                  <Building2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{t("shell.platform_admin_scope")}</span>
                </span>
              ) : session?.memberships && session.memberships.length > 1 ? (
                <select
                  aria-label={t("shell.select_tenant")}
                  value={session.activeTenantId || ""}
                  onChange={async (e) => {
                    const nextTenantId = e.target.value;
                    if (!nextTenantId) return;
                    try {
                      const res = await api.post("/auth/active-tenant", { tenant_id: nextTenantId });
                      const data = res.data;
                      clearApiCache();
                      setSession(
                        {
                          role: data.role,
                          roles: data.roles ?? [data.role],
                          permissions: data.permissions ?? [],
                          activeTenantId: data.active_tenant_id ?? nextTenantId,
                          memberships: data.memberships ?? session.memberships,
                          assignments: data.assignments ?? [],
                          isPlatformAdmin: !!data.is_platform_admin,
                          name: data.full_name,
                          loggedAt: new Date().toISOString(),
                          userId: data.user_id,
                          username: data.username,
                          department: data.department,
                          phone: data.phone || undefined,
                          email: data.email || undefined,
                        },
                        data.access_token,
                      );
                      window.location.reload();
                    } catch {
                      toast.error(t("shell.switch_tenant_error"));
                    }
                  }}
                  className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                >
                  {session.memberships.map((m) => (
                    <option key={m.tenant_id} value={m.tenant_id}>
                      {m.tenant_code} — {m.tenant_name}
                    </option>
                  ))}
                </select>
              ) : session?.memberships && session.memberships.length === 1 ? (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 whitespace-nowrap">
                  <Building2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span>
                    {session.memberships[0].tenant_code} — {session.memberships[0].tenant_name}
                  </span>
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  title={
                    isOnline
                      ? pendingSyncCount > 0
                        ? t("shell_ext.sync_pending_title", { count: pendingSyncCount })
                        : t("shell_ext.sync_online_title")
                      : t("shell_ext.sync_offline_title")
                  }
                  className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                    !isOnline
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : pendingSyncCount > 0
                      ? "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100"
                      : "bg-emerald-50/70 text-emerald-700 border-emerald-200/70"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      !isOnline
                        ? "bg-amber-500 animate-pulse"
                        : syncingQueue
                        ? "bg-blue-500 animate-ping"
                        : pendingSyncCount > 0
                        ? "bg-blue-500"
                        : "bg-emerald-500"
                    }`}
                  />
                  <span>
                    {!isOnline
                      ? `${t("shell_ext.sync_offline")}${pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ""}`
                      : syncingQueue
                      ? t("shell_ext.sync_syncing")
                      : pendingSyncCount > 0
                      ? t("shell_ext.sync_pending", { count: pendingSyncCount })
                      : t("shell_ext.sync_online")}
                  </span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 p-3 space-y-2.5">
                <div className="flex items-center justify-between border-b pb-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      {t("shell_ext.offline_queue_title")}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {isOnline ? t("shell_ext.sync_online_title") : t("shell_ext.sync_offline_title")}
                    </div>
                  </div>
                  {isOnline && queueItems.length > 0 && (
                    <Button
                      size="sm"
                      disabled={syncingQueue}
                      onClick={async () => {
                        setSyncingQueue(true);
                        try {
                          await flushOfflineQueue();
                          const left = getOfflineQueue().filter((i) => i.status !== "synced");
                          setQueueItems(left);
                          setPendingSyncCount(left.length);
                          toast.success(
                            left.length === 0
                              ? t("shell_ext.sync_all_done")
                              : t("shell_ext.sync_partial_left", { count: left.length }),
                          );
                        } finally {
                          setSyncingQueue(false);
                        }
                      }}
                      className="h-7 px-2.5 text-[11px] bg-blue-600 hover:bg-blue-700 text-white"
                    >
                      {t("shell_ext.sync_all_btn")}
                    </Button>
                  )}
                </div>

                {queueItems.length === 0 ? (
                  <div className="text-xs text-slate-500 text-center py-4">
                    {t("shell_ext.offline_queue_empty")}
                  </div>
                ) : (
                  <div className="max-h-60 overflow-y-auto space-y-2">
                    {queueItems.map((item) => (
                      <div
                        key={item.idempotencyKey}
                        className="rounded-lg border bg-slate-50 p-2 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-800 truncate">{item.label}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                              item.status === "error" || item.status === "conflict" || item.status === "auth_expired"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-blue-100 text-blue-700"
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                        {item.errorMessage && (
                          <div className="text-[11px] text-rose-600">{item.errorMessage}</div>
                        )}
                        <div className="flex items-center justify-between text-[10px] text-slate-500 pt-0.5">
                          <span>{new Date(item.createdAt).toLocaleTimeString("vi-VN")}</span>
                          <div className="flex items-center gap-1.5">
                            {isOnline && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await syncOfflineItem(item.idempotencyKey);
                                }}
                                className="text-blue-600 hover:underline font-semibold"
                              >
                                {t("shell_ext.sync_retry_btn")}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removeOfflineItem(item.idempotencyKey)}
                              className="text-rose-600 hover:underline font-semibold"
                            >
                              {t("shell_ext.sync_remove_btn")}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </PopoverContent>
            </Popover>
            <LanguageSwitcher compact />
            {/* NOTIFICATION POPOVER */}
            <Popover open={notifPopoverOpen} onOpenChange={setNotifPopoverOpen}>
              <PopoverTrigger asChild>
                <button
                  className="relative rounded-xl p-2.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  aria-label={t("shell.notifications_label")}
                >
                  <Bell className="h-5 w-5" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white shadow-sm animate-pulse">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </button>
              </PopoverTrigger>

              <PopoverContent
                align="end"
                sideOffset={8}
                className="w-80 sm:w-96 p-0 shadow-2xl border-slate-200 rounded-2xl overflow-hidden"
              >
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Bell className="h-4 w-4 text-emerald-600" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      {t("shell.notifications_title", { count: alerts.length })}
                    </span>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      onClick={handleMarkAllRead}
                      className="text-[11px] text-emerald-700 hover:text-emerald-800 font-semibold hover:underline"
                    >
                      {t("shell_ext.mark_all_read")}
                    </button>
                  )}
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {alerts.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500 space-y-2">
                      <div className="mx-auto w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                      <p className="font-semibold text-slate-700">
                        {t("shell_ext.no_alerts_for_role")}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {t("shell_ext.no_alerts_safe_desc")}
                      </p>
                    </div>
                  ) : (
                    alerts.map((a) => (
                      <Link
                        key={a.alert_id}
                        to={a.action_url || "/dashboard"}
                        onClick={() => {
                          handleMarkSingleRead(a.alert_id || a.title);
                          setNotifPopoverOpen(false);
                        }}
                        className="block p-3.5 hover:bg-slate-50 transition-colors group text-left"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="mt-0.5 shrink-0">
                            {a.severity === "CRITICAL" ? (
                              <div className="p-1.5 rounded-lg bg-rose-100 text-rose-600">
                                <Flame className="w-3.5 h-3.5" />
                              </div>
                            ) : a.severity === "WARNING" ? (
                              <div className="p-1.5 rounded-lg bg-amber-100 text-amber-600">
                                <AlertTriangle className="w-3.5 h-3.5" />
                              </div>
                            ) : (
                              <div className="p-1.5 rounded-lg bg-blue-100 text-blue-600">
                                <ClipboardCheck className="w-3.5 h-3.5" />
                              </div>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1 mb-0.5">
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                                  a.severity === "CRITICAL"
                                    ? "bg-rose-100 text-rose-700"
                                    : a.severity === "WARNING"
                                      ? "bg-amber-100 text-amber-700"
                                      : "bg-blue-100 text-blue-700"
                                }`}
                              >
                                {a.category === "CCP"
                                  ? t("shell_ext.cat_ccp")
                                  : a.category === "EQUIPMENT"
                                    ? t("shell_ext.cat_equipment")
                                    : a.category === "QUARANTINE"
                                      ? t("shell_ext.cat_quarantine")
                                      : a.category === "CAPA"
                                        ? t("shell_ext.cat_capa")
                                        : a.category === "SUPPLIER"
                                          ? t("shell_ext.cat_supplier")
                                          : a.category === "HEALTH"
                                            ? t("shell_ext.cat_health")
                                            : a.category === "DOCUMENT"
                                              ? t("shell_ext.cat_document")
                                              : a.category === "AUDIT"
                                                ? t("shell_ext.cat_audit")
                                                : a.category}
                              </span>
                              <span className="text-[10px] text-slate-400 flex items-center gap-1">
                                <Clock className="w-2.5 h-2.5" /> {a.timestamp}
                              </span>
                            </div>
                            <div className="text-xs font-bold text-slate-800 group-hover:text-emerald-700 line-clamp-1">
                              {a.title}
                            </div>
                            <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5 leading-relaxed">
                              {a.description}
                            </div>
                          </div>
                        </div>
                      </Link>
                    ))
                  )}
                </div>

                <div className="border-t border-slate-100 bg-slate-50/50 p-2.5 text-center">
                  <Link
                    to="/dashboard"
                    onClick={() => setNotifPopoverOpen(false)}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
                  >
                    {t("shell_ext.view_dashboard_detail")} <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </PopoverContent>
            </Popover>

            {/* AI ASSISTANT QUICK TRIGGER IN HEADER */}
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("open-ai-chat"))}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-500/50 bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 transition text-xs font-bold shadow-xs group"
              title={t("shell_ext.ai_tooltip")}
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-600 group-hover:text-white transition-colors animate-pulse" />
              <span className="hidden sm:inline">{t("shell.ai_assistant")}</span>
            </button>

            {/* USER PROFILE POPOVER */}
            <Popover open={userPopoverOpen} onOpenChange={setUserPopoverOpen}>
              <PopoverTrigger asChild>
                <button
                  className="flex items-center gap-2.5 rounded-xl p-1.5 hover:bg-slate-100 transition-all text-left focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  aria-label={t("shell_ext.user_account_aria")}
                >
                  <div className="relative">
                    <div className="h-9 w-9 rounded-full bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-bold flex items-center justify-center text-xs shadow-sm ring-2 ring-emerald-500/20">
                      {getAvatarInitials(session.name, session.role)}
                    </div>
                    <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                  </div>

                  <div className="hidden sm:flex flex-col text-left">
                    <div className="text-xs font-bold text-slate-800 leading-tight whitespace-nowrap">
                      <AutoText text={session.name} />
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded whitespace-nowrap">
                        {t(`roles.${session.role}`, { defaultValue: roleLabel(session.role) })}
                      </span>
                    </div>
                  </div>
                </button>
              </PopoverTrigger>

              <PopoverContent
                align="end"
                sideOffset={8}
                className="w-80 sm:w-96 p-0 shadow-2xl border-slate-200 rounded-2xl overflow-hidden"
              >
                {/* User Info Header with Phone */}
                <div className="p-4 bg-gradient-to-br from-slate-900 to-slate-800 text-white space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-full bg-emerald-500 text-white font-bold flex items-center justify-center text-sm ring-2 ring-white/30 shadow-md shrink-0">
                      {getAvatarInitials(session.name, session.role)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-white break-words">
                        <AutoText text={session.name} />
                      </div>
                      <div className="text-xs text-slate-300 font-mono break-all">
                        @{session.username || "—"}
                      </div>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-700/80 space-y-1.5 text-xs text-slate-200">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-200 font-medium shrink-0">{t("shell.role_label")}:</span>
                      <span className="font-bold text-emerald-300 text-right">{t(`roles.${session.role}`, { defaultValue: roleLabel(session.role) })}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-200 font-medium shrink-0">{t("shell.dept_label")}:</span>
                      <span className="font-bold text-white text-right">
                        {session.department ? <AutoText text={session.department} /> : t("shell.not_updated")}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-slate-200 font-medium">{t("shell.phone_label")}:</span>
                      <span className="font-bold text-emerald-300 font-mono flex items-center gap-1">
                        <Phone className="w-3 h-3 text-emerald-400 shrink-0" />
                        {session.phone && session.phone.trim() ? session.phone : t("shell.not_updated")}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Role-Specific Quick Action Tabs / Links */}
                <div className="px-3 pt-3 pb-1 border-b border-slate-200 bg-slate-50">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-700 flex items-center justify-between gap-2">
                    <span>{t("shell.quick_links_title")}</span>
                    <span className="text-emerald-800 font-bold text-right">
                      {t(`roles.${session.role}`, { defaultValue: roleLabel(session.role) })}
                    </span>
                  </div>
                </div>

                <div className="p-2 space-y-1 text-xs max-h-56 overflow-y-auto">
                  {getRoleQuickLinks(session.role, t).map((link, idx) => {
                    const Icon = link.icon;
                    return (
                      <Link
                        key={idx}
                        to={link.to}
                        preload="intent"
                        onClick={() => setUserPopoverOpen(false)}
                        className="w-full flex items-start gap-2.5 p-2 rounded-xl text-slate-800 hover:bg-slate-100 hover:text-slate-900 transition text-left group border border-transparent hover:border-slate-200"
                      >
                        <div className={`p-1.5 rounded-lg shrink-0 mt-0.5 border ${link.tone}`}>
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-slate-900 group-hover:text-emerald-700 text-xs whitespace-normal">
                            {link.label}
                          </div>
                          <div className="text-[10px] text-slate-600 font-medium whitespace-normal mt-0.5">
                            {link.sublabel}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>

                {/* System Actions List */}
                <div className="p-2 border-t border-slate-200 bg-slate-50/60 space-y-1.5 text-xs">
                  <button
                    onClick={openProfile}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 font-bold hover:bg-slate-100 hover:text-slate-900 transition shadow-2xs"
                  >
                    <UserCheck className="w-4 h-4 text-emerald-700" />
                    {t("common.profile")}
                  </button>

                  <button
                    onClick={() => {
                      setUserPopoverOpen(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 hover:text-rose-800 font-bold transition shadow-2xs"
                  >
                    <LogOut className="w-4 h-4 text-rose-700" />
                    {t("common.logout")}
                  </button>
                </div>
              </PopoverContent>
            </Popover>
            <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>{t("shell_ext.profile_title")}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="profile-username">{t("shell_ext.profile_username")}</Label>
                    <Input id="profile-username" value={session.username || ""} disabled />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="profile-name">{t("shell_ext.profile_full_name")}</Label>
                    <Input
                      id="profile-name"
                      value={profileForm.full_name}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, full_name: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="profile-email">Email</Label>
                    <Input
                      id="profile-email"
                      type="email"
                      value={profileForm.email}
                      onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="profile-phone">{t("shell_ext.profile_phone")}</Label>
                    <Input
                      id="profile-phone"
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t("shell_ext.profile_role_note")}
                  </p>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setProfileOpen(false)}>
                    {t("common.cancel")}
                  </Button>
                  <Button
                    onClick={saveProfile}
                    disabled={profileSaving || profileForm.full_name.trim().length < 2}
                  >
                    {profileSaving ? t("shell_ext.saving") : t("shell_ext.save_changes")}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-6 pb-28 sm:pb-36 max-w-full overflow-x-hidden">
          {denied ? (
            <div className="mx-auto mt-10 max-w-md rounded-2xl border bg-card p-6 sm:p-8 text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-destructive/10 text-destructive">
                <Lock className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-lg font-semibold">{t("shell.access_denied_title")}</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {t("shell.access_denied_desc")} ({t(`roles.${session.role}`, { defaultValue: roleLabel(session.role) })})
              </p>
            </div>
          ) : (
            <ModuleAccessProvider role={session.role} module={module ?? null}>
              {children}
            </ModuleAccessProvider>
          )}
        </main>
      </div>

      <AIChatWidget />
    </div>
  );
}
