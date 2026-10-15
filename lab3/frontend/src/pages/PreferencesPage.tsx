import { Link, useNavigate } from "react-router-dom";
import { Plus, X, Search } from "lucide-react";
import { useChildren } from "../contexts/ChildContext";
import { usePreferences } from "../contexts/PreferenceContext";
import { regions, days, modes, priorities } from "../types";
import { label } from "../api";
import { EmptyState, Notice, PageHeading } from "../components/ui";
import type { PreferenceDraft } from "../contexts/PreferenceContext";

/** Screen 05 reads/writes its shared draft through PreferenceContext, not prop chains. */
export function PreferencesPage() {
  const { selected } = useChildren(),
    preferences = usePreferences(),
    navigate = useNavigate();
  const { draft, setDraft, busy } = preferences;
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
      {preferences.error && <Notice kind="error">{preferences.error}</Notice>}
      {preferences.message && <Notice>{preferences.message}</Notice>}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void preferences.save();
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
                  onChange={(event) =>
                    setDraft({ ...draft, budget: Number(event.target.value) })
                  }
                />
              </label>
              <label>
                Budget unit
                <select
                  value={draft.budgetUnit}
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
              <fieldset>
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
                  OneMap determines the centre's planning area; URA membership
                  determines its region. No South region or local GeoJSON.
                </p>
              </fieldset>
              <fieldset>
                <legend>Acceptable weekly times · Singapore time</legend>
                {draft.availabilitySlots.map((slot, index) => (
                  <div className="slot-row" key={index}>
                    <label>
                      Day
                      <select
                        value={slot.day}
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
                    <label>
                      Start
                      <input
                        type="time"
                        required
                        value={slot.startTime}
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
                    </label>
                    <label>
                      End
                      <input
                        type="time"
                        required
                        value={slot.endTime}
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
              <button
                type="button"
                disabled={preferences.originQuery.trim().length < 2}
                onClick={() => void preferences.lookupOrigin()}
              >
                <Search size={16} />
                Find origin with OneMap
              </button>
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
                    <label>
                      Maximum travel · minutes
                      <input
                        type="number"
                        min={5}
                        max={120}
                        required
                        value={draft.origin.maxTravelMinutes}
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
                  </div>
                  <button
                    type="button"
                    className="text-button"
                    onClick={preferences.removeOrigin}
                  >
                    Remove origin
                  </button>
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
              <fieldset>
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
              </fieldset>
              <fieldset>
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
            <button
              type="button"
              onClick={() =>
                void preferences.save().then((saved) => {
                  if (saved) navigate("/results");
                })
              }
            >
              Save & find matches →
            </button>
          </div>
        </fieldset>
      </form>
    </>
  );
}
