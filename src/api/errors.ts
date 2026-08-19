export type ApiErrorKind =
  | "offline"
  | "timeout"
  | "unauthorized"
  | "incompatible"
  | "invalid-response"
  | "server";

const messages: Record<ApiErrorKind, string> = {
  offline: "Heaper is not reachable. Check that the desktop app and Local API are running.",
  timeout: "Heaper did not respond in time.",
  unauthorized: "The Local API token was not accepted.",
  incompatible: "This Heaper version does not support the clipper API.",
  "invalid-response": "Heaper returned a response the clipper could not read.",
  server: "Heaper could not complete the request.",
};

export class ApiError extends Error {
  constructor(
    public readonly kind: ApiErrorKind,
    public readonly mayHaveCompleted = false,
  ) {
    super(messages[kind]);
    this.name = "ApiError";
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : messages.server;
}

