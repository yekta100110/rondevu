import { requireAuthenticatedSession } from "@lib/billing/requirePaidAccess";
import { _generateMetadata } from "app/_utils";
import BillingView from "~/settings/my-account/billing-view";

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("plan_billing"),
    (t) => t("plan_billing_description"),
    undefined,
    undefined,
    "/settings/my-account/billing"
  );

const Page = async () => {
  await requireAuthenticatedSession({ callbackUrl: "/settings/my-account/billing" });

  return <BillingView />;
};

export default Page;
