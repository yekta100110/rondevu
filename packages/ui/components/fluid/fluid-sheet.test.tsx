import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { domMax, LazyMotion } from "framer-motion";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { FluidSheet } from "./fluid-sheet";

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

describe("FluidSheet", () => {
  it("invokes onOpenChange(false) when the top-right X close button is clicked", () => {
    mockMatchMedia(false);
    const onOpenChange = vi.fn();

    render(
      <FluidSheet open onOpenChange={onOpenChange} side="responsive" title="Müşteri Detayı">
        <div>İçerik</div>
      </FluidSheet>
    );

    const closeBtn = screen.getByRole("button", { name: "Kapat" });
    fireEvent.click(closeBtn);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("renders as a right drawer on desktop and bottom sheet on mobile when side=responsive", () => {
    mockMatchMedia(false);
    const { unmount } = render(
      <FluidSheet open onOpenChange={vi.fn()} side="responsive" title="Masaüstü">
        <div>İçerik</div>
      </FluidSheet>
    );
    expect(screen.getByTestId("fluid-sheet-root")).toHaveAttribute("data-side", "right");
    unmount();

    mockMatchMedia(true);
    render(
      <FluidSheet open onOpenChange={vi.fn()} side="responsive" title="Mobil">
        <div>İçerik</div>
      </FluidSheet>
    );
    expect(screen.getByTestId("fluid-sheet-root")).toHaveAttribute("data-side", "bottom");
  });

  it("renders without throwing inside <LazyMotion strict>", () => {
    mockMatchMedia(false);
    const onOpenChange = vi.fn();

    render(
      <LazyMotion strict features={domMax}>
        <FluidSheet open onOpenChange={onOpenChange} side="responsive" title="Müşteri Yorumları">
          <div>Yorum içeriği</div>
        </FluidSheet>
      </LazyMotion>
    );

    expect(screen.getByTestId("fluid-sheet-root")).toBeInTheDocument();
    expect(screen.getByTestId("fluid-sheet-scrim")).toBeInTheDocument();
    expect(screen.getByTestId("fluid-sheet-panel")).toBeInTheDocument();
    expect(screen.getByText("Yorum içeriği")).toBeInTheDocument();
  });

  it("reopens reliably after closing via controlled open state (desktop & mobile)", async () => {
    for (const isMobile of [false, true]) {
      mockMatchMedia(isMobile);
      const ControlledHarness = () => {
        const [open, setOpen] = React.useState(false);
        return (
          <div>
            <button type="button" onClick={() => setOpen(true)}>
              Aç
            </button>
            <FluidSheet open={open} onOpenChange={setOpen} side="responsive" title="Personel Ekle">
              <button type="button" onClick={() => setOpen(false)}>
                Kaydet
              </button>
            </FluidSheet>
          </div>
        );
      };

      const { unmount } = render(<ControlledHarness />);

      // Cycle 1: open -> save/close -> wait for unmount
      fireEvent.click(screen.getByRole("button", { name: "Aç" }));
      expect(screen.getByRole("dialog")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
      await waitFor(
        () => {
          expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        },
        { timeout: 2000 }
      );

      // Cycle 2: reopen after close
      fireEvent.click(screen.getByRole("button", { name: "Aç" }));
      expect(screen.getByRole("dialog")).toBeInTheDocument();

      unmount();
    }
  });

  it("stays open when reopened mid-close and disables pointer events while closing", async () => {
    mockMatchMedia(false);
    function InterruptHarness() {
      const [open, setOpen] = React.useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Aç
          </button>
          <FluidSheet open={open} onOpenChange={setOpen} side="responsive" title="Personel Ekle">
            <button type="button" onClick={() => setOpen(false)}>
              Kaydet
            </button>
          </FluidSheet>
        </div>
      );
    }

    render(<InterruptHarness />);

    fireEvent.click(screen.getByRole("button", { name: "Aç" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    // Start closing animation
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    expect(screen.getByTestId("fluid-sheet-root")).toHaveClass("pointer-events-none");
    expect(screen.getByTestId("fluid-sheet-scrim")).toHaveClass("pointer-events-none");

    // Reopen before 200ms close animation completes
    await new Promise((r) => setTimeout(r, 40));
    fireEvent.click(screen.getByRole("button", { name: "Aç" }));

    // Wait past the original 200ms close duration — stale onComplete must NOT unmount it
    await new Promise((r) => setTimeout(r, 260));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByTestId("fluid-sheet-root")).not.toHaveClass("pointer-events-none");
  });
});
