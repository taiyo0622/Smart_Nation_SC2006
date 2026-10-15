import { useEffect, useState } from "react";
import { useCentres } from "../contexts/CentreContext";
import { centreDetailsData } from "../../../src/domain/validation";
import { label } from "../api";
import "../styles.centre-form.css";

type TextField =
  | "name"
  | "businessIdentifier"
  | "contactEmail"
  | "phoneNumber"
  | "description";
interface ProfileFieldProps {
  name: TextField;
  title: string;
  type?: string;
}
function ProfileField({ name, title, type = "text" }: ProfileFieldProps) {
  const { draft, setDraft, fields, busy } = useCentres();
  const [touched, setTouched] = useState(false);
  const checked = touched ? centreDetailsData.safeParse(draft) : null;
  const error =
    fields[name] ??
    (checked && !checked.success
      ? checked.error.issues.find((i) => i.path[0] === name)?.message
      : undefined);
  return (
    <label>
      {title}
      <input
        type={type}
        aria-label={title}
        aria-required={name !== "description"}
        aria-invalid={Boolean(error)}
        aria-describedby={`field-${name}`}
        disabled={busy}
        value={draft[name] ?? ""}
        onBlur={() => setTouched(true)}
        onChange={(e) => {
          const next = { ...draft };
          if (e.target.value) next[name] = e.target.value;
          else delete next[name];
          setDraft(next);
        }}
      />
      <small
        id={`field-${name}`}
        className={error ? "field-help field-error" : "field-help"}
      >
        {error ?? " "}
      </small>
    </label>
  );
}
/** Hallmark: progressive disclosure and eight-state controls, without changing the application shell. */
export function CentreProfileForm() {
  const state = useCentres(),
    {
      draft,
      setDraft,
      busy,
      addressQuery,
      addressResults,
      locationBusy,
      locationError,
      fields,
    } = state;
  const addressIssue =
    locationError ||
    fields.address ||
    fields.postalCode ||
    fields.latitude ||
    fields.longitude ||
    fields.region;
  useEffect(() => {
    const timer = setTimeout(() => void state.lookupAddress(), 350);
    return () => clearTimeout(timer);
  }, [addressQuery]);
  return (
    <fieldset
      disabled={busy}
      className="centre-form"
      aria-busy={busy}
      data-state={
        busy
          ? "loading"
          : state.error
            ? "error"
            : state.message
              ? "success"
              : "default"
      }
    >
      <legend>Centre details</legend>
      <div className="form-grid">
        <ProfileField name="name" title="Centre name" />
        <ProfileField
          name="businessIdentifier"
          title="Business registration identifier"
        />
      </div>
      <section className="address-section">
        <h3>Where do you teach?</h3>
        <label>
          Business address or postal code
          <input
            type="search"
            aria-required="true"
            aria-describedby="centre-address-help"
            aria-invalid={Boolean(addressIssue)}
            value={addressQuery}
            placeholder="310008 or your business address"
            onChange={(e) => state.updateAddress(e.target.value)}
          />
        </label>
        <small
          id="centre-address-help"
          className={addressIssue ? "field-help field-error" : "field-help"}
        >
          {addressIssue ||
            "Select the matching address. Coordinates and official region are filled automatically."}
        </small>
        {locationBusy && <p role="status">Looking up your address…</p>}
        {locationError && (
          <button type="button" onClick={() => void state.lookupAddress()}>
            Retry address lookup
          </button>
        )}
        {addressResults.length > 0 && (
          <ul className="address-results" aria-label="Matching addresses">
            {addressResults.map((address, i) => (
              <li key={i}>
                <button
                  type="button"
                  title={address.address}
                  aria-label={`Select ${address.address}`}
                  disabled={locationBusy}
                  onClick={() => void state.chooseAddress(address)}
                >
                  <span>{address.address}</span>
                  <small>
                    {address.postalCode ?? "Postal code unavailable"}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        )}
        {draft.latitude !== undefined && draft.region && (
          <p role="status" className="location-confirmed">
            Address selected · Postal code {draft.postalCode ?? "unavailable"} ·{" "}
            {label(draft.region)} region
          </p>
        )}
      </section>
      <div className="form-grid">
        <ProfileField name="contactEmail" title="Contact email" type="email" />
        <ProfileField name="phoneNumber" title="Telephone" />
        <ProfileField name="description" title="Description (optional)" />
        <label>
          Opening hours
          <textarea
            value={String(draft.openingHours?.notes ?? "")}
            placeholder="Mon–Fri 2–9 pm; Sat 9 am–6 pm"
            onChange={(e) =>
              setDraft({ ...draft, openingHours: { notes: e.target.value } })
            }
          />
        </label>
      </div>
      <section className="authority-section">
        <h3>Representative authority</h3>
        <label>
          Representative name
          <input
            aria-required="true"
            aria-label="Representative name"
            aria-invalid={Boolean(fields.representativeName)}
            aria-describedby="representative-name-error"
            value={state.representative}
            onChange={(e) => state.setRepresentative(e.target.value)}
          />
          <small
            id="representative-name-error"
            className="field-help field-error"
          >
            {fields.representativeName ?? " "}
          </small>
        </label>
        <label>
          Evidence of authority
          <textarea
            aria-required="true"
            aria-label="Evidence of authority"
            aria-invalid={Boolean(fields.authorityEvidence)}
            aria-describedby="authority-evidence-error"
            value={state.evidence}
            onChange={(e) => state.setEvidence(e.target.value)}
          />
          <small
            id="authority-evidence-error"
            className="field-help field-error"
          >
            {fields.authorityEvidence ?? " "}
          </small>
        </label>
        <p>
          Evidence is saved when you submit for review. Unsent evidence stays in
          this tab; reload or logout discards it. Saving a draft does not grant
          approval.
        </p>
      </section>
    </fieldset>
  );
}
