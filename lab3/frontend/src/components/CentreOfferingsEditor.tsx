import { TimeInput } from "./TimeInput";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
} from "react";
import { Pencil, Trash2, ChevronDown } from "lucide-react";
import { useCentres } from "../contexts/CentreContext";
import { days, levels, subjectsForLevel } from "../types";
import type { AcademicYear } from "../../../src/domain/academics";
import { label } from "../api";
import { availableFilterOptions } from "../filterOptions";
import type { ProfileData } from "../../../src/domain/validation";

type Offering = NonNullable<ProfileData["offerings"]>[number];
type Lesson = ProfileData["sessions"][number];
interface EditorRequest {
  subject: Offering["subject"] | "";
  offering?: Offering;
  level?: AcademicYear;
}
interface OfferingCardProps {
  offering: Offering;
}
interface ComposerProps {
  request: EditorRequest;
}
interface CardEditorState {
  overviewLevel: AcademicYear | "";
  showLevel(level: AcademicYear | ""): void;
  overviewPage: number;
  showPage(page: number): void;
  editor: EditorRequest | null;
  open(request: EditorRequest | null): void;
  message: string;
  announce(message: string): void;
  deleted: {
    offerings: Offering[];
    sessions: Lesson[];
    subject: Offering["subject"];
  } | null;
  remember(value: CardEditorState["deleted"]): void;
}
const CardEditorContext = createContext<CardEditorState | null>(null);
export function useCentreOfferingFlow() {
  const value = useContext(CardEditorContext);
  if (!value) throw new Error("Offering cards require their editor provider");
  return value;
}
const sameOffering = (
  a: Pick<Offering, "subject" | "level" | "tutoringType">,
  b: { subject?: string; level?: string; tutoringType?: string | undefined },
) =>
  a.subject === b.subject &&
  a.level === b.level &&
  a.tutoringType === b.tutoringType;

/** All shared filter/editor state stays in context; card props describe only a leaf. */
export function CentreOfferingProvider({ children }: { children: ReactNode }) {
  const [editor, setEditor] = useState<EditorRequest | null>(null);
  const [overviewLevel, setLevel] = useState<AcademicYear | "">("");
  const [overviewPage, showPage] = useState(0);
  function showLevel(level: AcademicYear | "") {
    setLevel(level);
    showPage(0);
  }
  const editorTrigger = useRef<HTMLElement | null>(null);
  function open(request: EditorRequest | null) {
    if (request)
      editorTrigger.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    setEditor(request);
    if (!request)
      requestAnimationFrame(() => {
        if (editorTrigger.current?.isConnected)
          editorTrigger.current.focus({ preventScroll: true });
      });
  }
  const [message, announce] = useState("");
  const [deleted, remember] = useState<CardEditorState["deleted"]>(null);
  return (
    <CardEditorContext.Provider
      value={{
        overviewLevel,
        showLevel,
        overviewPage,
        showPage,
        editor,
        open,
        message,
        announce,
        deleted,
        remember,
      }}
    >
      <div className="centre-offering-workspace">{children}</div>
    </CardEditorContext.Provider>
  );
}

/** One populated level, flat cards and at most two rows. Resize-aware pagination
 * keeps overflow reachable on small screens instead of clipping or horizontal scrolling. */
export function CentreOfferingsOverview() {
  const { draft, fields, busy, setDraft } = useCentres();
  const {
    overviewLevel,
    showLevel,
    overviewPage,
    showPage,
    message,
    deleted,
    remember,
    announce,
  } = useCentreOfferingFlow();
  const offerings = draft.offerings ?? [];
  const populated = availableFilterOptions(offerings, (o) => o.level, levels);
  const selected = populated.includes(overviewLevel as AcademicYear)
    ? overviewLevel
    : (populated[0] ?? "");
  const rows = offerings.filter((o) => o.level === selected);
  const grid = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(1);
  useEffect(() => {
    const node = grid.current;
    if (!node) return;
    const measure = () =>
      setColumns(
        Math.max(
          1,
          Math.min(
            6,
            Math.floor(
              ((node.getBoundingClientRect().width || window.innerWidth - 96) +
                16) /
                244,
            ),
          ),
        ),
      );
    measure();
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measure);
    observer?.observe(node);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [offerings.length]);
  useEffect(() => {
    if (overviewLevel !== selected) showLevel(selected);
  }, [selected, overviewLevel]);
  const pageSize = columns * 2;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(overviewPage, pageCount - 1);
  useEffect(() => {
    if (page !== overviewPage) showPage(page);
  }, [page, overviewPage]);
  function undo() {
    if (!deleted) return;
    const restored = deleted.offerings.filter(
      (o) => !offerings.some((existing) => sameOffering(existing, o)),
    );
    setDraft({
      ...draft,
      offerings: [...offerings, ...restored],
      subjectsOffered: [
        ...new Set([...offerings, ...restored].map((o) => o.subject)),
      ],
      sessions: [
        ...(draft.sessions ?? []),
        ...deleted.sessions.filter((s) =>
          restored.some((o) => sameOffering(o, s)),
        ),
      ],
    });
    if (restored[0]) showLevel(restored[0].level);
    remember(null);
    announce("Deletion undone.");
  }
  return (
    <section
      className="centre-form offering-overview"
      aria-label="Offered lessons overview"
    >
      <header className="lesson-overview-heading">
        <div>
          <h3>Your offered lessons</h3>
          <p>
            Edit an existing listing here, or use Add offered lessons to create
            a new one.
          </p>
        </div>
        {populated.length > 0 && (
          <label>
            Filter by level
            <select
              aria-label="Filter by level"
              value={selected}
              disabled={busy}
              onChange={(e) => showLevel(e.target.value as AcademicYear)}
            >
              {populated.map((year) => (
                <option key={year}>{year}</option>
              ))}
            </select>
          </label>
        )}
      </header>
      {!rows.length ? (
        <div className="workspace-empty">
          <p>No offered lessons yet.</p>
          <p>
            Choose Add offered lessons to create your first listing on a
            separate page.
          </p>
        </div>
      ) : (
        <section
          className="year-panel"
          aria-label={selected + " offered lessons"}
        >
          <header className="year-panel-heading">
            <h4>{selected}</h4>
            <p>
              {rows.length} {rows.length === 1 ? "listing" : "listings"}
            </p>
          </header>
          <div
            className="lesson-listing-grid"
            ref={grid}
            style={{ "--lesson-columns": columns } as CSSProperties}
          >
            {rows.slice(page * pageSize, (page + 1) * pageSize).map((o) => (
              <OfferingCard
                key={o.subject + o.level + o.tutoringType}
                offering={o}
              />
            ))}
          </div>
          {pageCount > 1 && (
            <nav className="listing-pagination" aria-label="Lesson pages">
              <button
                type="button"
                disabled={busy || page === 0}
                onClick={() => showPage(page - 1)}
              >
                Previous lessons
              </button>
              <span>
                Page {page + 1} of {pageCount}
              </span>
              <button
                type="button"
                disabled={busy || page + 1 >= pageCount}
                onClick={() => showPage(page + 1)}
              >
                Next lessons
              </button>
            </nav>
          )}
        </section>
      )}
      {(message || deleted) && (
        <div className="offering-feedback" role="status">
          {message}{" "}
          {deleted && (
            <button type="button" disabled={busy} onClick={undo}>
              Undo delete
            </button>
          )}
        </div>
      )}
      {["offerings", "sessions", "subjectsOffered", "levelsOffered"].map(
        (key) =>
          fields[key] && (
            <p className="field-error" key={key}>
              {fields[key]}
            </p>
          ),
      )}
    </section>
  );
}

/** The dedicated lesson page hosts this editor. Native disclosure semantics and
 * one composer serve creation and Edit, with no duplicate add shortcuts in cards. */
export function CentreOfferingsEditor({
  standalone = false,
}: {
  standalone?: boolean;
}) {
  const { busy } = useCentres();
  const { editor, open, announce } = useCentreOfferingFlow();
  const id = useId();
  if (standalone)
    return (
      <div className="offering-builder lesson-create">
        {editor && (
          <OfferingComposer
            key={
              editor.offering
                ? editor.subject +
                  editor.offering.level +
                  editor.offering.tutoringType
                : "create"
            }
            request={editor}
          />
        )}
      </div>
    );
  return (
    <details className="offering-builder lesson-create" open={Boolean(editor)}>
      <summary
        aria-controls={id}
        aria-expanded={Boolean(editor)}
        aria-disabled={busy}
        onClick={(e) => {
          e.preventDefault();
          if (!busy) {
            open(editor ? null : { subject: "", level: "P1" });
            announce("");
          }
        }}
      >
        {editor?.offering ? "Edit offered lesson" : "Add offered lesson"}
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <div id={id}>
        {editor && (
          <OfferingComposer
            key={
              editor.offering
                ? editor.subject +
                  editor.offering.level +
                  editor.offering.tutoringType
                : "create"
            }
            request={editor}
          />
        )}
      </div>
    </details>
  );
}

/** Read-only cards reflect draft values; an edit buffer can be cancelled independently. */
function OfferingCard({ offering }: OfferingCardProps) {
  const { draft, setDraft, fields, busy } = useCentres();
  const { editor, open, remember, announce } = useCentreOfferingFlow();
  const lessons = (draft.sessions ?? []).filter((s) =>
    sameOffering(offering, s),
  );
  const index = draft.offerings!.indexOf(offering);
  const errors = Object.entries(fields).filter(
    ([path]) =>
      path === "offerings." + index ||
      path.startsWith("offerings." + index + ".") ||
      (draft.sessions ?? []).some(
        (s, i) =>
          sameOffering(offering, s) &&
          (path === "sessions." + i || path.startsWith("sessions." + i + ".")),
      ),
  );
  return (
    <article
      className="offering-card"
      aria-label={
        label(offering.subject) +
        " " +
        offering.level +
        " " +
        label(offering.tutoringType) +
        " offering"
      }
    >
      <div className="subject-heading">
        <div>
          <h4>{label(offering.subject)}</h4>
          <p className="card-meta">
            {offering.level} · {label(offering.tutoringType)}
          </p>
        </div>
        <div className="card-actions">
          <button
            type="button"
            disabled={busy || Boolean(editor)}
            aria-label={
              "Edit " +
              label(offering.subject) +
              " " +
              offering.level +
              " " +
              label(offering.tutoringType)
            }
            onClick={() => {
              open({
                subject: offering.subject,
                offering,
                level: offering.level,
              });
              announce("");
            }}
          >
            <Pencil size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={busy}
            className="delete-action"
            aria-label={
              "Delete " +
              label(offering.subject) +
              " " +
              offering.level +
              " " +
              label(offering.tutoringType)
            }
            onClick={() => {
              remember({
                subject: offering.subject,
                offerings: [offering],
                sessions: lessons,
              });
              setDraft({
                ...draft,
                offerings: draft.offerings?.filter(
                  (o) => !sameOffering(o, offering),
                ),
                sessions: (draft.sessions ?? []).filter(
                  (s) => !sameOffering(offering, s),
                ),
              });
              if (editor?.offering && sameOffering(editor.offering, offering))
                open(null);
              announce(
                offering.level +
                  " " +
                  label(offering.tutoringType).toLowerCase() +
                  " lesson deleted from this draft.",
              );
            }}
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      <p className="offering-price">
        {offering.hourlyRate === null
          ? "Fee not set"
          : "S$" + offering.hourlyRate.toFixed(2)}
        <span>{offering.hourlyRate !== null && " /hr"}</span>
      </p>
      <p className="offering-description">
        {offering.feeComments?.trim() || "No fee comments added."}
      </p>
      {lessons.length > 0 && (
        <small className="card-meta">
          {lessons.length} lesson {lessons.length === 1 ? "time" : "times"}
        </small>
      )}
      {!lessons.length && <p className="card-meta">No lesson times</p>}
      {errors.map(([path, message]) => (
        <p className="field-error" key={path}>
          {message} Use Edit to correct this lesson.
        </p>
      ))}
    </article>
  );
}

/** Transient buffer: commit a price and its linked lessons together or cancel.
 * It is a section, not a nested HTML form; Enter in a field saves only this card. */
function OfferingComposer({ request }: ComposerProps) {
  const { draft, setDraft, busy } = useCentres();
  const { open, announce, showLevel } = useCentreOfferingFlow();
  const id = useId();
  const [selectedSubject, setSubject] = useState<Offering["subject"] | "">(
    request.subject,
  );
  const [offering, setOffering] = useState<Offering>(
    request.offering
      ? { ...request.offering }
      : {
          subject: request.subject || "MATHEMATICS",
          level: request.level ?? "P1",
          tutoringType: "GROUP",
          hourlyRate: null,
        },
  );
  const [lessons, setLessons] = useState<Lesson[]>(
    (draft.sessions ?? [])
      .filter((s) => request.offering && sameOffering(request.offering, s))
      .map((s) => ({ ...s })),
  );
  const [touched, setTouched] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const rateError =
    offering.hourlyRate === null ||
    !Number.isFinite(offering.hourlyRate) ||
    offering.hourlyRate < 0 ||
    offering.hourlyRate > 10000 ||
    Math.abs(
      offering.hourlyRate * 100 - Math.round(offering.hourlyRate * 100),
    ) > 1e-6
      ? "Enter a fee from S$0 to S$10,000 with no more than two decimal places."
      : "";
  const duplicate =
    Boolean(selectedSubject) &&
    !request.offering &&
    draft.offerings?.some((o) => sameOffering(o, offering));
  const invalidTimes = lessons.some(
    (s) => !s.startTime || !s.endTime || s.endTime <= s.startTime,
  );
  const duplicateTimes = lessons.some((s, i) =>
    lessons
      .slice(0, i)
      .some(
        (other) =>
          other.day === s.day &&
          other.startTime === s.startTime &&
          other.endTime === s.endTime,
      ),
  );
  const otherLessons = request.offering
    ? (draft.sessions ?? []).filter((s) => !sameOffering(request.offering!, s))
    : (draft.sessions ?? []);
  const tooManyTimes = otherLessons.length + lessons.length > 100;
  function save() {
    setAttempted(true);
    setTouched(true);
    if (
      busy ||
      !selectedSubject ||
      rateError ||
      duplicate ||
      invalidTimes ||
      duplicateTimes ||
      tooManyTimes
    )
      return;
    const others = request.offering
      ? (draft.offerings ?? []).filter(
          (o) => !sameOffering(o, request.offering!),
        )
      : (draft.offerings ?? []);
    setDraft({
      ...draft,
      subjectsOffered: [
        ...new Set([...(draft.subjectsOffered ?? []), offering.subject]),
      ],
      offerings: [...others, offering],
      sessions: [
        ...otherLessons,
        ...lessons.map((s) => ({
          ...s,
          subject: offering.subject,
          level: offering.level,
          tutoringType: offering.tutoringType,
        })),
      ],
    });
    open(null);
    showLevel(offering.level);
    announce(
      label(offering.subject) +
        " " +
        offering.level +
        " " +
        label(offering.tutoringType).toLowerCase() +
        " " +
        (request.offering ? "updated" : "added") +
        ". Publish offered lessons from centre details to keep your changes.",
    );
  }
  return (
    <section
      className="offering-composer"
      aria-label={
        request.offering ? "Edit offered lesson" : "New offered lesson"
      }
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
          e.preventDefault();
          save();
        }
        if (e.key === "Escape") {
          e.stopPropagation();
          open(null);
        }
      }}
    >
      <h3>
        {request.offering ? "Edit offered lesson" : "New offered lesson"} ·{" "}
        {selectedSubject ? label(selectedSubject) : "Choose your listing"}
      </h3>
      <div className="lesson-setup-grid">
        <label>
          Academic level
          <select
            autoFocus
            disabled={busy || Boolean(request.offering)}
            value={offering.level}
            onChange={(e) => {
              const level = e.target.value as Offering["level"];
              setOffering({ ...offering, level });
              // Primary levels cannot offer secondary-only subjects.
              if (
                selectedSubject &&
                !subjectsForLevel(level).includes(selectedSubject)
              )
                setSubject("");
            }}
          >
            {levels.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <label>
          Subject
          <select
            aria-required="true"
            aria-invalid={attempted && !selectedSubject}
            aria-describedby={id + "-subject"}
            disabled={busy || Boolean(request.offering)}
            value={selectedSubject}
            onChange={(e) => {
              const subject = e.target.value as Offering["subject"] | "";
              setSubject(subject);
              if (subject) setOffering({ ...offering, subject });
            }}
          >
            <option value="">Choose a subject</option>
            {[
              ...subjectsForLevel(offering.level),
              // Keep an existing (older) listing's subject visible.
              ...(selectedSubject &&
              !subjectsForLevel(offering.level).includes(selectedSubject)
                ? [selectedSubject]
                : []),
            ].map((subject) => (
              <option key={subject} value={subject}>
                {label(subject)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tuition format
          <select
            disabled={busy || Boolean(request.offering)}
            value={offering.tutoringType}
            onChange={(e) =>
              setOffering({
                ...offering,
                tutoringType: e.target.value as Offering["tutoringType"],
              })
            }
          >
            {(["GROUP", "INDIVIDUAL"] as const).map((t) => (
              <option key={t} value={t}>
                {label(t)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {attempted && !selectedSubject && (
        <p className="field-error" id={id + "-subject"}>
          Choose the subject for this listing.
        </p>
      )}
      {duplicate && (
        <p className="field-error" role="alert">
          A listing with this level, subject and tuition format already exists.
          Edit the existing listing in your overview, or choose another
          combination.
        </p>
      )}
      <label>
        Hourly fee
        <div className="money-input">
          <span>S$</span>
          <input
            autoFocus={Boolean(request.offering)}
            type="number"
            disabled={busy}
            min="0"
            max="10000"
            step="0.01"
            aria-required="true"
            aria-invalid={Boolean(touched && rateError)}
            aria-describedby={id + "-fee"}
            value={offering.hourlyRate ?? ""}
            placeholder="35.00"
            onBlur={() => setTouched(true)}
            onChange={(e) =>
              setOffering({
                ...offering,
                hourlyRate:
                  e.target.value === "" ? null : Number(e.target.value),
              })
            }
          />
          <span>/ hour</span>
        </div>
      </label>
      <small
        id={id + "-fee"}
        className={"field-help " + (touched && rateError ? "field-error" : "")}
      >
        {touched && rateError
          ? rateError
          : "Per student, per hour. Enter 0 only for free tuition."}
      </small>
      <label>
        Fee comments (optional)
        <textarea
          disabled={busy}
          maxLength={2000}
          value={offering.feeComments ?? ""}
          placeholder="For example: Minimum 2 hours per session; 8 hours per month. Materials charged separately."
          onChange={(e) =>
            setOffering({ ...offering, feeComments: e.target.value })
          }
        />
      </label>
      <small className="field-help">
        Shown below the fee. Minimum-hours notes do not change the hourly-rate
        filter.
      </small>
      <h4>Lesson times · Singapore time</h4>
      {lessons.map((s, i) => (
        <div className="session-editor" key={i}>
          <label>
            Day
            <select
              disabled={busy}
              value={s.day}
              onChange={(e) =>
                setLessons(
                  lessons.map((v, n) =>
                    n === i
                      ? { ...v, day: e.target.value as Lesson["day"] }
                      : v,
                  ),
                )
              }
            >
              {days.map((d) => (
                <option key={d} value={d}>
                  {label(d)}
                </option>
              ))}
            </select>
          </label>
          {(["startTime", "endTime"] as const).map((name) => (
            <label key={name}>
              {name === "startTime" ? "Start time" : "End time"}
              <TimeInput
                aria-label={name === "startTime" ? "Start time" : "End time"}
                disabled={busy}
                aria-invalid={
                  attempted &&
                  (!s.startTime || !s.endTime || s.endTime <= s.startTime)
                }
                value={s[name]}
                onChange={(e) =>
                  setLessons(
                    lessons.map((v, n) =>
                      n === i ? { ...v, [name]: e.target.value } : v,
                    ),
                  )
                }
              />
            </label>
          ))}
          <button
            type="button"
            disabled={busy}
            onClick={() => setLessons(lessons.filter((_, n) => n !== i))}
          >
            Delete time
          </button>
        </div>
      ))}
      {attempted && (invalidTimes || duplicateTimes) && (
        <p className="field-error" role="alert">
          Enter complete lesson times with the end after the start, and remove
          duplicate slots.
        </p>
      )}
      <button
        type="button"
        disabled={busy || otherLessons.length + lessons.length >= 100}
        onClick={() =>
          setLessons([
            ...lessons,
            {
              subject: offering.subject,
              level: offering.level,
              tutoringType: offering.tutoringType,
              day: "MONDAY",
              startTime: "",
              endTime: "",
            },
          ])
        }
      >
        Add lesson time
      </button>
      {attempted && tooManyTimes && (
        <p className="field-error">
          A centre can have at most 100 lesson times. Delete a time before
          adding another.
        </p>
      )}
      <div className="composer-actions">
        <button
          type="button"
          disabled={busy || Boolean(duplicate)}
          className="offering-save"
          onClick={save}
        >
          {request.offering ? "Save lesson" : "Add lesson"}
        </button>
        <button type="button" disabled={busy} onClick={() => open(null)}>
          Cancel
        </button>
      </div>
      <small className="field-help">
        Changes are not saved until you publish offered lessons from centre
        details.
      </small>
    </section>
  );
}
