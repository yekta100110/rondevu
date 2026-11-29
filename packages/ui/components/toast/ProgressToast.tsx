import { FileDownIcon, XIcon } from "@coss/ui/icons";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import * as React from "react";
import { toast } from "sonner";

type ProgressToastProps = {
  message?: string;
  progress: number;
  toastId: string | number;
  onClose: (toastId: string | number) => void;
};

export const ProgressToast = ({ message, progress, onClose, toastId }: ProgressToastProps) => {
  const { t } = useLocale();
  const defaultMessage = t("downloading");

  return (
    <div className="material-regular animate-fade-in-up text-popover-foreground border-default stack-y-2 mb-2 flex h-auto flex-col rounded-2xl border px-4 py-3 type-callout font-medium md:max-w-sm">
      <div className="flex items-center gap-2">
        <span className="mt-0.5">
          <FileDownIcon className="h-4 w-4" />
        </span>
        <p className="m-0 w-full text-left">{message || defaultMessage}</p>
        <button type="button" onClick={() => onClose(toastId)} aria-label={t("close")}>
          <XIcon className="h-4 w-4 hover:cursor-pointer" />
        </button>
      </div>
      <div className="bg-subtle h-1.5 w-full overflow-hidden rounded-full">
        <div
          className="bg-inverted h-1.5 rounded-full transition-[width] duration-240 ease-[var(--ease-tactile,cubic-bezier(0.2,0,0,1))]"
          style={{ width: `${progress}%` }}
        />
      </div>
      <div className="tnum type-caption text-muted text-right font-mono font-normal">
        {Math.floor(progress)}%
      </div>
    </div>
  );
};

export function showProgressToast(progress: number, message?: string, toastId = "download-progress") {
  const onClose = (id: string | number) => {
    toast.dismiss(id);
  };

  return toast.custom(
    (id) => <ProgressToast message={message} progress={progress} onClose={onClose} toastId={id} />,
    {
      id: toastId,
      duration: Infinity, // Keep the toast visible until dismissed
      position: "bottom-center",
    }
  );
}

export function hideProgressToast(toastId = "download-progress") {
  toast.dismiss(toastId);
}
