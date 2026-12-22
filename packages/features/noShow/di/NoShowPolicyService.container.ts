import prisma from "@rondevu/prisma";
import { NoShowPolicyRepository } from "../repositories/NoShowPolicyRepository";
import { NoShowPolicyService } from "../services/NoShowPolicyService";

let cachedService: NoShowPolicyService | null = null;

export function getNoShowPolicyService(): NoShowPolicyService {
  if (!cachedService) {
    cachedService = new NoShowPolicyService({
      repository: new NoShowPolicyRepository(prisma),
    });
  }
  return cachedService;
}
