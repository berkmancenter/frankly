// packages
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { z } from "zod";
// methods
import { User } from "./schema.ts";

// Read a user file and validate it
export function loadUser(path: string): User {
  const data: unknown = parse(readFileSync(path, "utf8"));
  const result = User.safeParse(data);
  if (!result.success) {
    throw new Error(`Invalid user in ${path}:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
