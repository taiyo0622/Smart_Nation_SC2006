import { randomUUID } from "node:crypto";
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
  constructor(
    private readonly preferences: PreferenceControl,
    private readonly centres: CentreRepository,
    private readonly discovery: DiscoveryControl,
    private readonly travel: TravelControl,
  ) {}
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
  /** Successively retains Sessions to ensure every condition holds for the SAME lesson. */
  async evaluateCandidate(
    context: SearchContext,
    centre: TuitionCentre,
    snapshot: PlacesSnapshot | null,
  ): Promise<MatchResult> {
    const p = context.preferences;
    const base: MatchResult = {
      centre: this.discovery.publicProjection(centre),
      snapshot,
      matches: false,
      failure: null,
      session: null,
      availability: null,
      travel: null,
      rating: snapshot?.rating ?? null,
      monthlyFee: centre.fee_per_month,
      effectiveMinutes: null,
    };
    const fail = (category: string, message: string) => ({
      ...base,
      failure: { category, message },
    });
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
        "Centre is outside the preferred regions",
      );
    if (centre.fee_per_month === null || centre.fee_per_month > p.budget)
      return fail(
        "OVER_BUDGET",
        centre.fee_per_month === null
          ? "Monthly fee is unavailable"
          : "Monthly fee exceeds the budget",
      );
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
  /** Missing values sort last; stable identifiers settle ties without changing verdicts. */
  rankResults(results: MatchResult[], ranking: Priority[]) {
    const compare = (a: MatchResult, b: MatchResult) => {
      for (const priority of ranking) {
        const field =
          priority === "TRAVEL_TIME"
            ? "effectiveMinutes"
            : priority === "RATING"
              ? "rating"
              : "monthlyFee";
        const av = a[field],
          bv = b[field];
        if (av === null && bv !== null) return 1;
        if (bv === null && av !== null) return -1;
        if (av !== null && bv !== null && av !== bv)
          return priority === "RATING" ? bv - av : av - bv;
      }
      return a.centre.centre_id.localeCompare(b.centre.centre_id);
    };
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
  private signature(context: SearchContext) {
    const {
      ranking_priorities: _ranking,
      updated_at: _updated,
      ...preferences
    } = context.preferences;
    return JSON.stringify({ child: context.child, preferences });
  }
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
