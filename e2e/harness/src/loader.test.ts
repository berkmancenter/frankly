// Packages
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
// Methods
import { loadBot, loadTestSpec, loadUser } from "./loader.ts";
import { SCHEMA_VERSION } from "./schema/version.ts";

const definitions = join(import.meta.dirname, "..", "definitions");
const temp = mkdtempSync(join(tmpdir(), "harness-"));

afterAll(() => rmSync(temp, { recursive: true }));

// Write a throwaway YAML file and return its path
const yamlFile = (name: string, content: string) => {
  const path = join(temp, `${name}.yaml`);
  writeFileSync(path, content);
  return path;
};

describe("committed definitions", () => {
  // Users
  it.each(readdirSync(join(definitions, "users")))("loads user %s", (file) => {
    const user = loadUser(join(definitions, "users", file));
    expect(`${user.id}.yaml`).toBe(file);
  });

  // Bots
  it.each(readdirSync(join(definitions, "bots")))("loads bot %s", (file) => {
    const bot = loadBot(join(definitions, "bots", file));
    expect(`${bot.id}.yaml`).toBe(file);

    // The referenced user must load
    loadUser(join(definitions, "users", `${bot.user}.yaml`));
  });

  // Specs
  it.each(readdirSync(join(definitions, "specs")))("loads spec %s", (file) => {
    const spec = loadTestSpec(join(definitions, "specs", file));
    expect(`${spec.id}.yaml`).toBe(file);

    // Every referenced user must load
    for (const entry of spec.users) {
      if (typeof entry === "string") loadUser(join(definitions, "users", `${entry}.yaml`));
    }

    // Every referenced bot must load
    for (const id of spec.bots) loadBot(join(definitions, "bots", `${id}.yaml`));
  });
});

describe("loadTestSpec", () => {
  const version = `schemaVersion: ${SCHEMA_VERSION}\n`;

  it("names the file when it is missing", () => {
    const path = join(temp, "missing.yaml");
    expect(() => loadTestSpec(path)).toThrow(path);
  });

  it("defaults users to an empty list", () => {
    const path = yamlFile("empty", `${version}id: empty\n`);
    expect(loadTestSpec(path).users).toEqual([]);
  });

  it("rejects duplicate users", () => {
    const path = yamlFile("dup", `${version}id: dup\nusers: [a, a]\n`);
    expect(() => loadTestSpec(path)).toThrow("User IDs must be unique");
  });

  it("rejects duplicate bots", () => {
    const path = yamlFile("dup-bot", `${version}id: dup-bot\nbots: [a, a]\n`);
    expect(() => loadTestSpec(path)).toThrow("Bot IDs must be unique");
  });

  it("loads actions in order", () => {
    const actions = [
      { type: "deleteUser", userId: "a" },
      { type: "deleteUser", userId: "b" },
    ];
    const path = yamlFile("acts", `${version}id: acts\nactions: ${JSON.stringify(actions)}\n`);
    expect(loadTestSpec(path).actions).toEqual(actions);
  });

  it("rejects an unknown action", () => {
    const path = yamlFile("bad-act", `${version}id: bad-act\nactions:\n  - type: explode\n`);
    expect(() => loadTestSpec(path)).toThrow("actions[0].type");
  });

  it("rejects unknown keys", () => {
    const path = yamlFile("typo", `${version}id: typo\nuser: [a]\n`);
    expect(() => loadTestSpec(path)).toThrow('Unrecognized key: "user"');
  });

  it("rejects an unknown schema version", () => {
    const path = yamlFile("future", `schemaVersion: ${SCHEMA_VERSION + 1}\nid: future\n`);
    expect(() => loadTestSpec(path)).toThrow("schemaVersion");
  });

  it("names the file when YAML is malformed", () => {
    const path = yamlFile("broken", "users: [a\n");
    expect(() => loadTestSpec(path)).toThrow(path);
  });
});

describe("loadUser", () => {
  const user = "id: a\naccount:\n  email: a@frankly.test\nprofile:\n  displayName: A\n";

  it("requires a schema version", () => {
    const path = yamlFile("no-version", user);
    expect(() => loadUser(path)).toThrow("schemaVersion");
  });

  it("rejects a bad email", () => {
    const bad = user.replace("a@frankly.test", "nope");
    const path = yamlFile("bad-email", `schemaVersion: ${SCHEMA_VERSION}\n${bad}`);
    expect(() => loadUser(path)).toThrow("account.email");
  });
});

describe("loadBot", () => {
  const version = `schemaVersion: ${SCHEMA_VERSION}\n`;

  it("rejects a bot without a user", () => {
    const path = yamlFile("no-user", `${version}id: no-user\n`);
    expect(() => loadBot(path)).toThrow("at user");
  });

  it("rejects unknown keys", () => {
    const path = yamlFile("extra", `${version}id: extra\nuser: a\nmeetingRole: host\n`);
    expect(() => loadBot(path)).toThrow('Unrecognized key: "meetingRole"');
  });
})
