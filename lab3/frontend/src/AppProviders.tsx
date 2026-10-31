import type { ReactNode } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AuthProvider } from "./contexts/AuthContext";
import { AuthNavigationProvider } from "./contexts/AuthNavigationContext";
import { DiscoveryProvider } from "./contexts/DiscoveryContext";
import { ChildProvider } from "./contexts/ChildContext";
import { PreferenceProvider } from "./contexts/PreferenceContext";
import { LessonShortlistProvider } from "./contexts/LessonShortlistContext";
import { ConversationProvider } from "./contexts/ConversationContext";

interface AppProvidersProps {
  children: ReactNode;
  client: SupabaseClient | null;
}

/** Compose shared application state inside the router, with stable lifetimes. */
export function AppProviders({ children, client }: AppProvidersProps) {
  // AuthNavigation needs router/auth context; preferences need the selected child;
  // the lesson shortlist reads saved preferences. Conversations span centre
  // details and messages and retain drafts across navigation. Feature-only
  // account administration and workspace state belong in their route layouts.
  return (
    <AuthProvider client={client}>
      <AuthNavigationProvider>
        <DiscoveryProvider>
          <ChildProvider>
            <PreferenceProvider>
              <LessonShortlistProvider>
                <ConversationProvider>{children}</ConversationProvider>
              </LessonShortlistProvider>
            </PreferenceProvider>
          </ChildProvider>
        </DiscoveryProvider>
      </AuthNavigationProvider>
    </AuthProvider>
  );
}
