import type { Express } from "express";
import { AccountRepository } from "./repositories/AccountRepository.js";
import { ParentRepository } from "./repositories/ParentRepository.js";
import { CentreRepository } from "./repositories/CentreRepository.js";
import { PostgresDatabase, type Database } from "./repositories/Database.js";
import type {
  IdentityGateway,
  PlacesGateway,
  RoutingGateway,
} from "./gateways/ports.js";
import { GooglePlacesGateway } from "./gateways/GooglePlacesGateway.js";
import { GoogleRoutingGateway } from "./gateways/GoogleRoutingGateway.js";
import { OidcIdentityGateway } from "./gateways/OidcIdentityGateway.js";
import { SupabaseIdentityGateway } from "./gateways/SupabaseIdentityGateway.js";
import { createIdentityGateway } from "./gateways/createIdentityGateway.js";
import { AccountControl } from "./controls/AccountControl.js";
import { ChildProfileControl } from "./controls/ChildProfileControl.js";
import { PreferenceControl } from "./controls/PreferenceControl.js";
import { DiscoveryControl } from "./controls/DiscoveryControl.js";
import { TravelControl } from "./controls/TravelControl.js";
import { MatchingControl } from "./controls/MatchingControl.js";
import { ShortlistControl } from "./controls/ShortlistControl.js";
import { CentreRegistrationControl } from "./controls/CentreRegistrationControl.js";
import { CentreProfileControl } from "./controls/CentreProfileControl.js";
import { ConversationControl } from "./controls/ConversationControl.js";
import { AccountAccessController } from "./boundaries/AccountAccessController.js";
import { LoginTestController } from "./boundaries/LoginTestController.js";
import { DiscoveryController } from "./boundaries/DiscoveryController.js";
import { ChildProfileController } from "./boundaries/ChildProfileController.js";
import { SearchPreferencesController } from "./boundaries/SearchPreferencesController.js";
import { MatchResultsController } from "./boundaries/MatchResultsController.js";
import { ShortlistComparisonController } from "./boundaries/ShortlistComparisonController.js";
import { CentreWorkspaceController } from "./boundaries/CentreWorkspaceController.js";
import { ConversationController } from "./boundaries/ConversationController.js";
import { AccountAdministrationController } from "./boundaries/AccountAdministrationController.js";
import { RegistrationReviewController } from "./boundaries/RegistrationReviewController.js";
import { MapController } from "./boundaries/MapController.js";
import { OneMapGateway, type MapsGateway } from "./gateways/OneMapGateway.js";
import { publicAuthConfig } from "./config/publicConfig.js";

export interface ApplicationDependencies {
  database?: Database;
  identity?: IdentityGateway;
  places?: PlacesGateway;
  routing?: RoutingGateway;
  maps?: MapsGateway;
}
/** Lab 3 startup/composition root: constructs and injects boundaries, controls and repositories. */
export class Application {
  readonly accounts: AccountControl;
  readonly children: ChildProfileControl;
  readonly preferences: PreferenceControl;
  readonly discovery: DiscoveryControl;
  readonly travel: TravelControl;
  readonly matching: MatchingControl;
  readonly shortlist: ShortlistControl;
  readonly registrations: CentreRegistrationControl;
  readonly profiles: CentreProfileControl;
  readonly conversations: ConversationControl;
  readonly oidc: OidcIdentityGateway | undefined;
  readonly identity: IdentityGateway;
  readonly maps: MapsGateway;
  /**
   * Compose shared dependencies for the boundary/control/entity architecture.
   *
   * Use injected test adapters when supplied; otherwise create PostgreSQL and
   * configured provider gateways. Share account authorization across controls and build
   * role-specific aggregate collaborators without starting an HTTP listener.
   */
  constructor(dependencies: ApplicationDependencies = {}) {
    const database = dependencies.database ?? new PostgresDatabase();
    this.maps =
      dependencies.maps ??
      new OneMapGateway(
        process.env.MAP_API_TOKEN ?? process.env.ONEMAP_TOKEN ?? "",
      );
    const identity = dependencies.identity ?? createIdentityGateway();
    this.identity = identity;
    this.oidc = identity instanceof OidcIdentityGateway ? identity : undefined;
    const places =
      dependencies.places ??
      new GooglePlacesGateway(process.env.GOOGLE_MAPS_API_KEY ?? "");
    const routing =
      dependencies.routing ??
      new GoogleRoutingGateway(process.env.GOOGLE_MAPS_API_KEY ?? "");
    const parents = new ParentRepository(database),
      centres = new CentreRepository(database);
    this.accounts = new AccountControl(
      new AccountRepository(database),
      identity,
    );
    this.children = new ChildProfileControl(this.accounts, parents);
    this.preferences = new PreferenceControl(this.accounts, parents);
    this.discovery = new DiscoveryControl(
      centres,
      places,
      dependencies.maps ?? (dependencies.places ? undefined : this.maps),
    );
    this.travel = new TravelControl(routing);
    this.matching = new MatchingControl(
      this.preferences,
      centres,
      this.discovery,
      this.travel,
    );
    this.shortlist = new ShortlistControl(
      this.accounts,
      database,
      centres,
      this.discovery,
      this.preferences,
      this.matching,
      this.travel,
    );
    this.registrations = new CentreRegistrationControl(
      this.accounts,
      database,
      this.discovery,
    );
    this.profiles = new CentreProfileControl(this.accounts, this.registrations);
    this.conversations = new ConversationControl(this.accounts, database);
  }

  /**
   * Connect boundary routers to their controls at stable HTTP prefixes.
   *
   * Keep public discovery separate from protected Parent/Centre/Admin routes.
   * Controllers receive the shared controls, so token validation and ownership
   * decisions remain consistent across endpoint families.
   */
  mount(app: Express): void {
    app.get("/api/config", (_req, res) => res.json(publicAuthConfig()));
    app.use("/api/maps", new MapController(this.maps).register());
    app.get("/api", (_req, res) =>
      res.json({
        application: "TuitionFinder SG",
        version: 1,
        authentication: "Supabase bearer access token",
        documentation: "lab3/docs/API.md",
      }),
    );
    const access = new AccountAccessController(this.accounts, this.oidc);
    app.use(
      "/login",
      new LoginTestController(
        this.accounts,
        this.identity,
        this.identity instanceof SupabaseIdentityGateway
          ? this.identity
          : undefined,
      ).register(),
    );
    app.use("/api/auth", access.register());
    app.get("/auth/callback", access.completeLogin);
    app.use("/api/centres", new DiscoveryController(this.discovery).register());
    app.use(
      "/api/children",
      new ChildProfileController(this.accounts, this.children).register(),
    );
    app.use(
      "/api/children",
      new SearchPreferencesController(
        this.accounts,
        this.preferences,
        this.matching,
      ).register(),
    );
    app.use(
      "/api/children",
      new MatchResultsController(this.accounts, this.matching).register(),
    );
    app.use(
      "/api/shortlist",
      new ShortlistComparisonController(
        this.accounts,
        this.shortlist,
      ).register(),
    );
    app.use(
      "/api/workspace",
      new CentreWorkspaceController(
        this.accounts,
        this.registrations,
        this.profiles,
      ).register(),
    );
    app.use(
      "/api/conversations",
      new ConversationController(this.accounts, this.conversations).register(),
    );
    app.use(
      "/api/admin",
      new AccountAdministrationController(
        this.accounts,
        this.registrations,
      ).register(),
    );
    app.use(
      "/api/admin/registrations",
      new RegistrationReviewController(
        this.accounts,
        this.registrations,
      ).register(),
    );
  }
}
