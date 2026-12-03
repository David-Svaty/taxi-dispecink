import React from "react";
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from "lucide-react";
import type { ToastItem, ToastType } from "../types/dispatch";

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const TOAST_STYLES: Record<ToastType, { border: string; iconColor: string; Icon: React.FC<{ className?: string }> }> = {
  success: { border: "border-emerald-500/35", iconColor: "text-emerald-400", Icon: CheckCircle2 },
  warning: { border: "border-amber-400/40", iconColor: "text-amber-400", Icon: AlertTriangle },
  error: { border: "border-rose-500/40", iconColor: "text-rose-400", Icon: XCircle },
  info: { border: "border-sky-400/35", iconColor: "text-sky-400", Icon: Info },
};

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] sm:w-full pointer-events-none"
    >
      {toasts.map((toast) => {
        const cfg = TOAST_STYLES[toast.type] || TOAST_STYLES.info;
        const IconComp = cfg.Icon;
        return (
          <div
            key={toast.id}
            role="status"
            className={`animate-toast-in pointer-events-auto flex items-start gap-2.5 rounded-xl border ${cfg.border} bg-[#11141A]/95 backdrop-blur-md px-3.5 py-3 shadow-2xl`}
          >
            <IconComp className={`w-4 h-4 shrink-0 mt-0.5 ${cfg.iconColor}`} />
            <p className="text-xs font-medium text-slate-100 flex-1 leading-relaxed">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Zavřít oznámení"
              className="text-slate-500 hover:text-slate-200 transition-colors p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
