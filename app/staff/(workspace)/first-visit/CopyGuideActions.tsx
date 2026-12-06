"use client";

import { Copy, ExternalLink, Link2 } from "lucide-react";
import { useState } from "react";
import { AdminActionButton } from "@/components/admin/AdminChrome";

export interface CopyGuideAction {
  value: string;
  label: string;
  successMessage: string;
  failureMessage: string;
  tone?: "primary" | "dark";
  icon?: "copy" | "link";
}

export function CopyGuideActions({
  actions,
  previewHref,
  previewLabel,
}: {
  actions: readonly CopyGuideAction[];
  previewHref?: string;
  previewLabel?: string;
}) {
  const [statusMessage, setStatusMessage] = useState("");

  async function copy(action: CopyGuideAction) {
    try {
      await navigator.clipboard.writeText(action.value);
      setStatusMessage(action.successMessage);
    } catch {
      setStatusMessage(action.failureMessage);
    }
  }

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-2">
        {actions.map((action) => (
          <AdminActionButton
            key={action.label}
            type="button"
            onClick={() => copy(action)}
            tone={action.tone ?? "dark"}
            className="flex-1 whitespace-nowrap px-2.5 sm:flex-none sm:px-3.5"
          >
            {action.icon === "link"
              ? <Link2 size={16} aria-hidden="true" />
              : <Copy size={16} aria-hidden="true" />}
            {action.label}
          </AdminActionButton>
        ))}
        {previewHref && previewLabel && (
          <a
            href={previewHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2.5 text-sm font-medium text-blue-800 underline underline-offset-2 hover:text-blue-950 focus-visible:outline-2 focus-visible:outline-blue-700"
          >
            {previewLabel}
            <ExternalLink size={14} aria-hidden="true" />
            <span className="sr-only"> (새 창에서 열림)</span>
          </a>
        )}
      </div>
      <p role="status" className="mt-2 min-h-5 text-sm text-slate-600">
        {statusMessage}
      </p>
    </div>
  );
}
