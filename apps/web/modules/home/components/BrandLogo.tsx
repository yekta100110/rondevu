import classNames from "@rondevu/ui/classNames";
import { Logo } from "@rondevu/ui/components/logo";

export function Wordmark({ className }: { className?: string }) {
  return <Logo className={classNames("h-[23px] w-auto", className)} />;
}
