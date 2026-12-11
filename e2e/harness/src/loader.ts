// packages
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { z } from "zod";
// methods
import { Bot, TestSpec, UserFile } from "./schema.ts";

// Parse a YAML file and name it in any syntax error
const readYaml = (path: string): unknown => {
  const text = readFileSync(path, "utf8");
  try {
    return parse(text);
  } catch (error) {
    throw new Error(`Malformed YAML in ${path}:\n${(error as Error).message}`, { cause: error });
  }
};

// Read a YAML file and validate it
const loadYaml = <T>(path: string, schema: z.ZodType<T>): T => {
  const result = schema.safeParse(readYaml(path));
  if (!result.success) {
    throw new Error(`Invalid file ${path}:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

export const loadUser = (path: string) => loadYaml(path, UserFile);
export const loadBot = (path: string) => loadYaml(path, Bot);
export const loadTestSpec = (path: string) => loadYaml(path, TestSpec);
