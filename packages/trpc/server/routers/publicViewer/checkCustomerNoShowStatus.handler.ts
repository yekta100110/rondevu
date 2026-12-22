import { getNoShowPolicyService } from "@rondevu/features/noShow/di/NoShowPolicyService.container";
import type { TCheckCustomerNoShowStatusInputSchema } from "./checkCustomerNoShowStatus.schema";

export default async function checkCustomerNoShowStatusHandler({
  input,
}: {
  input: TCheckCustomerNoShowStatusInputSchema;
}) {
  return getNoShowPolicyService().checkCustomerEligibilityForEventType({
    eventTypeId: input.eventTypeId,
    attendeeEmail: input.email,
    attendeePhone: input.phone,
  });
}
