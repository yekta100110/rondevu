import process from "node:process";
import { requireAdminPage } from "@lib/auth/requireAdminPage";
import { notFound } from "next/navigation";
import DateRangeFilterPlayground from "./DateRangeFilterPlayground";

export default async function Page() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }
  await requireAdminPage("/settings/admin/playground/date-range-filter");
  return <DateRangeFilterPlayground />;
}
