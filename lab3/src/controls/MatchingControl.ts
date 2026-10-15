import { randomUUID } from "node:crypto";
import { sessionOffering } from "../domain/pricing.js";
import { requireCondition } from "../domain/errors.js";
import { days } from "../domain/types.js";
import type {
  ActorContext,
  MatchResult,
  PlacesSnapshot,
  Priority,
  SearchContext,
  Session,
  TravelEstimate,
  TuitionCentre,
} from "../domain/types.js";
import type { SearchFilter } from "../domain/validation.js";
import type { CentreRepository } from "../repositories/CentreRepository.js";
import type { DiscoveryControl } from "./DiscoveryControl.js";
import type { PreferenceControl } from "./PreferenceControl.js";
import type { TravelControl } from "./TravelControl.js";

/** UC-07/07b/14. Classification is distinct from lexicographic presentation ordering. */
export class MatchingControl {
  private readonly resultSets = new Map<
    string,
    {
      actorId: string;
      childId: string;
      signature: string;
      results: MatchResult[];
      expires: number;
    }
  >();
  /**
   * Construct MatchingControl with preferences, centres, discovery, travel.
   *
   * Retain injected collaborators so use-case orchestration can be tested independently
   * of HTTP and external providers. Construction performs no business write.
   */
  constructor(
    private readonly preferences: PreferenceControl,
    private readonly centres: CentreRepository,
    private readonly discovery: DiscoveryControl,
    private readonly travel: TravelControl,
  ) {}

  /**
   * Retain lessons satisfying availability, level and subject simultaneously.
   *
   * Every predicate filters the same session collection; separate lessons cannot
   * collectively satisfy one match. Used when selecting the lesson for mode
   * comparisons.
   */
  compatibleSessions(context: SearchContext, centre: TuitionCentre): Session[] {
    return centre.sessions
      .filter((s) =>
        context.preferences.slots.some(
          (a) =>
            a.day === s.day &&
            s.start_time >= a.start_time &&
            s.end_time <= a.end_time,
        ),
      )
      .filter((s) => s.level === context.child.level)
      .filter((s) => s.subject === context.preferences.subject);
  }

  /**
   * Classify one centre using the fixed failure-category precedence.
   *
   * Filter the same sessions through time, level and subject before region/budget
   * checks. Evaluate primary-mode travel only for surviving lessons; choose a feasible
   * lesson deterministically or retain the best excess-time explanation. Ranking is
   * intentionally separate.
   */
  async evaluateCandidate(
    context: SearchContext,
    centre: TuitionCentre,
    snapshot: PlacesSnapshot | null,
  ): Promise<MatchResult> {
    // Share discovery's official boundary lookup for matching and shortlist evaluation.
    centre = await this.discovery.resolveRegion(centre);
    const p = context.preferences;
    const feeUnit = p.budget_unit ?? "MONTHLY";
    const sessionFee = (s: Session) =>
      feeUnit === "HOURLY"
        ? (sessionOffering(centre, s)?.hourlyRate ?? null)
        : centre.offerings?.length
          ? null
          : centre.fee_per_month;
    const base: MatchResult = {
      centre: this.discovery.publicProjection(centre),
      snapshot,
      matches: false,
      failure: null,
      session: null,
      availability: null,
      travel: null,
      rating: snapshot?.rating ?? null,
      monthlyFee: feeUnit === "MONTHLY" ? centre.fee_per_month : null,
      fee:
        feeUnit === "MONTHLY" && !centre.offerings?.length
          ? centre.fee_per_month
          : null,
      feeUnit,
      feeComments: null,
      effectiveMinutes: null,
    };
    const fail = (category: string, message: string) => ({
      ...base,
      failure: { category, message },
    });
    // Academic failures have a fixed precedence; keep narrowing the SAME lesson set.
    let sessions = centre.sessions.filter((s) =>
      p.slots.some(
        (a) =>
          a.day === s.day &&
          s.start_time >= a.start_time &&
          s.end_time <= a.end_time,
      ),
    );
    if (!sessions.length)
      return fail(
        "TIME_SLOT_UNAVAILABLE",
        "No lesson fits an available time slot",
      );
    sessions = sessions.filter((s) => s.level === context.child.level);
    if (!sessions.length)
      return fail(
        "LEVEL_NOT_OFFERED",
        "No available lesson offers this academic level",
      );
    sessions = sessions.filter((s) => s.subject === p.subject);
    if (!sessions.length)
      return fail(
        "SUBJECT_NOT_OFFERED",
        "No available lesson offers the selected subject and level",
      );
    if (!centre.region || !p.preferred_regions.includes(centre.region))
      return fail(
        "REGION_NOT_PREFERRED",
        centre.region
          ? "Centre is outside the preferred regions"
          : "Centre region is unavailable; retry the boundary lookup",
      );
    // Filter price on the same subject/level/format lesson, in the saved budget's unit.
    // Free-text minimum-hours notes are not machine-readable commitments or conversions.
    const known = sessions
      .map(sessionFee)
      .filter((fee): fee is number => fee !== null);
    base.fee = known.length ? Math.min(...known) : null;
    sessions = sessions.filter((s) => {
      const fee = sessionFee(s);
      return fee !== null && fee <= p.budget;
    });
    if (!sessions.length)
      return fail(
        "OVER_BUDGET",
        base.fee === null
          ? `${feeUnit === "HOURLY" ? "Hourly" : "Monthly"} fee is unavailable; check the saved budget unit`
          : `${feeUnit === "HOURLY" ? "Hourly" : "Monthly"} fee exceeds the budget`,
      );
    // Only surviving academic candidates need external routing requests.
    const estimates = await Promise.all(
      sessions.map((s) =>
        this.travel.computeTravel(p, centre, s, p.primary_transport_mode),
      ),
    );
    let candidates = sessions.map((session, i) => ({
      session,
      travel: estimates[i] ?? null,
    }));
    if (p.origin_address) {
      const available = candidates.filter(
        (c) => c.travel?.available && c.travel.effectiveMinutes !== null,
      );
      const feasible = available.filter(
        (c) => c.travel!.effectiveMinutes! <= p.max_travel_minutes!,
      );
      if (!feasible.length) {
        if (!available.length)
          return fail(
            "TRAVEL_TIME_UNAVAILABLE",
            "Primary-mode journey information is unavailable",
          );
        const best = available.sort(
          (a, b) => a.travel!.effectiveMinutes! - b.travel!.effectiveMinutes!,
        )[0]!;
        const minutesOver = Math.ceil(
          best.travel!.effectiveMinutes! - p.max_travel_minutes!,
        );
        return {
          ...base,
          session: best.session,
          travel: best.travel,
          effectiveMinutes: best.travel!.effectiveMinutes,
          failure: {
            category: "TRAVEL_TIME_EXCEEDED",
            message: `Journey exceeds the limit by ${minutesOver} minutes`,
            minutesOver,
          },
        };
      }
      candidates = feasible;
    }
    // Select the best feasible journey, or earliest weekly lesson when no origin is saved.
    const weekly = (s: Session) =>
      days.indexOf(s.day as (typeof days)[number]) * 1440 +
      Number(s.start_time.slice(0, 2)) * 60 +
      Number(s.start_time.slice(3, 5));
    candidates.sort(
      (a, b) =>
        (p.origin_address
          ? a.travel!.effectiveMinutes! - b.travel!.effectiveMinutes!
          : weekly(a.session) - weekly(b.session)) ||
        a.session.session_id.localeCompare(b.session.session_id),
    );
    const chosen = candidates[0]!;
    return {
      ...base,
      matches: true,
      session: chosen.session,
      fee: sessionFee(chosen.session),
      feeComments:
        feeUnit === "HOURLY"
          ? (sessionOffering(centre, chosen.session)?.feeComments ?? null)
          : null,
      travel: chosen.travel,
      effectiveMinutes: chosen.travel?.effectiveMinutes ?? null,
      availability:
        p.slots.find(
          (a) =>
            a.day === chosen.session.day &&
            chosen.session.start_time >= a.start_time &&
            chosen.session.end_time <= a.end_time,
        ) ?? null,
    };
  }

  /**
   * Order matches and non-matches without changing classification.
   *
   * Apply priorities lexicographically, sort missing values last and reverse only
   * rating order. Stable centre IDs break ties; return distinct groups, counts and an
   * empty-result suggestion.
   */
  rankResults(results: MatchResult[], ranking: Priority[]) {
    // Lexicographic priorities: the first differing known metric decides; null never wins.
    const compare = (a: MatchResult, b: MatchResult) => {
      for (const priority of ranking) {
        const field =
          priority === "TRAVEL_TIME"
            ? "effectiveMinutes"
            : priority === "RATING"
              ? "rating"
              : "fee";
        const av =
            (field === "fee" ? (a.fee ?? a.monthlyFee) : a[field]) ?? null,
          bv = (field === "fee" ? (b.fee ?? b.monthlyFee) : b[field]) ?? null;
        if (av === null && bv !== null) return 1;
        if (bv === null && av !== null) return -1;
        if (av !== null && bv !== null && av !== bv)
          return priority === "RATING" ? bv - av : av - bv;
      }
      return a.centre.centre_id.localeCompare(b.centre.centre_id);
    };
    // Classification is immutable here: sorting never moves a non-match into the match group.
    const matches = results.filter((r) => r.matches).sort(compare),
      nonMatches = results.filter((r) => !r.matches).sort(compare);
    return {
      matches,
      nonMatches,
      counts: { matches: matches.length, nonMatches: nonMatches.length },
      rankingPriorities: ranking,
      suggestion: matches.length
        ? null
        : "Try changing time slots, preferred regions or budget",
    };
  }

  /**
   * Evaluate candidates in bounded parallel batches.
   *
   * At most twenty centres are scheduled in each batch; each candidate retrieves its
   * own optional snapshot. Preserve result ordering for the caller’s centre list.
   */
  async evaluateCentres(
    context: SearchContext,
    centres: TuitionCentre[],
  ): Promise<MatchResult[]> {
    // Batches bound provider concurrency without blocking unrelated candidates on an error.
    const output: MatchResult[] = [];
    for (let i = 0; i < centres.length; i += 20)
      output.push(
        ...(await Promise.all(
          centres
            .slice(i, i + 20)
            .map(async (c) =>
              this.evaluateCandidate(
                context,
                c,
                await this.discovery.snapshot(c),
              ),
            ),
        )),
      );
    return output;
  }

  /**
   * Compute and cache an actor-owned child matching result set.
   *
   * Resolve the owned child context and location-scoped candidates, classify
   * local/provider results, then store an expiring bounded in-process cache. The
   * signature excludes presentation ranking so priority changes can reuse
   * classifications safely.
   */
  async findMatches(
    actor: ActorContext,
    childId: string,
    filter: SearchFilter,
  ) {
    const context = await this.preferences.context(actor, childId);
    const found = await this.discovery.searchPublicCentres({
      latitude: filter.latitude,
      longitude: filter.longitude,
      ...(filter.location ? { location: filter.location } : {}),
    });
    const centres = await Promise.all(
      found.centres.map((c) => this.centres.byId(c.centre.centre_id)),
    );
    const results = await this.evaluateCentres(context, centres);
    for (const snapshot of found.livePlaces)
      results.push(
        await this.evaluateCandidate(
          context,
          this.discovery.providerCandidate(snapshot),
          snapshot,
        ),
      );
    // Bound cache size/TTL and bind it to actor + child + eligibility inputs, not only a UUID.
    const resultSetId = randomUUID();
    for (const [key, cached] of this.resultSets)
      if (cached.expires <= Date.now()) this.resultSets.delete(key);
    if (this.resultSets.size >= 1000)
      this.resultSets.delete(this.resultSets.keys().next().value!);
    this.resultSets.set(resultSetId, {
      actorId: actor.account.account_id,
      childId,
      signature: this.signature(context),
      results,
      expires: Date.now() + 10 * 60000,
    });
    return {
      resultSetId,
      child: context.child,
      preferences: context.preferences,
      providerState: found.providerState,
      ...this.rankResults(results, context.preferences.ranking_priorities),
    };
  }

  /**
   * Fingerprint eligibility inputs while excluding ranking-only changes.
   *
   * Include child and preference data but omit ranking_priorities and preference
   * updated_at. ReapplyRanking uses this signature to reject changes requiring new
   * classification.
   */
  private signature(context: SearchContext) {
    const {
      ranking_priorities: _ranking,
      updated_at: _updated,
      ...preferences
    } = context.preferences;
    return JSON.stringify({ child: context.child, preferences });
  }

  /**
   * Reuse fresh owned classifications with updated ranking priorities.
   *
   * Verify actor, child, cache expiry and eligibility signature. Reload centre/provider
   * offerings and reject changed projections; only sort cached results, never silently
   * recompute travel or verdicts.
   */
  async reapplyRanking(
    actor: ActorContext,
    childId: string,
    resultSetId: string,
  ) {
    const context = await this.preferences.context(actor, childId);
    const cached = this.resultSets.get(resultSetId);
    requireCondition(
      cached &&
        cached.actorId === actor.account.account_id &&
        cached.childId === childId &&
        cached.expires > Date.now() &&
        cached.signature === this.signature(context),
      409,
      "RESULTS_STALE",
      "Run matching again before ranking these results",
    );
    // Refresh offering/approval metadata, but do not recompute travel or modify classifications.
    const current = await Promise.all(
      cached.results.map(async (r) =>
        r.centre.offering_source === "PROVIDER_ONLY"
          ? this.discovery.providerCandidate(
              await this.discovery.loadPlaceDetails(r.centre.place_id!),
            )
          : this.centres.byId(r.centre.centre_id),
      ),
    );
    requireCondition(
      current.every(
        (c, i) =>
          JSON.stringify(this.discovery.publicProjection(c)) ===
          JSON.stringify(cached.results[i]!.centre),
      ),
      409,
      "RESULTS_STALE",
      "Centre offerings changed; run matching again",
    );
    return {
      resultSetId,
      ...this.rankResults(
        cached.results,
        context.preferences.ranking_priorities,
      ),
    };
  }
}
