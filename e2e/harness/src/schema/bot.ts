import { z } from "zod";
import { SCHEMA_VERSION } from "./version.ts";

// A bot is an automated actor for a user
export const Bot = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id: z.string().min(1),
  user: z.string().min(1),
});

export type Bot = z.infer<typeof Bot>;
