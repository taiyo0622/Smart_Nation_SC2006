import { MAX_EFFECTIVE_TRAVEL_MINUTES } from "../domain/travelPolicy.js";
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
/** Singapore wall-clock time for an instant, e.g. "4:55 PM". */
function singaporeClock(iso: string | undefined) {
  if (!iso) return "an unknown time";
  const local = new Date(Date.parse(iso) + 8 * 3600000);
  const hours = local.getUTCHours();
  return `${hours % 12 || 12}:${String(local.getUTCMinutes()).padStart(2, "0")} ${hours >= 12 ? "PM" : "AM"}`;
}
/** Plain-language reason a lesson cannot be reached from when the child is free. */
function lateArrivalMessage(session: Session, travel: TravelEstimate) {
  const [hours, minutes] = session.start_time.split(":").map(Number);
  const start = `${hours! % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours! >= 12 ? "PM" : "AM"}`;
  const journey = Math.ceil(travel.providerMinutes ?? travel.minutes ?? 0);
  const lead = `Free from ${singaporeClock(travel.freeFrom ?? travel.readyAt)}, but the journey takes about ${journey} min, so they would arrive at ${singaporeClock(travel.estimatedArrivalTime)}`;
  const early = Math.floor(
    (Date.parse(travel.arrivalTime) -
      Date.parse(travel.estimatedArrivalTime ?? travel.arrivalTime)) /
      60000,
  );
  // Arriving before the start can still fail: the safety allowance must be left spare.
  if (travel.estimatedArrivalTime && early >= 0)
    return `${lead}, ${early < 1 ? "less than a minute" : `only ${early} min`} before the ${start} start. We allow ${travel.bufferMinutes} min to spare.`;
  return `${lead}, after the ${start} start.`;
}

export class MatchingControl {
  private readonly resultSets = new Map<
    string,
    {
      actorId: string;
      childId: string;
      signature: string;
      results: MatchResult[];
      centreSignatures: string[];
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
    let sessions = centre.sessions.filter(
      (s) =>
        !p.slots.length ||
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
    if (
      p.preferred_regions.length < 5 &&
      (!centre.region || !p.preferred_regions.includes(centre.region))
    )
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
      return p.budget === null || (fee !== null && fee <= p.budget);
    });
    if (!sessions.length)
      return fail(
        "OVER_BUDGET",
        base.fee === null
          ? `${feeUnit === "HOURLY" ? "Hourly" : "Monthly"} fee is unavailable; check the saved budget unit`
          : `${feeUnit === "HOURLY" ? "Hourly" : "Monthly"} fee exceeds the budget`,
      );
    const weekly = (s: Session) =>
      days.indexOf(s.day as (typeof days)[number]) * 1440 +
      Number(s.start_time.slice(0, 2)) * 60 +
      Number(s.start_time.slice(3, 5));
    const lessonContext = (session: Session) => ({
      session,
      fee: sessionFee(session),
      feeComments:
        feeUnit === "HOURLY"
          ? (sessionOffering(centre, session)?.feeComments ?? null)
          : null,
      availability:
        p.slots.find(
          (a) =>
            a.day === session.day &&
            session.start_time >= a.start_time &&
            session.end_time <= a.end_time,
        ) ?? null,
    });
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
        (c) =>
          c.travel!.effectiveMinutes! <= MAX_EFFECTIVE_TRAVEL_MINUTES &&
          c.travel!.arrivalFeasible !== false,
      );
      if (!feasible.length) {
        if (!available.length) {
          const representative = [...candidates].sort(
            (a, b) =>
              weekly(a.session) - weekly(b.session) ||
              a.session.session_id.localeCompare(b.session.session_id),
          )[0]!;
          return {
            ...fail(
              "TRAVEL_TIME_UNAVAILABLE",
              "Primary-mode journey information is unavailable",
            ),
            ...lessonContext(representative.session),
            travel: representative.travel,
          };
        }
        const withinLimit = available.filter(
          (c) => c.travel!.effectiveMinutes! <= MAX_EFFECTIVE_TRAVEL_MINUTES,
        );
        if (
          withinLimit.length &&
          withinLimit.every((c) => c.travel!.arrivalFeasible === false)
        ) {
          const late = withinLimit.sort(
            (a, b) =>
              Date.parse(a.travel!.estimatedArrivalTime!) -
              Date.parse(b.travel!.estimatedArrivalTime!),
          )[0]!;
          return {
            ...base,
            ...lessonContext(late.session),
            travel: late.travel,
            effectiveMinutes: late.travel!.effectiveMinutes,
            failure: {
              category: "TRAVEL_TIME_EXCEEDED",
              late: true,
              message: lateArrivalMessage(late.session, late.travel!),
            },
          };
        }
        const best = available.sort(
          (a, b) => a.travel!.effectiveMinutes! - b.travel!.effectiveMinutes!,
        )[0]!;
        const minutesOver = Math.ceil(
          best.travel!.effectiveMinutes! - MAX_EFFECTIVE_TRAVEL_MINUTES,
        );
        return {
          ...base,
          ...lessonContext(best.session),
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
      ...lessonContext(chosen.session),
      travel: chosen.travel,
      effectiveMinutes: chosen.travel?.effectiveMinutes ?? null,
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
    _filter?: SearchFilter,
  ) {
    const context = await this.preferences.context(actor, childId);
    // Personalised matching is nationwide; public map/device location never selects candidates.
    const centres = await this.centres.publicCentres();
    const results = await this.evaluateCentres(context, centres);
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
      centreSignatures: centres.map((c) => this.centreSignature(c)),
      expires: Date.now() + 10 * 60000,
    });
    return {
      resultSetId,
      child: context.child,
      preferences: context.preferences,
      candidateScope: "SINGAPORE_PUBLIC_CENTRES" as const,
      providerState: centres.some(
        (c) =>
          c.place_id &&
          !results.find((r) => r.centre.centre_id === c.centre_id)?.snapshot,
      )
        ? "UNAVAILABLE"
        : "AVAILABLE",
      ...this.rankResults(results, context.preferences.ranking_priorities),
    };
  }

  private centreSignature(centre: TuitionCentre) {
    const {
      planningArea: _area,
      regionState: _state,
      ...persistent
    } = this.discovery.publicProjection(centre);
    return JSON.stringify(persistent);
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
    // Compare raw persistent projections with raw signatures; OneMap enrichment is transient.
    const current = await this.centres.publicCentres();
    const expected = [...cached.centreSignatures].sort();
    requireCondition(
      current.length === expected.length &&
        current
          .map((c) => this.centreSignature(c))
          .sort()
          .every((signature, i) => signature === expected[i]),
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
