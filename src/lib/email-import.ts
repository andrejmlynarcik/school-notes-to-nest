import { z } from "zod";
export const emailImportSchema = z.object({
  from: z.string().trim().min(1).max(320),
  subject: z.string().trim().min(1).max(500),
  body: z.string().trim().min(1).max(30000),
  date: z.string().datetime({ offset: true }),
});
export const aiActionsSchema = z.object({
  actions: z.array(
    z
      .object({
        kind: z.enum(["event", "post", "task"]),
        title: z.string().min(1).max(300),
        details: z.string().max(12000),
        starts_at: z.string().datetime({ offset: true }).nullable(),
        ends_at: z.string().datetime({ offset: true }).nullable(),
        due_date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .nullable(),
        child_name: z.string().nullable(),
      })
      .refine((a) => a.kind !== "event" || a.starts_at !== null, "Events require a date"),
  ),
});
