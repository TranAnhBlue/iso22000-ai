import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode, lazy, Suspense } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import i18n from "@/i18n";

import { Toaster } from "@/components/ui/sonner";

const UniversalPrintPreviewModal = lazy(() =>
  import("@/components/UniversalPrintPreviewModal").then((m) => ({
    default: m.UniversalPrintPreviewModal,
  })),
);

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { flushOfflineQueue } from "../lib/offlineQueue";

function NotFoundComponent() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">{t("common.page_not_found")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("common.page_not_found_desc")}
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t("common.go_home")}
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: any; reset: () => void }) {
  console.error(error);
  const { t } = useTranslation();
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t("common.error_title")}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("common.error_desc")}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t("common.try_again")}
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            {t("common.go_home")}
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // The FSMS is an authenticated internal SPA and is deployed as static files
  // on Vercel. Rendering route content only in the browser prevents an SSR /
  // localStorage hydration split that left interactive controls inert.
  ssr: false,
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "WCERT – Hệ thống Quản lý ATTP ISO 22000:2018" },
      {
        name: "description",
        content:
          "Nền tảng Quản lý An toàn Thực phẩm thông minh tích hợp Trợ lý AI theo tiêu chuẩn ISO 22000:2018.",
      },
      { property: "og:title", content: "WCERT – Hệ thống Quản lý ATTP ISO 22000:2018" },
      {
        property: "og:description",
        content:
          "Nền tảng Quản lý An toàn Thực phẩm thông minh tích hợp Trợ lý AI theo tiêu chuẩn ISO 22000:2018.",
      },
      { name: "theme-color", content: "#059669" },
      { name: "mobile-web-app-capable", content: "yes" },
      { property: "og:image", content: "/logo.png" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: "WCERT – ISO 22000:2018 FSMS" },
      { name: "twitter:image", content: "/logo.png" },
    ],
    links: [
      {
        rel: "icon",
        type: "image/png",
        href: "/logo.png",
      },
      {
        rel: "shortcut icon",
        type: "image/png",
        href: "/favicon.png",
      },
      {
        rel: "manifest",
        href: "/manifest.webmanifest",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  useEffect(() => {
    if (typeof window === "undefined") return;
    document.documentElement.lang = i18n.language?.startsWith("en") ? "en" : "vi";
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    const handleOnline = () => {
      flushOfflineQueue().catch(() => undefined);
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, []);

  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <Outlet />
        <Toaster position="top-right" richColors />
        <Suspense fallback={null}>
          <UniversalPrintPreviewModal />
        </Suspense>
      </QueryClientProvider>
    </I18nextProvider>
  );
}
