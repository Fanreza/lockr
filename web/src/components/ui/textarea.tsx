import * as React from "react";
import { cn } from "@/lib/utils";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        data-slot="textarea"
        className={cn(
          "flex min-h-[84px] w-full rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3.5 py-2.5 text-[13.5px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-[#64748b] hover:border-white/[0.2] focus-visible:border-[#6366f1] focus-visible:bg-[#0e1119] focus-visible:ring-3 focus-visible:ring-[#6366f1]/25 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Textarea.displayName = "Textarea";
