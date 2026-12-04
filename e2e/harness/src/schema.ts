// Using zod for yaml parsing.
import { z } from "zod";

const SCHEMA_VERSION = 1;

// Defines structure expected from user yaml files
export const User = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id: z.string().min(1),
  account: z.strictObject({
    email: z.email(),
  }),
  profile: z.strictObject({
    displayName: z.string().min(1),
  }),
});

export type User = z.infer<typeof User>;

export const toFirebaseAuthUser = ({ id, account, profile }: User) => {
  return {
    uid: id,
    email: account.email,
    displayName: profile.displayName,
    password: "local-password",
  }
}
