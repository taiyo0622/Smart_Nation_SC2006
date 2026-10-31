import { randomUUID } from "node:crypto";
import { AppError } from "../domain/errors.js";
import { sessionOffering } from "../domain/pricing.js";
import type {
  ActorContext,
  FailureReason,
  MatchResult,
  PlacesSnapshot,
  Priority,
  SearchContext,
  Session,
  TuitionCentre,
} from "../domain/types.js";
import type { CentreRepository } from "../repositories/CentreRepository.js";
import type { DiscoveryControl } from "./DiscoveryControl.js";
import type { PreferenceControl } from "./PreferenceControl.js";
import type { TravelControl } from "./TravelControl.js";

type Ranked = MatchResult[];
type SearchResult = {
  resultSetId: string;
  candidateScope: "SINGAPORE_PUBLIC_CENTRES";
  rankingPriorities: Priority[];
  matches: Ranked;
  nonMatches: Ranked;
  counts: { matches: number; nonMatches: number };
  suggestion: string | null;
};
type Cached = {
  createdAt: number;
  actorId: string;
  childId: string;
  eligibility: string;
  catalogue: string;
  results: MatchResult[];
};

const stable = (value: unknown): string => {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  return `{${Object.entries(value as Record<string, unknown>)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, item]) => `${JSON.stringify(key)}:${stable(item)}`)
    .join(",")}}`;
};

export class MatchingControl {
  private readonly cache = new Map<string, Cached>();
  private readonly ttl = 600_000;
  private readonly capacity = 1000;

  constructor(
    private readonly preferences: PreferenceControl,
    private readonly centres: CentreRepository,
    private readonly discovery: DiscoveryControl,
    private readonly travel: TravelControl,
  ) {}

  async evaluateCandidate(
    context: SearchContext,
    centre: TuitionCentre,
    snapshot: PlacesSnapshot | null,
  ): Promise<MatchResult> {
    const prefs = context.preferences;
    const academic = centre.sessions.filter(
      (session) =>
        session.level === context.child.level &&
        session.subject === prefs.subject,
    );
    const timed = prefs.slots.length
      ? centre.sessions.filter((session) =>
          prefs.slots.some(
            (slot) =>
              slot.day === session.day &&
              session.start_time >= slot.start_time &&
              session.end_time <= slot.end_time,
          ),
        )
      : centre.sessions;
    const academicTimed = timed.filter(
      (session) =>
        session.level === context.child.level &&
        session.subject === prefs.subject,
    );
    const representative = (academicTimed.length ? academicTimed : academic)
      .slice()
      .sort(
        (a, b) =>
          a.day.localeCompare(b.day) ||
          a.start_time.localeCompare(b.start_time) ||
          a.session_id.localeCompare(b.session_id),
      )[0] ?? null;
    const base = (failure: FailureReason | null, session = representative) => ({
      centre,
      snapshot,
      matches: !failure,
      failure,
      session,
      availability: session && prefs.slots.length
        ? prefs.slots.find(
            (slot) =>
              slot.day === session.day &&
              session.start_time >= slot.start_time &&
              session.end_time <= slot.end_time,
          ) ?? null
        : null,
      travel: null,
      rating: snapshot?.rating ?? null,
      monthlyFee: centre.fee_per_month,
      effectiveMinutes: null,
    });

    if (!timed.length)
      return base({ category: "TIME_SLOT_UNAVAILABLE", message: "No lesson fits the selected times" });
    if (!timed.some((s) => s.level === context.child.level))
      return base({ category: "LEVEL_NOT_OFFERED", message: "No lesson offers the child’s level" });
    if (!academicTimed.length)
      return base({ category: "SUBJECT_NOT_OFFERED", message: "No lesson offers the selected subject" });
    if (prefs.preferred_regions.length && !prefs.preferred_regions.includes(centre.region ?? ""))
      return base({ category: "REGION_NOT_PREFERRED", message: "Centre region is not preferred" });

    const hourly = prefs.budget_unit === "HOURLY";
    const feeFor = (lesson: Session) =>
      hourly ? sessionOffering(centre, lesson)?.hourlyRate ?? null : centre.fee_per_month;
    const affordable = (lesson: Session) => {
      const value = feeFor(lesson);
      return prefs.budget === null || (value !== null && value <= prefs.budget);
    };
    let session =
      academicTimed.slice().sort(this.sessionOrder).find(affordable) ??
      representative!;
    let offering = sessionOffering(centre, session);
    let fee = feeFor(session);
    const feeUnit = hourly ? "HOURLY" : "MONTHLY";
    const feeFailure =
      prefs.budget !== null &&
      (fee === null || fee > prefs.budget)
        ? {
            category: "OVER_BUDGET",
            message: hourly
              ? "Lesson has no published hourly rate within budget"
              : centre.offerings?.length
                ? "Matching hourly offerings cannot be compared with a monthly budget unit"
                : "Centre fee exceeds the selected budget",
          }
        : null;
    if (feeFailure) return { ...base(feeFailure, session), fee, feeUnit, feeComments: offering?.feeComments ?? null };

    let travelEstimate = null;
    if (prefs.origin_address) {
      const travelCandidates = academicTimed.filter(affordable);
      const estimates = await Promise.all(
        travelCandidates.map(async (lesson) => ({
          lesson,
          estimate: await this.travel.computeTravel(
            prefs,
            centre,
            lesson,
            prefs.primary_transport_mode,
          ),
        })),
      );
      const selected = estimates
        .filter(({ estimate }) => estimate?.effectiveMinutes !== null && estimate?.effectiveMinutes !== undefined)
        .sort(
          (a, b) =>
            a.estimate!.effectiveMinutes! - b.estimate!.effectiveMinutes! ||
            a.lesson.start_time.localeCompare(b.lesson.start_time) ||
            a.lesson.session_id.localeCompare(b.lesson.session_id),
        )[0];
      const chosen = selected ?? estimates[0];
      if (chosen) {
        travelEstimate = chosen.estimate;
        session = chosen.lesson;
        offering = sessionOffering(centre, session);
        fee = feeFor(session);
      }
      if (!travelEstimate || !travelEstimate.available || travelEstimate.effectiveMinutes === null)
        return {
          ...base(
            {
              category: "TRAVEL_TIME_UNAVAILABLE",
              message: "Travel time is unavailable for this lesson",
            },
            session,
          ),
          travel: travelEstimate,
          fee,
          feeUnit,
          feeComments: offering?.feeComments ?? null,
        };
      if (travelEstimate.effectiveMinutes > 60)
        return {
          ...base(
            {
              category: "TRAVEL_TIME_EXCEEDED",
              message: "Travel time exceeds the maximum",
              minutesOver: Math.ceil(travelEstimate.effectiveMinutes - 60),
            },
            session,
          ),
          travel: travelEstimate,
          effectiveMinutes: travelEstimate.effectiveMinutes,
          fee,
          feeUnit,
          feeComments: offering?.feeComments ?? null,
        };
    }
    return {
      ...base(null, session),
      travel: travelEstimate,
      effectiveMinutes: travelEstimate?.effectiveMinutes ?? null,
      fee,
      feeUnit,
      feeComments: offering?.feeComments ?? null,
    };
  }

  compatibleSessions(context: SearchContext, centre: TuitionCentre): Session[] {
    return centre.sessions.filter(
      (session) =>
        session.subject === context.preferences.subject &&
        session.level === context.child.level,
    );
  }

  private readonly sessionOrder = (a: Session, b: Session) =>
    a.day.localeCompare(b.day) ||
    a.start_time.localeCompare(b.start_time) ||
    a.session_id.localeCompare(b.session_id);

  async evaluateCentres(context: SearchContext, centres: TuitionCentre[]) {
    const output: MatchResult[] = [];
    for (let i = 0; i < centres.length; i += 20) {
      const batch = centres.slice(i, i + 20);
      output.push(
        ...(await Promise.all(
          batch.map(async (centre) => {
            const resolved = await this.discovery.resolveRegion(centre);
            const snapshot = await this.discovery.snapshot(resolved);
            return this.evaluateCandidate(
              context,
              this.discovery.publicProjection(resolved),
              snapshot,
            );
          }),
        )),
      );
    }
    return output;
  }

  rankResults(results: MatchResult[], priorities: Priority[]) {
    const compare = (a: MatchResult, b: MatchResult) => {
      for (const priority of priorities) {
        const av =
          priority === "RATING"
            ? a.rating
            : priority === "TRAVEL_TIME"
              ? a.effectiveMinutes
              : a.fee ?? a.monthlyFee;
        const bv =
          priority === "RATING"
            ? b.rating
            : priority === "TRAVEL_TIME"
              ? b.effectiveMinutes
              : b.fee ?? b.monthlyFee;
        if (av === bv) continue;
        if (av === null || av === undefined) return 1;
        if (bv === null || bv === undefined) return -1;
        return priority === "RATING" ? bv - av : av - bv;
      }
      return a.centre.centre_id.localeCompare(b.centre.centre_id);
    };
    const matches = results.filter((result) => result.matches).slice().sort(compare);
    const nonMatches = results.filter((result) => !result.matches).slice().sort(compare);
    return {
      matches,
      nonMatches,
      counts: { matches: matches.length, nonMatches: nonMatches.length },
      suggestion: results.length ? null : "Try broadening your subject, area, time or budget filters.",
    };
  }

  async findMatches(
    actor: ActorContext,
    childId: string,
    _filter?: Record<string, unknown>,
  ): Promise<SearchResult> {
    const context = await this.preferences.context(actor, childId);
    const catalogue = await this.centres.publicCentres();
    const results = await this.evaluateCentres(context, catalogue);
    const resultSetId = randomUUID();
    this.cache.set(resultSetId, {
      createdAt: Date.now(),
      actorId: actor.account.account_id,
      childId,
      eligibility: stable({ ...context.preferences, ranking_priorities: undefined, updated_at: undefined }),
      catalogue: stable(catalogue),
      results,
    });
    while (this.cache.size > this.capacity) this.cache.delete(this.cache.keys().next().value!);
    return this.format(resultSetId, results, context.preferences.ranking_priorities);
  }

  async reapplyRanking(
    actor: ActorContext,
    childId: string,
    resultSetId: string,
  ): Promise<SearchResult> {
    const cached = this.cache.get(resultSetId);
    const context = await this.preferences.context(actor, childId);
    const catalogue = await this.centres.publicCentres();
    if (
      !cached ||
      cached.createdAt + this.ttl <= Date.now() ||
      cached.actorId !== actor.account.account_id ||
      cached.childId !== childId ||
      cached.eligibility !== stable({ ...context.preferences, ranking_priorities: undefined, updated_at: undefined }) ||
      cached.catalogue !== stable(catalogue)
    )
      throw new AppError(409, "RESULTS_STALE", "Matching results are stale");
    return this.format(resultSetId, cached.results, context.preferences.ranking_priorities);
  }

  private format(
    resultSetId: string,
    results: MatchResult[],
    priorities: Priority[],
  ): SearchResult {
    return {
      resultSetId,
      candidateScope: "SINGAPORE_PUBLIC_CENTRES",
      rankingPriorities: priorities,
      ...this.rankResults(results, priorities),
    };
  }
}
