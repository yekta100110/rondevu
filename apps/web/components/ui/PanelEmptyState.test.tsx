import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PanelEmptyState } from "./PanelEmptyState";

describe("PanelEmptyState", () => {
  it("renders title, description, sketch and actionable CTA", () => {
    const onAction = vi.fn();
    render(
      <PanelEmptyState
        variant="clear"
        sketch="bookings"
        title="Bugün için randevu bulunmuyor"
        description="Yeni bir elle randevu ekleyerek günü başlatabilirsiniz."
        primaryAction={
          <button type="button" onClick={onAction}>
            Elle Randevu Ekle
          </button>
        }
      />
    );

    expect(screen.getByText("Bugün için randevu bulunmuyor")).toBeInTheDocument();
    expect(screen.getByText("Yeni bir elle randevu ekleyerek günü başlatabilirsiniz.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Elle Randevu Ekle" }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
