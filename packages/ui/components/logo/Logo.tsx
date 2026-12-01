import classNames from "@rondevu/ui/classNames";
import type { SVGProps } from "react";

export function RondevuWordmarkSvg({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 106.5 28"
      fill="none"
      role="img"
      aria-label="rOndevu"
      className={classNames("shrink-0", className)}
      {...props}>
      <path
        fill="currentColor"
        d="M1.5 10.2H4.0V12.45C4.85 10.75 6.45 9.85 8.5 9.85C9.05 9.85 9.55 9.93 9.95 10.06V12.62C9.5 12.48 8.95 12.4 8.3 12.4C5.85 12.4 4.1 13.95 4.1 16.6V22.0H1.5V10.2Z"
      />
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M19.9 5.5a8.4 8.4 0 1 0 0 16.8a8.4 8.4 0 1 0 0-16.8ZM19.9 8.15a5.75 5.75 0 1 1 0 11.5a5.75 5.75 0 1 1 0-11.5Z"
      />
      <path
        fill="currentColor"
        d="M31.0 10.2H33.5V12.1C34.35 10.65 35.95 9.85 37.95 9.85C41.4 9.85 43.6 12.05 43.6 15.65V22.0H41.0V16.0C41.0 13.65 39.7 12.25 37.45 12.25C35.15 12.25 33.6 13.85 33.6 16.25V22.0H31.0V10.2Z"
      />
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M57.2 4.2H59.8V22.0H57.3V20.05C56.3 21.5 54.6 22.3 52.55 22.3C48.95 22.3 46.4 19.65 46.4 16.08C46.4 12.5 48.95 9.85 52.55 9.85C54.6 9.85 56.3 10.65 57.2 12.05V4.2ZM53.05 12.2C50.65 12.2 49.05 13.8 49.05 16.08C49.05 18.35 50.65 19.95 53.05 19.95C55.5 19.95 57.2 18.35 57.2 16.08C57.2 13.8 55.5 12.2 53.05 12.2Z"
      />
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M69.05 9.85C72.8 9.85 75.4 12.45 75.4 16.05C75.4 16.38 75.38 16.68 75.34 16.95H65.25C65.5 18.85 67.05 20.05 69.3 20.05C70.9 20.05 72.1 19.45 72.8 18.45L74.95 19.75C73.75 21.4 71.75 22.3 69.25 22.3C65.25 22.3 62.6 19.68 62.6 16.08C62.6 12.48 65.25 9.85 69.05 9.85ZM72.8 14.85C72.55 13.15 71.15 12.05 69.05 12.05C67.1 12.05 65.65 13.15 65.3 14.85H72.8Z"
      />
      <path fill="currentColor" d="M77.1 10.2H79.9L83.6 19.15L87.3 10.2H90.1L84.95 22.0H82.25L77.1 10.2Z" />
      <path
        fill="currentColor"
        d="M104.8 22.0H102.3V20.1C101.45 21.55 99.85 22.3 97.85 22.3C94.4 22.3 92.2 20.1 92.2 16.5V10.2H94.8V16.15C94.8 18.5 96.1 19.9 98.35 19.9C100.65 19.9 102.2 18.3 102.2 15.9V10.2H104.8V22.0Z"
      />
    </svg>
  );
}

export function RondevuMarkSvg({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 30 28"
      fill="none"
      role="img"
      aria-label="rOndevu"
      className={classNames("shrink-0", className)}
      {...props}>
      <path
        fill="currentColor"
        d="M1.3 10.2H3.8V12.45C4.65 10.75 6.25 9.85 8.3 9.85C8.85 9.85 9.35 9.93 9.75 10.06V12.62C9.3 12.48 8.75 12.4 8.1 12.4C5.65 12.4 3.9 13.95 3.9 16.6V22.0H1.3V10.2Z"
      />
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M19.7 5.5a8.4 8.4 0 1 0 0 16.8a8.4 8.4 0 1 0 0-16.8ZM19.7 8.15a5.75 5.75 0 1 1 0 11.5a5.75 5.75 0 1 1 0-11.5Z"
      />
    </svg>
  );
}

export function Logo({
  small,
  icon,
  variant,
  inline = true,
  className,
  src,
}: {
  small?: boolean;
  icon?: boolean;
  variant?: "wordmark" | "mark";
  inline?: boolean;
  className?: string;
  src?: string;
}) {
  if (src) {
    return (
      <span className={classNames("logo", inline ? "inline" : "block", className)}>
        <strong>
          <img
            className={classNames(
              icon ? "mx-auto w-9" : small ? "h-5 w-auto" : "h-6 w-auto sm:h-7",
              "dark:invert"
            )}
            alt="rOndevu"
            title="rOndevu"
            src={icon ? `${src}?type=icon` : src}
          />
        </strong>
      </span>
    );
  }

  const resolvedVariant = variant ?? (icon ? "mark" : "wordmark");
  const defaultHeightClass =
    resolvedVariant === "mark" ? "h-5 w-auto" : small ? "h-[21px] w-auto" : "h-[23px] w-auto";
  const hasExplicitHeight = Boolean(className && /\bh-/.test(className));

  return (
    <span
      className={classNames(
        "logo select-none text-foreground",
        inline ? "inline-flex items-center" : "flex items-center",
        resolvedVariant === "mark" && "justify-center",
        className
      )}
      title="rOndevu">
      {resolvedVariant === "mark" ? (
        <RondevuMarkSvg className={hasExplicitHeight ? "h-full w-auto" : defaultHeightClass} />
      ) : (
        <RondevuWordmarkSvg className={hasExplicitHeight ? "h-full w-auto" : defaultHeightClass} />
      )}
    </span>
  );
}
