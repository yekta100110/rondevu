import { fireEvent, render } from "@testing-library/react";
import type React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-auth/react", () => ({
  signOut: vi.fn(),
}));

vi.mock("@rondevu/lib/hooks/useLocale", () => ({
  useLocale: () => ({
    t: (key: string) => key,
  }),
}));

const mockUseMeQuery = vi.fn();
vi.mock("@rondevu/trpc/react/hooks/useMeQuery", () => ({
  default: () => mockUseMeQuery(),
}));

vi.mock("@rondevu/ui/components/avatar", () => ({
  Avatar: () => <div data-testid="avatar">Avatar</div>,
}));

vi.mock("@rondevu/ui/classNames", () => ({
  default: (...args: string[]) => args.filter(Boolean).join(" "),
}));

describe("UserDropdown", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should return null when user is not available and not pending", async () => {
    mockUseMeQuery.mockReturnValue({
      data: null,
      isPending: false,
    });

    const { UserDropdown } = await import("./UserDropdown");
    const { container } = render(<UserDropdown />);

    expect(container.firstChild).toBeNull();
  });

  it("should render dropdown trigger when user is available", async () => {
    mockUseMeQuery.mockReturnValue({
      data: {
        username: "testuser",
        name: "Test User",
        email: "test@rondevu.org",
        avatarUrl: null,
        avatar: null,
      },
      isPending: false,
    });

    const { UserDropdown } = await import("./UserDropdown");
    const { getByTestId, getByText } = render(<UserDropdown />);

    expect(getByTestId("user-dropdown-trigger-button")).toBeInTheDocument();
    expect(getByText("Test User")).toBeInTheDocument();
  });

  it("should render dropdown when isPending is true (loading state)", async () => {
    mockUseMeQuery.mockReturnValue({
      data: null,
      isPending: true,
    });

    const { UserDropdown } = await import("./UserDropdown");
    const { getByTestId } = render(<UserDropdown />);

    expect(getByTestId("user-dropdown-trigger-button")).toBeDisabled();
  });

  it("should render simplified 5-item menu with WhatsApp support and without roadmap/HelpScout", async () => {
    mockUseMeQuery.mockReturnValue({
      data: {
        username: "testuser",
        name: "Test User",
        email: "test@rondevu.org",
        avatarUrl: null,
        avatar: null,
      },
      isPending: false,
    });

    const { UserDropdown } = await import("./UserDropdown");
    const { getByTestId, queryByText, getByText } = render(<UserDropdown />);

    fireEvent.click(getByTestId("user-dropdown-trigger-button"));

    expect(getByText("my_profile")).toBeInTheDocument();
    expect(getByText("out_of_office")).toBeInTheDocument();
    expect(getByText("appearance")).toBeInTheDocument();
    expect(getByText("whatsapp_support").closest("a")).toHaveAttribute("href", "https://wa.me/905521191987");
    expect(getByText("sign_out")).toBeInTheDocument();
    expect(queryByText("visit_roadmap")).not.toBeInTheDocument();
    expect(queryByText("help")).not.toBeInTheDocument();
  });
});
