import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

// TODO: Load from YAML
const projectId = "demo-default";

// Require an emulator host to avoid touching a live project
if (!process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error("Set FIREBASE_AUTH_EMULATOR_HOST to run locally.");
}

// Sets up initial config for firebase
initializeApp({ projectId });

// WIP: Will be generated from yaml
const testUser = {
  uid: "homestar",
  email: "homestar@frankly.test",
  password: "local-password",
  displayName: "Homestar Runner"
}

const user = await getAuth().createUser(testUser);
console.log(`Created ${user.uid}`);
