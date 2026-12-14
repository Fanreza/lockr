import * as React from "react";
import { cn } from "@/lib/utils";

type Variant = "default" | "secondary" | "outline" | "ghost" | "destructive";
type Size = "default" | "sm" | "lg" | "icon";

const VARIANT_CLASSES: Record<Variant, string> = {
  default:
    "bg-[#6366f1] text-white shadow-[0_1px_0_rgba(255,255,255,0.14)_inset,0_8px_24px_rgba(99,102,241,0.28)] hover:bg-[#5558e6] focus-visible:ring-[#6366f1]/40",
  secondary:
    "bg-white/[0.08] text-white hover:bg-white/[0.13] focus-visible:ring-white/25",
  outline:
    "border border-white/[0.14] bg-white/[0.03] text-white hover:border-white/[0.28] hover:bg-white/[0.06] focus-visible:ring-[#6366f1]/30",
  ghost:
    "text-[#cbd5e1] hover:bg-white/[0.06] hover:text-white focus-visible:ring-white/20",
  destructive:
    "bg-red-600/90 text-white hover:bg-red-500 focus-visible:ring-red-500/40",
};

const SIZE_CLASSES: Record<Size, string> = {
  default: "h-10 px-4 py-2 text-[13.5px]",
  sm: "h-8 rounded-lg px-3 text-[12px]",
  lg: "h-11 px-6 text-[14.5px]",
  icon: "h-9 w-9 p-0",
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      data-slot="button"
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-2 rounded-[10px] font-semibold whitespace-nowrap transition-[background-color,border-color,color,transform,box-shadow] duration-150 active:scale-[0.98] focus-visible:ring-3 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className
      )}
      {...props}
    />
  )
);
Button.displayName = "Button";
