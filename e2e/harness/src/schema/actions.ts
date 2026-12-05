import { z } from "zod";
import { DeleteUserAction, CreateUserAction } from "./actions/user.ts";

// Every action a spec can list
export const Action = z.discriminatedUnion("type", [
  CreateUserAction,
  DeleteUserAction,
]);
export type Action = z.infer<typeof Action>;
