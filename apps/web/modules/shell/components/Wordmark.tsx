import classNames from "@rondevu/ui/classNames";
import { Logo } from "@rondevu/ui/components/logo";

export function Wordmark({
  className,
  variant = "wordmark",
}: {
  className?: string;
  variant?: "wordmark" | "mark";
}) {
  return (
    <Logo
      variant={variant}
      className={classNames(variant === "mark" ? "h-5 w-auto" : "h-[21px] w-auto", className)}
    />
  );
}
