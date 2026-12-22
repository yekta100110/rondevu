import { fireEvent, render, screen } from "@testing-library/react";
import { domMax, LazyMotion } from "framer-motion";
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
});
