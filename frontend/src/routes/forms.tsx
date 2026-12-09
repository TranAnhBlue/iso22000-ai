import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { PlatformTenantGate } from "@/components/PlatformTenantGate";
import { TenantFormsSection } from "@/components/builder/TenantFormsSection";
import { useModuleAccess } from "@/lib/rbac";

export const Route = createFileRoute("/forms")({
  head: () => ({
    meta: [
      {
        title: "Biểu mẫu & Form Builder | WCERT FSMS ISO 22000",
      },
    ],
  }),
  component: () => (
    <AppShell module="forms">
      <PlatformTenantGate moduleKey="forms">
        <FormsPage />
      </PlatformTenantGate>
    </AppShell>
  ),
});

function FormsPage() {
  const { t } = useTranslation();
  const { canEdit } = useModuleAccess();

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("pages.forms.title")}
        description={t("pages.forms.description")}
      />

      <TenantFormsSection
        moduleKey="ALL"
        title="Danh mục Biểu mẫu theo Nhóm Nghiệp vụ (Form Builder)"
        description="Hiển thị phân loại đầy đủ từng nhóm (HACCP & CCP, PRP/GMP, Tài liệu & Hồ sơ, NC & CAPA, Đánh giá & Đào tạo, Xem xét Lãnh đạo), hỗ trợ CRUD biểu mẫu, điền phiếu & xuất PDF."
        canEdit={canEdit}
      />
    </div>
  );
}
