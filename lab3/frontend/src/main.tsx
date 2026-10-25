import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { createClient } from "@supabase/supabase-js";
import { ConversationProvider } from "./contexts/ConversationContext";
import { AdminAccountsProvider } from "./contexts/AdminAccountsContext";
import {
  initialiseInvitationSession,
  takeInvitationCallback,
} from "./invitationCallback";
import { App } from "./App";
import { AUTH_STORAGE_KEY } from "./authStorage";
import { AuthNavigationProvider } from "./contexts/AuthNavigationContext";
import { AuthProvider } from "./contexts/AuthContext";
import { DiscoveryProvider } from "./contexts/DiscoveryContext";
import { ChildProvider } from "./contexts/ChildContext";
import { PreferenceProvider } from "./contexts/PreferenceContext";
import { LessonShortlistProvider } from "./contexts/LessonShortlistContext";
import { CentreProvider } from "./contexts/CentreContext";
import "./styles.css";

/**
 * Fetch the intentionally public Auth configuration at runtime, so builds contain
 * neither dotenvx keys nor OneMap/database/service credentials. The SDK owns token
 * refresh; each API call retrieves its current token. Session storage is tab-scoped.
 */
async function start() {
  const invitationCallback = takeInvitationCallback();
  // Canonicalise the app root without dropping an Auth query or hash callback.
  if (window.location.pathname === "/app")
    window.history.replaceState(
      window.history.state,
      "",
      `/app/${window.location.search}${window.location.hash}`,
    );
  const response = await fetch("/api/config");
  if (!response.ok)
    throw new Error(
      "The backend is unavailable. Start it with make dev, then reload.",
    );
  const config = (await response.json()) as {
    supabaseUrl: string;
    supabasePublishableKey: string;
  };
  const client =
    config.supabaseUrl && config.supabasePublishableKey
      ? createClient(config.supabaseUrl, config.supabasePublishableKey, {
          auth: {
            autoRefreshToken: true,
            persistSession: true,
            storage: window.sessionStorage,
            storageKey: AUTH_STORAGE_KEY,
            detectSessionInUrl: window.location.pathname !== "/app/invitation",
            flowType: "pkce",
          },
        })
      : null;
  await initialiseInvitationSession(client, invitationCallback);
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <BrowserRouter basename="/app/">
        <AuthProvider client={client}>
          <AuthNavigationProvider>
            <DiscoveryProvider>
              <ChildProvider>
                <PreferenceProvider>
                  <LessonShortlistProvider>
                    <CentreProvider>
                      <ConversationProvider>
                        <AdminAccountsProvider>
                          <App />
                        </AdminAccountsProvider>
                      </ConversationProvider>
                    </CentreProvider>
                  </LessonShortlistProvider>
                </PreferenceProvider>
              </ChildProvider>
            </DiscoveryProvider>
          </AuthNavigationProvider>
        </AuthProvider>
      </BrowserRouter>
    </StrictMode>,
  );
}
void start().catch((failure) => {
  const root = document.getElementById("root")!;
  const heading = document.createElement("h1");
  heading.textContent = "TuitionFinder is getting ready";
  const message = document.createElement("p");
  message.textContent =
    failure instanceof Error
      ? failure.message
      : "Unable to load application. Reload to retry.";
  root.replaceChildren(heading, message);
});
