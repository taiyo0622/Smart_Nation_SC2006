/** Safe application errors, suitable for an HTTP boundary. Never include provider secrets. */
export class AppError extends Error {
  /**
   * Construct a safe error for the shared HTTP error handler.
   *
   * Store HTTP status, stable application code and optional safe details. Never place
   * tokens, passwords, SQL diagnostics or raw provider responses in the
   * message/details.
   */
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}
export function requireCondition(
  condition: unknown,
  status: number,
  code: string,
  message: string,
): asserts condition {
  if (!condition) throw new AppError(status, code, message);
}
