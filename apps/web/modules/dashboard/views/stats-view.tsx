"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import HomeView from "./home-view";

export function StatsView() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/bugun?period=month");
  }, [router]);

  return <HomeView initialPeriod="month" />;
}

export default StatsView;
