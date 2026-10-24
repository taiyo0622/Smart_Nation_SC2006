import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { TuitionCentre } from "../types";
import { days, levels } from "../types";

function useTimetable(centre: TuitionCentre) {
  const [subject, setSubject] = useState("");
  const [year, setYear] = useState("");
  const [day, setDay] = useState("");
  const sessions = centre.sessions.filter((s) => s.is_active !== false);
  const matches = (
    session: (typeof sessions)[number],
    s = subject,
    y = year,
    d = day,
  ) =>
    (!s || session.subject === s) &&
    (!y || session.level === y) &&
    (!d || session.day === d);
  const subjects = [
    ...new Set(
      sessions.filter((s) => matches(s, "", year, day)).map((s) => s.subject),
    ),
  ].sort();
  const years = [
    ...new Set(
      sessions.filter((s) => matches(s, subject, "", day)).map((s) => s.level),
    ),
  ].sort(
    (a, b) =>
      levels.indexOf(a as (typeof levels)[number]) -
        levels.indexOf(b as (typeof levels)[number]) || a.localeCompare(b),
  );
  const knownDays = new Set(
    sessions.filter((s) => matches(s, subject, year, "")).map((s) => s.day),
  );
  const lessonDays = days.filter((d) => knownDays.has(d));
  useEffect(() => {
    if (subject && !subjects.includes(subject)) setSubject("");
    if (year && !years.includes(year)) setYear("");
    if (day && !lessonDays.includes(day as (typeof days)[number])) setDay("");
  }, [subject, year, day, subjects.join(), years.join(), lessonDays.join()]);
  return {
    centre,
    sessions,
    visibleSessions: sessions.filter((s) => matches(s)),
    subject,
    year,
    day,
    subjects,
    years,
    lessonDays,
    setSubject,
    setYear,
    setDay,
    clearFilters: () => {
      setSubject("");
      setYear("");
      setDay("");
    },
  };
}
const Context = createContext<ReturnType<typeof useTimetable> | undefined>(
  undefined,
);
/** Public centre-local filters never inherit child, preference or shortlist state. */
export function CentreLessonProvider({
  centre,
  children,
}: {
  centre: TuitionCentre;
  children: ReactNode;
}) {
  return (
    <Context.Provider value={useTimetable(centre)}>{children}</Context.Provider>
  );
}
export function useCentreLessons() {
  const value = useContext(Context);
  if (!value)
    throw new Error("useCentreLessons must be inside CentreLessonProvider");
  return value;
}
