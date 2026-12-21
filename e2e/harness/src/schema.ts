// Using zod for yaml parsing.
import { z } from "zod";
import { UserEntry } from "./schema/user.ts";
import { SCHEMA_VERSION } from "./schema/version.ts";
import { Action } from "./schema/actions.ts";

export const TestSpec = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id: z.string().min(1),
  users: z
    .array(UserEntry)
    .refine((entries) => {
      const ids = entries.map((e) => (typeof e === "string" ? e : e.id));
      return new Set(ids).size === ids.length;
    }, "User IDs must be unique")
    .default([]),
  bots: z
    .array(z.string().min(1))
    .refine((ids) => new Set(ids).size === ids.length, "Bot IDs must be unique")
    .default([]),
  actions: z.array(Action).default([]),
});

export type TestSpec = z.infer<typeof TestSpec>;

export * from "./schema/actions.ts";
export * from "./schema/bot.ts";
export * from "./schema/user.ts";
