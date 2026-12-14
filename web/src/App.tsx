import { useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { LandingPage } from "@/pages/LandingPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { DemoPage } from "@/pages/DemoPage";
import { DocsPage, DOC_PAGES, type DocSlug } from "@/pages/DocsPage";
import { LegalPage, type LegalDocKey } from "@/pages/LegalPage";
import { CookieBanner } from "@/components/CookieBanner";
import { Toaster } from "@/components/ui/sonner";
import {
  ConsoleStore,
  loadConsoleStore,
  saveConsoleStore,
} from "@/lib/store";

export type DashboardSection =
  | "overview"
  | "users"
  | "branding"
  | "policies"
  | "agents"
  | "network"
  | "audit"
  | "billing";

type RoutePath =
  | "/"
  | "/dashboard"
  | `/dashboard/${Exclude<DashboardSection, "overview">}`
  | "/docs"
  | `/docs/${DocSlug}`
  | "/demo"
  | "/terms"
  | "/privacy"
  | "/cookies"
  | "/security";

const DOC_SLUGS = new Set<string>(DOC_PAGES.map((p) => p.slug));

const DASHBOARD_SUBROUTES: Record<string, DashboardSection> = {
  "/dashboard": "overview",
  "/dashboard/overview": "overview",
  "/dashboard/users": "users",
  "/dashboard/branding": "branding",
  "/dashboard/policies": "policies",
  "/dashboard/agents": "agents",
  "/dashboard/network": "network",
  "/dashboard/audit": "audit",
  "/dashboard/billing": "billing",
};

function normalizePath(pathname: string): RoutePath {
  const clean = pathname.replace(/\.html$/, "").replace(/\/+$/, "") || "/";
  if (clean === "/dashboard/overview") return "/dashboard";
  if (clean in DASHBOARD_SUBROUTES) return clean as RoutePath;
  if (clean === "/docs" || clean === "/docs/overview") return "/docs";
  if (clean.startsWith("/docs/")) {
    const slug = clean.slice("/docs/".length);
    if (DOC_SLUGS.has(slug)) return `/docs/${slug}` as RoutePath;
    return "/docs";
  }
  if (clean === "/demo") return "/demo";
  if (clean === "/terms") return "/terms";
  if (clean === "/privacy") return "/privacy";
  if (clean === "/cookies") return "/cookies";
  if (clean === "/security") return "/security";
  return "/";
}

function getDocSlug(route: RoutePath): DocSlug {
  if (route.startsWith("/docs/")) return route.slice("/docs/".length) as DocSlug;
  return "overview";
}

function getDashboardSection(route: RoutePath): DashboardSection {
  return DASHBOARD_SUBROUTES[route] || "overview";
}

export function App() {
  const [path, setPath] = useState<RoutePath>(() => normalizePath(window.location.pathname));
  const [store, setStore] = useState<ConsoleStore>(() => loadConsoleStore());
  const [forceCookieModal, setForceCookieModal] = useState(false);

  useEffect(() => {
    const onPop = () => setPath(normalizePath(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = (to: string) => {
    const target = normalizePath(to);
    if (window.location.pathname !== target) {
      window.history.pushState({}, "", target);
    }
    setPath(target);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  };

  const updateStore = (next: ConsoleStore) => {
    setStore(next);
    saveConsoleStore(next);
  };

  let page: React.ReactNode;
  const isDashboard = path === "/dashboard" || path.startsWith("/dashboard/");
  const isDocs = path === "/docs" || path.startsWith("/docs/");
  if (isDashboard) {
    page = (
      <DashboardPage
        store={store}
        updateStore={updateStore}
        navigate={navigate}
        activeSection={getDashboardSection(path)}
      />
    );
  } else if (isDocs) {
    page = <DocsPage activeSlug={getDocSlug(path)} navigate={navigate} />;
  } else if (path === "/demo") {
    page = <DemoPage store={store} updateStore={updateStore} navigate={navigate} />;
  } else if (path === "/terms" || path === "/privacy" || path === "/cookies" || path === "/security") {
    page = (
      <LegalPage
        doc={path.slice(1) as LegalDocKey}
        navigate={navigate}
        onOpenCookies={() => setForceCookieModal(true)}
      />
    );
  } else {
    page = <LandingPage navigate={navigate} onOpenCookies={() => setForceCookieModal(true)} />;
  }

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait">
        <motion.div
          key={isDashboard ? "/dashboard" : isDocs ? "/docs" : path}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          {page}
        </motion.div>
      </AnimatePresence>
      <CookieBanner
        navigate={navigate}
        forceOpen={forceCookieModal}
        onCloseForce={() => setForceCookieModal(false)}
      />
      <Toaster />
    </MotionConfig>
  );
}
