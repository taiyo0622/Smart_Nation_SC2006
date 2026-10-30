import { useEffect, useRef, useState, type ReactNode } from "react";
import { TimeInput } from "../components/TimeInput";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  CircleAlert,
  LocateFixed,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useChildren } from "../contexts/ChildContext";
import {
  usePreferences,
  type PreferenceDraft,
} from "../contexts/PreferenceContext";
import { regions, days, priorities, type Priority } from "../types";
import { label } from "../api";
import { EmptyState, Notice, PageHeading } from "../components/ui";
import { preferenceData } from "../../../src/domain/validation";
import { clockTime } from "../timeDisplay";
import "../styles.preferences.css";

const searchModes = ["PUBLIC_TRANSPORT", "CAR", "WALKING"] as const;
/** Rating needs Google Places (not configured), so it is not offered for sorting. */
const sortOptions = priorities.filter(
  (priority): priority is Exclude<Priority, "RATING"> => priority !== "RATING",
);
const sortCopy: Record<(typeof sortOptions)[number], [string, string]> = {
  MONTHLY_FEE: ["Fee", "Cheapest lessons first"],
  TRAVEL_TIME: ["Travel time", "Shortest journey first"],
};
const ordinal = (n: number) => ["1st", "2nd", "3rd"][n] ?? `${n + 1}th`;

function FieldError({ path }: { path: string }) {
  const { fieldErrors } = usePreferences();
  return fieldErrors[path] ? (
    <p className="field-error" id={`preference-error-${path}`}>
      {fieldErrors[path]}
    </p>
  ) : null;
}

/** One numbered step with a plain Required/Optional tag and its current state. */
function Step({
  id,
  number,
  title,
  required = false,
  state,
  action,
  children,
}: {
  id: string;
  number: number;
  title: string;
  required?: boolean;
  state?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="preference-section" aria-labelledby={`${id}-title`}>
      <header>
        <div className="preference-step-title">
          <span className="preference-step-number" aria-hidden="true">
            {number}
          </span>
          <div>
            <h2 id={`${id}-title`}>{title}</h2>
            <span className={`preference-tag ${required ? "required" : ""}`}>
              {required ? "Required" : "Optional"}
              {state && <> · {state}</>}
            </span>
          </div>
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

/** Hallmark · modern-minimal · workbench · existing app palette and typography.
 * Numbered steps; travel inputs (address, mode, departure per lesson time) live together.
 * Shared drafts, requests and persistence remain owned by PreferenceContext.
 */
export function PreferencesPage() {
  const { selected } = useChildren(),
    preferences = usePreferences(),
    navigate = useNavigate();
  const { draft, setDraft, busy } = preferences;
  const formRef = useRef<HTMLFormElement>(null);
  const [jumpRequest, setJumpRequest] = useState(0);
  const [focusDeparture, setFocusDeparture] = useState<number | null>(null);
  // After a blocked save, bring the first field needing an edit into view and focus it.
  useEffect(() => {
    if (!jumpRequest) return;
    const form = formRef.current;
    const target =
      form?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
      form?.querySelector<HTMLElement>(".field-error");
    if (!target) return;
    target.scrollIntoView?.({ behavior: "smooth", block: "center" });
    if (target.matches("input, select, button"))
      target.focus({ preventScroll: true });
  }, [jumpRequest]);
  useEffect(() => {
    if (focusDeparture === null) return;
    document
      .getElementById(`departure-${focusDeparture}`)
      ?.focus({ preventScroll: false });
    setFocusDeparture(null);
  }, [focusDeparture]);
  const errorProps = (path: string) => ({
    "aria-invalid": !!preferences.fieldErrors[path],
    "aria-describedby": preferences.fieldErrors[path]
      ? `preference-error-${path}`
      : undefined,
  });
  const changeSlot = (
    index: number,
    patch: Partial<PreferenceDraft["availabilitySlots"][number]>,
  ) =>
    setDraft({
      ...draft,
      availabilitySlots: draft.availabilitySlots.map((slot, i) =>
        i === index ? { ...slot, ...patch } : slot,
      ),
    });
  const addSlot = () =>
    setDraft({
      ...draft,
      availabilitySlots: [
        ...draft.availabilitySlots,
        { day: "TUESDAY", startTime: "16:00", endTime: "18:00" },
      ],
    });
  if (!selected)
    return (
      <EmptyState title="Choose a child first">
        <Link to="/children">Add or select a child profile</Link> to set their
        search preferences.
      </EmptyState>
    );
  const allRegions = draft.preferredRegions.length === regions.length;
  const ranking = (draft.rankingPriorities ?? []).filter(
    (priority): priority is (typeof sortOptions)[number] =>
      priority !== "RATING",
  );
  const setRanking = (next: (typeof sortOptions)[number][]) =>
    setDraft({ ...draft, rankingPriorities: next });
  const move = (index: number, by: -1 | 1) => {
    const next = [...ranking];
    [next[index], next[index + by]] = [next[index + by]!, next[index]!];
    setRanking(next);
  };
  // Live check so the save bar can say Save is blocked before anyone clicks it.
  const parsed = preferenceData.safeParse(draft);
  const blockers =
    (parsed.success ? 0 : parsed.error.issues.length) +
    (selected.subjects.includes(draft.subject) ? 0 : 1);
  const blocked = blockers > 0;
  const slotLabel = (slot: PreferenceDraft["availabilitySlots"][number]) =>
    slot.startTime === "00:00" && slot.endTime === "23:59"
      ? `${label(slot.day)} · any time`
      : `${label(slot.day)} · ${clockTime(slot.startTime)}–${clockTime(slot.endTime)}`;
  const missingDeparture =
    !!draft.origin &&
    (!draft.availabilitySlots.length ||
      draft.availabilitySlots.some((slot) => !slot.departureTime));

  return (
    <div className="preferences-workbench">
      <PageHeading
        eyebrow={`For ${selected.name} · ${selected.level}`}
        title="Search preferences"
        description="Pick a subject, then narrow down only what matters. Anything you skip includes every option."
      />
      {preferences.error && (
        <Notice kind="error">
          {preferences.error}
          {!preferences.loaded && (
            <button className="inline-button" onClick={preferences.retryLoad}>
              Retry loading preferences
            </button>
          )}
        </Notice>
      )}
      {preferences.message && <Notice>{preferences.message}</Notice>}
      <form
        ref={formRef}
        onSubmit={(event) => {
          event.preventDefault();
          const find =
            (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
              "value",
            ) === "find";
          void preferences.save().then((saved) => {
            if (saved && find) navigate("/results");
            else if (!saved) setJumpRequest((n) => n + 1);
          });
        }}
      >
        <fieldset
          className="preference-form"
          disabled={busy || !preferences.loaded}
          aria-busy={busy}
        >
          <div className="preference-workspace">
            <div className="preference-sections">
              <Step id="learning" number={1} title="Subject" required>
                <label>
                  Subject from {selected.name}'s profile
                  <select
                    value={draft.subject}
                    {...errorProps("subject")}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        subject: e.target.value as PreferenceDraft["subject"],
                      })
                    }
                  >
                    {selected.subjects.map((subject) => (
                      <option key={subject} value={subject}>
                        {label(subject)}
                      </option>
                    ))}
                  </select>
                </label>
                <FieldError path="subject" />
                <p className="fine-print">
                  Lessons use {selected.name}'s academic year, {selected.level}.
                  These search settings do not change their profile.
                </p>
              </Step>

              <Step
                id="budget"
                number={2}
                title="Budget"
                state={draft.budget === null ? "Any fee" : "Limit set"}
                action={
                  <label className="preference-enable">
                    <input
                      type="checkbox"
                      checked={draft.budget !== null}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          budget: e.target.checked
                            ? draft.budgetUnit === "MONTHLY"
                              ? 300
                              : 50
                            : null,
                        })
                      }
                    />
                    Set a limit
                  </label>
                }
              >
                {draft.budget === null ? (
                  <p className="preference-unrestricted">
                    Any fee <span>Include lessons regardless of price.</span>
                  </p>
                ) : (
                  <div className="field-pair">
                    <div>
                      <label>
                        {draft.budgetUnit === "MONTHLY"
                          ? "Legacy monthly budget · SGD"
                          : "Maximum hourly fee · SGD/hour"}
                        <input
                          type="number"
                          required
                          min={draft.budgetUnit === "MONTHLY" ? 50 : 1}
                          max={2000}
                          step={1}
                          value={draft.budget}
                          {...errorProps("budget")}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              budget: Number(e.target.value),
                            })
                          }
                        />
                      </label>
                      <FieldError path="budget" />
                    </div>
                    <div>
                      <label>
                        Budget unit
                        <select
                          value={draft.budgetUnit}
                          {...errorProps("budgetUnit")}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              budgetUnit: e.target.value as
                                "HOURLY" | "MONTHLY",
                            })
                          }
                        >
                          <option value="HOURLY">Per hour</option>
                          <option value="MONTHLY">
                            Per month (legacy listings only)
                          </option>
                        </select>
                      </label>
                      <FieldError path="budgetUnit" />
                    </div>
                  </div>
                )}
              </Step>

              <Step
                id="regions"
                number={3}
                title="Regions"
                state={allRegions ? "All Singapore" : "Narrowed"}
                action={
                  <button
                    type="button"
                    disabled={allRegions}
                    onClick={() =>
                      setDraft({ ...draft, preferredRegions: [...regions] })
                    }
                  >
                    All Singapore
                  </button>
                }
              >
                <p className="fine-print">
                  Keep all regions selected for a nationwide search, or untick
                  the ones you would not consider.
                </p>
                <fieldset {...errorProps("preferredRegions")}>
                  <legend className="sr-only">
                    Preferred official regions
                  </legend>
                  <div className="preference-region-list">
                    {regions.map((region) => (
                      <label
                        key={region}
                        className={`region-choice ${draft.preferredRegions.includes(region) ? "checked" : ""}`}
                      >
                        <input
                          type="checkbox"
                          checked={draft.preferredRegions.includes(region)}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              preferredRegions: e.target.checked
                                ? [...draft.preferredRegions, region]
                                : draft.preferredRegions.filter(
                                    (value) => value !== region,
                                  ),
                            })
                          }
                        />
                        {label(region)}
                      </label>
                    ))}
                  </div>
                  <FieldError path="preferredRegions" />
                </fieldset>
              </Step>

              <Step
                id="schedule"
                number={4}
                title="Lesson times"
                state={
                  draft.availabilitySlots.length
                    ? `${draft.availabilitySlots.length} weekly ${draft.availabilitySlots.length === 1 ? "time" : "times"}`
                    : "Any time"
                }
                action={
                  <button
                    type="button"
                    disabled={draft.availabilitySlots.length >= 50}
                    onClick={addSlot}
                  >
                    <Plus size={16} />
                    Add time slot
                  </button>
                }
              >
                {!draft.availabilitySlots.length && (
                  <p className="preference-unrestricted">
                    Any weekly time{" "}
                    <span>
                      Include lessons on any day and time (Singapore time).
                    </span>
                  </p>
                )}
                <fieldset {...errorProps("availabilitySlots")}>
                  <legend className="sr-only">
                    Acceptable weekly times · Singapore time
                  </legend>
                  {draft.availabilitySlots.map((slot, index) => (
                    <div className="preference-window" key={index}>
                      <div className="preference-window-heading">
                        <strong>Weekly time {index + 1}</strong>
                        <button
                          type="button"
                          aria-label={`Remove time slot ${index + 1}`}
                          onClick={() =>
                            setDraft({
                              ...draft,
                              availabilitySlots: draft.availabilitySlots.filter(
                                (_, i) => i !== index,
                              ),
                            })
                          }
                        >
                          <X size={16} />
                          <span>Remove</span>
                        </button>
                      </div>
                      <FieldError path={`availabilitySlots.${index}`} />
                      <div className="preference-time-fields">
                        <div>
                          <label>
                            Day
                            <select
                              value={slot.day}
                              {...errorProps(`availabilitySlots.${index}.day`)}
                              onChange={(e) =>
                                changeSlot(index, {
                                  day: e.target.value as typeof slot.day,
                                })
                              }
                            >
                              {days.map((day) => (
                                <option key={day} value={day}>
                                  {label(day)}
                                </option>
                              ))}
                            </select>
                          </label>
                          <FieldError path={`availabilitySlots.${index}.day`} />
                        </div>
                        <div>
                          <label>
                            Start
                            <TimeInput
                              aria-label="Start"
                              required
                              value={slot.startTime}
                              {...errorProps(
                                `availabilitySlots.${index}.startTime`,
                              )}
                              onChange={(e) =>
                                changeSlot(index, { startTime: e.target.value })
                              }
                            />
                          </label>
                          <FieldError
                            path={`availabilitySlots.${index}.startTime`}
                          />
                        </div>
                        <div>
                          <label>
                            End
                            <TimeInput
                              aria-label="End"
                              required
                              value={slot.endTime}
                              {...errorProps(
                                `availabilitySlots.${index}.endTime`,
                              )}
                              onChange={(e) =>
                                changeSlot(index, { endTime: e.target.value })
                              }
                            />
                          </label>
                          <FieldError
                            path={`availabilitySlots.${index}.endTime`}
                          />
                        </div>
                      </div>
                      <label className="preference-enable">
                        <input
                          type="checkbox"
                          checked={
                            slot.startTime === "00:00" &&
                            slot.endTime === "23:59"
                          }
                          onChange={(e) =>
                            changeSlot(
                              index,
                              e.target.checked
                                ? { startTime: "00:00", endTime: "23:59" }
                                : { startTime: "16:00", endTime: "18:00" },
                            )
                          }
                        />
                        Any lesson time on this day
                      </label>
                    </div>
                  ))}
                  {!!draft.availabilitySlots.length && (
                    <p className="fine-print">
                      Lessons must fit within one of these times. Times on the
                      same day must not overlap. Remove them all to search any
                      weekly time.
                      {draft.origin &&
                        " Departure times for travel are set in step 5."}
                    </p>
                  )}
                  <FieldError path="availabilitySlots" />
                </fieldset>
              </Step>

              <Step
                id="travel"
                number={5}
                title="Travel"
                state={draft.origin ? "On" : "Off"}
              >
                <p className="fine-print">
                  Add a starting address to only show lessons within a 60-minute
                  journey, and to sort by travel time. Your device location is
                  used only if you choose it.
                </p>
                <label>
                  Starting address
                  <input
                    maxLength={160}
                    placeholder="Singapore address or postal code"
                    {...errorProps("origin")}
                    value={
                      preferences.originQuery === draft.origin?.address
                        ? preferences.originLabel(
                            preferences.originQuery,
                            draft.origin.latitude,
                            draft.origin.longitude,
                          )
                        : preferences.originQuery
                    }
                    onChange={(e) => preferences.setOriginQuery(e.target.value)}
                  />
                </label>
                <div className="preference-actions">
                  <button
                    type="button"
                    disabled={preferences.originQuery.trim().length < 2}
                    onClick={() => void preferences.lookupOrigin()}
                  >
                    <Search size={16} />
                    Find origin with OneMap
                  </button>
                  <button type="button" onClick={preferences.useCurrentOrigin}>
                    <LocateFixed size={16} />
                    Use current location as origin
                  </button>
                  {(draft.origin || preferences.originQuery) && (
                    <button type="button" onClick={preferences.removeOrigin}>
                      Clear origin
                    </button>
                  )}
                </div>
                {[
                  "origin",
                  "origin.address",
                  "origin.latitude",
                  "origin.longitude",
                ].map((path) => (
                  <FieldError key={path} path={path} />
                ))}
                <div className="address-options">
                  {preferences.originResults.map((address, index) => (
                    <button
                      type="button"
                      key={index}
                      onClick={() => preferences.chooseOrigin(address)}
                    >
                      {address.address}
                    </button>
                  ))}
                </div>
                {draft.origin ? (
                  <>
                    <div className="preference-selected-origin">
                      <span className="preference-kicker">Starting from</span>
                      <p>
                        {preferences.originLabel(
                          draft.origin.address,
                          draft.origin.latitude,
                          draft.origin.longitude,
                        )}
                      </p>
                    </div>
                    <label>
                      How will they travel?
                      <select
                        value={draft.primaryTransportMode}
                        {...errorProps("primaryTransportMode")}
                        onChange={(e) => {
                          const mode = e.target
                            .value as PreferenceDraft["primaryTransportMode"];
                          setDraft({
                            ...draft,
                            primaryTransportMode: mode,
                            comparisonModes: draft.comparisonModes.includes(
                              mode,
                            )
                              ? draft.comparisonModes
                              : [...draft.comparisonModes, mode],
                          });
                        }}
                      >
                        {searchModes.map((mode) => (
                          <option key={mode} value={mode}>
                            {mode === "PUBLIC_TRANSPORT"
                              ? "Public Transport (bus + train)"
                              : label(mode)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <FieldError path="primaryTransportMode" />

                    <div
                      className={`preference-departures ${missingDeparture ? "needs-input" : ""}`}
                    >
                      <h3>When can they leave?</h3>
                      <p className="fine-print">
                        Journeys are planned from this time for each lesson
                        time. Required while travel is on.
                      </p>
                      {draft.availabilitySlots.length ? (
                        draft.availabilitySlots.map((slot, index) => (
                          <div className="preference-departure-row" key={index}>
                            <label htmlFor={`departure-${index}`}>
                              {slotLabel(slot)}
                            </label>
                            <div>
                              <TimeInput
                                id={`departure-${index}`}
                                aria-label={`Leave at · ${slotLabel(slot)}`}
                                aria-required
                                value={slot.departureTime ?? ""}
                                {...errorProps(
                                  `availabilitySlots.${index}.departureTime`,
                                )}
                                onChange={(e) =>
                                  changeSlot(index, {
                                    departureTime: e.target.value || null,
                                  })
                                }
                              />
                              <FieldError
                                path={`availabilitySlots.${index}.departureTime`}
                              />
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="preference-departure-empty">
                          <p>
                            Travel needs at least one lesson time to plan
                            around.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              addSlot();
                              setFocusDeparture(0);
                            }}
                          >
                            <Plus size={16} />
                            Add a lesson time
                          </button>
                        </div>
                      )}
                    </div>
                    <p className="fine-print">
                      Public Transport includes bus and train connections using
                      planned timings. Car and Walking are approximate. These
                      estimates do not use live vehicle arrivals. Clear the
                      address and save to turn travel checks off.
                    </p>
                  </>
                ) : (
                  <p className="preference-unrestricted">
                    No travel filter{" "}
                    <span>
                      Journey checks and travel-time sorting are off. Looking up
                      an address does not select it.
                    </span>
                  </p>
                )}
                <FieldError path="comparisonModes" />
              </Step>

              <Step id="ranking" number={6} title="Sort results" required>
                <fieldset {...errorProps("rankingPriorities")}>
                  <legend className="sr-only">Sort order</legend>
                  <ol className="preference-rank-list">
                    {ranking.map((priority, index) => (
                      <li key={priority}>
                        <span className="preference-rank-badge">
                          {ordinal(index)}
                        </span>
                        <div className="preference-rank-copy">
                          <strong>{sortCopy[priority][0]}</strong>
                          <span>{sortCopy[priority][1]}</span>
                        </div>
                        <div className="preference-rank-tools">
                          <button
                            type="button"
                            aria-label={`Move ${sortCopy[priority][0]} up`}
                            disabled={index === 0}
                            onClick={() => move(index, -1)}
                          >
                            <ArrowUp size={16} />
                          </button>
                          <button
                            type="button"
                            aria-label={`Move ${sortCopy[priority][0]} down`}
                            disabled={index === ranking.length - 1}
                            onClick={() => move(index, 1)}
                          >
                            <ArrowDown size={16} />
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${sortCopy[priority][0]}`}
                            disabled={ranking.length === 1}
                            onClick={() =>
                              setRanking(ranking.filter((p) => p !== priority))
                            }
                          >
                            <X size={16} />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ol>
                  {sortOptions.some((option) => !ranking.includes(option)) && (
                    <div className="preference-rank-add">
                      <span>Then sort by</span>
                      {sortOptions
                        .filter((option) => !ranking.includes(option))
                        .map((option) => (
                          <button
                            type="button"
                            key={option}
                            disabled={option === "TRAVEL_TIME" && !draft.origin}
                            onClick={() => setRanking([...ranking, option])}
                          >
                            <Plus size={14} />
                            {sortCopy[option][0]}
                          </button>
                        ))}
                      {!draft.origin && !ranking.includes("TRAVEL_TIME") && (
                        <span className="fine-print">
                          Add a starting address in step 5 to sort by travel
                          time.
                        </span>
                      )}
                    </div>
                  )}
                  <FieldError path="rankingPriorities" />
                  <p className="fine-print">
                    Results follow the 1st choice; the 2nd only decides between
                    lessons that tie. Sorting never hides a lesson.
                  </p>
                </fieldset>
              </Step>
            </div>
            <aside
              className="preference-summary"
              aria-label="Your search summary"
            >
              <span className="preference-kicker">Your search</span>
              <h2>{label(draft.subject)}</h2>
              <p>
                {selected.name} · {selected.level}
              </p>
              <dl>
                <div>
                  <dt>Budget</dt>
                  <dd>
                    {draft.budget === null
                      ? "Any fee"
                      : `Up to S$${draft.budget}/${draft.budgetUnit === "MONTHLY" ? "month" : "hour"}`}
                  </dd>
                </div>
                <div>
                  <dt>Location</dt>
                  <dd>
                    {allRegions
                      ? "All Singapore"
                      : draft.preferredRegions.map(label).join(", ") ||
                        "Choose a region"}
                  </dd>
                </div>
                <div>
                  <dt>Schedule</dt>
                  <dd>
                    {draft.availabilitySlots.length
                      ? `${draft.availabilitySlots.length} weekly ${draft.availabilitySlots.length === 1 ? "window" : "windows"}`
                      : "Any weekly time"}
                  </dd>
                </div>
                <div>
                  <dt>Travel</dt>
                  <dd>
                    {draft.origin
                      ? label(draft.primaryTransportMode)
                      : "No travel filter"}
                  </dd>
                </div>
                <div>
                  <dt>Sort by</dt>
                  <dd>{ranking.map((p) => sortCopy[p][0]).join(", then ")}</dd>
                </div>
              </dl>
              <p className="fine-print">
                Only saved settings are used to find matches. You can change
                these at any time.
              </p>
            </aside>
          </div>
          <div
            className={`save-bar preference-save-bar ${blocked ? "is-blocked" : ""}`}
          >
            <span role="status" className="preference-save-status">
              {busy ? (
                "Saving or loading…"
              ) : blocked ? (
                <>
                  <CircleAlert size={16} aria-hidden="true" />
                  {blockers === 1
                    ? "1 thing to fix before you can save"
                    : `${blockers} things to fix before you can save`}
                  <button
                    type="button"
                    className="inline-button"
                    onClick={() =>
                      void preferences
                        .save()
                        .then(() => setJumpRequest((n) => n + 1))
                    }
                  >
                    Show me
                  </button>
                </>
              ) : preferences.dirty ? (
                "Unsaved changes"
              ) : (
                "Preferences for your selected child"
              )}
            </span>
            <div className="preference-actions">
              <button
                type="button"
                onClick={() => {
                  preferences.discard();
                  navigate(-1);
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                aria-disabled={blocked}
                title={blocked ? "Fix the highlighted fields first" : undefined}
              >
                Save preferences
              </button>
              <button
                type="submit"
                className="primary"
                name="intent"
                value="find"
                aria-disabled={blocked}
                title={blocked ? "Fix the highlighted fields first" : undefined}
              >
                Save & find matches →
              </button>
            </div>
          </div>
        </fieldset>
      </form>
    </div>
  );
}
