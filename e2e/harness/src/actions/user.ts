import { getAuth } from "firebase-admin/auth";
import type { User } from "../schema/user.ts";

export const DEFAULT_LOCAL_PASSWORD = "local-password";

export const createUser = async ({ id, account, profile }: User) =>
  getAuth().createUser({
    uid: id,
    email: account.email,
    displayName: profile.displayName,
    password: DEFAULT_LOCAL_PASSWORD,
  });

export const backendChangeEmail = async (user: User, email: string) =>
  getAuth().updateUser(user.id, { email });
