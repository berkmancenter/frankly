// Packages
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
// methods
import { loadUser } from "./loader.ts";
import { toFirebaseAuthUser } from './schema.ts';
// types
import type { User } from './schema.ts';

// TODO: Load from YAML
const projectId = "demo-default";

// Require an emulator host to avoid touching a live project
if (!process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error("Set FIREBASE_AUTH_EMULATOR_HOST to run locally.");
}

// Sets up initial config for firebase
initializeApp({ projectId });

// Create users
const homestarDefinition: User = loadUser("users/homestar.yaml");
const homestarFirebaseAuth = toFirebaseAuthUser(homestarDefinition);
const homestarUser = await getAuth().createUser(homestarFirebaseAuth);
console.log(`Created ${homestarUser.uid}`);

const strongbadDefinition: User = loadUser("users/strongbad.yaml");
const strongbadFirebaseAuth = toFirebaseAuthUser(strongbadDefinition);
const strongbadUser = await getAuth().createUser(strongbadFirebaseAuth);
console.log(`Created ${strongbadUser.uid}`);

const thecheatDefinition: User = loadUser("users/thecheat.yaml");
const thecheatFirebaseAuth = toFirebaseAuthUser(thecheatDefinition);
const thecheatUser = await getAuth().createUser(thecheatFirebaseAuth);
console.log(`Created ${thecheatUser.uid}`);
