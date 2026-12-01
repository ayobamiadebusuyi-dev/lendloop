import { ConvexError } from "convex/values";

// Turns any error into a friendly message for the UI.
export function getErrorMessage(error: unknown): string {
  if (error instanceof ConvexError) {
    return typeof error.data === "string" ? error.data : "Something went wrong";
  }
  return "Something went wrong. Please try again.";
}