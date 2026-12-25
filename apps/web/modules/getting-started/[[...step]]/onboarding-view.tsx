"use client";

import type { RouterOutputs } from "@rondevu/trpc/react";
import { OnboardingView } from "~/onboarding/getting-started/onboarding-view";

type PageProps = {
  hasPendingInvites: boolean;
  user: RouterOutputs["viewer"]["me"]["get"];
};

const OnboardingPage = ({ user }: PageProps) => {
  return <OnboardingView userEmail={user.email ?? ""} initialUser={user} />;
};

export default OnboardingPage;
