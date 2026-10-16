import { Link, useNavigate } from "react-router-dom";
import { Plus, X, Search, LocateFixed } from "lucide-react";
import { useChildren } from "../contexts/ChildContext";
import { usePreferences } from "../contexts/PreferenceContext";
import { regions, days, modes, priorities } from "../types";
import { label } from "../api";
import { EmptyState, Notice, PageHeading } from "../components/ui";
import type { PreferenceDraft } from "../contexts/PreferenceContext";

function FieldError({ path }: { path: string }) {
  const { fieldErrors } = usePreferences();
  return fieldErrors[path] ? (
    <p className="field-error" id={`preference-error-${path}`}>
      {fieldErrors[path]}
    </p>
  ) : null;
}

/** Screen 05 reads/writes its shared draft through PreferenceContext, not prop chains. */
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
  if (!selected)
    return (
      <EmptyState title="Choose a child first">
        <Link to="/children">Add or select a child profile</Link> to set their
        search preferences.
      </EmptyState>
    );
  return (
    <>
      <PageHeading
        eyebrow={`For ${selected.name} · ${selected.level}`}
        title="Search preferences"
        description="A good fit starts with what matters to your family."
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
        >
          <div className="two-column">
            <section className="panel">
              <h2>Learning, budget & availability</h2>
              <label>
                Subject from {selected.name}'s profile
                <select
                  value={draft.subject}
                  {...errorProps("subject")}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      subject: event.target.value as PreferenceDraft["subject"],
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
                  onChange={(event) =>
                    setDraft({ ...draft, budget: Number(event.target.value) })
                  }
                />
              </label>
              <FieldError path="budget" />
              <label>
                Budget unit
                <select
                  value={draft.budgetUnit}
                  {...errorProps("budgetUnit")}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      budgetUnit: e.target.value as "HOURLY" | "MONTHLY",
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
              <fieldset {...errorProps("preferredRegions")}>
                <legend>Preferred official regions</legend>
                <div className="region-choices">
                  {regions.map((region) => (
                    <label
                      key={region}
                      className={`region-choice ${draft.preferredRegions.includes(region) ? "checked" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={draft.preferredRegions.includes(region)}
                        onChange={(event) =>
                          setDraft({
                            ...draft,
                            preferredRegions: event.target.checked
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
                <p className="fine-print">
                  Choose the Singapore regions you would consider.
                </p>
                <FieldError path="preferredRegions" />
              </fieldset>
              <fieldset {...errorProps("availabilitySlots")}>
                <legend>Acceptable weekly times · Singapore time</legend>
                {draft.availabilitySlots.map((slot, index) => (
                  <div className="slot-row" key={index}>
                    <FieldError path={`availabilitySlots.${index}`} />
                    <label>
                      Day
                      <select
                        value={slot.day}
                        {...errorProps(`availabilitySlots.${index}.day`)}
                        onChange={(event) =>
                          setDraft({
                            ...draft,
                            availabilitySlots: draft.availabilitySlots.map(
                              (value, i) =>
                                i === index
                                  ? {
                                      ...value,
                                      day: event.target
                                        .value as typeof slot.day,
                                    }
                                  : value,
                            ),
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
                    <label>
                      Start
                      <input
                        type="time"
                        required
                        value={slot.startTime}
                        {...errorProps(`availabilitySlots.${index}.startTime`)}
                        onChange={(event) =>
                          setDraft({
                            ...draft,
                            availabilitySlots: draft.availabilitySlots.map(
                              (value, i) =>
                                i === index
                                  ? { ...value, startTime: event.target.value }
                                  : value,
                            ),
                          })
                        }
                      />
                      <FieldError
                        path={`availabilitySlots.${index}.startTime`}
                      />
                    </label>
                    <label>
                      End
                      <input
                        type="time"
                        required
                        value={slot.endTime}
                        {...errorProps(`availabilitySlots.${index}.endTime`)}
                        onChange={(event) =>
                          setDraft({
                            ...draft,
                            availabilitySlots: draft.availabilitySlots.map(
                              (value, i) =>
                                i === index
                                  ? { ...value, endTime: event.target.value }
                                  : value,
                            ),
                          })
                        }
                      />
                    </label>
                    <FieldError path={`availabilitySlots.${index}.endTime`} />
                    <button
                      type="button"
                      aria-label={`Remove time slot ${index + 1}`}
                      disabled={draft.availabilitySlots.length === 1}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          availabilitySlots: draft.availabilitySlots.filter(
                            (_, i) => i !== index,
                          ),
                        })
                      }
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  disabled={draft.availabilitySlots.length >= 50}
                  onClick={() =>
                    setDraft({
                      ...draft,
                      availabilitySlots: [
                        ...draft.availabilitySlots,
                        {
                          day: "THURSDAY",
                          startTime: "17:00",
                          endTime: "19:00",
                        },
                      ],
                    })
                  }
                >
                  <Plus size={16} />
                  Add time slot
                </button>
                <p className="fine-print">
                  End must be after start. Slots on the same day must not
                  overlap.
                </p>
                <FieldError path="availabilitySlots" />
              </fieldset>
            </section>
            <section className="panel">
              <h2>Journey & result priorities</h2>
              <label>
                Travel origin · optional
                <input
                  maxLength={160}
                  placeholder="Singapore address or postal code"
                  value={preferences.originQuery}
                  onChange={(event) =>
                    preferences.setOriginQuery(event.target.value)
                  }
                />
              </label>
              {(draft.origin || preferences.originQuery) && (
                <button
                  type="button"
                  className="button"
                  onClick={preferences.removeOrigin}
                >
                  Clear origin
                </button>
              )}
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
              <p className="fine-print">
                Optional. Your location is used only for travel after you choose
                an origin and save. Matching searches published centres across
                Singapore. A saved origin enables travel filtering even when
                Travel time is removed from ranking priorities. To turn travel
                checks off, clear the origin and save your preferences.
              </p>
              <FieldError path="origin" />
              <FieldError path="origin.address" />
              <FieldError path="origin.latitude" />
              <FieldError path="origin.longitude" />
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
                  <Notice>Selected origin: {draft.origin.address}</Notice>
                  <div className="field-pair">
                    <label>
                      Buffer · minutes
                      <input
                        type="number"
                        min={0}
                        max={60}
                        required
                        value={draft.origin.bufferMinutes}
                        {...errorProps("origin.bufferMinutes")}
                        onChange={(event) =>
                          setDraft({
                            ...draft,
                            origin: {
                              ...draft.origin!,
                              bufferMinutes: Number(event.target.value),
                            },
                          })
                        }
                      />
                    </label>
                    <FieldError path="origin.bufferMinutes" />
                    <label>
                      Maximum travel · minutes
                      <input
                        type="number"
                        min={5}
                        max={120}
                        required
                        value={draft.origin.maxTravelMinutes}
                        {...errorProps("origin.maxTravelMinutes")}
                        onChange={(event) =>
                          setDraft({
                            ...draft,
                            origin: {
                              ...draft.origin!,
                              maxTravelMinutes: Number(event.target.value),
                            },
                          })
                        }
                      />
                    </label>
                    <FieldError path="origin.maxTravelMinutes" />
                  </div>
                </>
              ) : (
                <p className="fine-print">
                  Without an origin, journey filtering and travel-time ranking
                  are disabled. Looking up an address does not select it
                  automatically.
                </p>
              )}
              <label>
                Primary mode for matching
                <select
                  value={draft.primaryTransportMode}
                  {...errorProps("primaryTransportMode")}
                  onChange={(event) => {
                    const mode = event.target
                      .value as typeof draft.primaryTransportMode;
                    setDraft({
                      ...draft,
                      primaryTransportMode: mode,
                      comparisonModes: draft.comparisonModes.includes(mode)
                        ? draft.comparisonModes
                        : [...draft.comparisonModes, mode],
                    });
                  }}
                >
                  {modes.map((mode) => (
                    <option key={mode} value={mode}>
                      {label(mode)}
                    </option>
                  ))}
                </select>
              </label>
              <FieldError path="primaryTransportMode" />
              {draft.origin && (
                <Notice>
                  Car and Walking lesson-arrival estimates are currently
                  unsupported. Public Transport and Bus depend on route
                  availability; unavailable travel cannot pass matching.
                </Notice>
              )}
              <fieldset {...errorProps("comparisonModes")}>
                <legend>
                  Comparison modes · choose 2–4, including primary
                </legend>
                <div className="checkbox-grid">
                  {modes.map((mode) => (
                    <label className="choice" key={mode}>
                      <input
                        type="checkbox"
                        disabled={mode === draft.primaryTransportMode}
                        checked={draft.comparisonModes.includes(mode)}
                        onChange={(event) =>
                          setDraft({
                            ...draft,
                            comparisonModes: event.target.checked
                              ? [...draft.comparisonModes, mode]
                              : draft.comparisonModes.filter(
                                  (value) => value !== mode,
                                ),
                          })
                        }
                      />
                      {label(mode)}
                    </label>
                  ))}
                </div>
                <FieldError path="comparisonModes" />
              </fieldset>
              <fieldset {...errorProps("rankingPriorities")}>
                <legend>
                  Ranking priorities · click to add/remove in order
                </legend>
                <div className="region-choices">
                  {priorities.map((priority) => (
                    <button
                      type="button"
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
                          rankingPriorities: draft.rankingPriorities?.includes(
                            priority,
                          )
                            ? draft.rankingPriorities.filter(
                                (value) => value !== priority,
                              )
                            : [...(draft.rankingPriorities ?? []), priority],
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
                <p className="fine-print">
                  Rating: highest first. Journey and fee: lowest first. Ranking
                  never changes a match verdict.
                </p>
                <FieldError path="rankingPriorities" />
              </fieldset>
            </section>
          </div>
          <div className="save-bar">
            <span>
              {preferences.dirty
                ? "Unsaved changes"
                : "Preferences for your selected child"}
            </span>
            <button className="primary">Save preferences</button>
            <button type="submit" name="intent" value="find">
              Save & find matches →
            </button>
            <button
              type="button"
              onClick={() => {
                preferences.discard();
                navigate(-1);
              }}
            >
              Cancel
            </button>
          </div>
        </fieldset>
      </form>
    </>
  );
}
