import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Cpu, Plus, RefreshCw, Trash2, CheckCircle2, Code2 } from "lucide-react";

interface ConnectorItem {
  connector_id: string;
  source_code: string;
  source_name: string;
  endpoint_url?: string | null;
  last_checkpoint?: string | null;
  last_error?: string | null;
  status: string;
  created_at?: string | null;
}

export function ApiConnectorsPanel({ canEdit = true }: { canEdit?: boolean }) {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith("en");
  const [connectors, setConnectors] = useState<ConnectorItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sourceCode, setSourceCode] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [endpointUrl, setEndpointUrl] = useState("");

  const loadConnectors = async () => {
    setLoading(true);
    try {
      const res = await api.get<ConnectorItem[]>("/ingestion/connectors");
      setConnectors(Array.isArray(res.data) ? res.data : []);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Không thể tải danh sách kết nối API / Cảm biến.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadConnectors();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceCode.trim() || !sourceName.trim()) {
      toast.error("Vui lòng nhập Mã nguồn (source_code) và Tên kết nối.");
      return;
    }
    setSaving(true);
    try {
      await api.post("/ingestion/connectors", {
        source_code: sourceCode.trim().toUpperCase(),
        source_name: sourceName.trim(),
        endpoint_url: endpointUrl.trim() || undefined,
        status: "ACTIVE",
      });
      toast.success("Đã lưu cấu hình kết nối dữ liệu doanh nghiệp.");
      setSourceCode("");
      setSourceName("");
      setEndpointUrl("");
      await loadConnectors();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Không thể lưu cấu hình kết nối.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (connectorId: string) => {
    if (!window.confirm("Xóa cấu hình kết nối này?")) return;
    try {
      await api.delete(`/ingestion/connectors/${connectorId}`);
      toast.success("Đã xóa cấu hình kết nối.");
      await loadConnectors();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Không thể xóa cấu hình kết nối.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border bg-card p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <Cpu className="h-5 w-5 text-blue-600" />
              {isEn
                ? "Enterprise API / Sensor & ERP Connectors (AG-04)"
                : "Kết nối API / Cảm biến & Phần mềm Doanh nghiệp (AG-04)"}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {isEn
                ? "Manage automated idempotent CCP measurement feeds from ERP, SCADA, or temperature sensors."
                : "Quản lý nguồn đẩy số liệu đo đạc CCP tự động từ ERP, SCADA hoặc cảm biến nhiệt độ theo chuẩn idempotent."}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={loadConnectors} disabled={loading} className="gap-1.5 text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> {isEn ? "Reload" : "Tải lại"}
          </Button>
        </div>

        {canEdit && (
          <form
            onSubmit={handleSave}
            className="rounded-xl border bg-slate-50/70 p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
          >
            <div>
              <Label className="text-xs font-bold text-slate-800">Mã nguồn (source_code) *</Label>
              <Input
                value={sourceCode}
                onChange={(e) => setSourceCode(e.target.value)}
                placeholder="VD: SCADA_KHO_LANH_01"
                className="mt-1 bg-white text-xs font-mono"
              />
            </div>
            <div>
              <Label className="text-xs font-bold text-slate-800">Tên hệ thống / Thiết bị *</Label>
              <Input
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                placeholder="VD: Cảm biến kho lạnh -18°C"
                className="mt-1 bg-white text-xs"
              />
            </div>
            <div>
              <Label className="text-xs font-bold text-slate-800">Endpoint / Gateway URL</Label>
              <Input
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                placeholder="https://erp.company.vn/api/..."
                className="mt-1 bg-white text-xs"
              />
            </div>
            <div>
              <Button type="submit" disabled={saving} className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs gap-1.5">
                <Plus className="h-3.5 w-3.5" /> {saving ? "Đang lưu..." : "Thêm / Cập nhật"}
              </Button>
            </div>
          </form>
        )}

        <div className="space-y-2">
          {connectors.length === 0 ? (
            <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
              Chưa có cấu hình kết nối API / Cảm biến nào cho doanh nghiệp này.
            </div>
          ) : (
            connectors.map((c) => (
              <div
                key={c.connector_id}
                className="rounded-xl border bg-background p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                      {c.source_code}
                    </span>
                    <span className="font-bold text-sm text-foreground">{c.source_name}</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold">
                      <CheckCircle2 className="h-3 w-3" /> {c.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap gap-3">
                    {c.endpoint_url && <span>URL: {c.endpoint_url}</span>}
                    <span>Checkpoint: {c.last_checkpoint || "Chưa đồng bộ"}</span>
                  </div>
                </div>
                {canEdit && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDelete(c.connector_id)}
                    className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 text-xs self-end sm:self-center"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            ))
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-900 text-slate-100 p-3.5 text-xs space-y-1.5">
          <div className="font-bold flex items-center gap-1.5 text-emerald-400">
            <Code2 className="h-4 w-4" /> Chuẩn API đẩy dữ liệu đo đạc tự động (Webhook / Gateway)
          </div>
          <div className="font-mono text-[11px] text-slate-300">
            POST /api/v1/ingestion/measurements
          </div>
          <pre className="text-[11px] text-slate-300 overflow-x-auto bg-slate-950/70 p-2 rounded-lg">
{`{
  "source_code": "SCADA_KHO_LANH_01",
  "source_record_id": "rec-20261209-001",
  "ccp_code": "CCP-1",
  "batch_number": "LOT-20261209-01",
  "measured_value": -18.5,
  "unit": "°C"
}`}
          </pre>
        </div>
      </div>
    </div>
  );
}
