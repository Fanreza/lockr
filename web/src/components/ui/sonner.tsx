import { Toaster as Sonner, type ToasterProps } from "sonner";

export function Toaster({ ...props }: ToasterProps) {
  return (
    <Sonner
      theme="dark"
      richColors
      closeButton
      position="bottom-right"
      toastOptions={{
        style: {
          fontFamily: "var(--font-sans)",
        },
      }}
      {...props}
    />
  );
}
