import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useMemo } from "react";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { PlatformTenantGate } from "@/components/PlatformTenantGate";
import { TenantFormsSection } from "@/components/builder/TenantFormsSection";
import { useTranslation } from "react-i18next";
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
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  ClipboardCheck,
  Plus,
  RefreshCw,
  Search,
  Printer,
  FileDown,
  Sparkles,
  Layers,
  Clock,
  Pencil,
  Trash2,
  Calendar,
  Building,
  Users,
  AlertOctagon,
  Percent,
  FileText,
  Boxes,
  Check,
  XCircle,
  HelpCircle,
  Droplets,
  Bug,
  Sparkle,
  Sliders,
  BookOpen,
  HeartPulse,
  Activity,
  FileSpreadsheet,
  UserCheck,
  ShieldAlert,
} from "lucide-react";
import api from "@/lib/api";
import { initCached, isCached } from "@/lib/apiCache";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useOrgData } from "@/lib/departments";
import logoImg from "@/assets/logo.png";
import { DynamicFormRenderer } from "@/components/builder/DynamicFormRenderer";
import { FormBuilderEditor } from "@/components/builder/FormBuilderEditor";
import { formService } from "@/services/formService";
import { enqueueOfflineItem, generateIdempotencyKey } from "@/lib/offlineQueue";
type FormTemplateData = any;
import { printHtml } from "@/lib/print";
import { EmptyState } from "@/components/EmptyState";
import { ModuleGuideModal } from "@/components/ModuleGuideModal";
import { WaterChemicalWasteTab } from "@/components/prp/WaterChemicalWasteTab";

export const Route = createFileRoute("/prp")({
  head: () => ({
    meta: [
      { title: "Chương trình Tiên quyết (PRP / GMP / SSOP) – WCERT ISO 22000" },
      {
        name: "description",
        content:
          "Thư viện quy chuẩn GMP, SSOP, 5S, kiểm soát côn trùng bẫy chuột BM01-SVGH, dị nguyên BM01-CGDU, y tế khách BM03-KSSK và tủ thuốc sơ cứu BM01-KSSK theo hồ sơ An Giang ISO 22000.",
      },
    ],
  }),
  component: () => (
    <AppShell module="prp">
      <PlatformTenantGate moduleKey="prp">
        <div className="space-y-6">
          <PRPModule />
          <TenantFormsSection
            moduleKey="prp"
            title="Biểu Mẫu Động PRP / Vệ Sinh / Kho Lạnh / Côn Trùng"
            description="Các biểu mẫu BM vệ sinh 31 ngày, kiểm soát nước, côn trùng, bảo trì và kho lạnh của doanh nghiệp."
          />
        </div>
      </PlatformTenantGate>
    </AppShell>
  ),
});

// ==================== INTERFACES ====================
interface PRPProgram {
  program_id: string;
  program_code: string;
  program_name: string;
  group: string; // GMP, SSOP, 5S, PEST_CONTROL, WATER_SAFETY
  scope?: string;
  frequency: string;
  responsible_dept: string;
  status: string; // ACTIVE, INACTIVE
  description?: string;
  checklist_count: number;
  created_at?: string;
}

interface PRPChecklistItem {
  item: string;
  result: string; // Đạt, Cần khắc phục, Chờ thực hiện
  note?: string;
}

interface PRPChecklistLog {
  check_id: string;
  program_id: string;
  shift_name: string;
  check_date: string;
  check_time?: string;
  items_checked: PRPChecklistItem[];
  compliance_rate: number;
  status: string; // COMPLIANT, ACTION_REQUIRED, NON_COMPLIANT
  finding_notes?: string;
  corrective_action?: string;
  program_code?: string;
  program_name?: string;
  group?: string;
  inspector_name?: string;
  created_at?: string;
}

// Thư mục 07 An Giang: Bẫy chuột & côn trùng (BM01-SVGH)
interface PestControlTrap {
  trap_number: string;
  location: string;
  trap_type: string;
  status: string;
  bait_status: string;
  pests_caught: number;
  notes?: string;
}

interface PestControlLog {
  log_id: string;
  log_code: string;
  check_date: string;
  inspector_name: string;
  trap_locations: PestControlTrap[];
  total_pests_caught: number;
  corrective_actions?: string;
  status: string;
  created_at?: string;
}

// Thư mục 07 An Giang: Kiểm soát chất gây dị ứng (BM01-CGDU)
interface AllergenControl {
  allergen_id: string;
  allergen_code: string;
  material_name: string;
  allergen_types: string;
  is_contained_in_product: boolean;
  cross_contact_risk_stage?: string;
  preventive_measures: string;
  responsible_person: string;
  status: string;
  created_at?: string;
}

// Thư mục 07 An Giang: Kê khai y tế khách tham quan / nhà thầu (BM03-KSSK)
interface VisitorHealthDeclaration {
  declaration_id: string;
  declaration_code: string;
  visit_date: string;
  visitor_name: string;
  company_name: string;
  purpose_of_visit: string;
  has_diarrhea: boolean;
  has_fever_cough: boolean;
  has_open_wound: boolean;
  visited_epidemic_area: boolean;
  is_approved_entry: boolean;
  escort_person?: string;
  commitment_signed: boolean;
  notes?: string;
  created_at?: string;
}

// Thư mục 07 An Giang: Sổ theo dõi cấp phát thuốc sơ cứu xưởng (BM01-KSSK)
interface FirstAidLog {
  log_id: string;
  log_code: string;
  issue_date: string;
  recipient_name: string;
  department: string;
  reason_symptom: string;
  supplies_provided: string;
  quantity: number;
  dispenser_name: string;
  status_after_aid: string;
  notes?: string;
  created_at?: string;
}

// Preset questions for new checklists
const DEFAULT_CHECKLIST_QUESTIONS: Record<string, string[]> = {
  GMP: [
    "Kiểm tra vệ sinh bề mặt bàn thao tác và dụng cụ inox",
    "Kiểm tra tình trạng thiết bị máy móc không rỉ sét/nứt vỡ",
    "Kiểm tra điều kiện nhiệt độ phòng chế biến đạt chuẩn",
  ],
  SSOP: [
    "Nồng độ Clo dư tự do nước rửa trong ngưỡng 0.5 - 1.0 ppm",
    "Công nhân mặc đầy đủ bảo hộ (mũ trùm tóc, khẩu trang, găng tay)",
    "Hóa chất tẩy rửa lưu trữ đúng nơi quy định, dán nhãn nhận diện",
  ],
  "5S": [
    "Sàng lọc dụng cụ thừa, không để đồ vật lạ trên dây chuyền",
    "Sắp xếp dụng cụ đúng vị trí quy định trên giá",
    "Sàn nhà xưởng sạch sẽ, thoát nước tốt, không đọng rác",
  ],
};

function PRPModule() {
  const { t } = useTranslation();
  const { departments, users, userNames } = useOrgData();
  const [activeTab, setActiveTab] = useState<
    | "programs"
    | "checklists"
    | "pest_control"
    | "allergens"
    | "visitor_health"
    | "first_aid"
    | "water_chemical"
  >("programs");

  // Data states
  const [programs, setPrograms] = useState<PRPProgram[]>(() =>
    initCached("/haccp/prp-programs", []),
  );
  const [checklists, setChecklists] = useState<PRPChecklistLog[]>(() =>
    initCached("/haccp/prp-checklists", []),
  );
  const [pestLogs, setPestLogs] = useState<PestControlLog[]>(() =>
    initCached("/haccp/pest-control-logs", []),
  );
  const [allergens, setAllergens] = useState<AllergenControl[]>(() =>
    initCached("/haccp/allergen-controls", []),
  );
  const [visitorDeclarations, setVisitorDeclarations] = useState<VisitorHealthDeclaration[]>(() =>
    initCached("/haccp/visitor-health-declarations", []),
  );
  const [firstAidLogs, setFirstAidLogs] = useState<FirstAidLog[]>(() =>
    initCached("/haccp/first-aid-logs", []),
  );
  const [loading, setLoading] = useState<boolean>(() => !isCached("/haccp/prp-programs"));
  const [showGuide, setShowGuide] = useState(false);

  // Filters
  const [progSearch, setProgSearch] = useState("");
  const [progGroupFilter, setProgGroupFilter] = useState("ALL");
  const [progStatusFilter, setProgStatusFilter] = useState("ALL");

  const [ckProgFilter, setCkProgFilter] = useState("ALL");
  const [ckShiftFilter, setCkShiftFilter] = useState("ALL");
  const [ckStatusFilter, setCkStatusFilter] = useState("ALL");

  const [pestSearch, setPestSearch] = useState("");
  const [allergenSearch, setAllergenSearch] = useState("");
  const [visitorSearch, setVisitorSearch] = useState("");
  const [firstAidSearch, setFirstAidSearch] = useState("");

  // Modals & Forms
  const [showProgModal, setShowProgModal] = useState(false);
  const [editingProg, setEditingProg] = useState<PRPProgram | null>(null);
  const [progForm, setProgForm] = useState({
    program_code: "",
    program_name: "",
    group: "GMP",
    scope: "Toàn nhà máy",
    frequency: "Theo ca sản xuất",
    responsible_dept: "Phòng Sản xuất",
    status: "ACTIVE",
    description: "",
  });

  const [showCheckModal, setShowCheckModal] = useState(false);
  const [checkForm, setCheckForm] = useState({
    program_id: "",
    shift_name: "Ca sáng",
    check_time: "07:30",
    finding_notes: "",
    corrective_action: "",
    items: [
      { item: "Kiểm tra vệ sinh bề mặt thiết bị và dụng cụ", result: "Đạt", note: "" },
      { item: "Kiểm tra trang phục bảo hộ và vệ sinh công nhân", result: "Đạt", note: "" },
      { item: "Kiểm tra thoát sàn và thùng chứa phế phẩm", result: "Đạt", note: "" },
    ],
  });

  // Pest Control Form (BM01-SVGH)
  const [showPestModal, setShowPestModal] = useState(false);
  const [editingPestLog, setEditingPestLog] = useState<PestControlLog | null>(null);
  const [pestForm, setPestForm] = useState({
    check_date: new Date().toISOString().split("T")[0],
    inspector_name: "Trần Văn Minh",
    corrective_actions: "",
    status: "COMPLETED",
    traps: [
      {
        trap_number: "01",
        location: "Cổng bảo vệ & Hàng rào phía Đông",
        trap_type: "Bẫy chuột hộp bả",
        status: "Tốt",
        bait_status: "Còn mồi",
        pests_caught: 0,
        notes: "",
      },
      {
        trap_number: "02",
        location: "Hàng rào giáp khu lưu giữ rác thải",
        trap_type: "Bẫy chuột hộp bả",
        status: "Tốt",
        bait_status: "Còn mồi",
        pests_caught: 0,
        notes: "",
      },
      {
        trap_number: "03",
        location: "Phía ngoài cửa kho nguyên liệu nông sản",
        trap_type: "Bẫy lồng chuột",
        status: "Tốt",
        bait_status: "Còn mồi",
        pests_caught: 0,
        notes: "",
      },
      {
        trap_number: "04",
        location: "Cửa ra vào khu sơ chế rửa thái",
        trap_type: "Đèn bắt côn trùng keo",
        status: "Tốt",
        bait_status: "Tấm dính tốt",
        pests_caught: 0,
        notes: "",
      },
      {
        trap_number: "05",
        location: "Hành lang phòng đệm xưởng sản xuất",
        trap_type: "Đèn bắt côn trùng keo",
        status: "Tốt",
        bait_status: "Tấm dính tốt",
        pests_caught: 0,
        notes: "",
      },
      {
        trap_number: "06",
        location: "Cửa kho sấy & làm nguội",
        trap_type: "Bẫy keo chuột",
        status: "Tốt",
        bait_status: "Keo tốt",
        pests_caught: 0,
        notes: "",
      },
      {
        trap_number: "07",
        location: "Khu vực nghiền và sàng lọc bột",
        trap_type: "Đèn bắt côn trùng keo",
        status: "Tốt",
        bait_status: "Tấm dính tốt",
        pests_caught: 0,
        notes: "",
      },
      {
        trap_number: "08",
        location: "Cửa kho bao bì & phụ liệu",
        trap_type: "Bẫy chuột hộp bả",
        status: "Tốt",
        bait_status: "Còn mồi",
        pests_caught: 0,
        notes: "",
      },
      {
        trap_number: "09",
        location: "Cửa xuất hàng kho thành phẩm",
        trap_type: "Bẫy keo chuột",
        status: "Tốt",
        bait_status: "Keo tốt",
        pests_caught: 0,
        notes: "",
      },
      {
        trap_number: "10",
        location: "Khu phụ trợ lò hơi - máy nén khí",
        trap_type: "Bẫy lồng chuột",
        status: "Tốt",
        bait_status: "Còn mồi",
        pests_caught: 0,
        notes: "",
      },
    ],
  });

  // Allergen Form (BM01-CGDU)
  const [showAllergenModal, setShowAllergenModal] = useState(false);
  const [editingAllergen, setEditingAllergen] = useState<AllergenControl | null>(null);
  const [allergenForm, setAllergenForm] = useState({
    material_name: "",
    allergen_types: "Đậu nành (Soybeans)",
    is_contained_in_product: true,
    cross_contact_risk_stage: "",
    preventive_measures: "",
    responsible_person: "Huỳnh Quốc Bảo (KTV QA)",
    status: "ACTIVE",
  });

  // Visitor Form (BM03-KSSK)
  const [showVisitorModal, setShowVisitorModal] = useState(false);
  const [editingVisitor, setEditingVisitor] = useState<VisitorHealthDeclaration | null>(null);
  const [visitorForm, setVisitorForm] = useState({
    visit_date: new Date().toISOString().split("T")[0],
    visitor_name: "",
    company_name: "",
    purpose_of_visit: "",
    has_diarrhea: false,
    has_fever_cough: false,
    has_open_wound: false,
    visited_epidemic_area: false,
    escort_person: "Nguyễn Văn An (Trưởng Ban ISO)",
    commitment_signed: true,
    notes: "",
  });

  // First Aid Form (BM01-KSSK)
  const [showFirstAidModal, setShowFirstAidModal] = useState(false);
  const [editingFirstAid, setEditingFirstAid] = useState<FirstAidLog | null>(null);
  const [firstAidForm, setFirstAidForm] = useState({
    issue_date: new Date().toISOString().split("T")[0],
    recipient_name: "",
    department: "Tổ Sơ chế rửa thái",
    reason_symptom: "",
    supplies_provided: "Băng dán cá nhân Urgo, dung dịch cồn đỏ Povidine",
    quantity: 1,
    dispenser_name: "Trần Kim Oanh (Y tá kiêm KTV QA)",
    status_after_aid:
      "Vết thương đã cầm máu và băng kín chống thấm, tiếp tục làm việc bình thường.",
    notes: "",
  });

  const [showPrintModal, setShowPrintModal] = useState(false);

  // Dynamic Form States
  const [showDynamicGmpModal, setShowDynamicGmpModal] = useState(false);
  const [showEditGmpBuilder, setShowEditGmpBuilder] = useState(false);
  const [gmpFormTemplate, setGmpFormTemplate] = useState<FormTemplateData | null>(null);
  const [selectedProgramForForm, setSelectedProgramForForm] = useState<PRPProgram | null>(null);

  // Deleting Confirmation States
  const [deletingProg, setDeletingProg] = useState<PRPProgram | null>(null);
  const [deletingChecklist, setDeletingChecklist] = useState<PRPChecklistLog | null>(null);
  const [deletingPestLog, setDeletingPestLog] = useState<PestControlLog | null>(null);
  const [deletingAllergen, setDeletingAllergen] = useState<AllergenControl | null>(null);
  const [deletingVisitor, setDeletingVisitor] = useState<VisitorHealthDeclaration | null>(null);
  const [deletingFirstAid, setDeletingFirstAid] = useState<FirstAidLog | null>(null);

  // Fetch all data
  const fetchData = async () => {
    try {
      setLoading(true);
      const [pRes, cRes, pestRes, algRes, visRes, faRes] = await Promise.allSettled([
        api.get("/haccp/prp-programs"),
        api.get("/haccp/prp-checklists"),
        api.get("/haccp/pest-control-logs"),
        api.get("/haccp/allergen-controls"),
        api.get("/haccp/visitor-health-declarations"),
        api.get("/haccp/first-aid-logs"),
      ]);
      if (pRes.status === "fulfilled") setPrograms(pRes.value.data);
      if (cRes.status === "fulfilled") setChecklists(cRes.value.data);
      if (pestRes.status === "fulfilled") setPestLogs(pestRes.value.data);
      if (algRes.status === "fulfilled") setAllergens(algRes.value.data);
      if (visRes.status === "fulfilled") setVisitorDeclarations(visRes.value.data);
      if (faRes.status === "fulfilled") setFirstAidLogs(faRes.value.data);
    } catch (err: any) {
      console.error(err);
      toast.error(t("prp_ext.toast_load_error") + (err.response?.data?.detail || err.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Filtered lists
  const filteredPrograms = useMemo(() => {
    return programs.filter((p) => {
      const matchQ =
        !progSearch ||
        p.program_code.toLowerCase().includes(progSearch.toLowerCase()) ||
        p.program_name.toLowerCase().includes(progSearch.toLowerCase()) ||
        p.responsible_dept.toLowerCase().includes(progSearch.toLowerCase());
      const matchGroup = progGroupFilter === "ALL" || p.group === progGroupFilter;
      const matchStatus = progStatusFilter === "ALL" || p.status === progStatusFilter;
      return matchQ && matchGroup && matchStatus;
    });
  }, [programs, progSearch, progGroupFilter, progStatusFilter]);

  const filteredChecklists = useMemo(() => {
    return checklists.filter((c) => {
      const matchProg = ckProgFilter === "ALL" || c.program_id === ckProgFilter;
      const matchShift = ckShiftFilter === "ALL" || c.shift_name === ckShiftFilter;
      const matchStatus = ckStatusFilter === "ALL" || c.status === ckStatusFilter;
      return matchProg && matchShift && matchStatus;
    });
  }, [checklists, ckProgFilter, ckShiftFilter, ckStatusFilter]);

  const filteredPestLogs = useMemo(() => {
    return pestLogs.filter((p) => {
      return (
        !pestSearch ||
        p.log_code.toLowerCase().includes(pestSearch.toLowerCase()) ||
        p.inspector_name.toLowerCase().includes(pestSearch.toLowerCase()) ||
        (p.corrective_actions &&
          p.corrective_actions.toLowerCase().includes(pestSearch.toLowerCase()))
      );
    });
  }, [pestLogs, pestSearch]);

  const filteredAllergens = useMemo(() => {
    return allergens.filter((a) => {
      return (
        !allergenSearch ||
        a.allergen_code.toLowerCase().includes(allergenSearch.toLowerCase()) ||
        a.material_name.toLowerCase().includes(allergenSearch.toLowerCase()) ||
        a.allergen_types.toLowerCase().includes(allergenSearch.toLowerCase()) ||
        a.responsible_person.toLowerCase().includes(allergenSearch.toLowerCase())
      );
    });
  }, [allergens, allergenSearch]);

  const filteredVisitors = useMemo(() => {
    return visitorDeclarations.filter((v) => {
      return (
        !visitorSearch ||
        v.declaration_code.toLowerCase().includes(visitorSearch.toLowerCase()) ||
        v.visitor_name.toLowerCase().includes(visitorSearch.toLowerCase()) ||
        v.company_name.toLowerCase().includes(visitorSearch.toLowerCase()) ||
        v.purpose_of_visit.toLowerCase().includes(visitorSearch.toLowerCase())
      );
    });
  }, [visitorDeclarations, visitorSearch]);

  const filteredFirstAid = useMemo(() => {
    return firstAidLogs.filter((f) => {
      return (
        !firstAidSearch ||
        f.log_code.toLowerCase().includes(firstAidSearch.toLowerCase()) ||
        f.recipient_name.toLowerCase().includes(firstAidSearch.toLowerCase()) ||
        f.department.toLowerCase().includes(firstAidSearch.toLowerCase()) ||
        f.reason_symptom.toLowerCase().includes(firstAidSearch.toLowerCase()) ||
        f.supplies_provided.toLowerCase().includes(firstAidSearch.toLowerCase())
      );
    });
  }, [firstAidLogs, firstAidSearch]);

  // Statistics
  const avgCompliance = useMemo(() => {
    if (checklists.length === 0) return 100.0;
    const sum = checklists.reduce((acc, curr) => acc + curr.compliance_rate, 0);
    return Math.round((sum / checklists.length) * 10) / 10;
  }, [checklists]);

  const actionRequiredCount = useMemo(() => {
    return checklists.filter((c) => c.status !== "COMPLIANT").length;
  }, [checklists]);

  // ==================== ACTIONS: PEST CONTROL (BM01-SVGH) ====================
  const handleOpenCreatePestLog = () => {
    setEditingPestLog(null);
    setPestForm({
      check_date: new Date().toISOString().split("T")[0],
      inspector_name: "Trần Văn Minh",
      corrective_actions: "",
      status: "COMPLETED",
      traps: [
        {
          trap_number: "01",
          location: "Cổng bảo vệ & Hàng rào phía Đông",
          trap_type: "Bẫy chuột hộp bả",
          status: "Tốt",
          bait_status: "Còn mồi",
          pests_caught: 0,
          notes: "",
        },
        {
          trap_number: "02",
          location: "Hàng rào giáp khu lưu giữ rác thải",
          trap_type: "Bẫy chuột hộp bả",
          status: "Tốt",
          bait_status: "Còn mồi",
          pests_caught: 0,
          notes: "",
        },
        {
          trap_number: "03",
          location: "Phía ngoài cửa kho nguyên liệu nông sản",
          trap_type: "Bẫy lồng chuột",
          status: "Tốt",
          bait_status: "Còn mồi",
          pests_caught: 0,
          notes: "",
        },
        {
          trap_number: "04",
          location: "Cửa ra vào khu sơ chế rửa thái",
          trap_type: "Đèn bắt côn trùng keo",
          status: "Tốt",
          bait_status: "Tấm dính tốt",
          pests_caught: 0,
          notes: "",
        },
        {
          trap_number: "05",
          location: "Hành lang phòng đệm xưởng sản xuất",
          trap_type: "Đèn bắt côn trùng keo",
          status: "Tốt",
          bait_status: "Tấm dính tốt",
          pests_caught: 0,
          notes: "",
        },
        {
          trap_number: "06",
          location: "Cửa kho sấy & làm nguội",
          trap_type: "Bẫy keo chuột",
          status: "Tốt",
          bait_status: "Keo tốt",
          pests_caught: 0,
          notes: "",
        },
        {
          trap_number: "07",
          location: "Khu vực nghiền và sàng lọc bột",
          trap_type: "Đèn bắt côn trùng keo",
          status: "Tốt",
          bait_status: "Tấm dính tốt",
          pests_caught: 0,
          notes: "",
        },
        {
          trap_number: "08",
          location: "Cửa kho bao bì & phụ liệu",
          trap_type: "Bẫy chuột hộp bả",
          status: "Tốt",
          bait_status: "Còn mồi",
          pests_caught: 0,
          notes: "",
        },
        {
          trap_number: "09",
          location: "Cửa xuất hàng kho thành phẩm",
          trap_type: "Bẫy keo chuột",
          status: "Tốt",
          bait_status: "Keo tốt",
          pests_caught: 0,
          notes: "",
        },
        {
          trap_number: "10",
          location: "Khu phụ trợ lò hơi - máy nén khí",
          trap_type: "Bẫy lồng chuột",
          status: "Tốt",
          bait_status: "Còn mồi",
          pests_caught: 0,
          notes: "",
        },
      ],
    });
    setShowPestModal(true);
  };

  const handleOpenEditPestLog = (item: PestControlLog) => {
    setEditingPestLog(item);
    setPestForm({
      check_date: item.check_date,
      inspector_name: item.inspector_name,
      corrective_actions: item.corrective_actions || "",
      status: item.status,
      traps:
        Array.isArray(item.trap_locations) && item.trap_locations.length > 0
          ? item.trap_locations.map((t: any) => ({ ...t, notes: t.notes || "" }))
          : [],
    });
    setShowPestModal(true);
  };

  const handleSavePestLog = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        check_date: pestForm.check_date,
        inspector_name: pestForm.inspector_name,
        trap_locations: pestForm.traps,
        corrective_actions: pestForm.corrective_actions || null,
        status: pestForm.status,
      };

      if (editingPestLog) {
        await api.put(`/haccp/pest-control-logs/${editingPestLog.log_id}`, payload);
        toast.success(t("prp_ext.toast_pest_updated"));
      } else {
        await api.post("/haccp/pest-control-logs", payload);
        toast.success(t("prp_ext.toast_pest_created"));
      }
      setShowPestModal(false);
      fetchData();
    } catch (err: any) {
      toast.error(t("prp_ext.toast_pest_save_error") + (err.response?.data?.detail || err.message));
    }
  };

  const executeDeletePestLog = async (item: PestControlLog) => {
    try {
      await api.delete(`/haccp/pest-control-logs/${item.log_id}`);
      toast.success(t("prp_ext.toast_pest_deleted"));
      fetchData();
    } catch (err: any) {
      toast.error(t("prp_ext.toast_delete_error") + (err.response?.data?.detail || err.message));
    }
  };

  const handlePrintPestLog = (log: PestControlLog) => {
    const html = `
      <div style="font-family: 'Times New Roman', Times, serif; font-size: 13px; color: #111; line-height: 1.4; padding: 20px;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
          <tr>
            <td style="width: 25%; text-align: center; border: 1px solid #333; padding: 8px;">
              <div style="font-weight: bold; font-size: 14px;">AN GIANG FOOD</div>
              <div style="font-size: 11px; margin-top: 4px;">ISO 22000:2018 / HACCP</div>
            </td>
            <td style="width: 50%; text-align: center; border: 1px solid #333; padding: 8px;">
              <h2 style="margin: 0; font-size: 16px; font-weight: bold; text-transform: uppercase;">${t("prp_ext.print_pest_title")}</h2>
              <div style="font-style: italic; font-size: 12px; margin-top: 4px;">${t("prp_ext.print_pest_subtitle")}</div>
            </td>
            <td style="width: 25%; font-size: 11px; border: 1px solid #333; padding: 8px;">
              <div><strong>${t("prp_ext.print_form_code")}</strong> BM01-SVGH</div>
              <div><strong>${t("prp_ext.print_issue_no")}</strong> 02</div>
              <div><strong>${t("prp_ext.print_doc_code")}</strong> ${log.log_code}</div>
              <div><strong>${t("prp_ext.print_check_date")}</strong> ${log.check_date}</div>
            </td>
          </tr>
        </table>

        <div style="margin-bottom: 12px; display: flex; justify-content: space-between;">
          <div><strong>${t("prp_ext.print_inspector")}</strong> ${log.inspector_name}</div>
          <div><strong>${t("prp_ext.print_total_caught")}</strong> <span style="font-weight: bold; color: #b91c1c;">${log.total_pests_caught}</span> ${t("prp_ext.print_unit_pests")}</div>
          <div><strong>${t("prp_ext.print_status")}</strong> ${log.status === "COMPLETED" ? t("prp_ext.print_status_done") : log.status}</div>
        </div>

        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 12px;">
          <thead>
            <tr style="background: #f1f5f9; text-align: center;">
              <th style="border: 1px solid #333; padding: 6px; width: 40px;">${t("prp_ext.print_th_no")}</th>
              <th style="border: 1px solid #333; padding: 6px;">${t("prp_ext.print_pest_th_loc")}</th>
              <th style="border: 1px solid #333; padding: 6px; width: 140px;">${t("prp_ext.print_pest_th_type")}</th>
              <th style="border: 1px solid #333; padding: 6px; width: 80px;">${t("prp_ext.print_pest_th_cond")}</th>
              <th style="border: 1px solid #333; padding: 6px; width: 80px;">${t("prp_ext.print_pest_th_bait")}</th>
              <th style="border: 1px solid #333; padding: 6px; width: 70px;">${t("prp_ext.print_pest_th_caught")}</th>
              <th style="border: 1px solid #333; padding: 6px;">${t("prp_ext.print_pest_th_note")}</th>
            </tr>
          </thead>
          <tbody>
            ${(log.trap_locations || [])
              .map(
                (trap, idx) => `
              <tr>
                <td style="border: 1px solid #333; padding: 6px; text-align: center;">${trap.trap_number || idx + 1}</td>
                <td style="border: 1px solid #333; padding: 6px;">${trap.location}</td>
                <td style="border: 1px solid #333; padding: 6px;">${trap.trap_type}</td>
                <td style="border: 1px solid #333; padding: 6px; text-align: center;">${trap.status}</td>
                <td style="border: 1px solid #333; padding: 6px; text-align: center;">${trap.bait_status}</td>
                <td style="border: 1px solid #333; padding: 6px; text-align: center; font-weight: bold; ${trap.pests_caught > 0 ? "color: red;" : ""}">${trap.pests_caught}</td>
                <td style="border: 1px solid #333; padding: 6px;">${trap.notes || ""}</td>
              </tr>
            `,
              )
              .join("")}
          </tbody>
        </table>

        <div style="border: 1px solid #333; padding: 10px; margin-bottom: 30px; background: #fafafa;">
          <strong>${t("prp_ext.print_pest_corr_title")}</strong>
          <p style="margin: 6px 0 0 0;">${log.corrective_actions || t("prp_ext.print_pest_corr_default")}</p>
        </div>

        <table style="width: 100%; text-align: center; border: none;">
          <tr>
            <td style="width: 50%;">
              <strong>${t("prp_ext.print_pest_sig_left")}</strong><br/>
              <span style="font-size: 11px; font-style: italic;">${t("prp_ext.print_sig_note")}</span>
              <div style="height: 60px;"></div>
              <strong>${log.inspector_name}</strong>
            </td>
            <td style="width: 50%;">
              <strong>${t("prp_ext.print_pest_sig_right")}</strong><br/>
              <span style="font-size: 11px; font-style: italic;">${t("prp_ext.print_sig_note")}</span>
              <div style="height: 60px;"></div>
              <strong>Nguyễn Văn An</strong>
            </td>
          </tr>
        </table>
      </div>
    `;
    printHtml(html);
  };

  // ==================== ACTIONS: ALLERGENS (BM01-CGDU) ====================
  const handleOpenCreateAllergen = () => {
    setEditingAllergen(null);
    setAllergenForm({
      material_name: "",
      allergen_types: "Đậu nành (Soybeans)",
      is_contained_in_product: true,
      cross_contact_risk_stage: "",
      preventive_measures: "",
      responsible_person: "Huỳnh Quốc Bảo (KTV QA)",
      status: "ACTIVE",
    });
    setShowAllergenModal(true);
  };

  const handleOpenEditAllergen = (item: AllergenControl) => {
    setEditingAllergen(item);
    setAllergenForm({
      material_name: item.material_name,
      allergen_types: item.allergen_types,
      is_contained_in_product: item.is_contained_in_product,
      cross_contact_risk_stage: item.cross_contact_risk_stage || "",
      preventive_measures: item.preventive_measures,
      responsible_person: item.responsible_person,
      status: item.status,
    });
    setShowAllergenModal(true);
  };

  const handleSaveAllergen = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...allergenForm,
        cross_contact_risk_stage: allergenForm.cross_contact_risk_stage || null,
      };

      if (editingAllergen) {
        await api.put(`/haccp/allergen-controls/${editingAllergen.allergen_id}`, payload);
        toast.success(t("prp_ext.toast_allergen_updated"));
      } else {
        await api.post("/haccp/allergen-controls", payload);
        toast.success(t("prp_ext.toast_allergen_created"));
      }
      setShowAllergenModal(false);
      fetchData();
    } catch (err: any) {
      toast.error(t("prp_ext.toast_allergen_save_error") + (err.response?.data?.detail || err.message));
    }
  };

  const executeDeleteAllergen = async (item: AllergenControl) => {
    try {
      await api.delete(`/haccp/allergen-controls/${item.allergen_id}`);
      toast.success(t("prp_ext.toast_allergen_deleted"));
      fetchData();
    } catch (err: any) {
      toast.error(t("prp_ext.toast_delete_error") + (err.response?.data?.detail || err.message));
    }
  };

  const handlePrintAllergens = () => {
    const html = `
      <div style="font-family: 'Times New Roman', Times, serif; font-size: 13px; color: #111; line-height: 1.4; padding: 20px;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
          <tr>
            <td style="width: 25%; text-align: center; border: 1px solid #333; padding: 8px;">
              <div style="font-weight: bold; font-size: 14px;">AN GIANG FOOD</div>
              <div style="font-size: 11px; margin-top: 4px;">ISO 22000:2018 / PRP</div>
            </td>
            <td style="width: 50%; text-align: center; border: 1px solid #333; padding: 8px;">
              <h2 style="margin: 0; font-size: 16px; font-weight: bold; text-transform: uppercase;">${t("prp_ext.print_alg_title")}</h2>
              <div style="font-style: italic; font-size: 12px; margin-top: 4px;">${t("prp_ext.print_alg_subtitle")}</div>
            </td>
            <td style="width: 25%; font-size: 11px; border: 1px solid #333; padding: 8px;">
              <div><strong>${t("prp_ext.print_form_code")}</strong> BM01-CGDU</div>
              <div><strong>${t("prp_ext.print_issue_no")}</strong> 01</div>
              <div><strong>${t("prp_ext.print_date_label")}</strong> ${new Date().toLocaleDateString("vi-VN")}</div>
            </td>
          </tr>
        </table>

        <table style="width: 100%; border-collapse: collapse; margin-bottom: 30px; font-size: 12px;">
          <thead>
            <tr style="background: #f1f5f9; text-align: center;">
              <th style="border: 1px solid #333; padding: 6px; width: 40px;">${t("prp_ext.print_th_no")}</th>
              <th style="border: 1px solid #333; padding: 6px; width: 80px;">${t("prp_ext.print_alg_th_code")}</th>
              <th style="border: 1px solid #333; padding: 6px;">${t("prp_ext.print_alg_th_material")}</th>
              <th style="border: 1px solid #333; padding: 6px; width: 140px;">${t("prp_ext.print_alg_th_group")}</th>
              <th style="border: 1px solid #333; padding: 6px; width: 80px;">${t("prp_ext.print_alg_th_in_prod")}</th>
              <th style="border: 1px solid #333; padding: 6px;">${t("prp_ext.print_alg_th_cross")}</th>
              <th style="border: 1px solid #333; padding: 6px;">${t("prp_ext.print_alg_th_measures")}</th>
              <th style="border: 1px solid #333; padding: 6px; width: 110px;">${t("prp_ext.print_alg_th_resp")}</th>
            </tr>
          </thead>
          <tbody>
            ${allergens
              .map(
                (a, idx) => `
              <tr>
                <td style="border: 1px solid #333; padding: 6px; text-align: center;">${idx + 1}</td>
                <td style="border: 1px solid #333; padding: 6px; font-weight: bold; text-align: center;">${a.allergen_code}</td>
                <td style="border: 1px solid #333; padding: 6px; font-weight: 600;">${a.material_name}</td>
                <td style="border: 1px solid #333; padding: 6px; color: #b45309; font-weight: bold;">${a.allergen_types}</td>
                <td style="border: 1px solid #333; padding: 6px; text-align: center;">${a.is_contained_in_product ? t("prp_ext.yes") : t("prp_ext.no")}</td>
                <td style="border: 1px solid #333; padding: 6px;">${a.cross_contact_risk_stage || "-"}</td>
                <td style="border: 1px solid #333; padding: 6px;">${a.preventive_measures}</td>
                <td style="border: 1px solid #333; padding: 6px;">${a.responsible_person}</td>
              </tr>
            `,
              )
              .join("")}
          </tbody>
        </table>

        <table style="width: 100%; text-align: center; border: none;">
          <tr>
            <td style="width: 50%;">
              <strong>${t("prp_ext.print_alg_sig_left")}</strong><br/>
              <span style="font-size: 11px; font-style: italic;">${t("prp_ext.print_sig_note")}</span>
              <div style="height: 60px;"></div>
              <strong>Huỳnh Quốc Bảo</strong>
            </td>
            <td style="width: 50%;">
              <strong>${t("prp_ext.print_alg_sig_right")}</strong><br/>
              <span style="font-size: 11px; font-style: italic;">${t("prp_ext.print_sig_note")}</span>
              <div style="height: 60px;"></div>
              <strong>Nguyễn Văn An</strong>
            </td>
          </tr>
        </table>
      </div>
    `;
    printHtml(html);
  };

  // ==================== ACTIONS: VISITOR HEALTH (BM03-KSSK) ====================
  const handleOpenCreateVisitor = () => {
    setEditingVisitor(null);
    setVisitorForm({
      visit_date: new Date().toISOString().split("T")[0],
      visitor_name: "",
      company_name: "",
      purpose_of_visit: "",
      has_diarrhea: false,
      has_fever_cough: false,
      has_open_wound: false,
      visited_epidemic_area: false,
      escort_person: "Nguyễn Văn An (Trưởng Ban ISO)",
      commitment_signed: true,
      notes: "",
    });
    setShowVisitorModal(true);
  };

  const handleOpenEditVisitor = (item: VisitorHealthDeclaration) => {
    setEditingVisitor(item);
    setVisitorForm({
      visit_date: item.visit_date,
      visitor_name: item.visitor_name,
      company_name: item.company_name,
      purpose_of_visit: item.purpose_of_visit,
      has_diarrhea: item.has_diarrhea,
      has_fever_cough: item.has_fever_cough,
      has_open_wound: item.has_open_wound,
      visited_epidemic_area: item.visited_epidemic_area,
      escort_person: item.escort_person || "",
      commitment_signed: item.commitment_signed,
      notes: item.notes || "",
    });
    setShowVisitorModal(true);
  };

  const handleSaveVisitor = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...visitorForm,
        escort_person: visitorForm.escort_person || null,
        notes: visitorForm.notes || null,
      };

      if (editingVisitor) {
        await api.put(
          `/haccp/visitor-health-declarations/${editingVisitor.declaration_id}`,
          payload,
        );
        toast.success(t("prp_ext.toast_visitor_updated"));
      } else {
        await api.post("/haccp/visitor-health-declarations", payload);
        toast.success(t("prp_ext.toast_visitor_created"));
      }
      setShowVisitorModal(false);
      fetchData();
    } catch (err: any) {
      toast.error(t("prp_ext.toast_visitor_save_error") + (err.response?.data?.detail || err.message));
    }
  };

  const executeDeleteVisitor = async (item: VisitorHealthDeclaration) => {
    try {
      await api.delete(`/haccp/visitor-health-declarations/${item.declaration_id}`);
      toast.success(t("prp_ext.toast_visitor_deleted"));
      fetchData();
    } catch (err: any) {
      toast.error(t("prp_ext.toast_delete_error") + (err.response?.data?.detail || err.message));
    }
  };

  const handlePrintVisitor = (v: VisitorHealthDeclaration) => {
    const html = `
      <div style="font-family: 'Times New Roman', Times, serif; font-size: 13px; color: #111; line-height: 1.5; padding: 20px;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
          <tr>
            <td style="width: 25%; text-align: center; border: 1px solid #333; padding: 8px;">
              <div style="font-weight: bold; font-size: 14px;">AN GIANG FOOD</div>
              <div style="font-size: 11px; margin-top: 4px;">ISO 22000:2018 / PRP</div>
            </td>
            <td style="width: 50%; text-align: center; border: 1px solid #333; padding: 8px;">
              <h2 style="margin: 0; font-size: 16px; font-weight: bold; text-transform: uppercase;">${t("prp_ext.print_vis_title")}</h2>
              <div style="font-style: italic; font-size: 12px; margin-top: 4px;">${t("prp_ext.print_vis_subtitle")}</div>
            </td>
            <td style="width: 25%; font-size: 11px; border: 1px solid #333; padding: 8px;">
              <div><strong>${t("prp_ext.print_form_code")}</strong> BM03-KSSK</div>
              <div><strong>${t("prp_ext.print_doc_code")}</strong> ${v.declaration_code}</div>
              <div><strong>${t("prp_ext.print_vis_date")}</strong> ${v.visit_date}</div>
            </td>
          </tr>
        </table>

        <p style="font-style: italic; margin-bottom: 16px;">
          ${t("prp_ext.print_vis_intro")}
        </p>

        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
          <tr>
            <td style="padding: 6px 0; width: 50%;"><strong>${t("prp_ext.print_vis_f1")}</strong> ${v.visitor_name}</td>
            <td style="padding: 6px 0; width: 50%;"><strong>${t("prp_ext.print_vis_f2")}</strong> ${v.company_name}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0;" colspan="2"><strong>${t("prp_ext.print_vis_f3")}</strong> ${v.purpose_of_visit}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0;" colspan="2"><strong>${t("prp_ext.print_vis_f4")}</strong> ${v.escort_person || t("prp_ext.vis_default_escort")}</td>
          </tr>
        </table>

        <div style="font-weight: bold; margin-bottom: 8px;">${t("prp_ext.print_vis_f5")}</div>
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 12px;">
          <thead>
            <tr style="background: #f1f5f9;">
              <th style="border: 1px solid #333; padding: 6px; width: 40px; text-align: center;">${t("prp_ext.print_th_no")}</th>
              <th style="border: 1px solid #333; padding: 6px;">${t("prp_ext.print_vis_th_symp")}</th>
              <th style="border: 1px solid #333; padding: 6px; width: 80px; text-align: center;">${t("prp_ext.print_vis_th_yes")}</th>
              <th style="border: 1px solid #333; padding: 6px; width: 80px; text-align: center;">${t("prp_ext.print_vis_th_no")}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="border: 1px solid #333; padding: 6px; text-align: center;">1</td>
              <td style="border: 1px solid #333; padding: 6px;">${t("prp_ext.print_vis_q1")}</td>
              <td style="border: 1px solid #333; padding: 6px; text-align: center; font-weight: bold;">${v.has_diarrhea ? "X" : ""}</td>
              <td style="border: 1px solid #333; padding: 6px; text-align: center; font-weight: bold;">${!v.has_diarrhea ? "X" : ""}</td>
            </tr>
            <tr>
              <td style="border: 1px solid #333; padding: 6px; text-align: center;">2</td>
              <td style="border: 1px solid #333; padding: 6px;">${t("prp_ext.print_vis_q2")}</td>
              <td style="border: 1px solid #333; padding: 6px; text-align: center; font-weight: bold;">${v.has_fever_cough ? "X" : ""}</td>
              <td style="border: 1px solid #333; padding: 6px; text-align: center; font-weight: bold;">${!v.has_fever_cough ? "X" : ""}</td>
            </tr>
            <tr>
              <td style="border: 1px solid #333; padding: 6px; text-align: center;">3</td>
              <td style="border: 1px solid #333; padding: 6px;">${t("prp_ext.print_vis_q3")}</td>
              <td style="border: 1px solid #333; padding: 6px; text-align: center; font-weight: bold;">${v.has_open_wound ? "X" : ""}</td>
              <td style="border: 1px solid #333; padding: 6px; text-align: center; font-weight: bold;">${!v.has_open_wound ? "X" : ""}</td>
            </tr>
            <tr>
              <td style="border: 1px solid #333; padding: 6px; text-align: center;">4</td>
              <td style="border: 1px solid #333; padding: 6px;">${t("prp_ext.print_vis_q4")}</td>
              <td style="border: 1px solid #333; padding: 6px; text-align: center; font-weight: bold;">${v.visited_epidemic_area ? "X" : ""}</td>
              <td style="border: 1px solid #333; padding: 6px; text-align: center; font-weight: bold;">${!v.visited_epidemic_area ? "X" : ""}</td>
            </tr>
          </tbody>
        </table>

        <div style="border: 2px solid #333; padding: 12px; margin-bottom: 20px; background: ${v.is_approved_entry ? "#f0fdf4" : "#fef2f2"};">
          <div style="font-weight: bold; font-size: 14px;">${t("prp_ext.print_vis_conc_title")}</div>
          <div style="margin-top: 6px; font-size: 13px;">
            ${v.is_approved_entry ? t("prp_ext.print_vis_conc_ok") : t("prp_ext.print_vis_conc_no")}
          </div>
          ${v.notes ? `<div style="margin-top: 4px; font-style: italic;">${t("prp_ext.print_vis_note")} ${v.notes}</div>` : ""}
        </div>

        <p style="font-size: 12px; margin-bottom: 25px;">
          <strong>${t("prp_ext.print_vis_commit_title")}</strong> ${t("prp_ext.print_vis_commit_body")}
        </p>

        <table style="width: 100%; text-align: center; border: none;">
          <tr>
            <td style="width: 50%;">
              <strong>${t("prp_ext.print_vis_sig_left")}</strong><br/>
              <span style="font-size: 11px; font-style: italic;">${t("prp_ext.print_sig_note")}</span>
              <div style="height: 60px;"></div>
              <strong>${v.visitor_name}</strong>
            </td>
            <td style="width: 50%;">
              <strong>${t("prp_ext.print_vis_sig_right")}</strong><br/>
              <span style="font-size: 11px; font-style: italic;">${t("prp_ext.print_sig_note")}</span>
              <div style="height: 60px;"></div>
              <strong>${v.escort_person || "Nguyễn Văn An"}</strong>
            </td>
          </tr>
        </table>
      </div>
    `;
    printHtml(html);
  };

  // ==================== ACTIONS: FIRST AID (BM01-KSSK) ====================
  const handleOpenCreateFirstAid = () => {
    setEditingFirstAid(null);
    setFirstAidForm({
      issue_date: new Date().toISOString().split("T")[0],
      recipient_name: "",
      department: "Tổ Sơ chế rửa thái",
      reason_symptom: "",
      supplies_provided: "Băng dán cá nhân Urgo, dung dịch cồn đỏ Povidine",
      quantity: 1,
      dispenser_name: "Trần Kim Oanh (Y tá kiêm KTV QA)",
      status_after_aid:
        "Vết thương đã cầm máu và băng kín chống thấm, tiếp tục làm việc bình thường.",
      notes: "",
    });
    setShowFirstAidModal(true);
  };

  const handleOpenEditFirstAid = (item: FirstAidLog) => {
    setEditingFirstAid(item);
    setFirstAidForm({
      issue_date: item.issue_date,
      recipient_name: item.recipient_name,
      department: item.department,
      reason_symptom: item.reason_symptom,
      supplies_provided: item.supplies_provided,
      quantity: item.quantity,
      dispenser_name: item.dispenser_name,
      status_after_aid: item.status_after_aid,
      notes: item.notes || "",
    });
    setShowFirstAidModal(true);
  };

  const handleSaveFirstAid = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...firstAidForm,
        notes: firstAidForm.notes || null,
      };

      if (editingFirstAid) {
        await api.put(`/haccp/first-aid-logs/${editingFirstAid.log_id}`, payload);
        toast.success(t("prp_ext.toast_first_aid_updated"));
      } else {
        await api.post("/haccp/first-aid-logs", payload);
        toast.success(t("prp_ext.toast_first_aid_created"));
      }
      setShowFirstAidModal(false);
      fetchData();
    } catch (err: any) {
      toast.error(t("prp_ext.toast_first_aid_save_error") + (err.response?.data?.detail || err.message));
    }
  };

  const executeDeleteFirstAid = async (item: FirstAidLog) => {
    try {
      await api.delete(`/haccp/first-aid-logs/${item.log_id}`);
      toast.success(t("prp_ext.toast_first_aid_deleted"));
      fetchData();
    } catch (err: any) {
      toast.error(t("prp_ext.toast_delete_error") + (err.response?.data?.detail || err.message));
    }
  };

  const handlePrintFirstAid = (f: FirstAidLog) => {
    const html = `
      <div style="font-family: 'Times New Roman', Times, serif; font-size: 13px; color: #111; line-height: 1.5; padding: 20px;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
          <tr>
            <td style="width: 25%; text-align: center; border: 1px solid #333; padding: 8px;">
              <div style="font-weight: bold; font-size: 14px;">AN GIANG FOOD</div>
              <div style="font-size: 11px; margin-top: 4px;">ISO 22000:2018 / PRP</div>
            </td>
            <td style="width: 50%; text-align: center; border: 1px solid #333; padding: 8px;">
              <h2 style="margin: 0; font-size: 16px; font-weight: bold; text-transform: uppercase;">${t("prp_ext.print_fa_title")}</h2>
              <div style="font-style: italic; font-size: 12px; margin-top: 4px;">${t("prp_ext.print_fa_subtitle")}</div>
            </td>
            <td style="width: 25%; font-size: 11px; border: 1px solid #333; padding: 8px;">
              <div><strong>${t("prp_ext.print_form_code")}</strong> BM01-KSSK</div>
              <div><strong>${t("prp_ext.print_doc_code")}</strong> ${f.log_code}</div>
              <div><strong>${t("prp_ext.print_fa_date")}</strong> ${f.issue_date}</div>
            </td>
          </tr>
        </table>

        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
          <tr>
            <td style="padding: 6px 0; width: 50%;"><strong>${t("prp_ext.print_fa_f_recipient")}</strong> ${f.recipient_name}</td>
            <td style="padding: 6px 0; width: 50%;"><strong>${t("prp_ext.print_fa_f_dept")}</strong> ${f.department}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0;" colspan="2"><strong>${t("prp_ext.print_fa_f_reason")}</strong> ${f.reason_symptom}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0;" colspan="2"><strong>${t("prp_ext.print_fa_f_supplies")}</strong> ${f.supplies_provided} (${t("prp_ext.print_fa_f_qty")} ${f.quantity})</td>
          </tr>
          <tr>
            <td style="padding: 6px 0;" colspan="2"><strong>${t("prp_ext.print_fa_f_dispenser")}</strong> ${f.dispenser_name}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0;" colspan="2"><strong>${t("prp_ext.print_fa_f_status")}</strong> ${f.status_after_aid}</td>
          </tr>
          ${f.notes ? `<tr><td style="padding: 6px 0;" colspan="2"><strong>${t("prp_ext.print_fa_f_note")}</strong> ${f.notes}</td></tr>` : ""}
        </table>

        <div style="margin-top: 40px;">
          <table style="width: 100%; text-align: center; border: none;">
            <tr>
              <td style="width: 50%;">
                <strong>${t("prp_ext.print_fa_sig_left")}</strong><br/>
                <span style="font-size: 11px; font-style: italic;">${t("prp_ext.print_sig_note")}</span>
                <div style="height: 60px;"></div>
                <strong>${f.recipient_name}</strong>
              </td>
              <td style="width: 50%;">
                <strong>${t("prp_ext.print_fa_sig_right")}</strong><br/>
                <span style="font-size: 11px; font-style: italic;">${t("prp_ext.print_sig_note")}</span>
                <div style="height: 60px;"></div>
                <strong>${f.dispenser_name}</strong>
              </td>
            </tr>
          </table>
        </div>
      </div>
    `;
    printHtml(html);
  };

  // ==================== ACTIONS: PROGRAM ====================
  const handleOpenCreateProg = () => {
    setEditingProg(null);
    setProgForm({
      program_code: `GMP-0${programs.length + 1}`,
      program_name: "",
      group: "GMP",
      scope: "Khu vực sản xuất chính",
      frequency: "Mỗi ca sản xuất",
      responsible_dept: "Phòng Sản xuất",
      status: "ACTIVE",
      description: "",
    });
    setShowProgModal(true);
  };

  const handleOpenEditProg = (p: PRPProgram) => {
    setEditingProg(p);
    setProgForm({
      program_code: p.program_code,
      program_name: p.program_name,
      group: p.group,
      scope: p.scope || "",
      frequency: p.frequency,
      responsible_dept: p.responsible_dept,
      status: p.status,
      description: p.description || "",
    });
    setShowProgModal(true);
  };

  const handleSaveProg = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        program_code: progForm.program_code.trim(),
        program_name: progForm.program_name.trim(),
        group: progForm.group,
        scope: progForm.scope.trim() || null,
        frequency: progForm.frequency.trim(),
        responsible_dept: progForm.responsible_dept.trim(),
        status: progForm.status,
        description: progForm.description.trim() || null,
      };

      if (editingProg) {
        await api.put(`/haccp/prp-programs/${editingProg.program_id}`, payload);
        toast.success(t("prp_ext.toast_prog_updated", { code: payload.program_code }));
      } else {
        await api.post("/haccp/prp-programs", payload);
        toast.success(t("prp_ext.toast_prog_created", { code: payload.program_code }));
      }
      setShowProgModal(false);
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("prp_ext.toast_prog_save_error"));
    }
  };

  const executeDeleteProg = async (p: PRPProgram) => {
    try {
      await api.delete(`/haccp/prp-programs/${p.program_id}`);
      toast.success(t("prp_ext.toast_prog_deleted"));
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("prp_ext.toast_prog_delete_error"));
    }
  };

  // ==================== ACTIONS: CHECKLIST ====================
  const handleOpenCreateChecklist = (p?: PRPProgram) => {
    const target = p || programs[0];
    if (!target) {
      toast.error(t("prp_ext.toast_need_program"));
      return;
    }
    const defaultQs = DEFAULT_CHECKLIST_QUESTIONS[target.group] || DEFAULT_CHECKLIST_QUESTIONS.GMP;
    setCheckForm({
      program_id: target.program_id,
      shift_name: "Ca sáng",
      check_time: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
      finding_notes: "",
      corrective_action: "",
      items: defaultQs.map((q) => ({ item: q, result: "Đạt", note: "" })),
    });
    setShowCheckModal(true);
  };

  const handleSaveChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        program_id: checkForm.program_id,
        shift_name: checkForm.shift_name,
        check_time: checkForm.check_time,
        items_checked: checkForm.items,
        finding_notes: checkForm.finding_notes ? checkForm.finding_notes.trim() : null,
        corrective_action: checkForm.corrective_action ? checkForm.corrective_action.trim() : null,
      };

      const res = await api.post("/haccp/prp-checklists", payload);
      const saved = res.data;
      if (saved.status === "COMPLIANT") {
        toast.success(t("prp_ext.toast_checklist_saved", { rate: saved.compliance_rate }));
      } else {
        toast.warning(
          t("prp_ext.toast_checklist_warning", { rate: saved.compliance_rate }),
        );
      }
      setShowCheckModal(false);
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("prp_ext.toast_checklist_save_error"));
    }
  };

  const executeDeleteChecklist = async (c: PRPChecklistLog) => {
    try {
      await api.delete(`/haccp/prp-checklists/${c.check_id}`);
      toast.success(t("prp_ext.toast_checklist_deleted"));
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t("prp_ext.toast_checklist_delete_error"));
    }
  };

  // ==================== GMP CHECKLIST HANDLERS (ATOMIC + OFFLINE) ====================
  const handleOpenGmpDynamicForm = async (program?: PRPProgram) => {
    setSelectedProgramForForm(program || null);
    try {
      const existingList = await formService.listTemplates({ module_key: "prp" });
      const matched = existingList.find(
        (tpl) =>
          (program?.program_code && tpl.form_code === program.program_code) ||
          tpl.form_code === "FORM-GMP-01",
      );
      if (matched) {
        setGmpFormTemplate({
          template_id: matched.template_id,
          module: "PRP",
          code: matched.form_code,
          title: matched.title,
          description: matched.description || t("prp_ext.dyn_gmp_desc"),
          version: matched.version,
          status: matched.status,
          is_approved: matched.status === "ACTIVE",
          sections: matched.schema_json?.sections,
          fields: matched.schema_json?.fields,
        });
        setShowDynamicGmpModal(true);
        return;
      }
    } catch {
      // Fallback to default local template if API offline
    }
    setGmpFormTemplate({
      template_id: "FORM-GMP-01",
      module: "PRP",
      code: "FORM-GMP-01",
      title: t("prp_ext.dyn_gmp_title"),
      description: t("prp_ext.dyn_gmp_desc"),
      version: "1.0",
      status: "ACTIVE",
      is_approved: true,
      fields: [
        {
          id: "g_shift",
          name: "shift_name",
          label: t("prp_ext.dyn_gmp_f_shift"),
          type: "SELECT",
          options: ["Ca 1 (06:00 - 14:00)", "Ca 2 (14:00 - 22:00)", "Ca 3 (22:00 - 06:00)"],
          required: true,
          default_value: "Ca 1 (06:00 - 14:00)",
        },
        {
          id: "g_area",
          name: "area_checked",
          label: t("prp_ext.dyn_gmp_f_area"),
          type: "TEXT",
          required: true,
          default_value: program ? program.program_name : t("prp_ext.dyn_gmp_f_area_default"),
        },
        {
          id: "g_surface",
          name: "surface_clean",
          label: t("prp_ext.dyn_gmp_f_surface"),
          type: "YESNO",
          required: true,
          default_value: true,
        },
        {
          id: "g_ppe",
          name: "ppe_compliance",
          label: t("prp_ext.dyn_gmp_f_ppe"),
          type: "YESNO",
          required: true,
          default_value: true,
        },
        {
          id: "g_drain",
          name: "drain_clean",
          label: t("prp_ext.dyn_gmp_f_drain"),
          type: "YESNO",
          required: true,
          default_value: true,
        },
        {
          id: "g_pest",
          name: "no_pest_activity",
          label: t("prp_ext.dyn_gmp_f_pest"),
          type: "YESNO",
          required: true,
          default_value: true,
        },
        {
          id: "g_score",
          name: "compliance_score",
          label: t("prp_ext.dyn_gmp_f_score"),
          type: "RATING",
          required: true,
          default_value: 5,
        },
        {
          id: "g_notes",
          name: "finding_notes",
          label: t("prp_ext.dyn_gmp_f_notes"),
          type: "TEXT",
          required: false,
          default_value: t("prp_ext.dyn_gmp_f_notes_default"),
        },
      ],
    });
    setShowDynamicGmpModal(true);
  };

  const handleSaveGmpDynamicForm = async (vals: Record<string, any>) => {
    const progId = selectedProgramForForm
      ? selectedProgramForForm.program_id
      : programs[0]?.program_id || "PRP-01";
    const shift = vals["shift_name"] || "Ca 1";
    const surfacePass = vals["surface_clean"] !== false && vals["surface_clean"] !== "false";
    const ppePass = vals["ppe_compliance"] !== false && vals["ppe_compliance"] !== "false";
    const drainPass = vals["drain_clean"] !== false && vals["drain_clean"] !== "false";
    const pestPass = vals["no_pest_activity"] !== false && vals["no_pest_activity"] !== "false";

    const totalItems = 4;
    const passedItems = [surfacePass, ppePass, drainPass, pestPass].filter(Boolean).length;
    const compRate = Math.round((passedItems / totalItems) * 100);
    const idempotencyKey = generateIdempotencyKey();

    const payload = {
      program_id: progId,
      shift_name: shift,
      check_date: new Date().toISOString().split("T")[0],
      check_time: new Date().toTimeString().slice(0, 5),
      template_version: gmpFormTemplate?.version || "1.0",
      source: typeof navigator !== "undefined" && !navigator.onLine ? "OFFLINE" : "MANUAL",
      idempotency_key: idempotencyKey,
      items_checked: [
        { item: "Vệ sinh bề mặt bàn chế biến & dụng cụ", result: surfacePass ? "Đạt" : "Không đạt" },
        { item: "Trang phục bảo hộ công nhân", result: ppePass ? "Đạt" : "Không đạt" },
        { item: "Thoát sàn & rãnh thu gom", result: drainPass ? "Đạt" : "Không đạt" },
        { item: "Kiểm soát dịch hại & bẫy côn trùng", result: pestPass ? "Đạt" : "Không đạt" },
      ],
      compliance_rate: compRate,
      status: compRate === 100 ? "COMPLIANT" : compRate >= 75 ? "ACTION_REQUIRED" : "NON_COMPLIANT",
      finding_notes: vals["finding_notes"] || "Kiểm tra theo biểu mẫu GMP-01",
      corrective_action: compRate < 100 ? "Khắc phục ngay trước khi vận hành" : undefined,
    };

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      enqueueOfflineItem({
        endpoint: "/haccp/prp-checklists",
        payload,
        idempotencyKey,
        label: `Checklist PRP ${shift}`,
      });
      toast.info(t("prp_ext.toast_offline_saved"));
      setShowDynamicGmpModal(false);
      return;
    }

    try {
      await api.post("/haccp/prp-checklists", payload, {
        headers: { "Idempotency-Key": idempotencyKey },
      });
      toast.success(t("prp_ext.toast_gmp_saved"));
      setShowDynamicGmpModal(false);
      fetchData();
    } catch (err: any) {
      if (!err?.response) {
        enqueueOfflineItem({
          endpoint: "/haccp/prp-checklists",
          payload: { ...payload, source: "OFFLINE" },
          idempotencyKey,
          label: `Checklist PRP ${shift}`,
        });
        toast.info(t("prp_ext.toast_network_lost_saved"));
        setShowDynamicGmpModal(false);
        return;
      }
      toast.error(t("prp_ext.toast_gmp_save_error") + (err.response?.data?.detail || err.message));
    }
  };

  // Helper styles
  const getGroupBadge = (group: string) => {
    if (group === "GMP")
      return (
        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-500/10 text-blue-700 border border-blue-200">
          GMP
        </span>
      );
    if (group === "SSOP")
      return (
        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-700 border border-emerald-200">
          SSOP
        </span>
      );
    if (group === "5S")
      return (
        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-500/10 text-purple-700 border border-purple-200">
          5S
        </span>
      );
    return (
      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-muted text-muted-foreground">
        {group}
      </span>
    );
  };

  const getStatusBadge = (status: string) => {
    if (status === "COMPLIANT") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-500/10 text-emerald-800 border border-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> {t("prp_ext.status_compliant")}
        </span>
      );
    }
    if (status === "ACTION_REQUIRED") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-500/10 text-amber-800 border border-amber-300">
          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> {t("prp_ext.status_action_required")}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-rose-600 text-white">
        <AlertOctagon className="h-3.5 w-3.5" /> {t("prp_ext.status_non_compliant")}
      </span>
    );
  };

  const translateResult = (result: string) => {
    if (result === "Đạt") return t("prp_ext.result_pass");
    if (result === "Không đạt") return t("prp_ext.result_fail");
    if (result === "Cần khắc phục") return t("prp_ext.result_needs_fix");
    if (result === "Chờ thực hiện") return t("prp_ext.result_pending");
    return result;
  };

  const translateShift = (shift: string) => {
    if (shift === "Ca sáng") return t("prp_ext.ck_shift_morning");
    if (shift === "Ca chiều") return t("prp_ext.ck_shift_afternoon");
    if (shift === "Ca đêm") return t("prp_ext.ck_shift_night");
    return shift;
  };

  return (
    <div className="space-y-6">
      {/* ==================== PAGE HEADER ==================== */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <PageHeader
          title={t("pages.prp.title")}
          description={t("pages.prp.description")}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowGuide(true)}
            className="border border-emerald-400/80 bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 flex items-center gap-1.5 font-bold text-xs shadow-sm transition-all duration-150"
          >
            <BookOpen className="h-4 w-4 transition-colors" />
            <span>{t("prp_ext.btn_guide")}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent("open-ai-chat", {
                  detail: {
                    taskType: "PRP_HACCP_CHECK",
                    prompt:
                      "Hãy sinh danh mục (checklist) kiểm tra vệ sinh nhà xưởng, thiết bị và nhân sự PRP/GMP/SSOP theo SOP hiệu lực của doanh nghiệp.",
                  },
                }),
              )
            }
            className="border border-teal-400/80 bg-teal-50 text-teal-800 hover:bg-teal-600 hover:text-white hover:border-teal-600 flex items-center gap-1.5 font-bold text-xs shadow-sm transition-all duration-150"
          >
            <ShieldAlert className="h-4 w-4 transition-colors" />
            <span>AI Gợi ý Checklist</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleOpenGmpDynamicForm()}
            className="border border-blue-400/80 bg-blue-50 text-blue-800 hover:bg-blue-600 hover:text-white hover:border-blue-600 flex items-center gap-1.5 font-bold text-xs shadow-sm transition-all duration-150"
          >
            <Sliders className="h-4 w-4 transition-colors" />
            <span>{t("prp_ext.btn_dynamic_form")}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowPrintModal(true)}
            className="border border-purple-400/80 bg-purple-50 text-purple-800 hover:bg-purple-600 hover:text-white hover:border-purple-600 dark:bg-purple-950/40 dark:text-purple-300 dark:hover:bg-purple-600 dark:hover:text-white font-bold text-xs shadow-sm transition-all duration-150"
          >
            <FileDown className="h-4 w-4 mr-1.5 transition-colors" />
            <span className="hidden sm:inline">{t("prp_ext.btn_export_pdf_full")}</span>
            <span className="sm:hidden">{t("prp_ext.btn_export_pdf_short")}</span>
          </Button>
          <Button
            size="sm"
            onClick={() => handleOpenCreateChecklist()}
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            {t("prp_ext.btn_run_shift_checklist")}
          </Button>
        </div>
      </div>

      {/* ==================== 4 KPI CARDS ==================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-card rounded-xl border p-3.5 sm:p-4 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("prp_ext.kpi_programs_title")}
            </span>
            <div className="p-2 bg-blue-500/10 rounded-lg text-blue-600">
              <Layers className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-foreground">
              {programs.length}
            </span>
            <span className="text-xs font-medium text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
              {t("prp_ext.kpi_programs_badge")}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{t("prp_ext.kpi_programs_sub")}</p>
        </div>

        <div className="bg-card rounded-xl border p-3.5 sm:p-4 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("prp_ext.kpi_compliance_title")}
            </span>
            <div className="p-2 bg-emerald-500/10 rounded-lg text-emerald-600">
              <Percent className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-emerald-600">
              {avgCompliance}%
            </span>
            <span className="text-xs font-medium text-muted-foreground">
              {t("prp_ext.kpi_compliance_badge")}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{t("prp_ext.kpi_compliance_sub")}</p>
        </div>

        <div className="bg-card rounded-xl border p-3.5 sm:p-4 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("prp_ext.kpi_checklists_title")}
            </span>
            <div className="p-2 bg-purple-500/10 rounded-lg text-purple-600">
              <ClipboardCheck className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-foreground">
              {checklists.length}
            </span>
            <span className="text-xs font-medium text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded">
              {t("prp_ext.kpi_checklists_badge")}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{t("prp_ext.kpi_checklists_sub")}</p>
        </div>

        <div className="bg-card rounded-xl border p-3.5 sm:p-4 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("prp_ext.kpi_action_title")}
            </span>
            <div
              className={`p-2 rounded-lg ${actionRequiredCount > 0 ? "bg-amber-500/10 text-amber-600" : "bg-emerald-500/10 text-emerald-600"}`}
            >
              <AlertTriangle className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span
              className={`text-2xl sm:text-3xl font-extrabold ${actionRequiredCount > 0 ? "text-amber-600" : "text-foreground"}`}
            >
              {actionRequiredCount}
            </span>
            <span className="text-xs font-medium text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
              {t("prp_ext.kpi_action_badge")}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{t("prp_ext.kpi_action_sub")}</p>
        </div>
      </div>

      {/* MODERN CONSOLIDATED TABS NAVIGATION - NO HORIZONTAL CUT-OFF */}
      <div className="space-y-3">
        <div className="bg-slate-100/90 dark:bg-slate-900/90 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-1.5 sm:gap-2 shadow-xs">
          {/* Nhóm 1: Thư viện Quy Chuẩn PRP / GMP / SSOP */}
          <button
            onClick={() => setActiveTab("programs")}
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeTab === "programs"
                ? "bg-white dark:bg-slate-800 text-emerald-800 dark:text-emerald-400 shadow-sm border border-slate-200/80 dark:border-slate-700 font-black"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900 hover:bg-white/60 dark:hover:bg-slate-800/60"
            }`}
          >
            <Layers className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{t("prp_ext.tab_programs")}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                activeTab === "programs"
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
              }`}
            >
              {programs.length}
            </span>
          </button>

          {/* Nhóm 2: Checklist Giám Sát Ca */}
          <button
            onClick={() => setActiveTab("checklists")}
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeTab === "checklists"
                ? "bg-white dark:bg-slate-800 text-teal-800 dark:text-teal-400 shadow-sm border border-slate-200/80 dark:border-slate-700 font-black"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900 hover:bg-white/60 dark:hover:bg-slate-800/60"
            }`}
          >
            <ClipboardCheck className="h-4 w-4 shrink-0 text-teal-600" />
            <span>{t("prp_ext.tab_checklists")}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                activeTab === "checklists"
                  ? "bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300"
                  : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
              }`}
            >
              {checklists.length}
            </span>
          </button>

          {/* Nhóm 3: Kiểm Soát Dịch Hại & Dị Ứng */}
          <button
            onClick={() => {
              if (activeTab !== "pest_control" && activeTab !== "allergens") {
                setActiveTab("pest_control");
              }
            }}
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeTab === "pest_control" || activeTab === "allergens"
                ? "bg-white dark:bg-slate-800 text-amber-800 dark:text-amber-400 shadow-sm border border-slate-200/80 dark:border-slate-700 font-black"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900 hover:bg-white/60 dark:hover:bg-slate-800/60"
            }`}
          >
            <Bug className="h-4 w-4 shrink-0 text-amber-600" />
            <span>{t("prp_ext.tab_pest_allergen")}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                activeTab === "pest_control" || activeTab === "allergens"
                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
              }`}
            >
              {pestLogs.length + allergens.length}
            </span>
          </button>

          {/* Nhóm 4: Sức Khỏe & Y Tế Lao Động */}
          <button
            onClick={() => {
              if (activeTab !== "visitor_health" && activeTab !== "first_aid") {
                setActiveTab("visitor_health");
              }
            }}
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeTab === "visitor_health" || activeTab === "first_aid"
                ? "bg-white dark:bg-slate-800 text-rose-800 dark:text-rose-400 shadow-sm border border-slate-200/80 dark:border-slate-700 font-black"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900 hover:bg-white/60 dark:hover:bg-slate-800/60"
            }`}
          >
            <HeartPulse className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{t("prp_ext.tab_health_safety")}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                activeTab === "visitor_health" || activeTab === "first_aid"
                  ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                  : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
              }`}
            >
              {visitorDeclarations.length + firstAidLogs.length}
            </span>
          </button>

          {/* Nhóm 5: Môi Trường, Hóa Chất & Nguồn Nước (SSOP) */}
          <button
            onClick={() => setActiveTab("water_chemical")}
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeTab === "water_chemical"
                ? "bg-white dark:bg-slate-800 text-cyan-800 dark:text-cyan-400 shadow-sm border border-slate-200/80 dark:border-slate-700 font-black"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900 hover:bg-white/60 dark:hover:bg-slate-800/60"
            }`}
          >
            <Droplets className="h-4 w-4 shrink-0 text-cyan-600" />
            <span>{t("prp_ext.tab_water_chemical")}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                activeTab === "water_chemical"
                  ? "bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300"
                  : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
              }`}
            >
              SSOP
            </span>
          </button>
        </div>

        {/* SUB-TABS: Khi đang ở Nhóm Kiểm Soát Dịch Hại & Dị Ứng */}
        {(activeTab === "pest_control" || activeTab === "allergens") && (
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-slate-800 w-fit">
            <button
              onClick={() => setActiveTab("pest_control")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === "pest_control"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-900 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <Bug className="h-3.5 w-3.5" />
              <span>{t("prp_ext.subtab_pest_control")} ({pestLogs.length})</span>
            </button>
            <button
              onClick={() => setActiveTab("allergens")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === "allergens"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-900 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>{t("prp_ext.subtab_allergens")} ({allergens.length})</span>
            </button>
          </div>
        )}

        {/* SUB-TABS: Khi đang ở Nhóm Sức Khỏe & Y Tế Lao Động */}
        {(activeTab === "visitor_health" || activeTab === "first_aid") && (
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-slate-800 w-fit">
            <button
              onClick={() => setActiveTab("visitor_health")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === "visitor_health"
                  ? "bg-rose-600 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-900 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>{t("prp_ext.subtab_visitor_health")} ({visitorDeclarations.length})</span>
            </button>
            <button
              onClick={() => setActiveTab("first_aid")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === "first_aid"
                  ? "bg-rose-600 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-900 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <HeartPulse className="h-3.5 w-3.5" />
              <span>{t("prp_ext.subtab_first_aid")} ({firstAidLogs.length})</span>
            </button>
          </div>
        )}
      </div>

      {/* ==================== TAB 1: PRP PROGRAMS ==================== */}
      {activeTab === "programs" &&
        (programs.length === 0 ? (
          <EmptyState
            loading={loading && programs.length === 0}
            icon={ShieldCheck}
            title={t("prp_ext.prog_empty_title")}
            description={t("prp_ext.prog_empty_desc")}
            actionLabel={t("prp_ext.prog_empty_action")}
            onAction={handleOpenCreateProg}
            onGuide={() => setShowGuide(true)}
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                <Input
                  placeholder={t("prp_ext.prog_search_placeholder")}
                  className="pl-9 text-sm border-slate-300 font-semibold text-slate-900 placeholder:text-slate-500"
                  value={progSearch}
                  onChange={(e) => setProgSearch(e.target.value)}
                />
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <select
                  className="border border-slate-300 rounded-md px-3 py-2 text-sm bg-white text-slate-900 font-semibold shadow-2xs focus:border-emerald-600 focus:outline-none"
                  value={progGroupFilter}
                  onChange={(e) => setProgGroupFilter(e.target.value)}
                >
                  <option value="ALL">{t("prp_ext.prog_filter_all")}</option>
                  <option value="GMP">{t("prp_ext.prog_filter_gmp")}</option>
                  <option value="SSOP">{t("prp_ext.prog_filter_ssop")}</option>
                  <option value="5S">{t("prp_ext.prog_filter_5s")}</option>
                </select>
                <Button
                  onClick={handleOpenCreateProg}
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm"
                >
                  <Plus className="h-4 w-4 mr-2" /> {t("prp_ext.prog_btn_add")}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPrograms.map((p) => (
                <div
                  key={p.program_id}
                  className="bg-card border rounded-xl p-5 shadow-sm hover:shadow-md transition-all space-y-3 relative overflow-hidden"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-black text-sm text-primary bg-primary/10 px-2.5 py-1 rounded-md">
                        {p.program_code}
                      </span>
                      {getGroupBadge(p.group)}
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleOpenEditProg(p)}
                        className="h-7 w-7 text-slate-700 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg"
                        title={t("prp_ext.prog_tooltip_edit")}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeletingProg(p)}
                        className="h-7 w-7 text-slate-700 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                        title={t("prp_ext.prog_tooltip_delete")}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-extrabold text-sm text-slate-900">{p.program_name}</h4>
                    {p.description && (
                      <p className="text-xs text-slate-600 font-medium mt-1 whitespace-normal">
                        {p.description}
                      </p>
                    )}
                  </div>

                  <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-xs space-y-1">
                    <p>
                      <span className="text-slate-600 font-semibold">{t("prp_ext.prog_label_scope")}</span>{" "}
                      <span className="font-bold text-slate-900">{p.scope || t("prp_ext.prog_default_scope")}</span>
                    </p>
                    <p>
                      <span className="text-slate-600 font-semibold">{t("prp_ext.prog_label_frequency")}</span>{" "}
                      <span className="font-bold text-slate-900">{p.frequency}</span>
                    </p>
                    <p>
                      <span className="text-slate-600 font-semibold">{t("prp_ext.prog_label_dept")}</span>{" "}
                      <span className="font-bold text-slate-900">{p.responsible_dept}</span>
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs gap-1.5">
                    <span className="text-slate-800 font-bold">
                      {t("prp_ext.prog_check_count", { count: p.checklist_count })}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenGmpDynamicForm(p)}
                        className="text-xs h-7.5 border-sky-400 bg-sky-50 text-sky-800 font-bold hover:bg-sky-600 hover:text-white hover:border-sky-600 transition-colors shadow-2xs"
                      >
                        <Sliders className="h-3.5 w-3.5 mr-1" /> {t("prp_ext.prog_btn_dynamic_form")}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenCreateChecklist(p)}
                        className="text-xs h-7.5 border-emerald-500 bg-emerald-50 text-emerald-800 font-bold hover:bg-emerald-600 hover:text-white hover:border-emerald-600 transition-colors shadow-2xs"
                      >
                        <Plus className="h-3.5 w-3.5 mr-1" /> {t("prp_ext.prog_btn_checklist")}
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}

      {/* ==================== TAB 2: CHECKLISTS ==================== */}
      {activeTab === "checklists" &&
        (checklists.length === 0 ? (
          <EmptyState
            loading={loading && checklists.length === 0}
            icon={ClipboardCheck}
            title={t("prp_ext.ck_empty_title")}
            description={t("prp_ext.ck_empty_desc")}
            actionLabel={t("prp_ext.ck_empty_action")}
            onAction={() => handleOpenCreateChecklist()}
            onGuide={() => setShowGuide(true)}
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <select
                  className="border rounded-md px-3 py-2 text-sm bg-background text-foreground"
                  value={ckProgFilter}
                  onChange={(e) => setCkProgFilter(e.target.value)}
                >
                  <option value="ALL">{t("prp_ext.ck_filter_all_programs")}</option>
                  {programs.map((p) => (
                    <option key={p.program_id} value={p.program_id}>
                      {p.program_code} - {p.program_name}
                    </option>
                  ))}
                </select>
                <select
                  className="border rounded-md px-3 py-2 text-sm bg-background text-foreground"
                  value={ckShiftFilter}
                  onChange={(e) => setCkShiftFilter(e.target.value)}
                >
                  <option value="ALL">{t("prp_ext.ck_filter_all_shifts")}</option>
                  <option value="Ca sáng">{t("prp_ext.ck_shift_morning")}</option>
                  <option value="Ca chiều">{t("prp_ext.ck_shift_afternoon")}</option>
                  <option value="Ca đêm">{t("prp_ext.ck_shift_night")}</option>
                </select>
                <select
                  className="border rounded-md px-3 py-2 text-sm bg-background text-foreground"
                  value={ckStatusFilter}
                  onChange={(e) => setCkStatusFilter(e.target.value)}
                >
                  <option value="ALL">{t("prp_ext.ck_filter_all_status")}</option>
                  <option value="COMPLIANT">{t("prp_ext.ck_filter_compliant")}</option>
                  <option value="ACTION_REQUIRED">{t("prp_ext.ck_filter_action_required")}</option>
                </select>
              </div>
              <Button
                onClick={() => handleOpenCreateChecklist()}
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <Plus className="h-4 w-4 mr-2" /> {t("prp_ext.ck_btn_add")}
              </Button>
            </div>

            <div className="space-y-3">
              {filteredChecklists.map((c) => (
                <div key={c.check_id} className="bg-card border rounded-xl p-4 shadow-sm space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm text-primary">
                        [{c.program_code}]
                      </span>
                      <h4 className="font-bold text-sm text-foreground">{c.program_name}</h4>
                      <span className="text-xs px-2 py-0.5 bg-muted rounded font-medium">
                        {translateShift(c.shift_name)} ({c.check_time || "07:30"})
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-md">
                        {t("prp_ext.ck_compliance_label", { rate: c.compliance_rate })}
                      </span>
                      {getStatusBadge(c.status)}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeletingChecklist(c)}
                        className="h-7 w-7 text-muted-foreground hover:text-rose-600"
                        title={t("prp_ext.ck_tooltip_delete")}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                    {c.items_checked.map((it, idx) => (
                      <div
                        key={idx}
                        className="bg-muted/30 p-2.5 rounded-lg border flex items-start justify-between gap-2"
                      >
                        <div>
                          <p className="font-medium text-foreground">{it.item}</p>
                          {it.note && (
                            <p className="text-[11px] text-muted-foreground mt-0.5 italic">
                              {it.note}
                            </p>
                          )}
                        </div>
                        <span
                          className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${it.result === "Đạt" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}
                        >
                          {translateResult(it.result)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {(c.finding_notes || c.corrective_action) && (
                    <div className="p-2.5 bg-amber-500/5 rounded-lg border border-amber-200 text-xs space-y-1">
                      {c.finding_notes && (
                        <p>
                          <span className="font-bold text-amber-800">{t("prp_ext.ck_label_finding")}</span>{" "}
                          {c.finding_notes}
                        </p>
                      )}
                      {c.corrective_action && (
                        <p>
                          <span className="font-bold text-emerald-800">{t("prp_ext.ck_label_corrective")}</span>{" "}
                          {c.corrective_action}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
                    <span>{t("prp_ext.ck_label_date", { date: c.check_date })}</span>
                    <span>{t("prp_ext.ck_label_inspector", { name: c.inspector_name || "QA/QC Lead" })}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}

      {/* ==================== TAB 3: PEST CONTROL (BM01-SVGH) ==================== */}
      {activeTab === "pest_control" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-card p-3 rounded-xl border">
            <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={t("prp_ext.pest_search_placeholder")}
                  value={pestSearch}
                  onChange={(e) => setPestSearch(e.target.value)}
                  className="pl-9 text-xs sm:text-sm"
                />
              </div>
            </div>

            <Button
              onClick={handleOpenCreatePestLog}
              size="sm"
              className="gap-2 shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
            >
              <Plus className="h-4 w-4" />
              {t("prp_ext.pest_btn_add")}
            </Button>
          </div>

          {filteredPestLogs.length === 0 ? (
            <EmptyState
              loading={loading && filteredPestLogs.length === 0}
              icon={Bug}
              title={t("prp_ext.pest_empty_title")}
              description={t("prp_ext.pest_empty_desc")}
              actionLabel={t("prp_ext.pest_empty_action")}
              onAction={handleOpenCreatePestLog}
              onGuide={() => setShowGuide(true)}
            />
          ) : (
            <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
              <div className="p-4 border-b bg-muted/20 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <div>
                  <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                    <Bug className="h-4 w-4 text-emerald-600" />
                    {t("prp_ext.pest_table_title")}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("prp_ext.pest_table_subtitle")}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />{" "}
                    {t("prp_ext.pest_badge_total", { count: pestLogs.length })}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2.5 py-1 font-semibold text-rose-700">
                    <AlertTriangle className="h-3.5 w-3.5" />{" "}
                    {t("prp_ext.pest_badge_caught", {
                      count: pestLogs.reduce((acc, curr) => acc + (curr.total_pests_caught || 0), 0),
                    })}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm text-left">
                  <thead className="bg-muted/40 text-muted-foreground uppercase text-[11px] font-bold border-b">
                    <tr>
                      <th className="py-2.5 px-3">{t("prp_ext.pest_th_code_date")}</th>
                      <th className="py-2.5 px-3">{t("prp_ext.pest_th_inspector")}</th>
                      <th className="py-2.5 px-3 text-center">{t("prp_ext.pest_th_locations")}</th>
                      <th className="py-2.5 px-3 text-center">{t("prp_ext.pest_th_caught")}</th>
                      <th className="py-2.5 px-3">{t("prp_ext.pest_th_corrective")}</th>
                      <th className="py-2.5 px-3 text-center">{t("prp_ext.pest_th_status")}</th>
                      <th className="py-2.5 px-3 text-right">{t("prp_ext.pest_th_actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredPestLogs.map((log) => (
                      <tr key={log.log_id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-2.5 px-3 font-semibold text-foreground">
                          <div className="font-mono text-primary font-bold">{log.log_code}</div>
                          <div className="text-[11px] text-muted-foreground">{log.check_date}</div>
                        </td>
                        <td className="py-2.5 px-3 font-medium">{log.inspector_name}</td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="inline-flex items-center gap-1 rounded-md bg-blue-500/10 px-2 py-0.5 text-xs font-semibold text-blue-700">
                            {t("prp_ext.pest_trap_count", {
                              count: log.trap_locations?.length || 0,
                            })}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${log.total_pests_caught > 0 ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"}`}
                          >
                            {t("prp_ext.pest_caught_unit", { count: log.total_pests_caught })}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-xs max-w-sm text-muted-foreground whitespace-normal break-words">
                          {log.corrective_actions || t("prp_ext.pest_default_note")}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                            {log.status === "COMPLETED" ? t("prp_ext.status_completed") : log.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-primary hover:text-primary/80"
                              onClick={() => handlePrintPestLog(log)}
                              title={t("prp_ext.pest_tooltip_pdf")}
                            >
                              <FileDown className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                              onClick={() => handleOpenEditPestLog(log)}
                              title={t("prp_ext.action_edit_record")}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                              onClick={() => setDeletingPestLog(log)}
                              title={t("prp_ext.action_delete")}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: ALLERGENS (BM01-CGDU) ==================== */}
      {activeTab === "allergens" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-card p-3 rounded-xl border">
            <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={t("prp_ext.alg_search_placeholder")}
                  value={allergenSearch}
                  onChange={(e) => setAllergenSearch(e.target.value)}
                  className="pl-9 text-xs sm:text-sm"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={handlePrintAllergens}
                className="gap-2 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white text-xs font-semibold shadow-sm transition-all duration-150"
              >
                <FileDown className="h-4 w-4" />
                {t("prp_ext.alg_btn_export")}
              </Button>
              <Button
                onClick={handleOpenCreateAllergen}
                size="sm"
                className="gap-2 bg-amber-600 hover:bg-amber-700 text-white font-semibold"
              >
                <Plus className="h-4 w-4" />
                {t("prp_ext.alg_btn_add")}
              </Button>
            </div>
          </div>

          {filteredAllergens.length === 0 ? (
            <EmptyState
              loading={loading && filteredAllergens.length === 0}
              icon={ShieldAlert}
              title={t("prp_ext.alg_empty_title")}
              description={t("prp_ext.alg_empty_desc")}
              actionLabel={t("prp_ext.alg_empty_action")}
              onAction={handleOpenCreateAllergen}
              onGuide={() => setShowGuide(true)}
            />
          ) : (
            <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
              <div className="p-4 border-b bg-muted/20 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <div>
                  <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-amber-600" />
                    {t("prp_ext.alg_table_title")}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("prp_ext.alg_table_subtitle")}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-1 font-semibold text-amber-700">
                    {t("prp_ext.alg_badge_total", { count: allergens.length })}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/10 px-2.5 py-1 font-semibold text-blue-700">
                    {t("prp_ext.alg_badge_in_product", {
                      count: allergens.filter((a) => a.is_contained_in_product).length,
                    })}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm text-left">
                  <thead className="bg-muted/40 text-muted-foreground uppercase text-[11px] font-bold border-b">
                    <tr>
                      <th className="py-2.5 px-3">{t("prp_ext.alg_th_code_material")}</th>
                      <th className="py-2.5 px-3">{t("prp_ext.alg_th_group")}</th>
                      <th className="py-2.5 px-3 text-center">{t("prp_ext.alg_th_in_product")}</th>
                      <th className="py-2.5 px-3">{t("prp_ext.alg_th_cross_contact")}</th>
                      <th className="py-2.5 px-3">{t("prp_ext.alg_th_measures")}</th>
                      <th className="py-2.5 px-3">{t("prp_ext.alg_th_responsible")}</th>
                      <th className="py-2.5 px-3 text-right">{t("prp_ext.alg_th_actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredAllergens.map((alg) => (
                      <tr key={alg.allergen_id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-2.5 px-3 font-semibold text-foreground">
                          <div className="font-mono text-primary font-bold">
                            {alg.allergen_code}
                          </div>
                          <div className="text-xs text-foreground font-semibold">
                            {alg.material_name}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="inline-flex items-center rounded-md bg-amber-500/10 px-2 py-0.5 text-xs font-bold text-amber-800">
                            {alg.allergen_types}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold ${alg.is_contained_in_product ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-700"}`}
                          >
                            {alg.is_contained_in_product ? t("prp_ext.yes") : t("prp_ext.no")}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-muted-foreground max-w-xs">
                          {alg.cross_contact_risk_stage || t("prp_ext.alg_no_cross_risk")}
                        </td>
                        <td className="py-2.5 px-3 text-xs max-w-sm">{alg.preventive_measures}</td>
                        <td className="py-2.5 px-3 text-xs font-medium">
                          {alg.responsible_person}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                              onClick={() => handleOpenEditAllergen(alg)}
                              title={t("prp_ext.action_edit")}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                              onClick={() => setDeletingAllergen(alg)}
                              title={t("prp_ext.action_delete")}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 5: VISITOR HEALTH (BM03-KSSK) ==================== */}
      {activeTab === "visitor_health" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-card p-3 rounded-xl border">
            <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={t("prp_ext.vis_search_placeholder")}
                  value={visitorSearch}
                  onChange={(e) => setVisitorSearch(e.target.value)}
                  className="pl-9 text-xs sm:text-sm"
                />
              </div>
            </div>

            <Button
              onClick={handleOpenCreateVisitor}
              size="sm"
              className="gap-2 shrink-0 bg-blue-600 hover:bg-blue-700 text-white font-semibold"
            >
              <Plus className="h-4 w-4" />
              {t("prp_ext.vis_btn_add")}
            </Button>
          </div>

          {filteredVisitors.length === 0 ? (
            <EmptyState
              loading={loading && filteredVisitors.length === 0}
              icon={UserCheck}
              title={t("prp_ext.vis_empty_title")}
              description={t("prp_ext.vis_empty_desc")}
              actionLabel={t("prp_ext.vis_empty_action")}
              onAction={handleOpenCreateVisitor}
              onGuide={() => setShowGuide(true)}
            />
          ) : (
            <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
              <div className="p-4 border-b bg-muted/20 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <div>
                  <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-blue-600" />
                    {t("prp_ext.vis_table_title")}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("prp_ext.vis_table_subtitle")}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />{" "}
                    {t("prp_ext.vis_badge_approved", {
                      count: visitorDeclarations.filter((v) => v.is_approved_entry).length,
                    })}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2.5 py-1 font-semibold text-rose-700">
                    <AlertTriangle className="h-3.5 w-3.5" />{" "}
                    {t("prp_ext.vis_badge_rejected", {
                      count: visitorDeclarations.filter((v) => !v.is_approved_entry).length,
                    })}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm text-left">
                  <thead className="bg-muted/40 text-muted-foreground uppercase text-[11px] font-bold border-b">
                    <tr>
                      <th className="py-2.5 px-3">{t("prp_ext.vis_th_code_date")}</th>
                      <th className="py-2.5 px-3">{t("prp_ext.vis_th_visitor_company")}</th>
                      <th className="py-2.5 px-3">{t("prp_ext.vis_th_purpose")}</th>
                      <th className="py-2.5 px-3 text-center">{t("prp_ext.vis_th_symptoms")}</th>
                      <th className="py-2.5 px-3 text-center">{t("prp_ext.vis_th_conclusion")}</th>
                      <th className="py-2.5 px-3">{t("prp_ext.vis_th_escort")}</th>
                      <th className="py-2.5 px-3 text-right">{t("prp_ext.vis_th_actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredVisitors.map((v) => {
                      const hasSymptom =
                        v.has_diarrhea ||
                        v.has_fever_cough ||
                        v.has_open_wound ||
                        v.visited_epidemic_area;
                      return (
                        <tr key={v.declaration_id} className="hover:bg-muted/30 transition-colors">
                          <td className="py-2.5 px-3 font-semibold text-foreground">
                            <div className="font-mono text-primary font-bold">
                              {v.declaration_code}
                            </div>
                            <div className="text-[11px] text-muted-foreground">{v.visit_date}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-foreground">{v.visitor_name}</div>
                            <div className="text-xs text-muted-foreground">{v.company_name}</div>
                          </td>
                          <td className="py-2.5 px-3 text-xs max-w-sm text-muted-foreground whitespace-normal break-words">
                            {v.purpose_of_visit}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {!hasSymptom ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" /> {t("prp_ext.vis_no_symptom")}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2 py-0.5 text-xs font-bold text-rose-700">
                                <AlertTriangle className="h-3 w-3" /> {t("prp_ext.vis_has_symptom")}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {v.is_approved_entry ? (
                              <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                                {t("prp_ext.vis_approved_upper")}
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
                                {t("prp_ext.vis_rejected_upper")}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-xs font-medium">
                            {v.escort_person || t("prp_ext.vis_default_escort")}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0 text-primary hover:text-primary/80"
                                onClick={() => handlePrintVisitor(v)}
                                title={t("prp_ext.vis_tooltip_pdf")}
                              >
                                <FileDown className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                                onClick={() => handleOpenEditVisitor(v)}
                                title={t("prp_ext.action_edit")}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                                onClick={() => setDeletingVisitor(v)}
                                title={t("prp_ext.action_delete")}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 6: FIRST AID LOG (BM01-KSSK) ==================== */}
      {activeTab === "first_aid" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-card p-3 rounded-xl border">
            <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={t("prp_ext.fa_search_placeholder")}
                  value={firstAidSearch}
                  onChange={(e) => setFirstAidSearch(e.target.value)}
                  className="pl-9 text-xs sm:text-sm"
                />
              </div>
            </div>

            <Button
              onClick={handleOpenCreateFirstAid}
              size="sm"
              className="gap-2 shrink-0 bg-rose-600 hover:bg-rose-700 text-white font-semibold"
            >
              <Plus className="h-4 w-4" />
              {t("prp_ext.fa_btn_add")}
            </Button>
          </div>

          {filteredFirstAid.length === 0 ? (
            <EmptyState
              loading={loading && filteredFirstAid.length === 0}
              icon={HeartPulse}
              title={t("prp_ext.fa_empty_title")}
              description={t("prp_ext.fa_empty_desc")}
              actionLabel={t("prp_ext.fa_empty_action")}
              onAction={handleOpenCreateFirstAid}
              onGuide={() => setShowGuide(true)}
            />
          ) : (
            <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
              <div className="p-4 border-b bg-muted/20 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <div>
                  <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                    <HeartPulse className="h-4 w-4 text-rose-600" />
                    {t("prp_ext.fa_table_title")}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("prp_ext.fa_table_subtitle")}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/10 px-2.5 py-1 font-semibold text-blue-700">
                    {t("prp_ext.fa_badge_total", { count: firstAidLogs.length })}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />{" "}
                    {t("prp_ext.fa_badge_back_to_work", {
                      count: firstAidLogs.filter(
                        (f) =>
                          f.status_after_aid.includes("làm việc") ||
                          f.status_after_aid.includes("hồi phục"),
                      ).length,
                    })}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm text-left">
                  <thead className="bg-muted/40 text-muted-foreground uppercase text-[11px] font-bold border-b">
                    <tr>
                      <th className="py-2.5 px-3">{t("prp_ext.fa_th_code_date")}</th>
                      <th className="py-2.5 px-3">{t("prp_ext.fa_th_recipient")}</th>
                      <th className="py-2.5 px-3">{t("prp_ext.fa_th_reason")}</th>
                      <th className="py-2.5 px-3">{t("prp_ext.fa_th_supplies")}</th>
                      <th className="py-2.5 px-3 text-center">{t("prp_ext.fa_th_qty")}</th>
                      <th className="py-2.5 px-3">{t("prp_ext.fa_th_dispenser")}</th>
                      <th className="py-2.5 px-3">{t("prp_ext.fa_th_status_after")}</th>
                      <th className="py-2.5 px-3 text-right">{t("prp_ext.fa_th_actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredFirstAid.map((fa) => (
                      <tr key={fa.log_id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-2.5 px-3 font-semibold text-foreground">
                          <div className="font-mono text-primary font-bold">{fa.log_code}</div>
                          <div className="text-[11px] text-muted-foreground">{fa.issue_date}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-foreground">{fa.recipient_name}</div>
                          <div className="text-xs text-muted-foreground">{fa.department}</div>
                        </td>
                        <td className="py-2.5 px-3 text-xs max-w-xs text-muted-foreground">
                          {fa.reason_symptom}
                        </td>
                        <td className="py-2.5 px-3 text-xs font-semibold text-rose-800">
                          {fa.supplies_provided}
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold">{fa.quantity}</td>
                        <td className="py-2.5 px-3 text-xs font-medium">{fa.dispenser_name}</td>
                        <td className="py-2.5 px-3 text-xs text-muted-foreground max-w-sm whitespace-normal break-words">
                          {fa.status_after_aid}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-primary hover:text-primary/80"
                              onClick={() => handlePrintFirstAid(fa)}
                              title={t("prp_ext.fa_tooltip_pdf")}
                            >
                              <FileDown className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                              onClick={() => handleOpenEditFirstAid(fa)}
                              title={t("prp_ext.action_edit")}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                              onClick={() => setDeletingFirstAid(fa)}
                              title={t("prp_ext.action_delete")}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 7: WATER, CHEMICALS & WASTE (SSOP) ==================== */}
      {activeTab === "water_chemical" && <WaterChemicalWasteTab />}

      {/* ==================== MODAL: ADD / EDIT PROGRAM ==================== */}
      <Dialog open={showProgModal} onOpenChange={setShowProgModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingProg ? t("prp_ext.modal_prog_edit_title") : t("prp_ext.modal_prog_add_title")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveProg} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_prog_code_label")}</Label>
                <Input
                  placeholder={t("prp_ext.modal_prog_code_ph")}
                  required
                  value={progForm.program_code}
                  onChange={(e) => setProgForm({ ...progForm, program_code: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_prog_group_label")}</Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background text-foreground"
                  value={progForm.group}
                  onChange={(e) => setProgForm({ ...progForm, group: e.target.value })}
                >
                  <option value="GMP">{t("prp_ext.prog_filter_gmp")}</option>
                  <option value="SSOP">{t("prp_ext.prog_filter_ssop")}</option>
                  <option value="5S">{t("prp_ext.prog_filter_5s")}</option>
                  <option value="PEST_CONTROL">{t("prp_ext.prog_filter_pest")}</option>
                  <option value="WATER_SAFETY">{t("prp_ext.prog_filter_water")}</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("prp_ext.modal_prog_name_label")}</Label>
              <Input
                placeholder={t("prp_ext.modal_prog_name_ph")}
                required
                value={progForm.program_name}
                onChange={(e) => setProgForm({ ...progForm, program_name: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_prog_scope_label")}</Label>
                <Input
                  placeholder={t("prp_ext.modal_prog_scope_ph")}
                  value={progForm.scope}
                  onChange={(e) => setProgForm({ ...progForm, scope: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_prog_freq_label")}</Label>
                <Input
                  placeholder={t("prp_ext.modal_prog_freq_ph")}
                  value={progForm.frequency}
                  onChange={(e) => setProgForm({ ...progForm, frequency: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("prp_ext.modal_prog_dept_label")}</Label>
              <select
                className="w-full border rounded-md px-3 py-2 text-xs bg-background font-semibold"
                value={progForm.responsible_dept}
                onChange={(e) => setProgForm({ ...progForm, responsible_dept: e.target.value })}
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("prp_ext.modal_prog_desc_label")}</Label>
              <Input
                placeholder={t("prp_ext.modal_prog_desc_ph")}
                value={progForm.description}
                onChange={(e) => setProgForm({ ...progForm, description: e.target.value })}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowProgModal(false)}>
                {t("prp_ext.action_cancel")}
              </Button>
              <Button type="submit" className="bg-primary text-primary-foreground">
                {t("prp_ext.modal_prog_btn_save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: ADD CHECKLIST LOG ==================== */}
      <Dialog open={showCheckModal} onOpenChange={setShowCheckModal}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("prp_ext.modal_ck_title")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveChecklist} className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1 col-span-2">
                <Label className="text-xs">{t("prp_ext.modal_ck_prog_label")}</Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background text-foreground"
                  value={checkForm.program_id}
                  onChange={(e) => setCheckForm({ ...checkForm, program_id: e.target.value })}
                >
                  {programs.map((p) => (
                    <option key={p.program_id} value={p.program_id}>
                      [{p.program_code}] {p.program_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_ck_shift_label")}</Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background text-foreground"
                  value={checkForm.shift_name}
                  onChange={(e) => setCheckForm({ ...checkForm, shift_name: e.target.value })}
                >
                  <option value="Ca sáng">{t("prp_ext.ck_shift_morning")}</option>
                  <option value="Ca chiều">{t("prp_ext.ck_shift_afternoon")}</option>
                  <option value="Ca đêm">{t("prp_ext.ck_shift_night")}</option>
                </select>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-primary">
                  {t("prp_ext.modal_ck_items_label")}
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setCheckForm({
                      ...checkForm,
                      items: [
                        ...checkForm.items,
                        { item: t("prp_ext.modal_ck_new_item_default"), result: "Đạt", note: "" },
                      ],
                    })
                  }
                  className="text-xs h-6"
                >
                  {t("prp_ext.modal_ck_btn_add_item")}
                </Button>
              </div>

              {checkForm.items.map((it, idx) => (
                <div key={idx} className="p-3 bg-muted/40 rounded-lg border space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-muted-foreground w-6">#{idx + 1}</span>
                    <Input
                      placeholder={t("prp_ext.modal_ck_item_ph")}
                      value={it.item}
                      onChange={(e) => {
                        const newItems = [...checkForm.items];
                        newItems[idx].item = e.target.value;
                        setCheckForm({ ...checkForm, items: newItems });
                      }}
                      className="text-xs flex-1"
                    />
                    <select
                      className="border rounded px-2 py-1 text-xs bg-background font-bold"
                      value={it.result}
                      onChange={(e) => {
                        const newItems = [...checkForm.items];
                        newItems[idx].result = e.target.value;
                        setCheckForm({ ...checkForm, items: newItems });
                      }}
                    >
                      <option value="Đạt">{t("prp_ext.result_pass")}</option>
                      <option value="Cần khắc phục">{t("prp_ext.result_needs_fix")}</option>
                      <option value="Chờ thực hiện">{t("prp_ext.result_pending")}</option>
                    </select>
                  </div>
                  <Input
                    placeholder={t("prp_ext.modal_ck_note_ph")}
                    value={it.note || ""}
                    onChange={(e) => {
                      const newItems = [...checkForm.items];
                      newItems[idx].note = e.target.value;
                      setCheckForm({ ...checkForm, items: newItems });
                    }}
                    className="text-[11px] h-7"
                  />
                </div>
              ))}
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("prp_ext.modal_ck_finding_label")}</Label>
              <Input
                placeholder={t("prp_ext.modal_ck_finding_ph")}
                value={checkForm.finding_notes}
                onChange={(e) => setCheckForm({ ...checkForm, finding_notes: e.target.value })}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("prp_ext.modal_ck_corrective_label")}</Label>
              <Input
                placeholder={t("prp_ext.modal_ck_corrective_ph")}
                value={checkForm.corrective_action}
                onChange={(e) => setCheckForm({ ...checkForm, corrective_action: e.target.value })}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowCheckModal(false)}>
                {t("prp_ext.action_cancel")}
              </Button>
              <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white">
                {t("prp_ext.modal_ck_btn_save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: PRINT PRP SHEET (BM-PRP-01) ==================== */}
      <Dialog open={showPrintModal} onOpenChange={setShowPrintModal}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto print:p-0 print:border-none print:shadow-none">
          <DialogHeader className="print:hidden">
            <DialogTitle>{t("prp_ext.modal_print_title")}</DialogTitle>
          </DialogHeader>

          <div
            id="printable-prp"
            className="bg-white text-slate-900 p-8 rounded-lg border font-sans text-xs space-y-6"
          >
            <div className="flex items-center justify-between border-b-2 border-slate-900 pb-4">
              <div className="flex items-center gap-3">
                <img src={logoImg} alt="WCERT Logo" className="h-14 w-auto object-contain" />
                <div>
                  <h2 className="font-extrabold text-base tracking-tight text-slate-900">
                    {t("prp_ext.modal_print_company")}
                  </h2>
                  <p className="text-[11px] text-slate-600">
                    {t("prp_ext.modal_print_fsms")}
                  </p>
                </div>
              </div>
              <div className="text-right text-[11px] text-slate-600">
                <p className="font-bold text-slate-900 text-sm">{t("prp_ext.modal_print_form_code")}</p>
                <p>{t("prp_ext.modal_print_standard")}</p>
                <p>{t("prp_ext.modal_print_date", { date: new Date().toLocaleDateString("vi-VN") })}</p>
              </div>
            </div>

            <div className="text-center space-y-1">
              <h1 className="text-lg font-black text-slate-900 uppercase">
                {t("prp_ext.modal_print_doc_title")}
              </h1>
            </div>

            <table className="w-full table-fixed border-collapse border border-slate-400 text-[11px]">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-400 font-bold text-slate-900 text-center">
                  <th className="border border-slate-400 p-2 w-12">{t("prp_ext.modal_print_th_no")}</th>
                  <th className="border border-slate-400 p-2 w-20">{t("prp_ext.modal_print_th_code")}</th>
                  <th className="border border-slate-400 p-2">{t("prp_ext.modal_print_th_name")}</th>
                  <th className="border border-slate-400 p-2 w-16">{t("prp_ext.modal_print_th_group")}</th>
                  <th className="border border-slate-400 p-2">{t("prp_ext.modal_print_th_scope")}</th>
                  <th className="border border-slate-400 p-2 w-20">{t("prp_ext.modal_print_th_freq")}</th>
                  <th className="border border-slate-400 p-2 w-28">{t("prp_ext.modal_print_th_dept")}</th>
                  <th className="border border-slate-400 p-2 w-20">{t("prp_ext.modal_print_th_status")}</th>
                </tr>
              </thead>
              <tbody>
                {programs.map((p, idx) => (
                  <tr key={p.program_id} className="border-b border-slate-300">
                    <td className="border border-slate-300 p-2 text-center font-mono">{idx + 1}</td>
                    <td className="border border-slate-300 p-2 text-center font-bold text-blue-700">
                      {p.program_code}
                    </td>
                    <td className="border border-slate-300 p-2 font-semibold">{p.program_name}</td>
                    <td className="border border-slate-300 p-2 text-center font-bold">{p.group}</td>
                    <td className="border border-slate-300 p-2">{p.scope || t("prp_ext.prog_default_scope")}</td>
                    <td className="border border-slate-300 p-2 text-center">{p.frequency}</td>
                    <td className="border border-slate-300 p-2 text-center">
                      {p.responsible_dept}
                    </td>
                    <td className="border border-slate-300 p-2 text-center font-bold text-emerald-700">
                      {t("prp_ext.modal_print_status_pass")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs">
              <div className="space-y-12">
                <p className="font-bold text-slate-900">{t("prp_ext.modal_print_sig_qa")}</p>
                <p className="font-semibold text-slate-700">{t("prp_ext.modal_print_sig_qa_note")}</p>
              </div>
              <div className="space-y-12">
                <p className="font-bold text-slate-900">{t("prp_ext.modal_print_sig_mgr")}</p>
                <p className="font-semibold text-slate-700">{t("prp_ext.modal_print_sig_mgr_note")}</p>
              </div>
            </div>
          </div>

          <DialogFooter className="print:hidden">
            <Button variant="outline" onClick={() => setShowPrintModal(false)}>
              {t("prp_ext.action_close")}
            </Button>
            <Button
              onClick={() => {
                const el = document.getElementById("printable-prp");
                if (el) printHtml(el, "Bieu_Mau_Danh_Gia_PRP_BM-PRP-01.pdf");
              }}
              className="bg-primary text-primary-foreground"
            >
              <FileDown className="h-4 w-4 mr-2" /> {t("prp_ext.modal_print_btn_export")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: DYNAMIC GMP / PRP FORM ==================== */}
      {showDynamicGmpModal && gmpFormTemplate && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl">
            <DynamicFormRenderer
              template={gmpFormTemplate}
              onSubmit={handleSaveGmpDynamicForm}
              onEditTemplate={() => {
                setShowDynamicGmpModal(false);
                setShowEditGmpBuilder(true);
              }}
              onCancel={() => setShowDynamicGmpModal(false)}
            />
          </div>
        </div>
      )}

      {/* ==================== MODAL: EDIT DYNAMIC GMP FORM STRUCTURE ==================== */}
      {showEditGmpBuilder && gmpFormTemplate && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl">
            <FormBuilderEditor
              defaultModuleKey="prp"
              initial={{
                template_id: /^[0-9a-f-]{36}$/i.test(String(gmpFormTemplate.template_id || ""))
                  ? gmpFormTemplate.template_id
                  : undefined,
                module_key: "prp",
                form_code: gmpFormTemplate.code || "FORM-GMP-01",
                title: gmpFormTemplate.title,
                description: gmpFormTemplate.description,
                version: gmpFormTemplate.version || "1.0",
                bridge_target: "PRP_LOG",
                status: "ACTIVE",
                schema_json: {
                  sections:
                    gmpFormTemplate.sections && gmpFormTemplate.sections.length > 0
                      ? gmpFormTemplate.sections
                      : [
                          {
                            id: "sec_1",
                            title: "1. Nội dung kiểm tra GMP",
                            fields: gmpFormTemplate.fields || [],
                          },
                        ],
                },
              }}
              onSave={async (payload) => {
                const isPersistedUuid = /^[0-9a-f-]{36}$/i.test(
                  String(gmpFormTemplate.template_id || ""),
                );
                const saved = isPersistedUuid
                  ? await formService.updateTemplate(gmpFormTemplate.template_id, payload)
                  : await formService.createTemplate(payload);
                setGmpFormTemplate({
                  template_id: saved.template_id,
                  module: "PRP",
                  code: saved.form_code,
                  title: saved.title,
                  description: saved.description || "",
                  version: saved.version,
                  status: saved.status,
                  is_approved: true,
                  sections: saved.schema_json?.sections,
                  fields: saved.schema_json?.fields,
                });
                toast.success(`Đã lưu cấu hình biểu mẫu ${saved.form_code}`);
                setShowEditGmpBuilder(false);
                setShowDynamicGmpModal(true);
              }}
              onCancel={() => {
                setShowEditGmpBuilder(false);
                setShowDynamicGmpModal(true);
              }}
            />
          </div>
        </div>
      )}

      {/* Modal Xác Nhận Xóa Chương Trình PRP */}
      <ConfirmDialog
        isOpen={!!deletingProg}
        onClose={() => setDeletingProg(null)}
        onConfirm={() => {
          if (deletingProg) {
            executeDeleteProg(deletingProg);
            setDeletingProg(null);
          }
        }}
        title={t("prp_ext.confirm_del_prog_title")}
        description={t("prp_ext.confirm_del_prog_desc", {
          code: deletingProg?.program_code,
          name: deletingProg?.program_name,
        })}
        confirmLabel={t("prp_ext.confirm_del_prog_btn")}
        variant="destructive"
      />

      {/* Modal Xác Nhận Xóa Checklist */}
      <ConfirmDialog
        isOpen={!!deletingChecklist}
        onClose={() => setDeletingChecklist(null)}
        onConfirm={() => {
          if (deletingChecklist) {
            executeDeleteChecklist(deletingChecklist);
            setDeletingChecklist(null);
          }
        }}
        title={t("prp_ext.confirm_del_ck_title")}
        description={t("prp_ext.confirm_del_ck_desc", {
          code: deletingChecklist?.program_code,
          date: deletingChecklist?.check_date,
          shift: deletingChecklist?.shift_name,
        })}
        confirmLabel={t("prp_ext.confirm_del_ck_btn")}
        variant="destructive"
      />

      {/* ==================== MODAL: ADD / EDIT PEST CONTROL (BM01-SVGH) ==================== */}
      <Dialog open={showPestModal} onOpenChange={setShowPestModal}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Bug className="h-5 w-5 text-emerald-600" />
              {editingPestLog
                ? t("prp_ext.modal_pest_edit_title")
                : t("prp_ext.modal_pest_add_title")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSavePestLog} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_pest_date_label")}</Label>
                <Input
                  type="date"
                  required
                  value={pestForm.check_date}
                  onChange={(e) => setPestForm({ ...pestForm, check_date: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_pest_inspector_label")}</Label>
                <select
                  required
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-background text-foreground"
                  value={pestForm.inspector_name}
                  onChange={(e) => setPestForm({ ...pestForm, inspector_name: e.target.value })}
                >
                  <option value="">{t("prp_ext.modal_pest_inspector_ph")}</option>
                  {users.map((u) => (
                    <option key={u.id} value={`${u.name} (${u.role})`}>
                      {u.name} — {u.role} [{u.dept}]
                    </option>
                  ))}
                  {pestForm.inspector_name &&
                    !users.some(
                      (u) =>
                        `${u.name} (${u.role})` === pestForm.inspector_name ||
                        u.name === pestForm.inspector_name,
                    ) && <option value={pestForm.inspector_name}>{pestForm.inspector_name}</option>}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_pest_status_label")}</Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background text-foreground"
                  value={pestForm.status}
                  onChange={(e) => setPestForm({ ...pestForm, status: e.target.value })}
                >
                  <option value="COMPLETED">{t("prp_ext.status_completed_upper")}</option>
                  <option value="IN_PROGRESS">{t("prp_ext.status_in_progress_upper")}</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-foreground">
                  {t("prp_ext.modal_pest_list_label", { count: pestForm.traps.length })}
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-[11px]"
                  onClick={() =>
                    setPestForm({
                      ...pestForm,
                      traps: [
                        ...pestForm.traps,
                        {
                          trap_number: String(pestForm.traps.length + 1).padStart(2, "0"),
                          location: "",
                          trap_type: "Bẫy chuột hộp bả",
                          status: "Tốt",
                          bait_status: "Còn mồi",
                          pests_caught: 0,
                          notes: "",
                        },
                      ],
                    })
                  }
                >
                  <Plus className="h-3 w-3 mr-1" /> {t("prp_ext.modal_pest_btn_add_trap")}
                </Button>
              </div>

              <div className="border rounded-lg overflow-x-auto max-h-60 overflow-y-auto">
                <table className="w-full text-[11px]">
                  <thead className="bg-muted/50 sticky top-0 border-b">
                    <tr>
                      <th className="p-2 text-center w-12">{t("prp_ext.modal_pest_th_no")}</th>
                      <th className="p-2 text-left">{t("prp_ext.modal_pest_th_location")}</th>
                      <th className="p-2 text-left w-36">{t("prp_ext.modal_pest_th_type")}</th>
                      <th className="p-2 text-left w-24">{t("prp_ext.modal_pest_th_status")}</th>
                      <th className="p-2 text-left w-24">{t("prp_ext.modal_pest_th_bait")}</th>
                      <th className="p-2 text-center w-20">{t("prp_ext.modal_pest_th_caught")}</th>
                      <th className="p-2 text-center w-10">{t("prp_ext.modal_pest_th_del")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {pestForm.traps.map((trap, idx) => (
                      <tr key={idx} className="hover:bg-muted/20">
                        <td className="p-1 text-center font-bold">{trap.trap_number}</td>
                        <td className="p-1">
                          <Input
                            className="h-7 text-xs"
                            value={trap.location}
                            onChange={(e) => {
                              const next = [...pestForm.traps];
                              next[idx].location = e.target.value;
                              setPestForm({ ...pestForm, traps: next });
                            }}
                            placeholder={t("prp_ext.modal_pest_location_ph")}
                          />
                        </td>
                        <td className="p-1">
                          <select
                            className="w-full h-7 border rounded px-1 text-xs bg-background"
                            value={trap.trap_type}
                            onChange={(e) => {
                              const next = [...pestForm.traps];
                              next[idx].trap_type = e.target.value;
                              setPestForm({ ...pestForm, traps: next });
                            }}
                          >
                            <option value="Bẫy chuột hộp bả">{t("prp_ext.modal_pest_trap_bait_box")}</option>
                            <option value="Bẫy keo chuột">{t("prp_ext.modal_pest_trap_glue")}</option>
                            <option value="Bẫy lồng chuột">{t("prp_ext.modal_pest_trap_cage")}</option>
                            <option value="Đèn bắt côn trùng keo">{t("prp_ext.modal_pest_trap_light")}</option>
                          </select>
                        </td>
                        <td className="p-1">
                          <select
                            className="w-full h-7 border rounded px-1 text-xs bg-background"
                            value={trap.status}
                            onChange={(e) => {
                              const next = [...pestForm.traps];
                              next[idx].status = e.target.value;
                              setPestForm({ ...pestForm, traps: next });
                            }}
                          >
                            <option value="Tốt">{t("prp_ext.modal_pest_cond_good")}</option>
                            <option value="Hỏng">{t("prp_ext.modal_pest_cond_broken")}</option>
                            <option value="Cần thay">{t("prp_ext.modal_pest_cond_replace")}</option>
                          </select>
                        </td>
                        <td className="p-1">
                          <select
                            className="w-full h-7 border rounded px-1 text-xs bg-background"
                            value={trap.bait_status}
                            onChange={(e) => {
                              const next = [...pestForm.traps];
                              next[idx].bait_status = e.target.value;
                              setPestForm({ ...pestForm, traps: next });
                            }}
                          >
                            <option value="Còn mồi">{t("prp_ext.modal_pest_bait_has")}</option>
                            <option value="Hết mồi">{t("prp_ext.modal_pest_bait_empty")}</option>
                            <option value="Tấm dính tốt">{t("prp_ext.modal_pest_bait_pad_good")}</option>
                            <option value="Keo tốt">{t("prp_ext.modal_pest_bait_glue_good")}</option>
                            <option value="Bụi bẩn cần thay">{t("prp_ext.modal_pest_bait_dirty")}</option>
                          </select>
                        </td>
                        <td className="p-1 text-center">
                          <Input
                            type="number"
                            min="0"
                            className="h-7 text-xs text-center font-bold"
                            value={trap.pests_caught}
                            onChange={(e) => {
                              const next = [...pestForm.traps];
                              next[idx].pests_caught = parseInt(e.target.value) || 0;
                              setPestForm({ ...pestForm, traps: next });
                            }}
                          />
                        </td>
                        <td className="p-1 text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 w-6 p-0 text-rose-500"
                            onClick={() => {
                              const next = pestForm.traps.filter((_, i) => i !== idx);
                              setPestForm({ ...pestForm, traps: next });
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("prp_ext.modal_pest_corrective_label")}</Label>
              <Textarea
                rows={2}
                placeholder={t("prp_ext.modal_pest_corrective_ph")}
                value={pestForm.corrective_actions}
                onChange={(e) => setPestForm({ ...pestForm, corrective_actions: e.target.value })}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowPestModal(false)}>
                {t("prp_ext.action_cancel")}
              </Button>
              <Button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                {t("prp_ext.modal_pest_btn_save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: ADD / EDIT ALLERGEN (BM01-CGDU) ==================== */}
      <Dialog open={showAllergenModal} onOpenChange={setShowAllergenModal}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <ShieldAlert className="h-5 w-5 text-amber-600" />
              {editingAllergen
                ? t("prp_ext.modal_alg_edit_title")
                : t("prp_ext.modal_alg_add_title")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveAllergen} className="space-y-4 text-xs">
            <div className="space-y-1">
              <Label className="text-xs">{t("prp_ext.modal_alg_material_label")}</Label>
              <Input
                required
                placeholder={t("prp_ext.modal_alg_material_ph")}
                value={allergenForm.material_name}
                onChange={(e) =>
                  setAllergenForm({ ...allergenForm, material_name: e.target.value })
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_alg_group_label")}</Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background text-foreground"
                  value={allergenForm.allergen_types}
                  onChange={(e) =>
                    setAllergenForm({ ...allergenForm, allergen_types: e.target.value })
                  }
                >
                  <option value="Đậu nành (Soybeans)">{t("prp_ext.modal_alg_opt_soy")}</option>
                  <option value="Gluten (Lúa mì)">{t("prp_ext.modal_alg_opt_gluten")}</option>
                  <option value="Trứng (Egg / Albumin)">{t("prp_ext.modal_alg_opt_egg")}</option>
                  <option value="Sữa (Milk / Casein / Lactose)">
                    {t("prp_ext.modal_alg_opt_milk")}
                  </option>
                  <option value="Đậu phộng (Peanuts)">{t("prp_ext.modal_alg_opt_peanut")}</option>
                  <option value="Hạt cây (Tree nuts)">{t("prp_ext.modal_alg_opt_treenut")}</option>
                  <option value="Hải sản / Giáp xác (Crustaceans)">
                    {t("prp_ext.modal_alg_opt_crustacean")}
                  </option>
                  <option value="Sulfite & SO2 (>10ppm)">{t("prp_ext.modal_alg_opt_sulfite")}</option>
                </select>
              </div>

              <div className="space-y-1 flex flex-col justify-end">
                <label className="flex items-center gap-2 p-2 border rounded-md cursor-pointer hover:bg-muted/30">
                  <input
                    type="checkbox"
                    checked={allergenForm.is_contained_in_product}
                    onChange={(e) =>
                      setAllergenForm({
                        ...allergenForm,
                        is_contained_in_product: e.target.checked,
                      })
                    }
                    className="h-4 w-4 rounded border-gray-300 text-primary"
                  />
                  <span className="font-semibold text-xs">{t("prp_ext.modal_alg_in_product_label")}</span>
                </label>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("prp_ext.modal_alg_cross_label")}</Label>
              <Input
                placeholder={t("prp_ext.modal_alg_cross_ph")}
                value={allergenForm.cross_contact_risk_stage}
                onChange={(e) =>
                  setAllergenForm({ ...allergenForm, cross_contact_risk_stage: e.target.value })
                }
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("prp_ext.modal_alg_measures_label")}</Label>
              <Textarea
                rows={3}
                required
                placeholder={t("prp_ext.modal_alg_measures_ph")}
                value={allergenForm.preventive_measures}
                onChange={(e) =>
                  setAllergenForm({ ...allergenForm, preventive_measures: e.target.value })
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_alg_resp_label")}</Label>
                <select
                  required
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-background text-foreground"
                  value={allergenForm.responsible_person}
                  onChange={(e) =>
                    setAllergenForm({ ...allergenForm, responsible_person: e.target.value })
                  }
                >
                  <option value="">{t("prp_ext.modal_alg_resp_ph")}</option>
                  {users.map((u) => (
                    <option key={u.id} value={`${u.name} (${u.role})`}>
                      {u.name} — {u.role} [{u.dept}]
                    </option>
                  ))}
                  {allergenForm.responsible_person &&
                    !users.some(
                      (u) =>
                        `${u.name} (${u.role})` === allergenForm.responsible_person ||
                        u.name === allergenForm.responsible_person,
                    ) && (
                      <option value={allergenForm.responsible_person}>
                        {allergenForm.responsible_person}
                      </option>
                    )}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_alg_status_label")}</Label>
                <select
                  className="w-full border rounded-md px-3 py-2 text-xs bg-background text-foreground"
                  value={allergenForm.status}
                  onChange={(e) => setAllergenForm({ ...allergenForm, status: e.target.value })}
                >
                  <option value="ACTIVE">{t("prp_ext.status_active_control")}</option>
                  <option value="INACTIVE">{t("prp_ext.status_inactive")}</option>
                </select>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowAllergenModal(false)}>
                {t("prp_ext.action_cancel")}
              </Button>
              <Button
                type="submit"
                className="bg-amber-600 hover:bg-amber-700 text-white font-semibold"
              >
                {t("prp_ext.modal_alg_btn_save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: ADD / EDIT VISITOR DECLARATION (BM03-KSSK) ==================== */}
      <Dialog open={showVisitorModal} onOpenChange={setShowVisitorModal}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <UserCheck className="h-5 w-5 text-blue-600" />
              {editingVisitor
                ? t("prp_ext.modal_vis_edit_title")
                : t("prp_ext.modal_vis_add_title")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveVisitor} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_vis_date_label")}</Label>
                <Input
                  type="date"
                  required
                  value={visitorForm.visit_date}
                  onChange={(e) => setVisitorForm({ ...visitorForm, visit_date: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_vis_name_label")}</Label>
                <Input
                  required
                  placeholder={t("prp_ext.modal_vis_name_ph")}
                  value={visitorForm.visitor_name}
                  onChange={(e) => setVisitorForm({ ...visitorForm, visitor_name: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_vis_company_label")}</Label>
                <Input
                  required
                  placeholder={t("prp_ext.modal_vis_company_ph")}
                  value={visitorForm.company_name}
                  onChange={(e) => setVisitorForm({ ...visitorForm, company_name: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_vis_escort_label")}</Label>
                <select
                  required
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-background text-foreground"
                  value={visitorForm.escort_person}
                  onChange={(e) =>
                    setVisitorForm({ ...visitorForm, escort_person: e.target.value })
                  }
                >
                  <option value="">{t("prp_ext.modal_vis_escort_ph")}</option>
                  {users.map((u) => (
                    <option key={u.id} value={`${u.name} (${u.role})`}>
                      {u.name} — {u.role} [{u.dept}]
                    </option>
                  ))}
                  {visitorForm.escort_person &&
                    !users.some(
                      (u) =>
                        `${u.name} (${u.role})` === visitorForm.escort_person ||
                        u.name === visitorForm.escort_person,
                    ) && (
                      <option value={visitorForm.escort_person}>{visitorForm.escort_person}</option>
                    )}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("prp_ext.modal_vis_purpose_label")}</Label>
              <Input
                required
                placeholder={t("prp_ext.modal_vis_purpose_ph")}
                value={visitorForm.purpose_of_visit}
                onChange={(e) =>
                  setVisitorForm({ ...visitorForm, purpose_of_visit: e.target.value })
                }
              />
            </div>

            <div className="p-3 border rounded-lg bg-amber-500/5 space-y-2.5">
              <Label className="text-xs font-bold text-foreground">
                {t("prp_ext.modal_vis_symptoms_title")}
              </Label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={visitorForm.has_diarrhea}
                  onChange={(e) =>
                    setVisitorForm({ ...visitorForm, has_diarrhea: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-gray-300 text-rose-600"
                />
                <span className="text-xs">{t("prp_ext.modal_vis_symp_diarrhea")}</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={visitorForm.has_fever_cough}
                  onChange={(e) =>
                    setVisitorForm({ ...visitorForm, has_fever_cough: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-gray-300 text-rose-600"
                />
                <span className="text-xs">{t("prp_ext.modal_vis_symp_fever")}</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={visitorForm.has_open_wound}
                  onChange={(e) =>
                    setVisitorForm({ ...visitorForm, has_open_wound: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-gray-300 text-rose-600"
                />
                <span className="text-xs">{t("prp_ext.modal_vis_symp_wound")}</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={visitorForm.visited_epidemic_area}
                  onChange={(e) =>
                    setVisitorForm({ ...visitorForm, visited_epidemic_area: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-gray-300 text-rose-600"
                />
                <span className="text-xs">{t("prp_ext.modal_vis_symp_epidemic")}</span>
              </label>
            </div>

            <div className="space-y-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={visitorForm.commitment_signed}
                  onChange={(e) =>
                    setVisitorForm({ ...visitorForm, commitment_signed: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-gray-300 text-primary"
                />
                <span className="text-xs font-semibold">
                  {t("prp_ext.modal_vis_commitment")}
                </span>
              </label>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("prp_ext.modal_vis_notes_label")}</Label>
              <Input
                placeholder={t("prp_ext.modal_vis_notes_ph")}
                value={visitorForm.notes}
                onChange={(e) => setVisitorForm({ ...visitorForm, notes: e.target.value })}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowVisitorModal(false)}>
                {t("prp_ext.action_cancel")}
              </Button>
              <Button
                type="submit"
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold"
              >
                {t("prp_ext.modal_vis_btn_save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: ADD / EDIT FIRST AID LOG (BM01-KSSK) ==================== */}
      <Dialog open={showFirstAidModal} onOpenChange={setShowFirstAidModal}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <HeartPulse className="h-5 w-5 text-rose-600" />
              {editingFirstAid
                ? t("prp_ext.modal_fa_edit_title")
                : t("prp_ext.modal_fa_add_title")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveFirstAid} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_fa_date_label")}</Label>
                <Input
                  type="date"
                  required
                  value={firstAidForm.issue_date}
                  onChange={(e) => setFirstAidForm({ ...firstAidForm, issue_date: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_fa_recipient_label")}</Label>
                <select
                  required
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-background text-foreground"
                  value={firstAidForm.recipient_name}
                  onChange={(e) =>
                    setFirstAidForm({ ...firstAidForm, recipient_name: e.target.value })
                  }
                >
                  <option value="">{t("prp_ext.modal_fa_recipient_ph")}</option>
                  {users.map((u) => (
                    <option key={u.id} value={`${u.name} (${u.role})`}>
                      {u.name} — {u.role} [{u.dept}]
                    </option>
                  ))}
                  {firstAidForm.recipient_name &&
                    !users.some(
                      (u) =>
                        `${u.name} (${u.role})` === firstAidForm.recipient_name ||
                        u.name === firstAidForm.recipient_name,
                    ) && (
                      <option value={firstAidForm.recipient_name}>
                        {firstAidForm.recipient_name}
                      </option>
                    )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_fa_dept_label")}</Label>
                <select
                  required
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-background text-foreground"
                  value={firstAidForm.department}
                  onChange={(e) => setFirstAidForm({ ...firstAidForm, department: e.target.value })}
                >
                  <option value="">{t("prp_ext.modal_fa_dept_ph")}</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                  {firstAidForm.department && !departments.includes(firstAidForm.department) && (
                    <option value={firstAidForm.department}>{firstAidForm.department}</option>
                  )}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_fa_dispenser_label")}</Label>
                <select
                  required
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-background text-foreground"
                  value={firstAidForm.dispenser_name}
                  onChange={(e) =>
                    setFirstAidForm({ ...firstAidForm, dispenser_name: e.target.value })
                  }
                >
                  <option value="">{t("prp_ext.modal_fa_dispenser_ph")}</option>
                  {users.map((u) => (
                    <option key={u.id} value={`${u.name} (${u.role})`}>
                      {u.name} — {u.role} [{u.dept}]
                    </option>
                  ))}
                  {firstAidForm.dispenser_name &&
                    !users.some(
                      (u) =>
                        `${u.name} (${u.role})` === firstAidForm.dispenser_name ||
                        u.name === firstAidForm.dispenser_name,
                    ) && (
                      <option value={firstAidForm.dispenser_name}>
                        {firstAidForm.dispenser_name}
                      </option>
                    )}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("prp_ext.modal_fa_reason_label")}</Label>
              <Input
                required
                placeholder={t("prp_ext.modal_fa_reason_ph")}
                value={firstAidForm.reason_symptom}
                onChange={(e) =>
                  setFirstAidForm({ ...firstAidForm, reason_symptom: e.target.value })
                }
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_fa_supplies_label")}</Label>
                <Input
                  required
                  placeholder={t("prp_ext.modal_fa_supplies_ph")}
                  value={firstAidForm.supplies_provided}
                  onChange={(e) =>
                    setFirstAidForm({ ...firstAidForm, supplies_provided: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("prp_ext.modal_fa_qty_label")}</Label>
                <Input
                  type="number"
                  min="1"
                  required
                  value={firstAidForm.quantity}
                  onChange={(e) =>
                    setFirstAidForm({ ...firstAidForm, quantity: parseInt(e.target.value) || 1 })
                  }
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("prp_ext.modal_fa_status_after_label")}</Label>
              <Input
                required
                placeholder={t("prp_ext.modal_fa_status_after_ph")}
                value={firstAidForm.status_after_aid}
                onChange={(e) =>
                  setFirstAidForm({ ...firstAidForm, status_after_aid: e.target.value })
                }
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t("prp_ext.modal_fa_notes_label")}</Label>
              <Input
                placeholder={t("prp_ext.modal_fa_notes_ph")}
                value={firstAidForm.notes}
                onChange={(e) => setFirstAidForm({ ...firstAidForm, notes: e.target.value })}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowFirstAidModal(false)}>
                {t("prp_ext.action_cancel")}
              </Button>
              <Button
                type="submit"
                className="bg-rose-600 hover:bg-rose-700 text-white font-semibold"
              >
                {t("prp_ext.modal_fa_btn_save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Xác Nhận Xóa Báo Cáo Bẫy Côn Trùng */}
      <ConfirmDialog
        isOpen={!!deletingPestLog}
        onClose={() => setDeletingPestLog(null)}
        onConfirm={() => {
          if (deletingPestLog) {
            executeDeletePestLog(deletingPestLog);
            setDeletingPestLog(null);
          }
        }}
        title={t("prp_ext.confirm_del_pest_title")}
        description={t("prp_ext.confirm_del_pest_desc", {
          code: deletingPestLog?.log_code,
          date: deletingPestLog?.check_date,
        })}
        confirmLabel={t("prp_ext.confirm_del_pest_btn")}
        variant="destructive"
      />

      {/* Modal Xác Nhận Xóa Dị Nguyên */}
      <ConfirmDialog
        isOpen={!!deletingAllergen}
        onClose={() => setDeletingAllergen(null)}
        onConfirm={() => {
          if (deletingAllergen) {
            executeDeleteAllergen(deletingAllergen);
            setDeletingAllergen(null);
          }
        }}
        title={t("prp_ext.confirm_del_alg_title")}
        description={t("prp_ext.confirm_del_alg_desc", {
          code: deletingAllergen?.allergen_code,
          material: deletingAllergen?.material_name,
        })}
        confirmLabel={t("prp_ext.confirm_del_alg_btn")}
        variant="destructive"
      />

      {/* Modal Xác Nhận Xóa Khai Báo Y Tế */}
      <ConfirmDialog
        isOpen={!!deletingVisitor}
        onClose={() => setDeletingVisitor(null)}
        onConfirm={() => {
          if (deletingVisitor) {
            executeDeleteVisitor(deletingVisitor);
            setDeletingVisitor(null);
          }
        }}
        title={t("prp_ext.confirm_del_vis_title")}
        description={t("prp_ext.confirm_del_vis_desc", {
          code: deletingVisitor?.declaration_code,
          name: deletingVisitor?.visitor_name,
        })}
        confirmLabel={t("prp_ext.confirm_del_vis_btn")}
        variant="destructive"
      />

      {/* Modal Xác Nhận Xóa Bản Ghi Cấp Thuốc */}
      <ConfirmDialog
        isOpen={!!deletingFirstAid}
        onClose={() => setDeletingFirstAid(null)}
        onConfirm={() => {
          if (deletingFirstAid) {
            executeDeleteFirstAid(deletingFirstAid);
            setDeletingFirstAid(null);
          }
        }}
        title={t("prp_ext.confirm_del_fa_title")}
        description={t("prp_ext.confirm_del_fa_desc", {
          code: deletingFirstAid?.log_code,
          name: deletingFirstAid?.recipient_name,
        })}
        confirmLabel={t("prp_ext.confirm_del_fa_btn")}
        variant="destructive"
      />

      {/* Module Guide Modal */}
      <ModuleGuideModal module="prp" isOpen={showGuide} onClose={() => setShowGuide(false)} />
    </div>
  );
}
