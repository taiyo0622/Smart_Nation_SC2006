import type { LessonSchedule } from "../../../src/domain/shortlistContext";
import { LoginLink } from "./AuthContinuation";
import { useAuth } from "../contexts/AuthContext";
import { useLessonShortlist } from "../contexts/LessonShortlistContext";
export function LessonSaveButton({
  sessionId,
  schedule,
  centreId,
  summary = "Selected lesson",
}: {
  sessionId: string;
  schedule?: LessonSchedule;
  centreId: string;
  summary?: string;
}) {
  const { account, loading } = useAuth();
  if (loading) return null;
  if (!account)
    return <LoginLink role="PARENT">Log in to save this lesson</LoginLink>;
  if (account.role !== "PARENT" || account.status !== "ACTIVE") return null;
  return (
    <Save
      sessionId={sessionId}
      centreId={centreId}
      summary={summary}
      {...(schedule ? { schedule } : {})}
    />
  );
}
function Save({
  sessionId,
  schedule,
  centreId,
  summary,
}: {
  sessionId: string;
  schedule?: LessonSchedule;
  centreId: string;
  summary: string;
}) {
  const s = useLessonShortlist(),
    entry = s.entries.find((e) => e.sessionId === sessionId);
  const converting = s.replacement?.centreId === centreId;
  return (
    <div className="shortlist-actions">
      <button
        className="button"
        disabled={
          !s.loaded ||
          s.loading ||
          s.busy ||
          (!entry && s.entries.length >= 20 && !converting)
        }
        onClick={() => {
          if (s.cart.some((i) => i.sessionId === sessionId))
            s.removeFromCart(sessionId);
          else if (entry && !converting) void s.remove(entry.entryId);
          else s.queue(sessionId, centreId, summary, schedule);
        }}
      >
        {s.cart.some((i) => i.sessionId === sessionId)
          ? "In selection ✓"
          : entry && !converting
            ? "Remove saved lesson"
            : "Add lesson"}
      </button>
      {!s.loaded && !s.loading && (
        <button className="button" onClick={() => void s.reload()}>
          Retry saved lessons
        </button>
      )}
    </div>
  );
}
export function LessonShortlistStatus() {
  const s = useLessonShortlist();
  return (
    <>
      {s.error && (
        <p role="alert">
          {s.error}{" "}
          <button onClick={() => void s.reload()}>Retry saved lessons</button>
        </p>
      )}
      {s.actionError && <p role="alert">{s.actionError}</p>}
      {s.message && <p role="status">{s.message}</p>}
      {s.loaded && s.entries.length >= 20 && (
        <p>
          Your shortlist has 20 items. Remove an item or convert a centre-only
          save to add another lesson.
        </p>
      )}
      {s.replacement && (
        <p role="status">
          Choose a lesson at {s.replacement.centre?.name ?? "this centre"} to
          replace your centre-only save.{" "}
          <button onClick={s.cancelConversion}>Cancel conversion</button>
        </p>
      )}
    </>
  );
}
