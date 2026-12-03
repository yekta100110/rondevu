import { fireEvent, render, screen, within } from "@testing-library/react";
import type React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

const mockPush = vi.fn();
const mockRefresh = vi.fn();
const mockInvalidate = vi.fn();
const mockUseMeQuery = vi.fn();
let mockPathname = "/ekip";
let mockSearchParams = new URLSearchParams("teamId=7");

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
  usePathname: () => mockPathname,
  useSearchParams: () => mockSearchParams,
}));

vi.mock("@rondevu/lib/hooks/useLocale", () => ({
  useLocale: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("@rondevu/trpc/react", () => ({
  trpc: {
    useUtils: () => ({
      viewer: {
        me: {
          get: {
            invalidate: mockInvalidate,
          },
        },
      },
    }),
  },
}));

vi.mock("@rondevu/trpc/react/hooks/useMeQuery", () => ({
  default: () => mockUseMeQuery(),
}));

vi.mock("@rondevu/ui/components/avatar", () => ({
  Avatar: () => <div data-testid="avatar" />,
}));

vi.mock("@rondevu/ui/components/tooltip", () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@rondevu/ui/components/fluid", () => ({
  DRAWER_EASE: [0.22, 1, 0.36, 1],
  REDUCED_TRANSITION: { duration: 0 },
  triggerHaptic: vi.fn(),
  useAccessibilityPrefs: () => ({ reducedMotion: true }),
  OriginMenuSeparator: () => <hr />,
  OriginPopover: ({
    trigger,
    children,
  }: {
    trigger: React.ReactNode;
    children: (close: () => void) => React.ReactNode;
  }) => (
    <div>
      {trigger}
      <div role="menu">{children(vi.fn())}</div>
    </div>
  ),
}));

const originalLocation = window.location;

describe("WorkspaceSwitcher", () => {
  const mockAssign = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPathname = "/ekip";
    mockSearchParams = new URLSearchParams("teamId=7");
    document.cookie = "rondevu_workspace=; path=/; max-age=0";

    Object.defineProperty(window, "location", {
      value: { ...originalLocation, assign: mockAssign },
      writable: true,
      configurable: true,
    });

    mockUseMeQuery.mockReturnValue({
      isPending: false,
      data: {
        id: 91,
        name: "Süleyman",
        username: "suleyman",
        accountMode: "team",
        teamSummary: {
          id: 7,
          name: "Örnek Klinik",
          slug: "ornek-klinik",
          logoUrl: null,
          memberCount: 3,
        },
        teams: [
          {
            id: 7,
            name: "Örnek Klinik",
            slug: "ornek-klinik",
            logoUrl: null,
            memberCount: 3,
            role: "MEMBER",
          },
        ],
      },
    });
  });

  afterEach(() => {
    Object.defineProperty(window, "location", {
      value: originalLocation,
      writable: true,
      configurable: true,
    });
  });

  it("writes rondevu_workspace=personal without reverting to team:7 and navigates to /bugun when switching to personal from /ekip?teamId=7", () => {
    const { rerender } = render(<WorkspaceSwitcher variant="popover" />);
    expect(document.cookie).toContain("rondevu_workspace=team:7");

    const personalItem = screen.getByRole("menuitem", { name: /Süleyman/i });
    fireEvent.click(personalItem);

    expect(document.cookie).toContain("rondevu_workspace=personal");
    expect(mockAssign).toHaveBeenCalledWith("/bugun");

    // Even if me.get refetches and triggers a re-render while still on /ekip?teamId=7, cookie must stay personal
    mockUseMeQuery.mockReturnValue({
      isPending: false,
      data: {
        id: 91,
        name: "Süleyman",
        username: "suleyman",
        accountMode: "personal",
        teamSummary: {
          id: 7,
          name: "Örnek Klinik",
          slug: "ornek-klinik",
          logoUrl: null,
          memberCount: 3,
        },
        teams: [
          {
            id: 7,
            name: "Örnek Klinik",
            slug: "ornek-klinik",
            logoUrl: null,
            memberCount: 3,
            role: "MEMBER",
          },
        ],
      },
    });
    rerender(<WorkspaceSwitcher variant="popover" />);

    expect(document.cookie).toContain("rondevu_workspace=personal");
    expect(document.cookie).not.toContain("rondevu_workspace=team:7");
  });

  it("renders shell_create_team inside [role='menu'] as a clickable menuitem in mobile inline drawer variant", () => {
    const onNavigate = vi.fn();
    render(<WorkspaceSwitcher variant="inline" onNavigate={onNavigate} />);

    const trigger = screen.getByTestId("workspace-switcher-trigger");
    fireEvent.click(trigger);

    const menu = screen.getByRole("menu");
    const createTeamBtn = within(menu).getByRole("menuitem", { name: /shell_create_team/i });
    expect(createTeamBtn).toBeTruthy();

    fireEvent.click(createTeamBtn);
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith("/ekip");
  });

  it("redirects Plus subscribers to the Pro upgrade paywall when clicking Ekip oluştur", () => {
    mockUseMeQuery.mockReturnValue({
      isPending: false,
      data: {
        id: 92,
        name: "Plus Kullanıcı",
        username: "plususer",
        accountMode: "personal",
        canCreateTeam: false,
        teamCreationReason: "plus_plan_upgrade_required",
        teamSummary: null,
        teams: [],
      },
    });
    render(<WorkspaceSwitcher variant="popover" />);
    const createTeamBtn = screen.getByRole("menuitem", { name: /shell_create_team/i });
    fireEvent.click(createTeamBtn);
    expect(mockPush).toHaveBeenCalledWith("/plan-bilgi?plan=pro-monthly&upgrade=team");
  });

  it("redirects Pro subscribers who already own 1 team to the team-limit paywall", () => {
    mockUseMeQuery.mockReturnValue({
      isPending: false,
      data: {
        id: 93,
        name: "Pro Kullanıcı",
        username: "prouser",
        accountMode: "team",
        canCreateTeam: false,
        teamCreationReason: "pro_team_limit_reached",
        teamSummary: {
          id: 7,
          name: "Örnek Klinik",
          slug: "ornek-klinik",
          logoUrl: null,
          memberCount: 3,
        },
        teams: [
          {
            id: 7,
            name: "Örnek Klinik",
            slug: "ornek-klinik",
            logoUrl: null,
            memberCount: 3,
            role: "OWNER",
          },
        ],
      },
    });
    render(<WorkspaceSwitcher variant="popover" />);
    const createTeamBtn = screen.getByRole("menuitem", { name: /shell_create_team/i });
    fireEvent.click(createTeamBtn);
    expect(mockPush).toHaveBeenCalledWith("/plan-bilgi?plan=pro-monthly&reason=team-limit");
  });

  it("redirects staff members without personal access to billing paywall when clicking personal workspace", () => {
    mockUseMeQuery.mockReturnValue({
      isPending: false,
      data: {
        id: 94,
        name: "Personel Üye",
        username: "personel",
        accountMode: "team",
        hasPersonalAccess: false,
        teamSummary: {
          id: 7,
          name: "Örnek Klinik",
          slug: "ornek-klinik",
          logoUrl: null,
          memberCount: 3,
        },
        teams: [
          {
            id: 7,
            name: "Örnek Klinik",
            slug: "ornek-klinik",
            logoUrl: null,
            memberCount: 3,
            role: "MEMBER",
          },
        ],
      },
    });
    render(<WorkspaceSwitcher variant="popover" />);
    const personalItem = screen.getByRole("menuitem", { name: /Personel Üye/i });
    fireEvent.click(personalItem);
    expect(mockPush).toHaveBeenCalledWith("/settings/my-account/billing?locked=1&reason=personal-workspace");
    expect(mockAssign).not.toHaveBeenCalled();
  });
});
