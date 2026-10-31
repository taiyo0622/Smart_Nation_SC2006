import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { AppProviders } from "../src/AppProviders";
import { useAuth } from "../src/contexts/AuthContext";
import { useAuthNavigation } from "../src/contexts/AuthNavigationContext";
import { useDiscovery } from "../src/contexts/DiscoveryContext";
import { useChildren } from "../src/contexts/ChildContext";
import { usePreferences } from "../src/contexts/PreferenceContext";
import { useLessonShortlist } from "../src/contexts/LessonShortlistContext";
import { useConversations } from "../src/contexts/ConversationContext";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  sessionStorage.clear();
});

function Probe() {
  const auth = useAuth();
  const navigation = useAuthNavigation();
  const discovery = useDiscovery();
  // Real consumers detect missing ancestors or invalid dependency order.
  useChildren();
  usePreferences();
  useLessonShortlist();
  useConversations();
  return (
    <>
      <output aria-label="Session">
        {auth.account ? "signed in" : "guest"}
      </output>
      <output aria-label="Navigation context">
        {navigation ? "available" : "missing"}
      </output>
      <output aria-label="Radius">{discovery.radiusKm}</output>
      <button onClick={() => discovery.setRadiusKm(7)}>Set radius</button>
      <Link to="/other">Other screen</Link>
    </>
  );
}

it("provides the real context graph to guest screens and retains discovery state across routes", () => {
  // Prevent the discovery debounce from making a network request in this test.
  vi.useFakeTimers();
  render(
    <MemoryRouter>
      <AppProviders client={null}>
        <Routes>
          <Route path="/" element={<Probe />} />
          <Route
            path="/other"
            element={
              <>
                <h1>Other screen</h1>
                <Probe />
              </>
            }
          />
        </Routes>
      </AppProviders>
    </MemoryRouter>,
  );
  expect(screen.getByLabelText("Session").textContent).toBe("guest");
  expect(screen.getByLabelText("Navigation context").textContent).toBe(
    "available",
  );
  fireEvent.click(screen.getByRole("button", { name: "Set radius" }));
  expect(screen.getByLabelText("Radius").textContent).toBe("7");
  fireEvent.click(screen.getByRole("link", { name: "Other screen" }));
  expect(screen.getByRole("heading", { name: "Other screen" })).toBeTruthy();
  expect(screen.getByLabelText("Radius").textContent).toBe("7");
});
