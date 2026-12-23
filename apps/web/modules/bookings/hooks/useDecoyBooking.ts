"use client";

import type { DecoyBookingData } from "@rondevu/features/bookings/lib/client/decoyBookingStore";
import { getDecoyBooking } from "@rondevu/features/bookings/lib/client/decoyBookingStore";
import { notFound } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Hook to retrieve and manage decoy booking data from localStorage
 * @param uid - The booking uid
 * @returns The booking data or null if not found/expired
 */
export function useDecoyBooking(uid: string) {
  const [bookingData, setBookingData] = useState<DecoyBookingData | null>(null);
  const [isMissing, setIsMissing] = useState(false);

  useEffect(() => {
    const data = getDecoyBooking(uid);

    if (!data) {
      setIsMissing(true);
      return;
    }

    setBookingData(data);
  }, [uid]);

  if (isMissing) {
    notFound();
  }

  return bookingData;
}
