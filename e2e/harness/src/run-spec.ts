// Packages
import { join } from "node:path";
import { initializeApp } from "firebase-admin/app";
// Methods
import { createUser } from "./actions/user.ts";
import { loadBot, loadTestSpec, loadUser } from "./loader.ts";
import { dispatchAction } from "./actions/dispatch.ts";

const DEFAULT_PROJECT_ID = "demo-default";

// Require an emulator host to avoid touching a live project
if (!process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error("Set FIREBASE_AUTH_EMULATOR_HOST to run locally.");
}

const name = process.argv[2];
if (!name) {
  throw new Error("Usage: run-spec.ts <name>");
}

// Load every user before creating any
const root = join(import.meta.dirname, "..", "definitions");
const spec = loadTestSpec(join(root, "specs", `${name}.yaml`));
const userFile = (id: string) => loadUser(join(root, "users", `${id}.yaml`));
const users = new Map(
  spec.users
    .map((entry) => (typeof entry === "string" ? userFile(entry) : entry))
    .map((user) => [user.id, user]),
);

// Add each bot's user, once
for (const id of spec.bots) {
  const bot = loadBot(join(root, "bots", `${id}.yaml`));
  if (!users.has(bot.user)) users.set(bot.user, userFile(bot.user));
}

initializeApp({ projectId: DEFAULT_PROJECT_ID });

console.log(`Running Spec:${spec.id} with ${users.size} users`);
for (const user of users.values()) {
  await createUser(user);
  console.log(`✓ createUser ${user.id}`);
}

for (const action of spec.actions) {
  await dispatchAction(action);
  console.log(`✓ ${action.type} ${action.userId}`);
}
