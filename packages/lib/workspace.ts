export const WORKSPACE_COOKIE_NAME = "rondevu_workspace";

export type WorkspacePreference = { mode: "personal" } | { mode: "team"; teamId: number };

export function parseWorkspaceCookie(raw?: string | null): WorkspacePreference | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed === "personal") {
    return { mode: "personal" };
  }
  const match = /^team:(\d+)$/.exec(trimmed);
  if (match) {
    const teamId = Number(match[1]);
    if (Number.isSafeInteger(teamId) && teamId > 0) {
      return { mode: "team", teamId };
    }
  }
  return null;
}

export function serializeWorkspaceCookie(pref: WorkspacePreference): string {
  return pref.mode === "personal" ? "personal" : `team:${pref.teamId}`;
}
