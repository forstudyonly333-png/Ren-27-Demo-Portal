"use client";

import { useState, useEffect } from "react";
import { AlertTriangle, X } from "lucide-react";

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "gold" | "danger";
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  loading?: boolean;
  onConfirm: (reason: string) => void | Promise<void>;
  onCancel: () => void;
  children?: React.ReactNode;
}

/**
 * Reusable confirmation dialog used for sensitive actions:
 *  - Teacher: "Mark Cash Received"
 *  - Super Admin: "Revert Payment", "Approve Over Handover", "Revoke Ticket"
 */
export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "gold",
  requireReason = false,
  reasonLabel = "Reason (required)",
  reasonPlaceholder = "Write a brief reason for the audit log...",
  loading = false,
  onConfirm,
  onCancel,
  children,
}: ConfirmModalProps) {
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason("");
      setLocalError(null);
    }
  }, [open]);

  if (!open) return null;

  async function handleConfirm() {
    const trimmed = reason.trim();
    if (requireReason && trimmed.length < 3) {
      setLocalError("Please enter a reason (at least 3 characters).");
      return;
    }
    setLocalError(null);
    await onConfirm(trimmed);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="card-dark w-full max-w-md rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {variant === "danger" && (
              <div className="mt-0.5 rounded-lg bg-rose-500/20 p-1.5 text-rose-300">
                <AlertTriangle className="h-4 w-4" />
              </div>
            )}
            <h2
              id="confirm-modal-title"
              className="text-lg font-bold text-white"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="rounded-lg p-1 text-neutral-400 hover:bg-white/10 hover:text-white disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-sm leading-relaxed text-neutral-300">
          {description}
        </p>

        {children && <div className="mt-4">{children}</div>}

        {requireReason && (
          <div className="mt-4">
            <label
              htmlFor="confirm-modal-reason"
              className="mb-1.5 block text-xs font-semibold text-neutral-200"
            >
              {reasonLabel}
            </label>
            <textarea
              id="confirm-modal-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={reasonPlaceholder}
              className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white placeholder-neutral-500 outline-none focus:border-amber-400"
            />
          </div>
        )}

        {localError && (
          <p className="mt-2 text-xs text-rose-300">{localError}</p>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-neutral-200 hover:bg-white/10 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={loading}
            className={
              variant === "danger"
                ? "rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white hover:bg-rose-500 disabled:opacity-50"
                : "btn-gold rounded-xl px-4 py-2 text-sm"
            }
          >
            {loading ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
