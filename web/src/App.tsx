import { useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { LandingPage } from "@/pages/LandingPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { DemoPage } from "@/pages/DemoPage";
import { LegalPage, type LegalDocKey } from "@/pages/LegalPage";
import { CookieBanner } from "@/components/CookieBanner";
import {
  ConsoleStore,
  loadConsoleStore,
  saveConsoleStore,
} from "@/lib/store";

type RoutePath = "/" | "/dashboard" | "/demo" | "/terms" | "/privacy" | "/cookies" | "/security";

function normalizePath(pathname: string): RoutePath {
  const clean = pathname.replace(/\.html$/, "").replace(/\/+$/, "") || "/";
  if (clean === "/dashboard") return "/dashboard";
  if (clean === "/demo") return "/demo";
  if (clean === "/terms") return "/terms";
  if (clean === "/privacy") return "/privacy";
  if (clean === "/cookies") return "/cookies";
  if (clean === "/security") return "/security";
  return "/";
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
  if (path === "/dashboard") {
    page = <DashboardPage store={store} updateStore={updateStore} navigate={navigate} />;
  } else if (path === "/demo") {
    page = <DemoPage store={store} navigate={navigate} />;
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
          key={path}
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
    </MotionConfig>
  );
}
