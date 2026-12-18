import { z } from "zod";
import { SCHEMA_VERSION } from "./version.ts";

// Define a user, inline, or in a file
export const User = z.strictObject({
  id: z.string().min(1),
  account: z.strictObject({
    email: z.email(),
  }),
  profile: z.strictObject({
    displayName: z.string().min(1),
  }),
});

export type User = z.infer<typeof User>;

// Require a schema version in user files
export const UserFile = User.extend({
  schemaVersion: z.literal(SCHEMA_VERSION),
});

// Accept a user ID or an inline user
export const UserEntry = z.union([z.string().min(1), User]);
export type UserEntry = z.infer<typeof UserEntry>;
