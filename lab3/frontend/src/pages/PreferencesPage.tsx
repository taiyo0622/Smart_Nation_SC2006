import { TimeInput } from "../components/TimeInput";
import { Link, useNavigate } from "react-router-dom";
import { Plus, X, Search, LocateFixed } from "lucide-react";
import { useChildren } from "../contexts/ChildContext";
import {
  usePreferences,
  type PreferenceDraft,
} from "../contexts/PreferenceContext";
import { regions, days, priorities } from "../types";
import { label } from "../api";
import { EmptyState, Notice, PageHeading } from "../components/ui";
import "../styles.preferences.css";

const searchModes = ["PUBLIC_TRANSPORT", "CAR", "WALKING"] as const;
function FieldError({ path }: { path: string }) {
  const { fieldErrors } = usePreferences();
  return fieldErrors[path] ? (
    <p className="field-error" id={`preference-error-${path}`}>
      {fieldErrors[path]}
    </p>
  ) : null;
}

/** Hallmark · modern-minimal · workbench · existing app palette and typography.
 * Pre-emit critique: Philosophy 4 · Hierarchy 4 · Execution 4 · Specificity 5 · Restraint 5 · Variety 4.
 * Shared drafts, requests and persistence remain owned by PreferenceContext.
 */
export function PreferencesPage() {
  const { selected } = useChildren(),
    preferences = usePreferences(),
    navigate = useNavigate();
  const { draft, setDraft, busy } = preferences;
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
  return (
    <div className="preferences-workbench">
      <PageHeading
        eyebrow={`For ${selected.name} · ${selected.level}`}
        title="Search preferences"
        description="Start with a subject. Add only the filters that matter to you."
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
        onSubmit={(event) => {
          event.preventDefault();
          const find =
            (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
              "value",
            ) === "find";
          void preferences.save().then((saved) => {
            if (saved && find) navigate("/results");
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
              <section
                className="preference-section"
                aria-labelledby="learning-title"
              >
                <header>
                  <div>
                    <span className="preference-kicker">
                      Your starting point
                    </span>
                    <h2 id="learning-title">What are you looking for?</h2>
                  </div>
                  <span className="preference-status">Required</span>
                </header>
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
              </section>

              <section
                className="preference-section"
                aria-labelledby="budget-title"
              >
                <header>
                  <div>
                    <span className="preference-kicker">Optional filter</span>
                    <h2 id="budget-title">Lesson budget</h2>
                  </div>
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
                </header>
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
              </section>

              <section
                className="preference-section"
                aria-labelledby="regions-title"
              >
                <header>
                  <div>
                    <span className="preference-kicker">Optional filter</span>
                    <h2 id="regions-title">Where would you consider?</h2>
                  </div>
                  <button
                    type="button"
                    disabled={allRegions}
                    onClick={() =>
                      setDraft({ ...draft, preferredRegions: [...regions] })
                    }
                  >
                    All Singapore
                  </button>
                </header>
                <p className="fine-print">
                  Keep all regions selected for a nationwide search, or narrow
                  your choices.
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
              </section>

              <section
                className="preference-section"
                aria-labelledby="schedule-title"
              >
                <header>
                  <div>
                    <span className="preference-kicker">
                      Optional filter · Singapore time
                    </span>
                    <h2 id="schedule-title">Weekly schedule</h2>
                  </div>
                  <button
                    type="button"
                    disabled={draft.availabilitySlots.length >= 50}
                    onClick={addSlot}
                  >
                    <Plus size={16} />
                    Add time slot
                  </button>
                </header>
                {!draft.availabilitySlots.length && (
                  <p className="preference-unrestricted">
                    Any weekly time{" "}
                    <span>Include lessons on any day and time.</span>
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
                      <label className="departure-field">
                        Available to depart · optional
                        <TimeInput
                          aria-label="Available to depart · optional"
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
                      </label>
                      <FieldError
                        path={`availabilitySlots.${index}.departureTime`}
                      />
                    </div>
                  ))}
                  {!!draft.availabilitySlots.length && (
                    <p className="fine-print">
                      Lessons must fit within a selected window. Departure is
                      when you can leave your chosen origin; it can be before
                      the lesson window starts. Windows on the same day must not
                      overlap. Remove all windows to search any weekly time.
                    </p>
                  )}
                  <FieldError path="availabilitySlots" />
                </fieldset>
              </section>

              <section
                className="preference-section"
                aria-labelledby="travel-title"
              >
                <header>
                  <div>
                    <span className="preference-kicker">Optional filter</span>
                    <h2 id="travel-title">Getting there</h2>
                  </div>
                  <span className="preference-status">
                    {draft.origin ? "Origin selected" : "Not applied"}
                  </span>
                </header>
                <p className="fine-print">
                  Add an origin to check the journey. Your device location is
                  used only if you choose it below.
                </p>
                <label>
                  Travel origin · optional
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
                      <span className="preference-kicker">Selected origin</span>
                      <p>
                        {preferences.originLabel(
                          draft.origin.address,
                          draft.origin.latitude,
                          draft.origin.longitude,
                        )}
                      </p>
                    </div>
                    <label>
                      Primary mode for matching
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
                    {(!draft.availabilitySlots.length ||
                      draft.availabilitySlots.some(
                        (slot) => !slot.departureTime,
                      )) && (
                      <Notice kind="error">
                        Travel needs a selected day and departure time in Weekly
                        schedule. Choose any lesson time on that day if you do
                        not want a narrower lesson window. Missing departure
                        information cannot pass travel matching.
                      </Notice>
                    )}
                    <p className="fine-print">
                      Public Transport includes bus and train connections using
                      planned timings. Car and Walking are approximate. These
                      estimates do not use live vehicle arrivals. A saved origin
                      applies travel checks even when travel is not a ranking
                      priority. Clear the origin and save to turn travel checks
                      off.
                    </p>
                  </>
                ) : (
                  <p className="preference-unrestricted">
                    No travel filter{" "}
                    <span>
                      Journey checks and travel-time ranking are off. Looking up
                      an address does not select it.
                    </span>
                  </p>
                )}
                <FieldError path="comparisonModes" />
              </section>

              <section
                className="preference-section"
                aria-labelledby="ranking-title"
              >
                <header>
                  <div>
                    <span className="preference-kicker">Result order</span>
                    <h2 id="ranking-title">What should come first?</h2>
                  </div>
                </header>
                <fieldset {...errorProps("rankingPriorities")}>
                  <legend>
                    Ranking priorities · click to add/remove in order
                  </legend>
                  <div className="preference-actions">
                    {priorities.map((priority) => (
                      <button
                        type="button"
                        aria-pressed={
                          draft.rankingPriorities?.includes(priority) ?? false
                        }
                        disabled={priority === "TRAVEL_TIME" && !draft.origin}
                        className={
                          draft.rankingPriorities?.includes(priority)
                            ? "checked"
                            : ""
                        }
                        key={priority}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            rankingPriorities:
                              draft.rankingPriorities?.includes(priority)
                                ? draft.rankingPriorities.filter(
                                    (value) => value !== priority,
                                  )
                                : [
                                    ...(draft.rankingPriorities ?? []),
                                    priority,
                                  ],
                          })
                        }
                      >
                        {draft.rankingPriorities?.includes(priority)
                          ? `${draft.rankingPriorities.indexOf(priority) + 1}. `
                          : "+ "}
                        {label(priority)}
                      </button>
                    ))}
                  </div>
                  <FieldError path="rankingPriorities" />
                  <p className="fine-print">
                    Rating: highest first. Journey and fee: lowest first.
                    Ordering never excludes a lesson or changes its match
                    verdict.
                  </p>
                </fieldset>
              </section>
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
              </dl>
              <p className="fine-print">
                Only saved settings are used to find matches. You can change
                these at any time.
              </p>
            </aside>
          </div>
          <div className="save-bar preference-save-bar">
            <span role="status">
              {busy
                ? "Saving or loading…"
                : preferences.dirty
                  ? "Unsaved changes"
                  : "Preferences for your selected child"}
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
              <button type="submit">Save preferences</button>
              <button
                type="submit"
                className="primary"
                name="intent"
                value="find"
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
