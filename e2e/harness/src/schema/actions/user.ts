import { z } from "zod";
import { UserEntry } from "../user.ts";

// Create a user, given by ID or inline
export const CreateUserAction = z.strictObject({
  type: z.literal("createUser"),
  user: UserEntry,
});

// Delete a user by ID
export const DeleteUserAction = z.strictObject({
  type: z.literal("deleteUser"),
  userId: z.string().min(1),
});
