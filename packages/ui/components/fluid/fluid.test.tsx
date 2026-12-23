import { fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { SegmentedControl } from "../segmented-control";
import {
  appleSpring,
  applyRubberbandBounds,
  computeGrabOffset,
  computeOriginTransform,
  DRAG_HYSTERESIS_PX,
  FluidDrawer,
  FluidSegmentedControl,
  FluidSheet,
  isWithinHysteresis,
  MotionProvider,
  nearestSnapPoint,
  OriginMenuItem,
  OriginPopover,
  projectMomentum,
  relativeVelocity,
  rubberband,
  ScrollEdge,
  SPRINGS,
  StageProvider,
  TactileButton,
  triggerHaptic,
  VelocityTracker,
} from "./index";

describe("Apple Design Fluid Motion & Gesture Core", () => {
  describe("Spring Physics (appleSpring & SPRINGS)", () => {
    it("produces exact critical damping (c^2 = 4km) when dampingRatio = 1.0", () => {
      for (const preset of [
        SPRINGS.default,
        SPRINGS.snappy,
        SPRINGS.reposition,
        SPRINGS.drawer,
        appleSpring(1.0, 0.35),
      ]) {
        const discriminant = preset.damping * preset.damping - 4 * preset.stiffness * preset.mass;
        expect(Math.abs(discriminant)).toBeLessThan(1e-6);
      }
    });

    it("produces under-damped springs (c^2 < 4km) only for sheet/momentum/rotation", () => {
      for (const preset of [SPRINGS.sheet, SPRINGS.momentum, SPRINGS.rotation]) {
        const discriminant = preset.damping * preset.damping - 4 * preset.stiffness * preset.mass;
        expect(discriminant).toBeLessThan(0);
      }
    });
  });

  describe("Momentum Projection & Snap Points", () => {
    it("computes Apple exponential momentum projection accurately", () => {
      expect(projectMomentum(0)).toBe(0);
      expect(projectMomentum(1000, 0.998)).toBeCloseTo(499, 2);
      expect(projectMomentum(-1000, 0.998)).toBeCloseTo(-499, 2);
      expect(projectMomentum(1000, 0.99)).toBeCloseTo(99, 2);
    });

    it("picks nearest snap point to projected landing value", () => {
      const projected = 40 + projectMomentum(850, 0.998);
      expect(nearestSnapPoint(projected, [0, 480])).toBe(480);
      expect(nearestSnapPoint(60 + projectMomentum(80, 0.998), [0, 480])).toBe(0);
    });
  });

  describe("Rubber-banding & Velocity Handoff", () => {
    it("progressively resists boundary overshoot while preserving sign", () => {
      const dim = 400;
      const r50 = rubberband(50, dim, 0.55);
      const r200 = rubberband(200, dim, 0.55);
      expect(r50).toBeGreaterThan(0);
      expect(r50).toBeLessThan(50);
      expect(r200).toBeGreaterThan(r50);
      expect(r200).toBeLessThan(dim);
      expect(rubberband(-80, dim, 0.55)).toBeCloseTo(-rubberband(80, dim, 0.55), 5);
    });

    it("applies symmetric bounds resistance via applyRubberbandBounds", () => {
      expect(applyRubberbandBounds(120, 0, 300, 300)).toBe(120);
      expect(applyRubberbandBounds(-40, 0, 300, 300)).toBeGreaterThan(-40);
      expect(applyRubberbandBounds(-40, 0, 300, 300)).toBeLessThan(0);
      expect(applyRubberbandBounds(340, 0, 300, 300)).toBeGreaterThan(300);
      expect(applyRubberbandBounds(340, 0, 300, 300)).toBeLessThan(340);
    });

    it("normalizes relative velocity safely", () => {
      expect(relativeVelocity(50, 50, 150)).toBeCloseTo(0.5, 5);
      expect(relativeVelocity(500, 100, 100)).toBe(0);
    });

    it("tracks rolling pointer velocity and zeroes paused releases", () => {
      const tracker = new VelocityTracker(100);
      tracker.add(0, 0, 1000);
      tracker.add(0, 40, 1050);
      tracker.add(0, 80, 1100);

      const active = tracker.getVelocity(1110);
      expect(active.vy).toBeCloseTo(800, 1);

      // Paused > 90ms before release -> 0 velocity
      const paused = tracker.getVelocity(1210);
      expect(paused.vy).toBe(0);
    });
  });

  describe("Grab Offset, Hysteresis & Multimodal Haptics", () => {
    it("preserves grab offset and ~10px hysteresis hit padding", () => {
      const el = document.createElement("div");
      vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
        left: 100,
        top: 200,
        right: 220,
        bottom: 240,
        width: 120,
        height: 40,
        x: 100,
        y: 200,
        toJSON: () => ({}),
      });
      expect(computeGrabOffset(135, 215, el)).toEqual({ x: 35, y: 15 });

      const rect = el.getBoundingClientRect();
      expect(isWithinHysteresis(92, 220, rect, DRAG_HYSTERESIS_PX)).toBe(true);
      expect(isWithinHysteresis(85, 220, rect, DRAG_HYSTERESIS_PX)).toBe(false);
    });

    it("fires vibration when allowed and suppresses under prefers-reduced-motion", () => {
      const vibrateSpy = vi.fn(() => true);
      Object.defineProperty(navigator, "vibrate", {
        value: vibrateSpy,
        configurable: true,
        writable: true,
      });

      const matchMediaOrig = window.matchMedia;
      window.matchMedia = vi.fn().mockImplementation((q: string) => ({
        matches: false,
        media: q,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));
      expect(triggerHaptic("selection")).toBe(true);
      expect(vibrateSpy).toHaveBeenCalledWith(6);

      vibrateSpy.mockClear();
      window.matchMedia = vi.fn().mockImplementation((q: string) => ({
        matches: q.includes("prefers-reduced-motion"),
        media: q,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));
      expect(triggerHaptic("success")).toBe(false);
      expect(vibrateSpy).not.toHaveBeenCalled();

      window.matchMedia = matchMediaOrig;
    });
  });

  describe("Interactive Fluid Components", () => {
    it("TactileButton responds on pointerdown, cancels outside 10px hysteresis, and re-engages inside", () => {
      if (typeof window.PointerEvent === "undefined") {
        class SyntheticPointerEvent extends MouseEvent {
          pointerId: number;
          constructor(type: string, params: PointerEventInit = {}) {
            super(type, params);
            this.pointerId = params.pointerId ?? 1;
          }
        }
        window.PointerEvent = SyntheticPointerEvent as unknown as typeof PointerEvent;
      }

      render(
        <MotionProvider>
          <TactileButton>Kaydet</TactileButton>
        </MotionProvider>
      );

      const btn = screen.getByRole("button", { name: "Kaydet" });
      vi.spyOn(btn, "getBoundingClientRect").mockReturnValue({
        left: 50,
        top: 50,
        right: 150,
        bottom: 90,
        width: 100,
        height: 40,
        x: 50,
        y: 50,
        toJSON: () => ({}),
      });

      fireEvent.pointerDown(btn, { button: 0, pointerId: 1, clientX: 80, clientY: 70 });
      expect(btn.getAttribute("data-pressed")).toBe("true");

      // Drag >10px away cancels pressed state
      fireEvent.pointerMove(btn, { pointerId: 1, clientX: 20, clientY: 70 });
      expect(btn.getAttribute("data-pressed")).toBeNull();

      // Drag back inside re-engages pressed state
      fireEvent.pointerMove(btn, { pointerId: 1, clientX: 90, clientY: 70 });
      expect(btn.getAttribute("data-pressed")).toBe("true");

      fireEvent.pointerUp(btn, { pointerId: 1, clientX: 90, clientY: 70 });
      expect(btn.getAttribute("data-pressed")).toBeNull();
    });

    it("FluidSheet supports modal scrim + stage push-back vs parallel non-scrim mode", () => {
      const onOpenChange = vi.fn();
      const { rerender } = render(
        <MotionProvider>
          <StageProvider>
            <FluidSheet open modal title="Randevu Detayı" onOpenChange={onOpenChange}>
              <p>İçerik</p>
            </FluidSheet>
          </StageProvider>
        </MotionProvider>
      );

      expect(screen.getByTestId("fluid-sheet-scrim")).toBeInTheDocument();
      expect(screen.getByText("Randevu Detayı")).toBeInTheDocument();

      rerender(
        <MotionProvider>
          <StageProvider>
            <FluidDrawer open modal={false} title="Paralel Panel" onOpenChange={onOpenChange}>
              <p>Paralel içerik</p>
            </FluidDrawer>
          </StageProvider>
        </MotionProvider>
      );

      expect(screen.queryByTestId("fluid-sheet-scrim")).not.toBeInTheDocument();
      expect(screen.getByTestId("fluid-sheet-root").getAttribute("data-modal")).toBe("false");

      fireEvent.keyDown(window, { key: "Escape" });
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it("OriginPopover anchors transform-origin to trigger and toggles cleanly", () => {
      const coords = computeOriginTransform({
        triggerRect: { top: 60, bottom: 96, left: 300, right: 380, width: 80, height: 36 },
        popupWidth: 200,
        popupHeight: 160,
        viewportWidth: 1280,
        viewportHeight: 800,
        align: "end",
        sideOffset: 8,
      });
      expect(coords.originY).toBe("0%");
      expect(coords.top).toBe(104);

      const onSelect = vi.fn();
      render(
        <MotionProvider>
          <OriginPopover trigger={<button type="button">İşlemler</button>}>
            {(close) => (
              <OriginMenuItem
                onSelect={() => {
                  onSelect();
                  close();
                }}>
                Ertele
              </OriginMenuItem>
            )}
          </OriginPopover>
        </MotionProvider>
      );

      fireEvent.click(screen.getByRole("button", { name: "İşlemler" }));
      const item = screen.getByRole("menuitem", { name: "Ertele" });
      expect(item).toBeInTheDocument();
      fireEvent.click(item);
      expect(onSelect).toHaveBeenCalledTimes(1);
    });

    it("FluidSegmentedControl and SegmentedControl navigate with click and keyboard arrows", () => {
      const onChange = vi.fn();
      render(
        <MotionProvider>
          <FluidSegmentedControl
            value="monthly"
            onChange={onChange}
            options={[
              { value: "monthly", label: "Aylık" },
              { value: "yearly", label: "Yıllık", badge: "2 ay ücretsiz" },
            ]}
          />
          <SegmentedControl
            value="7d"
            onChange={onChange}
            data={[
              { value: "7d", label: "7 gün" },
              { value: "30d", label: "30 gün" },
            ]}
          />
        </MotionProvider>
      );

      const tablist = screen.getByRole("tablist");
      fireEvent.keyDown(tablist, { key: "ArrowRight" });
      expect(onChange).toHaveBeenCalledWith("yearly");

      fireEvent.click(screen.getByLabelText("30 gün"));
      expect(onChange).toHaveBeenCalledWith("30d");
    });

    it("ScrollEdge toggles translucent material only when scrolled", () => {
      const { rerender } = render(<ScrollEdge scrolled={false}>Üst Çubuk</ScrollEdge>);
      const bar = screen.getByTestId("scroll-edge-bar");
      expect(bar.getAttribute("data-scrolled")).toBe("false");
      expect(bar.className).not.toContain("material-regular");

      rerender(<ScrollEdge scrolled={true}>Üst Çubuk</ScrollEdge>);
      expect(bar.getAttribute("data-scrolled")).toBe("true");
      expect(bar.className).toContain("material-regular");
    });

    it("renders fluid controls cleanly inside <MotionProvider strict>", () => {
      const onChange = vi.fn();
      render(
        <MotionProvider strict>
          <FluidSegmentedControl
            value="monthly"
            onChange={onChange}
            options={[
              { value: "monthly", label: "Aylık" },
              { value: "yearly", label: "Yıllık" },
            ]}
          />
          <SegmentedControl
            value="7d"
            onChange={onChange}
            data={[
              { value: "7d", label: "7 gün" },
              { value: "30d", label: "30 gün" },
            ]}
          />
        </MotionProvider>
      );

      expect(screen.getByRole("tablist")).toBeTruthy();
      expect(screen.getByRole("radiogroup")).toBeTruthy();
    });
  });
});
