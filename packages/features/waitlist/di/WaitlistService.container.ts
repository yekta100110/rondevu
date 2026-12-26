import prisma from "@rondevu/prisma";
import { WaitlistRepository } from "../repositories/WaitlistRepository";
import { WaitlistService } from "../services/WaitlistService";

let cachedService: WaitlistService | null = null;

export function getWaitlistService(): WaitlistService {
  if (!cachedService) {
    cachedService = new WaitlistService({
      repository: new WaitlistRepository(prisma),
    });
  }
  return cachedService;
}
