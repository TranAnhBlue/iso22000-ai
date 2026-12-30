import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import api from "@/lib/api";
import { printHtml } from "@/lib/print";
import { formService } from "@/services/formService";
import type { TenantFormTemplate } from "@/components/builder/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  BellRing,
  CheckCircle2,
  AlertTriangle,
  Siren,
  RefreshCw,
  Send,
  BarChart3,
  FileDown,
  Printer,
  Clock,
  ShieldAlert,
  Trash2,
} from "lucide-react";

interface SafetyEventItem {
  event_id: string;
  tenant_id?: string | null;
  ccp_id?: string | null;
  batch_number?: string | null;
  severity_level: number;
  status: string;
  title: string;
  description?: string | null;
  escalation_reason?: string | null;
  sla_due_at?: string | null;
  acknowledged_at?: string | null;
  resolved_at?: string | null;
  action_taken?: string | null;
  created_at?: string | null;
}

export function AlertsControlCenterTab({ canEdit = true }: { canEdit?: boolean }) {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith("en");
  const [events, setEvents] = useState<SafetyEventItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [actionTaken, setActionTaken] = useState("");
  const [showSubPanel, setShowSubPanel] = useState(false);
  const [subChannelType, setSubChannelType] = useState<"EMAIL" | "TELEGRAM" | "SMS" | "WEBHOOK">("EMAIL");
  const [subEndpoint, setSubEndpoint] = useState("");
  const [subLabel, setSubLabel] = useState("");
  const [testingSubId, setTestingSubId] = useState<string | null>(null);
  const [submittingSub, setSubmittingSub] = useState(false);
  const [subscriptions, setSubscriptions] = useState<
    Array<{
      subscription_id: string;
      device_label?: string | null;
      endpoint: string;
      created_at?: string | null;
    }>
  >([]);

  const loadSubscriptions = async () => {
    try {
      const res = await api.get("/notifications/subscriptions");
      setSubscriptions(Array.isArray(res.data) ? res.data : []);
    } catch {
      // keep silent if unauthorized
    }
  };

  const loadAlerts = async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (severityFilter !== "ALL") params.severity_level = severityFilter;
      if (statusFilter !== "ALL") params.status = statusFilter;
      const res = await api.get<SafetyEventItem[]>("/alerts", { params });
      setEvents(Array.isArray(res.data) ? res.data : []);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Không thể tải danh sách cảnh báo 3 cấp.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAlerts();
  }, [severityFilter, statusFilter]);

  useEffect(() => {
    if (showSubPanel) {
      void loadSubscriptions();
    }
  }, [showSubPanel]);

  const handleAck = async (eventId: string) => {
    try {
      await api.post(`/alerts/${eventId}/ack`);
      toast.success("Đã xác nhận tiếp nhận cảnh báo (ACK).");
      await loadAlerts();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Không thể xác nhận cảnh báo.");
    }
  };

  const handleResolve = async (eventId: string) => {
    if (!actionTaken.trim()) {
      toast.error("Vui lòng nhập biện pháp khắc phục đã thực hiện.");
      return;
    }
    try {
      await api.post(`/alerts/${eventId}/resolve`, { action_taken: actionTaken.trim() });
      toast.success("Đã đóng sự kiện cảnh báo (RESOLVED).");
      setResolvingId(null);
      setActionTaken("");
      await loadAlerts();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Không thể đóng cảnh báo.");
    }
  };

  const handleEscalateCheck = async () => {
    try {
      const res = await api.post<{ escalated_count?: number }>("/alerts/escalate-check");
      toast.success(
        `Đã rà soát SLA & lặp lại lỗi: ${res.data?.escalated_count ?? 0} sự kiện leo thang Mức 3.`,
      );
      await loadAlerts();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Không thể kiểm tra leo thang SLA.");
    }
  };

  const handleRetryOutbox = async () => {
    try {
      const res = await api.post<{ retried_count?: number; sent_count?: number; failed_count?: number }>("/alerts/outbox/retry");
      const sent = res.data?.sent_count ?? res.data?.retried_count ?? 0;
      const failed = res.data?.failed_count ?? 0;
      if (failed > 0) {
        toast.warning(`Outbox: đã gửi ${sent} bản tin, thất bại ${failed} bản tin (kiểm tra lại Webhook URL).`);
      } else {
        toast.success(`Đã xử lý hàng đợi Outbox (${sent} bản tin đã gửi).`);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Không thể thử lại hàng đợi thông báo.");
    }
  };

  const handleSaveSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = subEndpoint.trim();
    if (!raw) {
      toast.error(isEn ? "Please enter a recipient address." : "Vui lòng nhập thông tin nhận cảnh báo.");
      return;
    }
    let formattedEndpoint = raw;
    if (subChannelType === "EMAIL") {
      if (!raw.includes("@")) {
        toast.error(isEn ? "Invalid email address." : "Địa chỉ Email chưa hợp lệ.");
        return;
      }
      formattedEndpoint = raw.startsWith("mailto:") ? raw : `mailto:${raw}`;
    } else if (subChannelType === "TELEGRAM") {
      formattedEndpoint = raw.startsWith("telegram://") ? raw : `telegram://${raw}`;
    } else if (subChannelType === "SMS") {
      formattedEndpoint = raw.startsWith("sms://") ? raw : `sms://${raw}`;
    } else if (!raw.startsWith("http://") && !raw.startsWith("https://")) {
      toast.error(isEn ? "Webhook URL must start with http:// or https://" : "Đường dẫn Webhook phải bắt đầu bằng http:// hoặc https://");
      return;
    }
    setSubmittingSub(true);
    try {
      await api.post("/notifications/subscriptions", {
        endpoint: formattedEndpoint,
        device_label: subLabel.trim() || subChannelType,
      });
      toast.success("Đã đăng ký kênh nhận cảnh báo 3 cấp.");
      setSubEndpoint("");
      await loadSubscriptions();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Không thể đăng ký kênh thông báo.");
    } finally {
      setSubmittingSub(false);
    }
  };

  const handleTestSubscription = async (sub: {
    subscription_id: string;
    device_label?: string | null;
    endpoint: string;
  }) => {
    setTestingSubId(sub.subscription_id);
    try {
      const res = await api.post(`/notifications/subscriptions/${sub.subscription_id}/test`);
      toast.success(
        res.data?.message ||
          (isEn ? "Test notification sent!" : "Đã gửi thông báo thử nghiệm thành công!"),
      );
    } catch (err: any) {
      toast.error(
        err?.response?.data?.detail ||
          (isEn ? "Failed to send test notification." : "Không thể gửi thông báo thử nghiệm."),
      );
    } finally {
      setTestingSubId(null);
    }
  };

  const handleDeleteSubscription = async (id: string) => {
    try {
      await api.delete(`/notifications/subscriptions/${id}`);
      toast.success("Đã xóa kênh nhận thông báo.");
      await loadSubscriptions();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Không thể xóa kênh nhận thông báo.");
    }
  };

  const levelBadge = (lvl: number) => {
    if (lvl >= 3) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 border border-rose-200 px-2.5 py-0.5 text-[11px] font-bold">
          <Siren className="w-3 h-3" /> {isEn ? "Level 3 — Critical / Escalated" : "Mức 3 — Khẩn cấp / Leo thang"}
        </span>
      );
    }
    if (lvl === 2) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold">
          <AlertTriangle className="w-3 h-3" /> {isEn ? "Level 2 — CCP Limit Breach" : "Mức 2 — Vượt ngưỡng CCP"}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 text-sky-800 border border-sky-200 px-2.5 py-0.5 text-[11px] font-bold">
        <BellRing className="w-3 h-3" /> {isEn ? "Level 1 — Early Warning" : "Mức 1 — Cảnh báo sớm"}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border bg-card p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-rose-600" />
              {isEn
                ? "3-Level Alert Control Center & SLA Escalation (AG-10)"
                : "Trung tâm Cảnh báo 3 Cấp & Leo thang SLA (AG-10)"}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {isEn
                ? "Monitor early warnings (Level 1), CCP limit breaches (Level 2), and SLA overdue / recurring escalations (Level 3)."
                : "Theo dõi cảnh báo sớm (Mức 1), vượt ngưỡng giới hạn tới hạn (Mức 2) và leo thang quá hạn SLA / tái diễn (Mức 3)."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <>
                <Button size="sm" variant="outline" onClick={handleEscalateCheck} className="gap-1.5 text-xs">
                  <Clock className="h-3.5 w-3.5 text-rose-600" />{" "}
                  {isEn ? "Check SLA Escalation" : "Rà soát leo thang SLA"}
                </Button>
                <Button size="sm" variant="outline" onClick={handleRetryOutbox} className="gap-1.5 text-xs" title={isEn ? "Send alerts that failed or are waiting in queue" : "Gửi lại các cảnh báo đang chờ trong hàng đợi (khi mất mạng hoặc mới thêm kênh)"}>
                  <Send className="h-3.5 w-3.5 text-blue-600" /> {isEn ? "Retry Pending Alerts" : "Gửi lại thông báo chờ"}
                </Button>
              </>
            )}
            <Button
              size="sm"
              variant={showSubPanel ? "default" : "outline"}
              onClick={() => setShowSubPanel((v) => !v)}
              className="gap-1.5 text-xs"
            >
              <BellRing className="h-3.5 w-3.5" /> {isEn ? "Notification Channels" : "Kênh nhận thông báo"}
            </Button>
            <Button size="sm" variant="ghost" onClick={loadAlerts} disabled={loading} className="gap-1 text-xs">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>

        {showSubPanel && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 space-y-3">
            <div className="text-xs text-blue-900">
              {isEn ? (
                <>
                  <strong>Quick Guide:</strong> Choose a channel (<strong>Email</strong>, <strong>Telegram</strong>, <strong>SMS</strong>, or <strong>Webhook</strong>), enter your recipient address, and click <strong>Register Channel</strong>. The system automatically dispatches alerts whenever a CCP breach or SLA escalation occurs. Click <strong>Retry Pending Alerts</strong> to resend queued alerts after network recovery.
                </>
              ) : (
                <>
                  <strong>Hướng dẫn nhanh:</strong> Chọn loại kênh (<strong>Email</strong>, <strong>Telegram</strong>, <strong>SMS</strong> hoặc <strong>Zalo OA / Webhook</strong>), nhập địa chỉ nhận của bạn hoặc nhóm rồi bấm <strong>Đăng ký kênh</strong>. Khi có sự cố vượt ngưỡng CCP, hệ thống sẽ tự động gửi thông báo tới các kênh đã đăng ký. Bấm <strong>Gửi lại thông báo chờ</strong> để gửi bù các tin đang chờ trong hàng đợi (nếu có).
                </>
              )}
            </div>
            <form
              onSubmit={handleSaveSubscription}
              className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
            >
              <div>
                <Label className="text-xs font-bold text-slate-800">
                  {isEn ? "Channel Type" : "Loại kênh nhận thông báo"}
                </Label>
                <select
                  value={subChannelType}
                  onChange={(e) => {
                    setSubChannelType(e.target.value as any);
                    setSubEndpoint("");
                  }}
                  className="mt-1 w-full h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
                >
                  <option value="EMAIL">{isEn ? "Email Alert" : "Email nhận cảnh báo"}</option>
                  <option value="TELEGRAM">{isEn ? "Telegram (Group / User)" : "Telegram (Nhóm / Cá nhân)"}</option>
                  <option value="SMS">{isEn ? "SMS Message" : "Tin nhắn SMS"}</option>
                  <option value="WEBHOOK">{isEn ? "Webhook (Zalo OA / External)" : "Webhook (Zalo OA / Hệ thống khác)"}</option>
                </select>
              </div>
              <div>
                <Label className="text-xs font-bold text-slate-800">
                  {isEn ? "Recipient Name / Group" : "Tên người / Nhóm nhận"}
                </Label>
                <Input
                  value={subLabel}
                  onChange={(e) => setSubLabel(e.target.value)}
                  placeholder={isEn ? "e.g. QA Shift Lead" : "VD: QA Ca sáng / Giám đốc"}
                  className="mt-1 bg-white text-xs"
                />
              </div>
              <div>
                <Label className="text-xs font-bold text-slate-800">
                  {subChannelType === "EMAIL"
                    ? isEn ? "Email Address *" : "Địa chỉ Email *"
                    : subChannelType === "TELEGRAM"
                      ? isEn ? "Telegram Chat ID *" : "Telegram Chat ID *"
                      : subChannelType === "SMS"
                        ? isEn ? "Phone Number *" : "Số điện thoại *"
                        : isEn ? "Webhook URL *" : "Đường dẫn Webhook *"}
                </Label>
                <Input
                  value={subEndpoint}
                  onChange={(e) => setSubEndpoint(e.target.value)}
                  placeholder={
                    subChannelType === "EMAIL"
                      ? "VD: qa@congty.vn"
                      : subChannelType === "TELEGRAM"
                        ? "VD: -100123456789 (hoặc token@chat_id)"
                        : subChannelType === "SMS"
                          ? "VD: 0987654321"
                          : "https://..."
                  }
                  className="mt-1 bg-white text-xs"
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={submittingSub} className="bg-blue-600 hover:bg-blue-700 text-white text-xs">
                  {submittingSub
                    ? isEn ? "Saving..." : "Đang lưu..."
                    : isEn ? "Register Channel" : "Đăng ký kênh"}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setShowSubPanel(false)} className="text-xs">
                  {isEn ? "Close" : "Đóng"}
                </Button>
              </div>
            </form>

            <div className="space-y-1.5 pt-2 border-t border-blue-200/80">
              <div className="text-[11px] font-bold uppercase tracking-wider text-blue-900">
                {isEn
                  ? `Registered Channels (${subscriptions.length})`
                  : `Kênh đã đăng ký (${subscriptions.length})`}
              </div>
              {subscriptions.length === 0 ? (
                <p className="text-xs text-slate-600">
                  {isEn
                    ? "No notification channels registered yet."
                    : "Chưa có kênh nhận thông báo nào được đăng ký."}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {subscriptions.map((sub) => (
                    <div
                      key={sub.subscription_id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-blue-200/70 bg-white px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {sub.device_label || (isEn ? "Notification Channel" : "Kênh thông báo")}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 truncate">{sub.endpoint}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={testingSubId === sub.subscription_id}
                          onClick={() => handleTestSubscription(sub)}
                          className="h-7 px-2.5 text-[11px] font-semibold border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white gap-1"
                          title={isEn ? "Send a test notification to this channel" : "Gửi tin nhắn thử nghiệm tới kênh này"}
                        >
                          <Send className="h-3 w-3" />
                          {testingSubId === sub.subscription_id
                            ? isEn ? "Sending..." : "Đang gửi..."
                            : isEn ? "Send Test" : "Gửi thử"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDeleteSubscription(sub.subscription_id)}
                          className="h-7 px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700 shrink-0"
                          title={isEn ? "Remove channel" : "Xóa kênh"}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="rounded-lg border bg-background px-3 py-1.5 text-xs font-medium"
          >
            <option value="ALL">{isEn ? "All levels" : "Tất cả mức độ"}</option>
            <option value="1">{isEn ? "Level 1 — Early Warning" : "Mức 1 — Cảnh báo sớm"}</option>
            <option value="2">{isEn ? "Level 2 — CCP Limit Breach" : "Mức 2 — Vượt ngưỡng CCP"}</option>
            <option value="3">{isEn ? "Level 3 — Critical / Escalated" : "Mức 3 — Khẩn cấp / Leo thang"}</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border bg-background px-3 py-1.5 text-xs font-medium"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="OPEN">OPEN (Mới phát sinh)</option>
            <option value="ACKED">ACKED (Đã tiếp nhận)</option>
            <option value="RESOLVED">RESOLVED (Đã khắc phục)</option>
          </select>
          <span className="text-xs text-muted-foreground ml-auto">
            Tổng: <strong>{events.length}</strong> sự kiện
          </span>
        </div>

        <div className="space-y-2.5">
          {events.length === 0 ? (
            <div className="rounded-xl border border-dashed p-8 text-center text-xs text-muted-foreground">
              Không có sự kiện cảnh báo nào khớp bộ lọc hiện tại.
            </div>
          ) : (
            events.map((ev) => (
              <div
                key={ev.event_id}
                className="rounded-xl border bg-background p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {levelBadge(ev.severity_level)}
                    <span className="rounded-md bg-slate-100 text-slate-800 px-2 py-0.5 text-[11px] font-bold">
                      {ev.status}
                    </span>
                    {ev.batch_number && (
                      <span className="text-[11px] font-mono text-slate-600">
                        Lô: <strong>{ev.batch_number}</strong>
                      </span>
                    )}
                    {ev.escalation_reason && (
                      <span className="text-[11px] text-rose-700 font-semibold">
                        ({ev.escalation_reason})
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-sm text-foreground">{ev.title}</div>
                  {ev.description && <div className="text-xs text-muted-foreground">{ev.description}</div>}
                  <div className="text-[11px] text-slate-500 flex flex-wrap gap-3">
                    {ev.created_at && <span>Phát sinh: {new Date(ev.created_at).toLocaleString("vi-VN")}</span>}
                    {ev.sla_due_at && <span>Hạn SLA: {new Date(ev.sla_due_at).toLocaleString("vi-VN")}</span>}
                    {ev.action_taken && (
                      <span className="text-emerald-700 font-semibold">Khắc phục: {ev.action_taken}</span>
                    )}
                  </div>
                </div>

                {canEdit && ev.status !== "RESOLVED" && (
                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <div className="flex items-center gap-2">
                      {ev.status === "OPEN" && (
                        <Button size="sm" variant="outline" onClick={() => handleAck(ev.event_id)} className="text-xs">
                          Tiếp nhận (ACK)
                        </Button>
                      )}
                      <Button
                        size="sm"
                        onClick={() => {
                          setResolvingId(resolvingId === ev.event_id ? null : ev.event_id);
                          setActionTaken("");
                        }}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Đóng xử lý
                      </Button>
                    </div>
                    {resolvingId === ev.event_id && (
                      <div className="flex items-center gap-1.5 w-full md:w-72">
                        <Input
                          value={actionTaken}
                          onChange={(e) => setActionTaken(e.target.value)}
                          placeholder="Nhập hành động khắc phục..."
                          className="h-8 text-xs"
                        />
                        <Button size="sm" onClick={() => handleResolve(ev.event_id)} className="h-8 text-xs">
                          Lưu
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function PilotReportTab() {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith("en");
  const today = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const minusDays = (days: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() - days);
    return iso(d);
  };

  const [baselineStart, setBaselineStart] = useState(minusDays(60));
  const [baselineEnd, setBaselineEnd] = useState(minusDays(31));
  const [pilotStart, setPilotStart] = useState(minusDays(30));
  const [pilotEnd, setPilotEnd] = useState(iso(today));
  const [datasetTag, setDatasetTag] = useState("PRODUCTION");
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [report, setReport] = useState<any>(null);
  const [lastSnapshot, setLastSnapshot] = useState<any>(null);
  const [formTemplates, setFormTemplates] = useState<TenantFormTemplate[]>([]);
  const [selectedFormId, setSelectedFormId] = useState<string>("ALL");
  const [selectedRecordCode, setSelectedRecordCode] = useState<string>("ALL");
  const [formSubmissions, setFormSubmissions] = useState<any[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);

  const loadPilotReport = async () => {
    setLoading(true);
    try {
      const res = await api.get("/reports/pilot", {
        params: {
          baseline_start: baselineStart,
          baseline_end: baselineEnd,
          pilot_start: pilotStart,
          pilot_end: pilotEnd,
          dataset_tag: datasetTag,
        },
      });
      setReport(res.data);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Không thể tải báo cáo thí điểm trước–sau.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPilotReport();
    formService
      .listTemplates()
      .then((list) => setFormTemplates(Array.isArray(list) ? list : []))
      .catch(() => setFormTemplates([]));
  }, []);

  useEffect(() => {
    setSelectedRecordCode("ALL");
    if (selectedFormId === "ALL") {
      setFormSubmissions([]);
      return;
    }
    setLoadingSubmissions(true);
    formService
      .listSubmissions({ template_id: selectedFormId })
      .then((rows) => setFormSubmissions(Array.isArray(rows) ? rows : []))
      .catch(() => setFormSubmissions([]))
      .finally(() => setLoadingSubmissions(false));
  }, [selectedFormId]);

  const selectedTemplate = formTemplates.find((t) => t.template_id === selectedFormId) || null;
  const recordCodeOptions = (selectedTemplate?.schema_json?.sections || [])
    .map((s) => ({
      code: (s.record_code || "").trim(),
      title: s.title,
      fieldNames: (s.fields || []).map((f) => f.name),
    }))
    .filter((item) => item.code.length > 0);

  const handleExportSnapshot = async () => {
    setExporting(true);
    try {
      const res = await api.post("/reports/exports", {
        period_start: pilotStart,
        period_end: pilotEnd,
        baseline_start: baselineStart,
        baseline_end: baselineEnd,
        dataset_tag: datasetTag,
      });
      setLastSnapshot(res.data);
      toast.success(`Đã lưu snapshot báo cáo (${res.data.snapshot_id?.slice(0, 8)}).`);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Không thể xuất snapshot báo cáo.");
    } finally {
      setExporting(false);
    }
  };

  const handlePrintPdf = () => {
    if (!report) return;
    const k = report.kpis || {};
    const html = `
      <h1>BÁO CÁO ĐÁNH GIÁ THÍ ĐIỂM TRƯỚC – SAU (ISO 22000 FSMS)</h1>
      <p><strong>Giai đoạn Baseline (Trước):</strong> ${baselineStart} → ${baselineEnd}</p>
      <p><strong>Giai đoạn Pilot (Sau):</strong> ${pilotStart} → ${pilotEnd} | <strong>Nguồn dữ liệu:</strong> ${datasetTag} | <strong>Công thức:</strong> ${report.formula_version || "v1.0"}</p>
      <table border="1" cellspacing="0" cellpadding="8" style="width:100%; border-collapse:collapse; margin-top:16px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th>Chỉ số KPI Thí điểm</th>
            <th>Kết quả</th>
            <th>Chi tiết mẫu số liệu</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Tỷ lệ số hóa nhật ký CCP/hồ sơ</td>
            <td><strong>${k.digitization_rate?.rate_percent != null ? k.digitization_rate.rate_percent + "%" : "Chưa đủ dữ liệu"}</strong></td>
            <td>Số hóa: ${k.digitization_rate?.numerator ?? 0} / Tổng: ${k.digitization_rate?.denominator ?? 0}</td>
          </tr>
          <tr>
            <td>Mức giảm thời gian xử lý sai lệch CCP</td>
            <td><strong>${k.deviation_handling_reduction?.reduction_percent != null ? k.deviation_handling_reduction.reduction_percent + "%" : "Chưa đủ dữ liệu"}</strong></td>
            <td>Trước: ${k.deviation_handling_reduction?.before_avg_minutes ?? "—"} phút (${k.deviation_handling_reduction?.before_count ?? 0} ca) | Sau: ${k.deviation_handling_reduction?.after_avg_minutes ?? "—"} phút (${k.deviation_handling_reduction?.after_count ?? 0} ca)</td>
          </tr>
          <tr>
            <td>Tỷ lệ cảnh báo sớm (Mức 1 / Vi phạm)</td>
            <td><strong>${k.early_warning_rate?.rate_percent != null ? k.early_warning_rate.rate_percent + "%" : "Chưa đủ dữ liệu"}</strong></td>
            <td>Cảnh báo sớm: ${k.early_warning_rate?.numerator ?? 0} / Vi phạm tới hạn: ${k.early_warning_rate?.denominator ?? 0}</td>
          </tr>
        </tbody>
      </table>
    `;
    printHtml(html);
  };

  const kpis = report?.kpis || {};

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border bg-card p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-emerald-600" />
              {isEn ? "Before–After Pilot Evaluation Report (AG-15)" : "Báo cáo Thí điểm Trước – Sau (AG-15)"}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {isEn
                ? "Compare digitization rate, deviation handling time, and early warning rate between Baseline and Pilot periods."
                : "So sánh tỷ lệ số hóa hồ sơ, thời gian xử lý sai lệch và cảnh báo sớm giữa giai đoạn Baseline và Pilot."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={loadPilotReport} disabled={loading} className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />{" "}
              {isEn ? "Compute KPIs" : "Tính toán KPI"}
            </Button>
            <Button size="sm" variant="outline" onClick={handleExportSnapshot} disabled={exporting} className="gap-1.5 text-xs">
              <FileDown className="h-3.5 w-3.5" />{" "}
              {exporting ? (isEn ? "Saving..." : "Đang lưu...") : isEn ? "Save Snapshot" : "Lưu Snapshot"}
            </Button>
            <Button size="sm" variant="outline" onClick={handlePrintPdf} disabled={!report} className="gap-1.5 text-xs">
              <Printer className="h-3.5 w-3.5" /> {isEn ? "Print PDF" : "In PDF"}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 rounded-xl border bg-slate-50/70 p-3">
          <div>
            <Label className="text-[11px] font-bold text-slate-700">Baseline từ ngày</Label>
            <Input type="date" value={baselineStart} onChange={(e) => setBaselineStart(e.target.value)} className="mt-1 h-8 text-xs bg-white" />
          </div>
          <div>
            <Label className="text-[11px] font-bold text-slate-700">Baseline đến ngày</Label>
            <Input type="date" value={baselineEnd} onChange={(e) => setBaselineEnd(e.target.value)} className="mt-1 h-8 text-xs bg-white" />
          </div>
          <div>
            <Label className="text-[11px] font-bold text-slate-700">Pilot từ ngày</Label>
            <Input type="date" value={pilotStart} onChange={(e) => setPilotStart(e.target.value)} className="mt-1 h-8 text-xs bg-white" />
          </div>
          <div>
            <Label className="text-[11px] font-bold text-slate-700">Pilot đến ngày</Label>
            <Input type="date" value={pilotEnd} onChange={(e) => setPilotEnd(e.target.value)} className="mt-1 h-8 text-xs bg-white" />
          </div>
          <div>
            <Label className="text-[11px] font-bold text-slate-700">Tập dữ liệu</Label>
            <select
              value={datasetTag}
              onChange={(e) => setDatasetTag(e.target.value)}
              className="mt-1 h-8 w-full rounded-md border bg-white px-2 text-xs font-medium"
            >
              <option value="PRODUCTION">PRODUCTION</option>
              <option value="ALL">ALL (Gồm dữ liệu mẫu)</option>
            </select>
          </div>
          <div>
            <Label className="text-[11px] font-bold text-slate-700">Biểu mẫu (Menu Biểu mẫu)</Label>
            <select
              value={selectedFormId}
              onChange={(e) => setSelectedFormId(e.target.value)}
              className="mt-1 h-8 w-full rounded-md border bg-white px-2 text-xs font-medium"
            >
              <option value="ALL">Tất cả biểu mẫu ({formTemplates.length})</option>
              {formTemplates.map((tpl) => (
                <option key={tpl.template_id} value={tpl.template_id}>
                  [{tpl.form_code}] {tpl.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border bg-background p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-500 uppercase">Tỷ lệ số hóa hồ sơ CCP</div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">Mục tiêu ≥ 90%</span>
            </div>
            <div className="text-2xl font-black text-emerald-700">
              {kpis.digitization_rate?.rate_percent != null ? `${kpis.digitization_rate.rate_percent}%` : "Chưa đủ dữ liệu"}
            </div>
            <div className="text-xs text-muted-foreground">
              Bản ghi số hóa: <strong>{kpis.digitization_rate?.numerator ?? 0}</strong> / Tổng: <strong>{kpis.digitization_rate?.denominator ?? 0}</strong>
            </div>
            <div className="text-[11px] text-slate-500">Menu thực hiện: <strong>HACCP & Giám sát CCP</strong>, <strong>Biểu mẫu</strong></div>
          </div>

          <div className="rounded-xl border bg-background p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-500 uppercase">Giảm thời gian xử lý sai lệch</div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800">Mục tiêu giảm ≥ 20%</span>
            </div>
            <div className="text-2xl font-black text-blue-700">
              {kpis.deviation_handling_reduction?.reduction_percent != null
                ? `${kpis.deviation_handling_reduction.reduction_percent}%`
                : "Chưa đủ dữ liệu"}
            </div>
            <div className="text-xs text-muted-foreground">
              Trước: <strong>{kpis.deviation_handling_reduction?.before_avg_minutes ?? "—"}</strong> phút ({kpis.deviation_handling_reduction?.before_count ?? 0} ca) · Sau:{" "}
              <strong>{kpis.deviation_handling_reduction?.after_avg_minutes ?? "—"}</strong> phút ({kpis.deviation_handling_reduction?.after_count ?? 0} ca)
            </div>
            <div className="text-[11px] text-slate-500">Menu thực hiện: <strong>NC & CAPA</strong>, <strong>Cảnh báo 3 Cấp</strong></div>
          </div>

          <div className="rounded-xl border bg-background p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-500 uppercase">Cảnh báo sớm xu hướng CCP</div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">Mục tiêu ≥ 70%</span>
            </div>
            <div className="text-2xl font-black text-amber-600">
              {kpis.early_warning_rate?.rate_percent != null ? `${kpis.early_warning_rate.rate_percent}%` : "Chưa đủ dữ liệu"}
            </div>
            <div className="text-xs text-muted-foreground">
              Cảnh báo sớm: <strong>{kpis.early_warning_rate?.numerator ?? 0}</strong> / Vi phạm tới hạn: <strong>{kpis.early_warning_rate?.denominator ?? 0}</strong>
            </div>
            <div className="text-[11px] text-slate-500">Menu thực hiện: <strong>HACCP (đo liên tục)</strong>, <strong>Cảnh báo Mức 1</strong></div>
          </div>
        </div>

        {selectedTemplate && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Chiết xuất dữ liệu riêng theo Biểu mẫu: [{selectedTemplate.form_code}] {selectedTemplate.title}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {recordCodeOptions.length > 0
                    ? `Biểu mẫu gồm ${recordCodeOptions.length} hồ sơ con (${recordCodeOptions.map((r) => r.code).join(", ")}). Chọn Mã hồ sơ để tách báo cáo riêng lẻ.`
                    : `Tổng số lượt nộp hồ sơ đã ghi nhận: ${formSubmissions.length}.`}
                </p>
              </div>
              {recordCodeOptions.length > 0 && (
                <select
                  value={selectedRecordCode}
                  onChange={(e) => setSelectedRecordCode(e.target.value)}
                  className="h-8 rounded-md border bg-white px-2.5 text-xs font-semibold text-slate-800"
                >
                  <option value="ALL">Tất cả mã hồ sơ ({recordCodeOptions.length})</option>
                  {recordCodeOptions.map((rc) => (
                    <option key={rc.code} value={rc.code}>
                      {rc.code} — {rc.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {loadingSubmissions ? (
              <p className="text-xs text-slate-500">Đang tải dữ liệu hồ sơ...</p>
            ) : formSubmissions.length === 0 ? (
              <p className="text-xs text-slate-500 italic">Chưa có bản ghi nào được nộp cho biểu mẫu này.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-[11px] font-bold text-slate-700">
                    <tr>
                      <th className="px-3 py-2">Thời gian nộp</th>
                      <th className="px-3 py-2">Người nộp</th>
                      <th className="px-3 py-2">Điểm tuân thủ</th>
                      <th className="px-3 py-2">Dữ liệu chiết xuất {selectedRecordCode !== "ALL" ? `(${selectedRecordCode})` : ""}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {formSubmissions.slice(0, 20).map((sub: any) => {
                      const activeFieldNames =
                        selectedRecordCode !== "ALL"
                          ? recordCodeOptions.find((r) => r.code === selectedRecordCode)?.fieldNames || []
                          : null;
                      const vals = sub.values_json || {};
                      const filteredEntries = Object.entries(vals).filter(([k]) =>
                        activeFieldNames ? activeFieldNames.includes(k) : true,
                      );
                      return (
                        <tr key={sub.submission_id}>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {sub.submitted_at ? new Date(sub.submitted_at).toLocaleString("vi-VN") : "—"}
                          </td>
                          <td className="px-3 py-2">{sub.submitted_by_name || "—"}</td>
                          <td className="px-3 py-2 font-bold text-emerald-700">
                            {sub.compliance_score != null ? `${sub.compliance_score}%` : "—"}
                          </td>
                          <td className="px-3 py-2 text-[11px] text-slate-700 max-w-md truncate">
                            {filteredEntries.length === 0
                              ? "Không có dữ liệu cho mã hồ sơ này"
                              : filteredEntries
                                  .slice(0, 4)
                                  .map(([k, v]) => `${k}: ${Array.isArray(v) ? `${v.length} dòng` : String(v)}`)
                                  .join(" · ")}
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

        {lastSnapshot && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
            <span>
              Đã lưu Snapshot: <strong className="font-mono">{lastSnapshot.snapshot_id}</strong> (Công thức{" "}
              {lastSnapshot.formula_version})
            </span>
            <span className="text-[11px] text-emerald-700">
              Thời điểm: {lastSnapshot.created_at ? new Date(lastSnapshot.created_at).toLocaleString("vi-VN") : "Vừa xong"}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
