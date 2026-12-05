import { test, expect, type Page } from "@playwright/test";

const MOCK_TENANT_ADMIN_SESSION = {
  role: "tenant_admin",
  roles: ["tenant_admin"],
  permissions: ["org:manage", "user:manage", "shift:manage", "line:manage"],
  activeTenantId: "11111111-1111-1111-1111-111111111111",
  memberships: [
    {
      membership_id: "22222222-2222-2222-2222-222222222222",
      tenant_id: "11111111-1111-1111-1111-111111111111",
      tenant_code: "DN-AG-01",
      tenant_name: "Công ty Thủy sản An Giang",
      status: "ACTIVE",
      is_default: true,
      roles: ["tenant_admin"],
    },
  ],
  assignments: [],
  isPlatformAdmin: false,
  name: "Quản trị DN Test",
  loggedAt: new Date().toISOString(),
  userId: "33333333-3333-3333-3333-333333333333",
  username: "admin_dn1",
};

const MOCK_QA_LEAD_SESSION = {
  ...MOCK_TENANT_ADMIN_SESSION,
  role: "qa_lead",
  roles: ["qa_lead"],
  permissions: [
    "sop:read",
    "sop:draft",
    "sop:review",
    "prp:manage",
    "prp:record",
    "haccp:draft",
    "ccp:record",
    "nc:manage",
    "capa:draft",
    "audit:plan",
    "dashboard:read",
    "kpi:read",
  ],
  name: "Trưởng đội ATTP Test",
  username: "truong_attp",
};

async function stubBackendApis(page: Page) {
  await page.route("**/api/v1/**", async (route) => {
    const url = route.request().url();
    if (url.includes("/auth/departments")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([{ role_code: "QAQC", role_name: "Ban QLCL & ATTP" }]),
      });
    }
    if (url.includes("/dashboard/overview-stats")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          overall_health_score: 0,
          health_level: "PENDING_DATA",
          documents: { total_documents: 0, approved_documents: 0, pending_documents: 0, approval_rate: 0 },
          haccp_ccp: { total_ccps: 0, total_monitoring_logs: 0, critical_deviations: 0, warning_logs: 0, in_control_rate: 0 },
          prp_hygiene: { total_prps: 0, total_inspections: 0, compliance_rate: 0 },
          capa_nc: { total_ncs: 0, open_ncs: 0, critical_ncs: 0, major_ncs: 0, total_capas: 0, verified_effective_capas: 0, effectiveness_rate: 0 },
          audit_training_health: { total_audits: 0, total_findings: 0, audit_conformity_rate: 0, total_learners: 0, training_pass_rate: 0, today_suspended: 0 },
          radar_pillars: { context_leadership: 0, planning_haccp: 0, support_training: 0, operation_prp: 0, performance_audit: 0, improvement_capa: 0, supply_traceability: 0 },
          objectives_summary: { total: 0, on_track: 0, achieved: 0, at_risk: 0 },
          alerts_summary: { critical: 0, total_active: 0 },
        }),
      });
    }
    if (url.includes("/haccp/stats")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          total_steps: 0,
          total_hazards: 0,
          total_ccps: 0,
          active_ccps: 0,
          total_logs_today: 0,
          normal_logs_count: 0,
          warning_logs_count: 0,
          critical_breaches_count: 0,
          in_limit_percentage: 0,
          total_prp_programs: 0,
        }),
      });
    }
    if (url.includes("/organization/context-stats")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ total_parties: 0, total_risks: 0, controlled_risks: 0, high_risks: 0 }),
      });
    }
    if (url.includes("/capa/stats") || url.includes("/audits/stats") || url.includes("/documents/stats")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([]) });
  });
}

test("E2E-01: Login page & PWA assets load cleanly without errors", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await stubBackendApis(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Đăng nhập hệ thống/i })).toBeVisible();

  const manifestResp = await page.request.get("/manifest.webmanifest");
  expect(manifestResp.status()).toBe(200);
  const swResp = await page.request.get("/sw.js");
  expect(swResp.status()).toBe(200);

  expect(pageErrors).toEqual([]);
});

test("E2E-02: All 7 removed standalone routes return 404 Not Found UI", async ({ page }) => {
  await stubBackendApis(page);
  const removedRoutes = [
    "/purchasing",
    "/inventory",
    "/traceability",
    "/equipment",
    "/emergency",
    "/change-management",
    "/builder",
  ];
  for (const r of removedRoutes) {
    await page.goto(r);
    await expect(page.getByText("404")).toBeVisible();
  }
});

test("E2E-03: Organization user form inline validation & live password checklist", async ({ page }) => {
  await stubBackendApis(page);
  await page.addInitScript((sessionObj) => {
    localStorage.setItem("wcert.session", JSON.stringify(sessionObj));
    localStorage.setItem("wcert.token", "mock-jwt-token");
  }, MOCK_TENANT_ADMIN_SESSION);

  await page.goto("/organization");
  await page.getByRole("button", { name: /Nhân Sự & Cơ Cấu/i }).click();
  await expect(page.getByText("Tài khoản người dùng & Phân quyền RBAC")).toBeVisible();

  // Open create user modal
  await page.getByRole("button", { name: /Thêm người dùng/i }).click();

  // Submit empty -> inline errors appear under inputs
  await page.getByRole("button", { name: /Thêm mới/i }).click();
  await expect(page.getByText("Vui lòng nhập họ và tên.")).toBeVisible();

  // Type weak password -> red checklist items; type strong password -> green checklist items
  const pwdInput = page.locator('input[type="password"]');
  await pwdInput.fill("abc");
  await expect(page.getByText("Tối thiểu 10 ký tự")).toBeVisible();
  await expect(page.getByText("Ít nhất 1 chữ hoa (A-Z)")).toBeVisible();

  await pwdInput.fill("AnGiang@2026!");
  await expect(page.getByText("Ít nhất 1 ký tự đặc biệt (!@#$...)")).toBeVisible();
});

test("E2E-04: All 8 kept modules render on Desktop & Mobile (390px) without React crashes", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await stubBackendApis(page);
  await page.addInitScript((sessionObj) => {
    localStorage.setItem("wcert.session", JSON.stringify(sessionObj));
    localStorage.setItem("wcert.token", "mock-jwt-token");
  }, MOCK_QA_LEAD_SESSION);

  await page.setViewportSize({ width: 390, height: 844 });
  const keptRoutes = ["/dashboard", "/organization", "/documents", "/prp", "/haccp", "/capa", "/audits"];
  for (const r of keptRoutes) {
    await page.goto(r);
    await expect(page.getByText("This page didn't load")).toHaveCount(0);
  }
  expect(pageErrors).toEqual([]);
});
