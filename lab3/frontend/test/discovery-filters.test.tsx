import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../src/contexts/AuthContext";
import { DiscoveryProvider } from "../src/contexts/DiscoveryContext";
import { DiscoveryFilters } from "../src/components/DiscoveryFilters";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function mount() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({ type: "FeatureCollection", features: [] }),
    ),
  );
  render(
    <MemoryRouter>
      <AuthProvider client={null}>
        <DiscoveryProvider>
          <DiscoveryFilters />
        </DiscoveryProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("On-demand map filters", () => {
  it("starts collapsed and focuses address search when opened", () => {
    mount();
    const trigger = screen.getByRole("button", { name: /^Filters/ });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("combobox", { name: "Region" })).toBeNull();
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Place or Singapore postal code" }),
    );
  });
  it("preserves context drafts across closing/reopening and restores focus on Escape", async () => {
    mount();
    const trigger = screen.getByRole("button", { name: /^Filters/ });
    fireEvent.click(trigger);
    fireEvent.change(screen.getByRole("combobox", { name: "Region" }), {
      target: { value: "NORTH_EAST" },
    });
    fireEvent.change(screen.getByRole("spinbutton"), {
      target: { value: "500" },
    });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
    fireEvent.click(trigger);
    expect(
      (screen.getByRole("combobox", { name: "Region" }) as HTMLSelectElement)
        .value,
    ).toBe("NORTH_EAST");
    expect((screen.getByRole("spinbutton") as HTMLInputElement).value).toBe(
      "500",
    );
    await waitFor(() => expect(trigger.textContent).toContain("2"));
  });
  it("dismisses on outside clicks and with the explicit close control", () => {
    mount();
    const trigger = screen.getByRole("button", { name: /^Filters/ });
    fireEvent.click(trigger);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("region", { name: "Search filters" })).toBeNull();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Close filters" }));
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });
});
