import { useEffect, useState } from "react";
import { LandingPage } from "@/pages/LandingPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { DemoPage } from "@/pages/DemoPage";
import {
  ConsoleStore,
  loadConsoleStore,
  saveConsoleStore,
} from "@/lib/store";

function normalizePath(pathname: string): "/" | "/dashboard" | "/demo" {
  const clean = pathname.replace(/\.html$/, "").replace(/\/+$/, "") || "/";
  if (clean === "/dashboard") return "/dashboard";
  if (clean === "/demo") return "/demo";
  return "/";
}

export function App() {
  const [path, setPath] = useState<"/" | "/dashboard" | "/demo">(() =>
    normalizePath(window.location.pathname)
  );
  const [store, setStore] = useState<ConsoleStore>(() => loadConsoleStore());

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

  if (path === "/dashboard") {
    return <DashboardPage store={store} updateStore={updateStore} navigate={navigate} />;
  }
  if (path === "/demo") {
    return <DemoPage store={store} navigate={navigate} />;
  }
  return <LandingPage navigate={navigate} />;
}
