// packages
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { z } from "zod";
import { TestSpec, UserFile } from "./schema.ts";

// Read a YAML file and validate it
const loadYaml = <T>(path: string, schema: z.ZodType<T>): T => {
  const result = schema.safeParse(parse(readFileSync(path, "utf8")));
  if (!result.success) {
    throw new Error(`Invalid file ${path}:\n${z.prettifyError(result.error)}`);
  }
  return result.data
}

export const loadUser = (path: string) => loadYaml(path, UserFile);
export const loadTestSpec = (path: string) => loadYaml(path, TestSpec);
