import type { levels } from "./types.js";

/** Individual school years are the academic grouping; no exam pathway is inferred. */
export type AcademicYear = (typeof levels)[number];
