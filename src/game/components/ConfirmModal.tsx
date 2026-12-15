import { motion } from "framer-motion";
import { AlertTriangle } from "lucide-react";

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = "Yes",
  cancelLabel = "No",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="panel w-full max-w-sm rounded-3xl p-6 text-center"
      >
        <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl border-2 border-ink bg-[#fff1a8] shadow-[3px_3px_0_#101012]">
          <AlertTriangle className="h-6 w-6 text-ink" strokeWidth={2.5} />
        </div>
        <h3 id="confirm-title" className="font-display text-[1.55rem] font-bold leading-tight">
          {title}
        </h3>
        <p className="mt-2 text-sm font-medium leading-relaxed text-muted-foreground">{message}</p>
        <div className="mt-6 flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 rounded-xl border-2 border-ink bg-white px-4 py-3 font-display text-sm uppercase tracking-[0.06em] text-ink transition-colors hover:bg-[#fff6d6] active:translate-y-[2px]"
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 rounded-xl bg-primary-gradient px-4 py-3 font-display text-sm uppercase tracking-[0.06em] text-primary-foreground"
          >
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
