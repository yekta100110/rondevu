import { slugify } from "@rondevu/lib/slugify";

export function toTeamSlug(value: string): string {
  return slugify(value.replace(/ı/g, "i").replace(/İ/g, "i")).slice(0, 48);
}
