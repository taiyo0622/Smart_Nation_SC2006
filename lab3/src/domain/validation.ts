import { z } from "zod";
import {
  days,
  levels,
  modes,
  regions,
  primarySubjectMessage,
  roles,
  subjects,
  subjectsForLevel,
} from "./types.js";

export const uuid = z.uuid();
const text = (max: number) => z.string().trim().min(1).max(max);
const unique = <T>(items: T[]) => new Set(items).size === items.length;
const set = <T extends z.ZodType>(item: T, min: number, max: number) =>
  z.array(item).min(min).max(max).refine(unique, "Values must be distinct");
/** Accept and discard the retired priority so older clients remain compatible. */
export const rankingPrioritiesData = z
  .array(z.enum(["TRAVEL_TIME", "MONTHLY_FEE", "RATING"]))
  .min(1)
  .max(3)
  .refine(unique, "Values must be distinct")
  .transform((values) => {
    const supported = values.filter(
      (priority): priority is "TRAVEL_TIME" | "MONTHLY_FEE" =>
        priority !== "RATING",
    );
    return supported.length ? supported : ["MONTHLY_FEE" as const];
  });
const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm in Asia/Singapore");
export const coordinate = z.strictObject({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
export const slot = z
  .strictObject({ day: z.enum(days), startTime: time, endTime: time })
  .refine((v) => v.endTime > v.startTime, {
    message: "End must be after start",
    path: ["endTime"],
  });
export const childData = z
  .strictObject({
    name: text(64),
    level: z.enum(levels),
    subjects: set(z.enum(subjects), 1, 13),
  })
  .superRefine((v, ctx) => {
    const allowed = subjectsForLevel(v.level);
    if (v.subjects.some((s) => !allowed.includes(s)))
      ctx.addIssue({
        code: "custom",
        message: primarySubjectMessage,
        path: ["subjects"],
      });
  });
export const preferenceData = z
  .strictObject({
    subject: z.enum(subjects),
    budget: z.number().int().min(1).max(2000).nullable().default(null),
    budgetUnit: z.enum(["HOURLY", "MONTHLY"]).default("MONTHLY"),
    preferredRegions: set(z.enum(regions), 1, 5).default([...regions]),
    availabilitySlots: z
      .array(
        slot
          .safeExtend({
            departureTime: time.nullable().optional(),
          })
          .refine((v) => !v.departureTime || v.departureTime < v.endTime, {
            message:
              "Departure must be before the lesson availability window ends",
            path: ["departureTime"],
          }),
      )
      .max(50)
      .default([]),
    origin: z
      .strictObject({
        address: text(500),
        ...coordinate.shape,
        bufferMinutes: z.number().int().min(0).max(60).default(0),
        maxTravelMinutes: z.number().int().min(5).max(120).default(60),
      })
      .nullable()
      .default(null),
    primaryTransportMode: z.enum(modes).default("PUBLIC_TRANSPORT"),
    comparisonModes: set(z.enum(modes), 2, 4).default([
      "PUBLIC_TRANSPORT",
      "CAR",
      "BUS",
    ]),
    rankingPriorities: rankingPrioritiesData.optional(),
  })
  .superRefine((v, ctx) => {
    if (v.budgetUnit === "MONTHLY" && v.budget !== null && v.budget < 50)
      ctx.addIssue({
        code: "custom",
        path: ["budget"],
        message: "Legacy monthly budgets must be at least S$50",
      });
    if (!v.comparisonModes.includes(v.primaryTransportMode))
      ctx.addIssue({
        code: "custom",
        path: ["comparisonModes"],
        message: "Include the primary mode",
      });
    if (!v.origin && v.rankingPriorities?.includes("TRAVEL_TIME"))
      ctx.addIssue({
        code: "custom",
        path: ["rankingPriorities"],
        message: "Travel ranking requires an origin",
      });
    v.availabilitySlots.forEach((a, i) =>
      v.availabilitySlots.slice(0, i).forEach((b) => {
        if (
          a.day === b.day &&
          a.startTime < b.endTime &&
          a.endTime > b.startTime
        )
          ctx.addIssue({
            code: "custom",
            path: ["availabilitySlots", i],
            message: "Slots must not overlap",
          });
      }),
    );
  });
export const searchFilter = z.strictObject({
  latitude: z.coerce.number().min(-90).max(90).default(1.3521),
  longitude: z.coerce.number().min(-180).max(180).default(103.8198),
  radiusKm: z.coerce.number().int().min(1).max(20).optional(),
  keyword: text(160).optional(),
  location: text(160).optional(),
  level: z.enum(levels).optional(),
  subject: z.enum(subjects).optional(),
  region: z.enum(regions).optional(),
  maxFee: z.coerce.number().int().nonnegative().optional(),
});
/** Map keywords resolve only published centres; address lookup is a separate endpoint. */
export const mapSearchFilter = searchFilter
  .omit({ location: true })
  .extend({
    zoom: z.coerce.number().int().min(9).max(18).default(9),
    west: z.coerce.number().min(-180).max(180).optional(),
    south: z.coerce.number().min(-85).max(85).optional(),
    east: z.coerce.number().min(-180).max(180).optional(),
    north: z.coerce.number().min(-85).max(85).optional(),
    group: z.string().min(1).max(160).optional(),
    offset: z.coerce.number().int().min(0).max(1000000).default(0),
  })
  .refine(
    (v) => {
      const values = [v.west, v.south, v.east, v.north];
      return (
        values.every((x) => x === undefined) ||
        (values.every((x) => x !== undefined) &&
          v.west! <= v.east! &&
          v.south! <= v.north!)
      );
    },
    { message: "Provide complete, ordered viewport bounds" },
  );
export type MapSearchFilter = z.infer<typeof mapSearchFilter>;

export const sessionData = z
  .strictObject({
    sessionId: uuid.optional(),
    tutoringType: z.enum(["GROUP", "INDIVIDUAL"]).optional(),
    day: z.enum(days),
    startTime: time,
    endTime: time,
    subject: z.enum(subjects),
    level: z.enum(levels),
  })
  .refine((v) => v.endTime > v.startTime, {
    message: "End must be after start",
    path: ["endTime"],
  });
// Old drafts/submissions can contain obsolete exam metadata. Discard only that
// key before strict validation; do not mutate historical JSON or relax other fields.
export const offeringData = z.preprocess(
  (input) => {
    if (input && typeof input === "object" && !Array.isArray(input)) {
      const { exam: _obsolete, ...lesson } = input as Record<string, unknown>;
      return lesson;
    }
    return input;
  },
  z.strictObject({
    subject: z.enum(subjects),
    level: z.enum(levels),
    tutoringType: z.enum(["GROUP", "INDIVIDUAL"]),
    hourlyRate: z
      .number()
      .finite()
      .min(0)
      .max(10000)
      .refine(
        (value) => Math.abs(value * 100 - Math.round(value * 100)) < 0.000001,
        "Use no more than two decimal places",
      )
      .nullable(),
    feeComments: z.string().trim().max(2000).optional(),
  }),
);
const profileBase = z.strictObject({
  placeId: text(255).nullable().optional(),
  businessIdentifier: text(100),
  name: text(160),
  address: text(500),
  postalCode: z.string().regex(/^\d{6}$/),
  latitude: coordinate.shape.latitude,
  longitude: coordinate.shape.longitude,
  contactEmail: z.email().max(320),
  phoneNumber: text(32),
  description: z.string().trim().max(5000).optional(),
  openingHours: z.record(z.string(), z.unknown()).optional(),
  region: z.enum(regions),
  levelsOffered: set(z.enum(levels), 0, levels.length).default([]),
  subjectsOffered: set(z.enum(subjects), 0, 13).default([]),
  feePerMonth: z.number().int().nonnegative().optional(),
  offerings: z
    .array(offeringData)
    .min(1)
    .max(levels.length * subjects.length * 2)
    .optional(),
  sessions: z.array(sessionData).min(1).max(100),
});
/** Identity-only registration projection. Historical full snapshots can be read
 * through this projection without rewriting them or validating unrelated lessons. */
export const centreDetailsData = profileBase
  .pick({
    placeId: true,
    name: true,
    businessIdentifier: true,
    address: true,
    postalCode: true,
    latitude: true,
    longitude: true,
    region: true,
    contactEmail: true,
    phoneNumber: true,
    description: true,
    openingHours: true,
  })
  .strip();
/** New details writes reject lesson/protected fields; incomplete private drafts are valid. */
export const centreDetailsDraftData = centreDetailsData.strict().partial();
/** Immediately editable contact details; reviewed identity/location fields are omitted. */
export const centreContactEditData = profileBase
  .pick({
    contactEmail: true,
    phoneNumber: true,
    description: true,
    openingHours: true,
  })
  .strict();

export const profileData = profileBase
  .superRefine((v, ctx) => {
    const offeredLevels = v.offerings
      ? [...new Set(v.offerings.map((o) => o.level))]
      : v.levelsOffered;
    const offeredSubjects = v.offerings
      ? [...new Set(v.offerings.map((o) => o.subject))]
      : v.subjectsOffered;
    if (!offeredLevels.length)
      ctx.addIssue({
        code: "custom",
        path: ["levelsOffered"],
        message: "Add at least one level",
      });
    if (!offeredSubjects.length)
      ctx.addIssue({
        code: "custom",
        path: ["subjectsOffered"],
        message: "Add at least one subject",
      });
    if (!v.offerings && v.feePerMonth === undefined)
      ctx.addIssue({
        code: "custom",
        path: ["offerings"],
        message: "Add subject-level hourly fees",
      });
    v.offerings?.forEach((o, i) => {
      if (o.hourlyRate === null)
        ctx.addIssue({
          code: "custom",
          path: ["offerings", i, "hourlyRate"],
          message: "Enter the hourly fee",
        });
      if (
        v
          .offerings!.slice(0, i)
          .some(
            (other) =>
              other.subject === o.subject &&
              other.level === o.level &&
              other.tutoringType === o.tutoringType,
          )
      )
        ctx.addIssue({
          code: "custom",
          path: ["offerings", i],
          message:
            "This subject, level and tutoring format is already configured",
        });
      if (
        !v.sessions.some(
          (s) =>
            s.subject === o.subject &&
            s.level === o.level &&
            s.tutoringType === o.tutoringType,
        )
      )
        ctx.addIssue({
          code: "custom",
          path: ["offerings", i],
          message: "Add a lesson time for this offering",
        });
    });
    v.sessions.forEach((s, i) => {
      if (
        !offeredLevels.includes(s.level) ||
        !offeredSubjects.includes(s.subject)
      )
        ctx.addIssue({
          code: "custom",
          path: ["sessions", i],
          message: "Session level and subject must be offered",
        });
      if (
        v.sessions
          .slice(0, i)
          .some(
            (other) =>
              other.day === s.day &&
              other.startTime === s.startTime &&
              other.endTime === s.endTime &&
              other.subject === s.subject &&
              other.level === s.level &&
              (other.tutoringType ?? null) === (s.tutoringType ?? null),
          )
      )
        ctx.addIssue({
          code: "custom",
          path: ["sessions", i],
          message: "Duplicate session",
        });
      if (
        v.offerings &&
        !v.offerings.some(
          (o) =>
            o.subject === s.subject &&
            o.level === s.level &&
            o.tutoringType === s.tutoringType,
        )
      )
        ctx.addIssue({
          code: "custom",
          path: ["sessions", i],
          message: "Select the tutoring format and fee for this lesson",
        });
    });
  })
  .transform((v) => ({
    ...v,
    levelsOffered: v.offerings
      ? [...new Set(v.offerings.map((o) => o.level))]
      : v.levelsOffered,
    subjectsOffered: v.offerings
      ? [...new Set(v.offerings.map((o) => o.subject))]
      : v.subjectsOffered,
  }));
// Private drafts accept incomplete fields but reject protected/unknown fields.
/** New centre writes are hourly-only. Keep profileData for historical compatibility reads. */
export const hourlyPublicationData = profileData.superRefine((value, ctx) => {
  if (value.feePerMonth !== undefined)
    ctx.addIssue({
      code: "custom",
      path: ["feePerMonth"],
      message:
        "Monthly pricing is no longer accepted. Enter subject-level SGD/hour rates.",
    });
  if (!value.offerings?.length)
    ctx.addIssue({
      code: "custom",
      path: ["offerings"],
      message: "Add complete subject-level hourly fees before publishing.",
    });
  // Primary levels only take primary subjects (e.g. no P2 Chemistry). Checked on
  // publish, not on reads, so older saved listings can still be displayed.
  value.offerings?.forEach((o, i) => {
    if (!subjectsForLevel(o.level).includes(o.subject))
      ctx.addIssue({
        code: "custom",
        path: ["offerings", i, "subject"],
        message: primarySubjectMessage,
      });
  });
  value.sessions.forEach((session, i) => {
    if (!subjectsForLevel(session.level).includes(session.subject))
      ctx.addIssue({
        code: "custom",
        path: ["sessions", i, "subject"],
        message: primarySubjectMessage,
      });
  });
});

export const draftData = z
  .strictObject(profileBase.shape)
  .partial()
  .extend({
    levelsOffered: set(z.enum(levels), 0, levels.length).optional(),
    subjectsOffered: set(z.enum(subjects), 0, 13).optional(),
    sessions: z
      .array(
        z.strictObject({
          ...sessionData.shape,
          startTime: time.or(z.literal("")),
          endTime: time.or(z.literal("")),
        }),
      )
      .max(100)
      .optional(),
  });
/** Approved owners may keep an incomplete lesson buffer, including an empty list.
 * Publishing still uses profileData and rejects missing rates/times or the final deletion. */
export const lessonDraftData = draftData
  .pick({
    offerings: true,
    sessions: true,
    levelsOffered: true,
    subjectsOffered: true,
  })
  .extend({
    offerings: z
      .array(offeringData)
      .max(levels.length * subjects.length * 2)
      .optional(),
  });
export const registrationData = z.strictObject({
  representativeName: text(160),
  authorityEvidence: text(10000),
});
export const decisionData = z.strictObject({
  decision: z.enum(["APPROVED", "DENIED"]),
  reason: text(2000),
  version: z.number().int().positive(),
});
export const accountRegistration = z.strictObject({
  displayName: text(64),
  role: z.enum(["PARENT", "TUITION_CENTRE"]),
});
export const accountContact = z.strictObject({
  displayName: text(64),
  contactEmail: z
    .email()
    .max(320)
    .transform((v) => v.toLowerCase()),
});
export const accountEdit = accountContact.extend({
  expectedUpdatedAt: z.iso.datetime().optional(),
});
export const invitationData = accountContact.extend({ role: z.enum(roles) });
export const accountAction = z.strictObject({
  action: z.enum(["SUSPEND", "REACTIVATE", "REMOVE", "CHANGE_ROLE"]),
  expectedUpdatedAt: z.iso.datetime().optional(),
  confirmed: z.boolean().default(false),
  role: z.enum(roles).optional(),
});
export const messageData = z.strictObject({
  body: text(2000),
  clientSendKey: text(128),
});
export const comparisonData = z.strictObject({
  childId: uuid,
  centreIds: set(uuid, 2, 4),
});
export const travelData = z.strictObject({
  childId: uuid,
  centreIds: set(uuid, 1, 4),
  modes: set(z.enum(modes), 2, 4),
});
export const pageData = z
  .strictObject({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    before: z.iso.datetime().optional(),
    beforeMessageId: uuid.optional(),
  })
  .refine(
    (v) => Boolean(v.before) === Boolean(v.beforeMessageId),
    "Supply both before and beforeMessageId for a cursor",
  );
export type ChildData = z.infer<typeof childData>;
export type PreferenceData = Omit<
  z.infer<typeof preferenceData>,
  "budgetUnit"
> & { budgetUnit?: "HOURLY" | "MONTHLY" };
export type ProfileData = z.infer<typeof profileData>;
export type CentreIdentityData = z.infer<typeof centreDetailsData>;
export type CentreContactEditData = z.infer<typeof centreContactEditData>;
export type DraftData = z.infer<typeof draftData>;
export type SearchFilter = z.infer<typeof searchFilter>;
