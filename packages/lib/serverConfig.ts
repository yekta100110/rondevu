import process from "node:process";
export const serverConfig = {
  provider: "resend" as const,
  apiKey: process.env.RESEND_API_KEY,
  from: process.env.EMAIL_FROM,
  headers: undefined as Record<string, string> | undefined,
};
