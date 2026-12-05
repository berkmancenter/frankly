import { z } from "zod";

// Delete a user by ID
export const DeleteUserAction = z.strictObject({
  type: z.literal("deleteUser"),
  userId: z.string().min(1),
});
