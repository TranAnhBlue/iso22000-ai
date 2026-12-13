import { createFileRoute, useNavigate } from "@tanstack/react-router";
import React, { useEffect, useState } from "react";
import {
  ShieldCheck,
  Sparkles,
  Leaf,
  Lock,
  User,
  Mail,
  Building,
  Phone,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  QrCode,
  Flame,
  FileText,
  KeyRound,
  ArrowRight,
  Boxes,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getSession, setSession, getDefaultRouteForRole } from "@/lib/auth";
import { useDepartments } from "@/lib/departments";
import api from "@/lib/api";
import logoImg from "@/assets/logo.png";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "WCERT FSMS – Hệ Thống Quản Lý ATTP Theo Chuẩn ISO 22000:2018" },
      {
        name: "description",
        content: "Nền tảng số hoá quản lý An toàn thực phẩm theo ISO 22000:2018 với trợ lý AI.",
      },
    ],
  }),
  component: LoginPage,
});

interface DepartmentOption {
  role_code: string;
  role_name: string;
  description: string;
}

function LoginPage() {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith("en");
  const { departments } = useDepartments();
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();

  // 1. Chặn quay lại trang login nếu đã có phiên và chuyển về đúng trang theo vai trò
  useEffect(() => {
    const session = getSession();
    if (session) {
      const target = getDefaultRouteForRole(session.role);
      navigate({ to: target as any, replace: true });
    }
  }, [navigate]);

  // Form states
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [department, setDepartment] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [tenants, setTenants] = useState<Array<{ tenant_id: string; tenant_code: string; tenant_name: string }>>([]);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  useEffect(() => {
    api
      .get("/auth/tenants")
      .then((res) => {
        if (Array.isArray(res.data)) setTenants(res.data);
      })
      .catch(() => {});
  }, []);

  const passwordRules = [
    { key: "len", label: t("shell_ext.pw_min_length", { defaultValue: "Tối thiểu 10 ký tự" }), ok: password.length >= 10 },
    { key: "lower", label: t("shell_ext.pw_lowercase", { defaultValue: "Ít nhất 1 chữ thường (a-z)" }), ok: /[a-z]/.test(password) },
    { key: "upper", label: t("shell_ext.pw_uppercase", { defaultValue: "Ít nhất 1 chữ hoa (A-Z)" }), ok: /[A-Z]/.test(password) },
    { key: "digit", label: t("shell_ext.pw_digit", { defaultValue: "Ít nhất 1 chữ số (0-9)" }), ok: /[0-9]/.test(password) },
    { key: "special", label: t("shell_ext.pw_special", { defaultValue: "Ít nhất 1 ký tự đặc biệt (!@#$...)" }), ok: /[^a-zA-Z0-9]/.test(password) },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);

    try {
      if (isLogin) {
        const res = await api.post("/auth/login", { username: username.trim(), password });
        const data = res.data;
        setSession(
          {
            role: data.role,
            roles: data.roles ?? [data.role],
            permissions: data.permissions ?? [],
            activeTenantId: data.active_tenant_id ?? null,
            memberships: data.memberships ?? [],
            assignments: data.assignments ?? [],
            isPlatformAdmin: !!data.is_platform_admin,
            allowedModules: data.allowed_modules ?? null,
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
        if (data.must_change_password) {
          toast.warning(t("auth.toast_must_change_pw"), { duration: 10000 });
        } else {
          toast.success(t("auth.toast_login_success", { name: data.full_name }));
        }
        const target = getDefaultRouteForRole(data.role);
        navigate({ to: target as any, replace: true });
      } else {
        const res = await api.post("/auth/register", {
          username: username.trim(),
          password,
          full_name: fullName.trim(),
          department: department || (departments[0] ?? "Ban QLCL & ATTP"),
          tenant_id: tenantId || undefined,
          email: email.trim() || undefined,
          phone: phone.trim() || undefined,
        });
        const data = res.data;
        setPassword("");
        setIsLogin(true);
        toast.success(data.message || t("auth.toast_register_success"));
      }
    } catch (err: any) {
      const msg = err.response?.data?.detail || t("auth.error_default");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-emerald-50/80 via-slate-50 to-teal-50/50 flex flex-col justify-between selection:bg-emerald-500 selection:text-white">
      {/* TOP BRAND HEADER */}
      <div className="w-full border-b border-slate-200/60 bg-white/70 backdrop-blur-md sticky top-0 z-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <img src={logoImg} alt="WCERT Logo" className="h-10 w-auto object-contain" />
            <div className="flex flex-col">
              <span className="text-lg font-bold tracking-tight text-emerald-800 leading-tight">
                WCERT FSMS
              </span>
              <span className="text-[10px] text-slate-500 font-medium tracking-wide">
                {t("auth.brand_subtitle")}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden md:flex items-center gap-2.5 text-xs font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100/80 text-emerald-800 border border-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> {t("auth.badge_iso")}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100/80 text-blue-800 border border-blue-200">
                <ShieldCheck className="h-3.5 w-3.5 text-blue-600" /> {t("auth.badge_haccp")}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                <Building className="h-3.5 w-3.5 text-emerald-600" /> {t("auth.badge_ai")}
              </span>
            </div>
            <LanguageSwitcher />
          </div>
        </div>
      </div>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8 lg:p-12">
        <div className="w-full max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
          {/* LEFT COLUMN: HERO INTRO & VALUE PROPOSITIONS (7 COLS) */}
          <div className="lg:col-span-7 space-y-6 lg:pr-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3.5 py-1.5 text-xs font-bold text-emerald-800 border border-emerald-200 shadow-xs">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              {t("auth.hero_pill")}
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.15]">
                {t("auth.hero_title_1")}{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 to-teal-600">
                  {t("auth.hero_title_highlight")}
                </span>{" "}
                {t("auth.hero_title_2")}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl pt-1">
                {t("auth.hero_desc")}
              </p>
            </div>

            {/* 3 CORE HIGHLIGHT CARDS */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2">
              <div className="p-4 rounded-2xl bg-white/90 border border-slate-200/80 shadow-sm hover:shadow-md transition-all space-y-2">
                <div className="h-9 w-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shadow-xs">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div className="text-xs font-bold text-slate-900">{t("auth.card1_title")}</div>
                <div className="text-[11px] text-slate-500 leading-relaxed">
                  {t("auth.card1_desc")}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white/90 border border-slate-200/80 shadow-sm hover:shadow-md transition-all space-y-2">
                <div className="h-9 w-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shadow-xs">
                  <Flame className="h-5 w-5" />
                </div>
                <div className="text-xs font-bold text-slate-900">{t("auth.card2_title")}</div>
                <div className="text-[11px] text-slate-500 leading-relaxed">
                  {t("auth.card2_desc")}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white/90 border border-slate-200/80 shadow-sm hover:shadow-md transition-all space-y-2">
                <div className="h-9 w-9 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shadow-xs">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div className="text-xs font-bold text-slate-900">{t("auth.card3_title")}</div>
                <div className="text-[11px] text-slate-500 leading-relaxed">
                  {t("auth.card3_desc")}
                </div>
              </div>
            </div>

            {/* TRUST STATS BAR */}
            
          </div>

          {/* RIGHT COLUMN: HIGHLIGHTED LOGIN / REGISTER CARD (5 COLS) */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border-2 border-emerald-500/30 bg-white shadow-2xl shadow-emerald-950/10 ring-4 ring-emerald-500/10 overflow-hidden">
              <div className="h-1.5 w-full bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-600" />
              <div className="p-6 sm:p-8 lg:p-9 space-y-6">
              {/* Card Header & Toggle */}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
                      {isLogin ? t("auth.login_title") : t("auth.register_title")}
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      {isLogin ? t("auth.login_subtitle") : t("auth.register_subtitle")}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/25 shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </div>
                </div>

                {/* Tabs Switcher */}
                <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setIsLogin(true);
                      setErrorMsg("");
                    }}
                    className={`py-2.5 text-xs sm:text-sm font-bold rounded-lg transition-all ${
                      isLogin
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {t("auth.tab_login")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsLogin(false);
                      setErrorMsg("");
                      setUsername("");
                      setPassword("");
                    }}
                    className={`py-2.5 text-xs sm:text-sm font-bold rounded-lg transition-all ${
                      !isLogin
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {t("auth.tab_register")}
                  </button>
                </div>
              </div>

              {/* Error Message Box */}
              {errorMsg && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs font-medium text-rose-700 flex items-start gap-2.5 animate-in fade-in">
                  <span className="font-bold">⚠️</span>
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* FORM */}
              <form onSubmit={handleSubmit} className="space-y-4">
                {!isLogin && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="fullName" className="text-xs font-semibold text-slate-700">
                        {t("auth.full_name")} <span className="text-rose-500">*</span>
                      </Label>
                      <div className="relative">
                        <User className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                        <Input
                          id="fullName"
                          required
                          placeholder={t("auth.full_name_placeholder")}
                          className="pl-10 h-11 text-xs sm:text-sm rounded-xl border-slate-300 focus:border-emerald-500 focus:ring-emerald-500"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="department"
                          className="text-xs font-semibold text-slate-700"
                        >
                          {t("auth.department")} <span className="text-rose-500">*</span>
                        </Label>
                        <div className="relative">
                          <Building className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                          <select
                            id="department"
                            className="flex h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-1 pl-10 text-xs sm:text-sm font-medium shadow-xs transition-colors focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            value={department || departments[0]}
                            onChange={(e) => setDepartment(e.target.value)}
                          >
                            {departments.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="phone" className="text-xs font-semibold text-slate-700">
                          {t("auth.phone")}
                        </Label>
                        <div className="relative">
                          <Phone className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                          <Input
                            id="phone"
                            autoComplete="off"
                            placeholder={t("auth.phone_placeholder")}
                            className="pl-10 h-11 text-xs sm:text-sm rounded-xl border-slate-300 focus:border-emerald-500"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>

                    {tenants.length > 0 && (
                      <div className="space-y-1.5">
                        <Label htmlFor="tenantId" className="text-xs font-semibold text-slate-700">
                          {isEn ? "Enterprise" : "Doanh nghiệp trực thuộc"}
                        </Label>
                        <div className="relative">
                          <Building className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                          <select
                            id="tenantId"
                            className="flex h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-1 pl-10 text-xs sm:text-sm font-medium shadow-xs transition-colors focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            value={tenantId}
                            onChange={(e) => setTenantId(e.target.value)}
                          >
                            <option value="">{isEn ? "-- Select enterprise --" : "-- Chọn doanh nghiệp --"}</option>
                            {tenants.map((tn) => (
                              <option key={tn.tenant_id} value={tn.tenant_id}>
                                {tn.tenant_code} — {tn.tenant_name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <Label htmlFor="email" className="text-xs font-semibold text-slate-700">
                        {t("auth.email")}
                      </Label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                        <Input
                          id="email"
                          type="email"
                          autoComplete="off"
                          placeholder={t("auth.email_placeholder")}
                          className="pl-10 h-11 text-xs sm:text-sm rounded-xl border-slate-300 focus:border-emerald-500"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                        />
                      </div>
                    </div>
                  </>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="username" className="text-xs font-semibold text-slate-700">
                    {t("auth.username")} <span className="text-rose-500">*</span>
                  </Label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                    <Input
                      id="username"
                      required
                      autoComplete={isLogin ? "username" : "off"}
                      placeholder={t("auth.username_placeholder")}
                      className="pl-10 h-11 text-xs sm:text-sm rounded-xl border-slate-300 focus:border-emerald-500"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password" className="text-xs font-semibold text-slate-700">
                    {t("auth.password")} <span className="text-rose-500">*</span>
                  </Label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete={isLogin ? "current-password" : "new-password"}
                      placeholder={t("auth.password_placeholder")}
                      className="pl-10 pr-10 h-11 text-xs sm:text-sm rounded-xl border-slate-300 focus:border-emerald-500"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600 focus:outline-none"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {!isLogin && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-[11px]">
                      {passwordRules.map((rule) => (
                        <div
                          key={rule.key}
                          className={`flex items-center gap-1.5 ${
                            password.length === 0
                              ? "text-slate-500"
                              : rule.ok
                                ? "text-emerald-600 font-medium"
                                : "text-rose-600"
                          }`}
                        >
                          {rule.ok ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 shrink-0 opacity-70" />
                          )}
                          <span>{rule.label}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 sm:h-12 text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-lg shadow-emerald-600/25 transition-all mt-2"
                >
                  {loading ? (
                    t("auth.submit_loading")
                  ) : (
                    <span className="flex items-center justify-center gap-2">
                      {isLogin ? t("auth.submit_login") : t("auth.submit_register")}
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  )}
                </Button>
              </form>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* FOOTER */}
      <footer className="w-full border-t border-slate-200/60 bg-white/60 backdrop-blur-xs py-4 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-7xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            {t("auth.footer_copyright", { year: new Date().getFullYear() })}
          </span>
          <span className="text-[11px] text-slate-400 font-mono">
            {t("auth.footer_version")}
          </span>
        </div>
      </footer>
    </div>
  );
}
