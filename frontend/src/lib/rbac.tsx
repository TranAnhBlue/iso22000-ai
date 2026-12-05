import { createContext, useContext, type ReactNode } from "react";
import type { ModuleKey, Role } from "@/lib/auth";
import { accessFor, canView, canEdit as checkCanEdit, getSession, hasPermission as checkPerm } from "@/lib/auth";

export type Ctx = {
  role: Role | string | null;
  roles: string[];
  permissions: string[];
  activeTenantId: string | null;
  module: ModuleKey | null;
  canEdit: boolean;
  isPlatformAdmin: boolean;
  isTenantAdmin: boolean;
  isManagement: boolean;
  isQALead: boolean;
  isQC: boolean;
  isOperator: boolean;
  isAuditor: boolean;
  isTrainer: boolean;
  hasRole: (...roles: string[]) => boolean;
  hasPermission: (action: string) => boolean;
  canViewModule: (m: ModuleKey) => boolean;
  canEditModule: (m: ModuleKey) => boolean;
};

const ModuleAccessContext = createContext<Ctx>({
  role: null,
  roles: [],
  permissions: [],
  activeTenantId: null,
  module: null,
  canEdit: false,
  isPlatformAdmin: false,
  isTenantAdmin: false,
  isManagement: false,
  isQALead: false,
  isQC: false,
  isOperator: false,
  isAuditor: false,
  isTrainer: false,
  hasRole: () => false,
  hasPermission: () => false,
  canViewModule: () => false,
  canEditModule: () => false,
});

export function ModuleAccessProvider({
  role,
  module,
  children,
}: {
  role: Role | string | null;
  module: ModuleKey | null;
  children: ReactNode;
}) {
  const session = getSession();
  const roles = session?.roles?.length
    ? session.roles.map((x) => x.toLowerCase().trim())
    : role
      ? [String(role).toLowerCase().trim()]
      : [];
  const permissions = session?.permissions ?? [];
  const activeTenantId = session?.activeTenantId ?? null;
  const canEdit = !!module && roles.some((r) => accessFor(r, module) === "edit");

  const hasRole = (...targetRoles: string[]) =>
    targetRoles.some((t) => roles.includes(t.toLowerCase().trim()));

  return (
    <ModuleAccessContext.Provider
      value={{
        role,
        roles,
        permissions,
        activeTenantId,
        module,
        canEdit,
        isPlatformAdmin: hasRole("platform_admin") || !!session?.isPlatformAdmin,
        isTenantAdmin: hasRole("tenant_admin"),
        isManagement: hasRole("management"),
        isQALead: hasRole("qa_lead"),
        isQC: hasRole("qc"),
        isOperator: hasRole("operator"),
        isAuditor: hasRole("internal_auditor"),
        isTrainer: hasRole("trainer"),
        hasRole,
        hasPermission: (action: string) => checkPerm(action, session),
        canViewModule: (m: ModuleKey) => canView(role ?? undefined, m),
        canEditModule: (m: ModuleKey) => checkCanEdit(role ?? undefined, m),
      }}
    >
      {children}
    </ModuleAccessContext.Provider>
  );
}

export function useModuleAccess() {
  return useContext(ModuleAccessContext);
}
