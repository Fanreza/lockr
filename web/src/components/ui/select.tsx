import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

interface SelectContextValue {
  value: string;
  onValueChange: (value: string) => void;
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  selectedLabel: React.ReactNode;
  registerLabel: (val: string, label: React.ReactNode) => void;
}

const SelectContext = React.createContext<SelectContextValue | null>(null);

function useSelectCtx() {
  const ctx = React.useContext(SelectContext);
  if (!ctx) throw new Error("Select components must be used inside <Select>");
  return ctx;
}

export function Select({
  value,
  onValueChange,
  children,
}: {
  value: string;
  onValueChange: (value: string) => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const [labels, setLabels] = React.useState<Record<string, React.ReactNode>>({});
  const rootRef = React.useRef<HTMLDivElement>(null);

  const registerLabel = React.useCallback((val: string, label: React.ReactNode) => {
    setLabels((prev) => (prev[val] === label ? prev : { ...prev, [val]: label }));
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <SelectContext.Provider
      value={{
        value,
        onValueChange,
        open,
        setOpen,
        selectedLabel: labels[value] ?? value,
        registerLabel,
      }}
    >
      <div ref={rootRef} data-slot="select" className="relative w-full">
        {children}
      </div>
    </SelectContext.Provider>
  );
}

export const SelectTrigger = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement>
>(({ className, children, ...props }, ref) => {
  const { open, setOpen } = useSelectCtx();
  return (
    <button
      ref={ref}
      type="button"
      role="combobox"
      aria-expanded={open}
      data-slot="select-trigger"
      onClick={() => setOpen((prev) => !prev)}
      className={cn(
        "flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] border border-white/[0.12] bg-[#161923] px-3 py-2 text-left text-[13px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] transition-[border-color,box-shadow,background-color] duration-150 hover:border-white/[0.24] focus-visible:border-[#6366f1] focus-visible:ring-3 focus-visible:ring-[#6366f1]/25 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
        open && "border-[#6366f1] ring-3 ring-[#6366f1]/20",
        className
      )}
      {...props}
    >
      <span className="truncate">{children}</span>
      <ChevronDown
        aria-hidden="true"
        className={cn(
          "h-4 w-4 shrink-0 text-[#94a3b8] transition-transform duration-150",
          open && "rotate-180 text-white"
        )}
      />
    </button>
  );
});
SelectTrigger.displayName = "SelectTrigger";

export function SelectValue({
  placeholder,
  children,
}: {
  placeholder?: string;
  children?: React.ReactNode;
}) {
  const { selectedLabel } = useSelectCtx();
  return <>{children ?? selectedLabel ?? placeholder ?? ""}</>;
}

export function SelectContent({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const { open } = useSelectCtx();
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="listbox"
          data-slot="select-content"
          initial={{ opacity: 0, y: -4, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.97 }}
          transition={{ duration: 0.14, ease: EASE_OUT }}
          className={cn(
            "absolute top-full left-0 z-50 mt-1.5 w-full min-w-[180px] overflow-hidden rounded-xl border border-white/[0.12] bg-[#141722] p-1 text-[#fafafb] shadow-[0_20px_54px_rgba(0,0,0,0.68)] backdrop-blur-xl",
            className
          )}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SelectItem({
  value,
  children,
  className,
}: {
  value: string;
  children: React.ReactNode;
  className?: string;
}) {
  const { value: current, onValueChange, setOpen, registerLabel } = useSelectCtx();
  const isSelected = current === value;

  React.useEffect(() => {
    registerLabel(value, children);
  }, [value, children, registerLabel]);

  return (
    <button
      type="button"
      role="option"
      aria-selected={isSelected}
      data-slot="select-item"
      onClick={() => {
        onValueChange(value);
        setOpen(false);
      }}
      className={cn(
        "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors",
        isSelected
          ? "bg-[#6366f1]/20 font-semibold text-white"
          : "font-medium text-[#cbd5e1] hover:bg-white/[0.06] hover:text-white",
        className
      )}
    >
      <span className="truncate">{children}</span>
      {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[#818cf8]" />}
    </button>
  );
}
