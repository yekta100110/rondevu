import { CheckIcon, InfoIcon, XIcon } from "@coss/ui/icons";
import classNames from "classnames";
import type { ExternalToast } from "sonner";
import { toast } from "sonner";
import { triggerHaptic } from "../../lib/fluid-motion";

type IToast = {
  message: string;
  toastId: string | number;
  onClose: (toastId: string | number) => void;
};

export const SuccessToast = ({ message, onClose, toastId }: IToast) => (
  <button
    type="button"
    className={classNames(
      "tactile material-regular data-testid-toast-success animate-fade-in-up text-popover-foreground border-default mb-2 flex h-auto items-center justify-between gap-3 rounded-2xl border px-4 py-3 type-callout font-medium md:max-w-sm"
    )}
    onClick={() => onClose(toastId)}>
    <span>
      <CheckIcon className="text-emphasis size-4 shrink-0" />
    </span>
    <div className="flex items-center">
      <p data-testid="toast-success" className="vibrant-text m-0 w-full text-left">
        {message}
      </p>
    </div>
    <span>
      <XIcon className="text-subtle size-4 shrink-0 hover:cursor-pointer" />
    </span>
  </button>
);

export const ErrorToast = ({ message, onClose, toastId }: IToast) => (
  <button
    type="button"
    className={classNames(
      "tactile material-regular animate-fade-in-up text-popover-foreground border-default mb-2 flex h-auto items-center justify-between gap-3 rounded-2xl border px-4 py-3 type-callout font-medium md:max-w-sm"
    )}
    onClick={() => onClose(toastId)}>
    <span>
      <InfoIcon className="text-error size-4 shrink-0" />
    </span>
    <div className="flex items-center">
      <p data-testid="toast-error" className="text-error m-0 w-full text-left">
        {message}
      </p>
    </div>
    <span>
      <XIcon className="text-subtle size-4 shrink-0 hover:cursor-pointer" />
    </span>
  </button>
);

export const WarningToast = ({ message, onClose, toastId }: IToast) => (
  <button
    type="button"
    className={classNames(
      "tactile material-regular animate-fade-in-up text-popover-foreground border-default mb-2 flex h-auto items-center justify-between gap-3 rounded-2xl border px-4 py-3 type-callout font-medium md:max-w-sm"
    )}
    onClick={() => onClose(toastId)}>
    <span>
      <InfoIcon className="text-emphasis size-4 shrink-0" />
    </span>
    <div className="flex items-center">
      <p data-testid="toast-warning" className="vibrant-text m-0 w-full text-left">
        {message}
      </p>
    </div>
    <span>
      <XIcon className="text-subtle size-4 shrink-0 hover:cursor-pointer" />
    </span>
  </button>
);

const TOAST_VISIBLE_DURATION = 6000;

type ToastVariants = "success" | "warning" | "error";

export function showToast(
  message: string,
  variant: ToastVariants,
  options: number | ExternalToast = TOAST_VISIBLE_DURATION
) {
  triggerHaptic(variant);

  const _options: ExternalToast = typeof options === "number" ? { duration: options } : options;
  if (!_options.duration) _options.duration = TOAST_VISIBLE_DURATION;
  if (!_options.position) _options.position = "bottom-center";

  const onClose = (toastId: string | number) => {
    toast.dismiss(toastId);
  };

  const toastElements: { [x in ToastVariants]: (t: number | string) => JSX.Element } = {
    success: (toastId) => <SuccessToast message={message} onClose={onClose} toastId={toastId} />,
    error: (toastId) => <ErrorToast message={message} onClose={onClose} toastId={toastId} />,
    warning: (toastId) => <WarningToast message={message} onClose={onClose} toastId={toastId} />,
  };

  return toast.custom(
    toastElements[variant] ||
      ((toastId) => <SuccessToast message={message} onClose={onClose} toastId={toastId} />),
    _options
  );
}
