import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

const CONSENT_KEY = "signet_cookie_consent_v1";

export function CookieBanner({
  navigate,
  forceOpen,
  onCloseForce,
}: {
  navigate: (path: string) => void;
  forceOpen?: boolean;
  onCloseForce?: () => void;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CONSENT_KEY);
      if (!saved) setVisible(true);
    } catch {
      setVisible(true);
    }
  }, []);

  useEffect(() => {
    if (forceOpen) setVisible(true);
  }, [forceOpen]);

  const choose = (level: "all" | "essential") => {
    try {
      localStorage.setItem(
        CONSENT_KEY,
        JSON.stringify({ level, updatedAt: new Date().toISOString() })
      );
    } catch {
      // ignore storage error
    }
    setVisible(false);
    onCloseForce?.();
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          role="dialog"
          aria-label="Cookie preferences"
          className="fixed right-5 bottom-5 left-5 z-50 mx-auto max-w-[420px] rounded-2xl border border-white/[0.12] bg-[#11131a] p-5 text-white shadow-[0_24px_64px_rgba(0,0,0,0.55)] sm:left-auto"
        >
          <div className="font-[Plus_Jakarta_Sans] text-[15px] font-bold">Cookie Preferences</div>
          <p className="mt-1.5 text-[13px] leading-[1.5] text-[#94a3b8]">
            We use essential cookies to keep you signed in and remember console preferences.{" "}
            <button
              type="button"
              onClick={() => navigate("/cookies")}
              className="cursor-pointer font-medium text-white underline underline-offset-2 hover:text-[#818cf8]"
            >
              Cookie Policy
            </button>
          </p>
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => choose("all")}
              className="flex-1 cursor-pointer rounded-lg bg-[#6366f1] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#5558e6]"
            >
              Accept All
            </button>
            <button
              type="button"
              onClick={() => choose("essential")}
              className="flex-1 cursor-pointer rounded-lg border border-white/[0.14] bg-transparent px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:border-white/35"
            >
              Essential Only
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
