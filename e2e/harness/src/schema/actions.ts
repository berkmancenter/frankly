import { z } from "zod";
import { DeleteUserAction } from "./actions/user.ts";

// Every action a spec can list
export const Action = z.discriminatedUnion("type", [
  DeleteUserAction,
]);

export type Action = z.infer<typeof Action>;
