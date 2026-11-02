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
import { ChildSwitcher } from "../components/SearchProfileBar";
import {
  usePreferences,
  type PreferenceDraft,
} from "../contexts/PreferenceContext";
import { regions, days, priorities, type Priority } from "../types";
import { label } from "../api";
import { EmptyState, Notice, PageHeading } from "../components/ui";
import { preferenceData } from "../../../src/domain/validation";
import "../styles.preferences.css";

const searchModes = ["PUBLIC_TRANSPORT", "CAR", "WALKING"] as const;
/** Only supported priorities are offered; legacy RATING values are discarded. */
const sortOptions = priorities.filter(
  (priority): priority is Priority => (priority as string) !== "RATING",
);
const sortCopy: Record<(typeof sortOptions)[number], [string, string]> = {
  MONTHLY_FEE: ["Fee", "Cheapest lessons first"],
  TRAVEL_TIME: ["Travel time", "Shortest journey first"],
};
const ordinal = (n: number) => ["1st", "2nd", "3rd"][n] ?? `${n + 1}th`;

type Slot = PreferenceDraft["availabilitySlots"][number];
type Day = Slot["day"];
interface NewFreeTime {
  days: Day[];
  startTime: string;
  endTime: string;
}
const newFreeTime = (): NewFreeTime => ({
  days: [],
  startTime: "15:00",
  endTime: "19:00",
});
const isFullDay = (slot: { startTime: string; endTime: string }) =>
  slot.startTime === "00:00" && slot.endTime === "23:59";
/** Seven full-day windows (saved by an earlier version of this page) also mean any day. */
function isAnyDay(slots: Slot[]) {
  return (
    slots.length === days.length &&
    days.every((day) =>
      slots.some((slot) => slot.day === day && isFullDay(slot)),
    )
  );
}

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
 * Numbered steps; departure times are worked out by the server, never entered.
 * Shared drafts, requests and persistence remain owned by PreferenceContext.
 */
export function PreferencesPage() {
  const { selected } = useChildren(),
    preferences = usePreferences(),
    navigate = useNavigate();
  const { draft, setDraft, busy } = preferences;
  const formRef = useRef<HTMLFormElement>(null);
  const [jumpRequest, setJumpRequest] = useState(0);
  // "Specific days" with nothing added yet saves the same as "any day", so the
  // choice is remembered here until days are added.
  const [wantsSpecific, setWantsSpecific] = useState(false);
  const [adding, setAdding] = useState<NewFreeTime | null>(null);
  useEffect(() => {
    setWantsSpecific(false);
    setAdding(null);
  }, [selected?.child_id]);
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
      (priority as string) !== "RATING",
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
  const slots = draft.availabilitySlots;
  const anyDay = !wantsSpecific && (!slots.length || isAnyDay(slots));
  const chooseAny = () => {
    setWantsSpecific(false);
    setAdding(null);
    if (slots.length) setDraft({ ...draft, availabilitySlots: [] });
  };
  const chooseSpecific = () => {
    setWantsSpecific(true);
    if (anyDay && slots.length) setDraft({ ...draft, availabilitySlots: [] });
    setAdding((current) => current ?? newFreeTime());
  };
  const addFreeTime = () => {
    if (!adding?.days.length) return;
    setDraft({
      ...draft,
      availabilitySlots: [
        ...slots,
        ...days
          .filter((day) => adding.days.includes(day))
          .map((day) => ({
            day,
            startTime: adding.startTime,
            endTime: adding.endTime,
          })),
      ],
    });
    setAdding(null);
    setWantsSpecific(true);
  };
  const addingValid = !!adding && adding.endTime > adding.startTime;

  return (
    <div className="preferences-workbench">
      <PageHeading
        eyebrow="Used for Results and saved journeys"
        title="Search preferences"
        description="Pick a subject, then narrow down only what matters. Anything you skip includes every option."
        action={<ChildSwitcher label="Editing for" />}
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
                required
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
                required
                title={`When is ${selected.name} free?`}
                state={
                  anyDay
                    ? "Any day"
                    : slots.length
                      ? `${slots.length} free ${slots.length === 1 ? "time" : "times"}`
                      : "No days added yet"
                }
              >
                <fieldset className="preference-mode">
                  <legend className="sr-only">
                    When is {selected.name} free
                  </legend>
                  <label
                    className={`preference-mode-choice ${anyDay ? "checked" : ""}`}
                  >
                    <input
                      type="radio"
                      name="free-time-mode"
                      aria-label="Any day, any time"
                      checked={anyDay}
                      onChange={chooseAny}
                    />
                    <span>
                      <strong>Any day, any time</strong>
                      <span>Include lessons whenever they run.</span>
                    </span>
                  </label>
                  <label
                    className={`preference-mode-choice ${anyDay ? "" : "checked"}`}
                  >
                    <input
                      type="radio"
                      name="free-time-mode"
                      aria-label="Specific days and times"
                      checked={!anyDay}
                      onChange={chooseSpecific}
                    />
                    <span>
                      <strong>Specific days and times</strong>
                      <span>
                        Only lessons that fit completely inside a time you add.
                      </span>
                    </span>
                  </label>
                </fieldset>
                {!anyDay && (
                  <fieldset {...errorProps("availabilitySlots")}>
                    <legend className="sr-only">
                      Acceptable weekly times · Singapore time
                    </legend>
                    {draft.availabilitySlots.map((slot, index) => (
                      <div className="preference-window" key={index}>
                        <div className="preference-window-heading">
                          <strong>Free time {index + 1}</strong>
                          <button
                            type="button"
                            aria-label={`Remove time slot ${index + 1}`}
                            onClick={() =>
                              setDraft({
                                ...draft,
                                availabilitySlots:
                                  draft.availabilitySlots.filter(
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
                                {...errorProps(
                                  `availabilitySlots.${index}.day`,
                                )}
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
                            <FieldError
                              path={`availabilitySlots.${index}.day`}
                            />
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
                                  changeSlot(index, {
                                    startTime: e.target.value,
                                  })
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
                    {adding ? (
                      <div
                        className="preference-add-free"
                        role="group"
                        aria-label="New free time"
                      >
                        <h3>Add free time</h3>
                        <fieldset>
                          <legend>Which days?</legend>
                          <div className="preference-day-picks">
                            {days.map((day) => {
                              const picked = adding.days.includes(day);
                              return (
                                <label
                                  key={day}
                                  className={`preference-day-choice ${picked ? "checked" : ""}`}
                                >
                                  <input
                                    type="checkbox"
                                    aria-label={label(day)}
                                    checked={picked}
                                    onChange={(e) =>
                                      setAdding({
                                        ...adding,
                                        days: e.target.checked
                                          ? [...adding.days, day]
                                          : adding.days.filter(
                                              (d) => d !== day,
                                            ),
                                      })
                                    }
                                  />
                                  {label(day).slice(0, 3)}
                                </label>
                              );
                            })}
                          </div>
                        </fieldset>
                        <label className="preference-enable">
                          <input
                            type="checkbox"
                            checked={isFullDay(adding)}
                            onChange={(e) =>
                              setAdding({
                                ...adding,
                                ...(e.target.checked
                                  ? { startTime: "00:00", endTime: "23:59" }
                                  : { startTime: "15:00", endTime: "19:00" }),
                              })
                            }
                          />
                          Any time on these days
                        </label>
                        {!isFullDay(adding) && (
                          <div className="field-pair">
                            <div>
                              <label>
                                Free from
                                <TimeInput
                                  aria-label="Free from"
                                  value={adding.startTime}
                                  onChange={(e) =>
                                    setAdding({
                                      ...adding,
                                      startTime: e.target.value,
                                    })
                                  }
                                />
                              </label>
                            </div>
                            <div>
                              <label>
                                Until
                                <TimeInput
                                  aria-label="Until"
                                  value={adding.endTime}
                                  onChange={(e) =>
                                    setAdding({
                                      ...adding,
                                      endTime: e.target.value,
                                    })
                                  }
                                />
                              </label>
                            </div>
                          </div>
                        )}
                        {!addingValid && (
                          <p className="field-error">
                            The end time must be after the start time.
                          </p>
                        )}
                        <div className="preference-actions">
                          <button
                            type="button"
                            className="primary"
                            disabled={!adding.days.length || !addingValid}
                            onClick={addFreeTime}
                          >
                            {adding.days.length
                              ? `Add ${adding.days.length} ${adding.days.length === 1 ? "day" : "days"}`
                              : "Choose at least one day"}
                          </button>
                          <button type="button" onClick={() => setAdding(null)}>
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={slots.length >= 50}
                        onClick={() => setAdding(newFreeTime())}
                      >
                        <Plus size={16} />
                        Add free time
                      </button>
                    )}
                    {!!slots.length && (
                      <p className="fine-print">
                        Lessons must fit completely inside one of these times
                        (Singapore time). Times on the same day must not
                        overlap.
                      </p>
                    )}
                    <FieldError path="availabilitySlots" />
                  </fieldset>
                )}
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
                {["origin.address", "origin.latitude", "origin.longitude"].map(
                  (path) => (
                    <FieldError key={path} path={path} />
                  ),
                )}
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

                    <div className="preference-travel-explainer">
                      <h3>What you'll see</h3>
                      {anyDay ? (
                        <p>
                          For each lesson, when to leave to arrive on time.
                          Lessons more than a 60-minute journey away are left
                          out.
                        </p>
                      ) : (
                        <p>
                          For each lesson, when to leave to arrive on time, and
                          whether {selected.name} can get there from when
                          they're free. Lessons they can't reach in time are
                          listed separately with the reason.
                        </p>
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
                    {anyDay
                      ? "Any day"
                      : `${slots.length} free ${slots.length === 1 ? "time" : "times"}`}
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
