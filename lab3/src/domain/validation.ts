import { z } from "zod";
import {
  days,
  levels,
  modes,
  priorities,
  regions,
  roles,
  subjects,
} from "./types.js";

export const uuid = z.uuid();
const text = (max: number) => z.string().trim().min(1).max(max);
const unique = <T>(items: T[]) => new Set(items).size === items.length;
const set = <T extends z.ZodType>(item: T, min: number, max: number) =>
  z.array(item).min(min).max(max).refine(unique, "Values must be distinct");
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
export const childData = z.strictObject({
  name: text(64),
  level: z.enum(levels),
  subjects: set(z.enum(subjects), 1, 13),
});
export const preferenceData = z
  .strictObject({
    subject: z.enum(subjects),
    budget: z.number().int().min(50).max(2000),
    preferredRegions: set(z.enum(regions), 1, 5),
    availabilitySlots: z.array(slot).min(1).max(50),
    origin: z
      .strictObject({
        address: text(500),
        ...coordinate.shape,
        bufferMinutes: z.number().int().min(0).max(60),
        maxTravelMinutes: z.number().int().min(5).max(120),
      })
      .nullable()
      .default(null),
    primaryTransportMode: z.enum(modes).default("PUBLIC_TRANSPORT"),
    comparisonModes: set(z.enum(modes), 2, 4).default([
      "PUBLIC_TRANSPORT",
      "CAR",
      "BUS",
    ]),
    rankingPriorities: set(z.enum(priorities), 1, 3).optional(),
  })
  .superRefine((v, ctx) => {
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
  keyword: text(160).optional(),
  location: text(160).optional(),
  level: z.enum(levels).optional(),
  subject: z.enum(subjects).optional(),
  region: z.enum(regions).optional(),
  maxFee: z.coerce.number().int().nonnegative().optional(),
});
export const sessionData = z
  .strictObject({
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
export const profileData = z
  .strictObject({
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
    levelsOffered: set(z.enum(levels), 1, 11),
    subjectsOffered: set(z.enum(subjects), 1, 13),
    feePerMonth: z.number().int().nonnegative(),
    sessions: z.array(sessionData).min(1).max(100),
  })
  .superRefine((v, ctx) =>
    v.sessions.forEach((s, i) => {
      if (
        !v.levelsOffered.includes(s.level) ||
        !v.subjectsOffered.includes(s.subject)
      )
        ctx.addIssue({
          code: "custom",
          path: ["sessions", i],
          message: "Session level and subject must be offered",
        });
      if (
        v.sessions
          .slice(0, i)
          .some((other) => JSON.stringify(other) === JSON.stringify(s))
      )
        ctx.addIssue({
          code: "custom",
          path: ["sessions", i],
          message: "Duplicate session",
        });
    }),
  );
// Private drafts accept incomplete fields but reject protected/unknown fields.
export const draftData = z.strictObject(profileData.shape).partial();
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
export const invitationData = accountContact.extend({ role: z.enum(roles) });
export const accountAction = z.strictObject({
  action: z.enum(["SUSPEND", "REACTIVATE", "REMOVE", "CHANGE_ROLE"]),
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
export type PreferenceData = z.infer<typeof preferenceData>;
export type ProfileData = z.infer<typeof profileData>;
export type SearchFilter = z.infer<typeof searchFilter>;
