import { LessonShortlistControl } from "./controls/LessonShortlistControl.js";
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
import { OneMapRoutingGateway } from "./gateways/OneMapRoutingGateway.js";
import { OidcIdentityGateway } from "./gateways/OidcIdentityGateway.js";
import { createIdentityGateway } from "./gateways/createIdentityGateway.js";
import { AccountControl } from "./controls/AccountControl.js";
import { ChildProfileControl } from "./controls/ChildProfileControl.js";
import { PreferenceControl } from "./controls/PreferenceControl.js";
import { DiscoveryControl } from "./controls/DiscoveryControl.js";
import { TravelControl } from "./controls/TravelControl.js";
import { MatchingControl } from "./controls/MatchingControl.js";
import { ShortlistControl } from "./controls/ShortlistControl.js";
import { CentreRegistrationControl } from "./controls/CentreRegistrationControl.js";
import { CentreLocationControl } from "./controls/CentreLocationControl.js";
import { CentreProfileControl } from "./controls/CentreProfileControl.js";
import { ConversationControl } from "./controls/ConversationControl.js";
import { AccountAccessBoundary } from "./boundaries/AccountAccessBoundary.js";
import { DiscoveryBoundary } from "./boundaries/DiscoveryBoundary.js";
import { ChildProfileBoundary } from "./boundaries/ChildProfileBoundary.js";
import { SearchPreferencesBoundary } from "./boundaries/SearchPreferencesBoundary.js";
import { MatchResultsBoundary } from "./boundaries/MatchResultsBoundary.js";
import { ShortlistComparisonBoundary } from "./boundaries/ShortlistComparisonBoundary.js";
import { CentreWorkspaceBoundary } from "./boundaries/CentreWorkspaceBoundary.js";
import { ConversationBoundary } from "./boundaries/ConversationBoundary.js";
import { AccountAdministrationBoundary } from "./boundaries/AccountAdministrationBoundary.js";
import { RegistrationReviewBoundary } from "./boundaries/RegistrationReviewBoundary.js";
import { MapBoundary } from "./boundaries/MapBoundary.js";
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
  readonly lessonShortlist: LessonShortlistControl;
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
        fetch,
        {
          email: process.env.ONE_MAP_ACC_EMAIL,
          password: process.env.ONE_MAP_ACC_PASSWORD,
        },
      );
    const identity = dependencies.identity ?? createIdentityGateway();
    this.identity = identity;
    this.oidc = identity instanceof OidcIdentityGateway ? identity : undefined;
    const places =
      dependencies.places ??
      new GooglePlacesGateway(process.env.GOOGLE_MAPS_API_KEY ?? "");
    const routing =
      dependencies.routing ??
      new OneMapRoutingGateway(
        process.env.MAP_API_TOKEN ?? process.env.ONEMAP_TOKEN ?? "",
        {
          email: process.env.ONE_MAP_ACC_EMAIL,
          password: process.env.ONE_MAP_ACC_PASSWORD,
        },
      );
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
    this.lessonShortlist = new LessonShortlistControl(
      this.accounts,
      database,
      this.discovery,
    );
    this.registrations = new CentreRegistrationControl(
      this.accounts,
      database,
      this.discovery,
      dependencies.maps || !dependencies.places
        ? new CentreLocationControl(this.maps)
        : undefined,
    );
    this.profiles = new CentreProfileControl(this.accounts, this.registrations);
    this.conversations = new ConversationControl(this.accounts, database);
  }

  /**
   * Connect boundary routers to their controls at stable HTTP prefixes.
   *
   * Keep public discovery separate from protected Parent/Centre/Admin routes.
   * Boundarys receive the shared controls, so token validation and ownership
   * decisions remain consistent across endpoint families.
   */
  mount(app: Express): void {
    app.get("/api/config", (_req, res) => res.json(publicAuthConfig()));
    app.use("/api/maps", new MapBoundary(this.maps).register());
    app.get("/api", (_req, res) =>
      res.json({
        application: "TuitionFinder SG",
        version: 1,
        authentication: "Supabase bearer access token",
        documentation: "lab3/docs/API.md",
      }),
    );
    const access = new AccountAccessBoundary(this.accounts, this.oidc);
    app.use("/api/auth", access.register());
    app.get("/auth/callback", access.completeLogin);
    app.use("/api/centres", new DiscoveryBoundary(this.discovery).register());
    app.use(
      "/api/children",
      new ChildProfileBoundary(this.accounts, this.children).register(),
    );
    app.use(
      "/api/children",
      new SearchPreferencesBoundary(
        this.accounts,
        this.preferences,
        this.matching,
      ).register(),
    );
    app.use(
      "/api/children",
      new MatchResultsBoundary(this.accounts, this.matching).register(),
    );
    app.use(
      "/api/shortlist",
      new ShortlistComparisonBoundary(
        this.accounts,
        this.shortlist,
        this.lessonShortlist,
      ).register(),
    );
    app.use(
      "/api/workspace",
      new CentreWorkspaceBoundary(
        this.accounts,
        this.registrations,
        this.profiles,
      ).register(),
    );
    app.use(
      "/api/conversations",
      new ConversationBoundary(this.accounts, this.conversations).register(),
    );
    app.use(
      "/api/admin",
      new AccountAdministrationBoundary(
        this.accounts,
        this.registrations,
      ).register(),
    );
    app.use(
      "/api/admin/registrations",
      new RegistrationReviewBoundary(
        this.accounts,
        this.registrations,
      ).register(),
    );
  }
}
