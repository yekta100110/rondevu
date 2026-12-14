import process from "node:process";
import type { IconName } from "@rondevu/ui/components/icon";
import { IconSprites } from "@rondevu/ui/components/icon";
import { _generateMetadataForStaticPage } from "app/_utils";
import type { Metadata } from "next";
import localFont from "next/font/local";
import { notFound } from "next/navigation";
import { lucideIconList } from "../../../../packages/ui/components/icon/icon-list.mjs";
import { IconGrid } from "./IconGrid";

export async function generateMetadata(): Promise<Metadata> {
  return await _generateMetadataForStaticPage("Icons Showcase", "", undefined, undefined, "/icons");
}

const calFont = localFont({
  src: "../../fonts/RondevuSans-SemiBold.woff2",
  variable: "--font-display",
  preload: true,
  display: "swap",
  weight: "600",
});

export default function IconsPage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  const icons = Array.from(lucideIconList).sort() as IconName[];

  return (
    <div className={calFont.variable}>
      <div className="bg-subtle flex h-screen">
        <IconSprites />
        <div className="bg-default m-auto min-w-full rounded-md p-10 text-right ltr:text-left">
          <h1 className="text-emphasis font-display text-2xl font-medium">Icons Showcase</h1>
          <IconGrid title="Regular Icons" icons={icons} />
          <IconGrid
            title="Filled Icons"
            icons={icons}
            rootClassName="bg-inverted text-inverted"
            iconClassName="fill-current"
          />
        </div>
      </div>
    </div>
  );
}
