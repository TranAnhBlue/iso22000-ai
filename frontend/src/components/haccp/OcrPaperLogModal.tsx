import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import api from "@/lib/api";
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
import { toast } from "sonner";
import { Camera, CheckCircle2, FileScan, AlertTriangle } from "lucide-react";

interface CcpLite {
  ccp_id: string;
  ccp_code: string;
  step_name?: string | null;
  critical_limit?: string | Record<string, any> | null;
}

interface OcrPaperLogModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ccps: CcpLite[];
  onConfirmed: () => void;
}

export function OcrPaperLogModal({
  open,
  onOpenChange,
  ccps,
  onConfirmed,
}: OcrPaperLogModalProps) {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith("en");
  const [ccpId, setCcpId] = useState<string>(ccps[0]?.ccp_id || "");
  const [imageDataUrl, setImageDataUrl] = useState<string>("");
  const [rawText, setRawText] = useState<string>("");
  const [batchHint, setBatchHint] = useState<string>("");
  const [submittingJob, setSubmittingJob] = useState(false);

  const [job, setJob] = useState<any>(null);
  const [confirmBatch, setConfirmBatch] = useState("");
  const [confirmValue, setConfirmValue] = useState("");
  const [confirmUnit, setConfirmUnit] = useState("°C");
  const [deviationAction, setDeviationAction] = useState("");
  const [confirming, setConfirming] = useState(false);

  const resetAll = () => {
    setJob(null);
    setImageDataUrl("");
    setRawText("");
    setBatchHint("");
    setConfirmBatch("");
    setConfirmValue("");
    setConfirmUnit("°C");
    setDeviationAction("");
  };

  const handleFileChange = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1024;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setImageDataUrl(canvas.toDataURL("image/jpeg", 0.78));
        } else {
          setImageDataUrl(String(reader.result || ""));
        }
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCcpId = ccpId || ccps[0]?.ccp_id;
    if (!targetCcpId) {
      toast.error("Vui lòng chọn điểm kiểm soát CCP.");
      return;
    }
    if (!imageDataUrl && !rawText.trim()) {
      toast.error("Vui lòng chụp/tải ảnh nhật ký giấy hoặc nhập nội dung đọc được.");
      return;
    }
    setSubmittingJob(true);
    try {
      const res = await api.post("/ingestion/ocr-jobs", {
        ccp_id: targetCcpId,
        image_url: imageDataUrl || undefined,
        raw_text: rawText.trim() || undefined,
        batch_number_hint: batchHint.trim() || undefined,
      });
      const created = res.data;
      setJob(created);
      const ext = created.extracted_fields || {};
      setConfirmBatch(ext.batch_number || batchHint || "");
      setConfirmValue(ext.measured_value != null ? String(ext.measured_value) : "");
      setConfirmUnit(ext.unit || "°C");
      toast.success("Đã tạo phiếu bóc tách nhật ký giấy — Vui lòng QC kiểm tra và xác nhận.");
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Không thể xử lý ảnh nhật ký giấy.");
    } finally {
      setSubmittingJob(false);
    }
  };

  const handleConfirmJob = async () => {
    if (!job) return;
    if (!confirmBatch.trim() || confirmValue === "") {
      toast.error("Vui lòng nhập đầy đủ Số lô và Giá trị đo trước khi xác nhận.");
      return;
    }
    const parsedVal = Number(confirmValue);
    if (Number.isNaN(parsedVal)) {
      toast.error("Giá trị đo phải là số hợp lệ.");
      return;
    }
    setConfirming(true);
    try {
      const res = await api.post(`/ingestion/ocr-jobs/${job.job_id}/confirm`, {
        batch_number: confirmBatch.trim(),
        measured_value: parsedVal,
        unit: confirmUnit.trim() || "°C",
        deviation_action: deviationAction.trim() || undefined,
      });
      toast.success(
        res.data?.nc_id
          ? `Đã ghi nhận nhật ký CCP (${res.data.status}) & tự động lập phiếu NC!`
          : `Đã xác nhận & lưu nhật ký CCP (${res.data?.status || "PASS"}).`,
      );
      resetAll();
      onOpenChange(false);
      onConfirmed();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Không thể xác nhận nhật ký CCP.");
    } finally {
      setConfirming(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) resetAll();
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <FileScan className="h-5 w-5 text-emerald-600" />
            {isEn ? "Paper Log Digitization & QC Verification (AG-03)" : "Số hóa Nhật ký Giấy & Kiểm duyệt QC (AG-03)"}
          </DialogTitle>
        </DialogHeader>

        {!job ? (
          <form onSubmit={handleCreateJob} className="space-y-4">
            <div>
              <Label className="text-xs font-bold">Điểm kiểm soát CCP *</Label>
              <select
                value={ccpId || ccps[0]?.ccp_id || ""}
                onChange={(e) => setCcpId(e.target.value)}
                className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-xs font-medium"
              >
                {ccps.map((c) => {
                  const clText =
                    typeof c.critical_limit === "string"
                      ? c.critical_limit
                      : c.critical_limit?.condition_text || c.critical_limit?.param || "";
                  return (
                    <option key={c.ccp_id} value={c.ccp_id}>
                      {c.ccp_code} — {c.step_name || "CCP"} {clText ? `(${clText})` : ""}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 text-center space-y-2.5">
              {imageDataUrl ? (
                <div className="space-y-2">
                  <img
                    src={imageDataUrl}
                    alt="Ảnh nhật ký giấy"
                    className="max-h-44 mx-auto rounded-lg border bg-white object-contain"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setImageDataUrl("")}
                    className="text-xs text-rose-700"
                  >
                    Xóa ảnh
                  </Button>
                </div>
              ) : (
                <>
                  <Camera className="h-6 w-6 text-slate-500 mx-auto" />
                  <p className="text-xs text-slate-700 font-medium">
                    Chụp ảnh sổ ghi chép giấy tại chuyền sản xuất hoặc tải ảnh từ máy
                  </p>
                </>
              )}
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer">
                <Camera className="h-3.5 w-3.5" />
                Chụp / Chọn ảnh nhật ký
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    handleFileChange(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-bold">Gợi ý số lô (nếu có)</Label>
                <Input
                  value={batchHint}
                  onChange={(e) => setBatchHint(e.target.value)}
                  placeholder="VD: LOT-20261209-01"
                  className="mt-1 text-xs"
                />
              </div>
              <div>
                <Label className="text-xs font-bold">Chỉ số ghi trên sổ (nhập hỗ trợ)</Label>
                <Input
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="VD: 75.2 °C hoặc -18.5 C"
                  className="mt-1 text-xs"
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="text-xs">
                Hủy
              </Button>
              <Button type="submit" disabled={submittingJob} className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs">
                {submittingJob ? "Đang bóc tách..." : "Tạo phiếu kiểm duyệt QC"}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                QC đối chiếu & xác nhận trước khi ghi sổ CCP chính thức
              </div>
              <div>
                Độ tin cậy trích xuất:{" "}
                <strong>{job.confidence != null ? `${Math.round(Number(job.confidence) * 100)}%` : "Thủ công"}</strong>
                {Array.isArray(job.suspect_fields) && job.suspect_fields.length > 0 && (
                  <span className="ml-2 text-rose-700 font-semibold">
                    (Trường cần kiểm tra: {job.suspect_fields.join(", ")})
                  </span>
                )}
              </div>
            </div>

            {imageDataUrl && (
              <img
                src={imageDataUrl}
                alt="Ảnh đối chiếu"
                className="max-h-36 mx-auto rounded-lg border bg-white object-contain"
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label className="text-xs font-bold">Số lô (Batch) *</Label>
                <Input
                  value={confirmBatch}
                  onChange={(e) => setConfirmBatch(e.target.value)}
                  className="mt-1 text-xs"
                />
              </div>
              <div>
                <Label className="text-xs font-bold">Giá trị đo *</Label>
                <Input
                  type="number"
                  step="any"
                  value={confirmValue}
                  onChange={(e) => setConfirmValue(e.target.value)}
                  className="mt-1 text-xs"
                />
              </div>
              <div>
                <Label className="text-xs font-bold">Đơn vị</Label>
                <Input
                  value={confirmUnit}
                  onChange={(e) => setConfirmUnit(e.target.value)}
                  className="mt-1 text-xs"
                />
              </div>
            </div>

            <div>
              <Label className="text-xs font-bold">Hành động xử lý nếu vượt ngưỡng (tùy chọn)</Label>
              <Input
                value={deviationAction}
                onChange={(e) => setDeviationAction(e.target.value)}
                placeholder="VD: Cô lập lô hàng và điều chỉnh nhiệt độ..."
                className="mt-1 text-xs"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setJob(null)} className="text-xs">
                Quay lại
              </Button>
              <Button
                type="button"
                disabled={confirming}
                onClick={handleConfirmJob}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {confirming ? "Đang lưu..." : "Xác nhận & Ghi sổ CCP"}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
