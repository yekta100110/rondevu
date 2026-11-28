import classNames from "@rondevu/ui/classNames";

export function getBookerWrapperClasses({ isEmbed }: { isEmbed: boolean }) {
  // We don't want any margins for Embed. Any margin needed should be added by Embed user.
  return classNames(
    "flex h-full items-start justify-center",
    !isEmbed && "min-h-[calc(100dvh)] bg-background"
  );
}
