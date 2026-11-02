import { Link, useNavigate } from "react-router-dom";
import {
  ArrowUpDown,
  BookOpen,
  ChevronDown,
  Clock,
  House,
  MapPin,
  Wallet,
} from "lucide-react";
import { useChildren } from "../contexts/ChildContext";
import {
  useOptionalPreferences,
  type PreferenceDraft,
} from "../contexts/PreferenceContext";
import { label } from "../api";
import { timeRange } from "../timeDisplay";
import { days } from "../types";

const ADD_CHILD = "__add-child__";
const MANAGE_CHILDREN = "__manage-children__";
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
const shortDay = (day: string) => label(day).slice(0, 3);

/** "Mon, Wed 3:00 PM–6:00 PM", "Any day" or "Any time". */
function freeTime(slots: PreferenceDraft["availabilitySlots"]) {
  if (!slots.length) return "Any time";
  const allDay = (s: (typeof slots)[number]) =>
    s.startTime === "00:00" && s.endTime.startsWith("23:59");
  if (slots.length === days.length && slots.every(allDay)) return "Any day";
  const first = slots[0]!;
  const sameTimes = slots.every(
    (s) => s.startTime === first.startTime && s.endTime === first.endTime,
  );
  const dayList = slots.map((s) => shortDay(s.day)).join(", ");
  if (sameTimes)
    return allDay(first)
      ? dayList
      : `${dayList} ${timeRange(first.startTime, first.endTime)}`;
  return `${dayList} (different times)`;
}

/**
 * Who the search is for, and the saved settings Results, Leave-by times and
 * shortlist saves are using. Switching child switches all of these.
 */
export function SearchProfileBar() {
  const { selected } = useChildren();
  const preferences = useOptionalPreferences();
  if (!selected) return null;
  const saved = preferences?.saved ?? null;
  const origin =
    saved?.origin &&
    (preferences?.originLabel(
      saved.origin.address,
      saved.origin.latitude,
      saved.origin.longitude,
    ) ??
      saved.origin.address);
  return (
    <div className="child-strip">
      <div className="search-profile">
        <span className="search-avatar" aria-hidden="true">
          {initials(selected.name)}
        </span>
        <ChildSwitcher label="Searching and saving for" />
        {saved ? (
          <ul
            className="search-profile-chips"
            aria-label={`${selected.name}'s search preferences in use`}
          >
            <li>
              <BookOpen size={14} aria-hidden="true" />
              <span>{label(saved.subject)}</span>
            </li>
            <li>
              <MapPin size={14} aria-hidden="true" />
              <span>
                {saved.preferredRegions.length === 5
                  ? "All Singapore"
                  : saved.preferredRegions.map(label).join(", ")}
              </span>
            </li>
            <li>
              <Clock size={14} aria-hidden="true" />
              <span>{freeTime(saved.availabilitySlots)}</span>
            </li>
            <li title={origin || undefined}>
              <House size={14} aria-hidden="true" />
              <span>{origin ? `From ${origin}` : "No starting address"}</span>
            </li>
            {saved.budget !== null && (
              <li>
                <Wallet size={14} aria-hidden="true" />
                <span>
                  Up to S${saved.budget}/
                  {saved.budgetUnit === "HOURLY" ? "hour" : "month"}
                </span>
              </li>
            )}
            {!!saved.rankingPriorities?.length && (
              <li>
                <ArrowUpDown size={14} aria-hidden="true" />
                <span>
                  Sorted by{" "}
                  {saved.rankingPriorities
                    .map((p) => label(p).toLowerCase())
                    .join(", then ")}
                </span>
              </li>
            )}
          </ul>
        ) : (
          <p className="search-profile-empty">
            {preferences?.loaded || preferences?.preferenceAction
              ? `${selected.name}'s search preferences need to be set up.`
              : `${selected.subjects.map(label).join(" · ")}`}
          </p>
        )}
        <Link className="button search-profile-edit" to="/preferences">
          {saved ? "Edit preferences" : "Set preferences"}
        </Link>
      </div>
    </div>
  );
}

/**
 * The child whose search is in use. Switching is blocked while preference
 * edits are unsaved, since switching would discard them.
 */
export function ChildSwitcher({ label: text }: { label: string }) {
  const { children, selected, select } = useChildren();
  const preferences = useOptionalPreferences();
  const navigate = useNavigate();
  if (!selected) return null;
  // Fall back to the selected child while the list is still loading.
  const choices = children?.length ? children : [selected];
  const locked = !!preferences?.dirty;
  return (
    <div className="search-profile-who">
      <label className="search-profile-label" htmlFor="search-child">
        {text}
      </label>
      <div className="search-child-select">
        <select
          id="search-child"
          aria-label="Selected child"
          value={selected.child_id}
          disabled={locked}
          title={
            locked ? "Save or cancel your changes to switch child" : undefined
          }
          onChange={(event) => {
            const value = event.target.value;
            // The last two entries are actions, not children.
            if (value === ADD_CHILD) navigate("/children?add=1");
            else if (value === MANAGE_CHILDREN) navigate("/children");
            else select(value);
          }}
        >
          {choices.map((child) => (
            <option key={child.child_id} value={child.child_id}>
              {child.name} · {child.level}
            </option>
          ))}
          <option disabled>──────────</option>
          <option value={ADD_CHILD}>＋ Add a child</option>
          <option value={MANAGE_CHILDREN}>Manage children</option>
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </div>
      {locked && <small>Save or cancel your changes to switch child.</small>}
    </div>
  );
}
