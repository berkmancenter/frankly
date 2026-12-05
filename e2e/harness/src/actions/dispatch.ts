import type { Action } from "../schema/actions.ts";
import { deleteUser } from "./user.ts";

// call the method that matches the action type
export const dispatchAction = async (action: Action) => {
  switch (action.type) {
    case "deleteUser":
      await deleteUser(action.userId);
      break;
    default:
      // Fail typecheck if an action type has no case
      throw new Error(`Unknown action: ${action.type satisfies never}`);
  }
};
