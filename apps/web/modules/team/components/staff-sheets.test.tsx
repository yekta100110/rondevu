import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { domMax, LazyMotion } from "framer-motion";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { AddStaffSheet } from "./staff-sheets";

const invalidateMock = vi.fn().mockResolvedValue(undefined);
const showToastMock = vi.fn();

let addManagedOnSuccess: (() => Promise<void> | void) | undefined;

vi.mock("@rondevu/lib/hooks/useLocale", () => ({
  useLocale: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("@rondevu/ui/components/toast", () => ({
  showToast: (...args: unknown[]) => showToastMock(...args),
}));

vi.mock("@rondevu/trpc/react", () => ({
  trpc: {
    useUtils: () => ({
      viewer: {
        teams: {
          get: {
            invalidate: invalidateMock,
          },
        },
      },
    }),
    viewer: {
      teams: {
        addManagedStaff: {
          useMutation: (opts?: { onSuccess?: () => Promise<void> | void }) => {
            addManagedOnSuccess = opts?.onSuccess;
            return {
              isPending: false,
              mutate: () => {
                void addManagedOnSuccess?.();
              },
            };
          },
        },
        inviteMember: {
          useMutation: () => ({
            isPending: false,
            mutate: vi.fn(),
          }),
        },
      },
    },
  },
}));

function mockMatchMedia(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe("AddStaffSheet consecutive open/save/reopen", () => {
  it("reopens reliably after adding a managed staff member without page reload", async () => {
    mockMatchMedia(false);

    function TeamViewHarness() {
      const [open, setOpen] = React.useState(false);
      const [services, setServices] = React.useState([
        { id: 1, title: "Saç Kesimi", slug: "sac-kesimi", length: 30, price: null, hidden: false, hostIds: [] },
      ]);

      React.useEffect(() => {
        invalidateMock.mockImplementation(async () => {
          // Simulate query refetch returning a new array reference
          setServices((prev) => [...prev]);
        });
      }, []);

      return (
        <LazyMotion strict features={domMax}>
          <AddStaffSheet
            teamId={1}
            viewerRole="OWNER"
            services={services}
            open={open}
            onOpenChange={setOpen}
          />
        </LazyMotion>
      );
    }

    render(<TeamViewHarness />);

    // Round 1: open, submit, close
    fireEvent.click(screen.getByRole("button", { name: "team_add_staff" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("team_staff_name_label"), {
      target: { value: "Ayşe Yılmaz" },
    });
    fireEvent.click(screen.getByRole("button", { name: "team_add_staff_btn" }));

    await waitFor(
      () => {
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      },
      { timeout: 2000 }
    );

    // Round 2: reopen immediately without reload
    fireEvent.click(screen.getByRole("button", { name: "team_add_staff" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    // Round 2: submit again, close, and reopen Round 3
    fireEvent.change(screen.getByLabelText("team_staff_name_label"), {
      target: { value: "Mehmet Demir" },
    });
    fireEvent.click(screen.getByRole("button", { name: "team_add_staff_btn" }));

    await waitFor(
      () => {
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      },
      { timeout: 2000 }
    );

    fireEvent.click(screen.getByRole("button", { name: "team_add_staff" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
