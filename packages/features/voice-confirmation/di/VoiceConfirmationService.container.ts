import prisma from "@rondevu/prisma";
import { VoiceConfirmationRepository } from "../repositories/VoiceConfirmationRepository";
import { VoiceConfirmationService } from "../services/VoiceConfirmationService";

let cachedService: VoiceConfirmationService | null = null;

export function getVoiceConfirmationService(): VoiceConfirmationService {
  if (!cachedService) {
    cachedService = new VoiceConfirmationService({
      repository: new VoiceConfirmationRepository(prisma),
    });
  }
  return cachedService;
}
