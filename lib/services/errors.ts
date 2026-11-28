export type ErrorCode = "bad_request" | "not_found" | "internal";

export class ServiceError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
  get status() {
    return this.code === "bad_request" ? 400 : this.code === "not_found" ? 404 : 500;
  }
}
