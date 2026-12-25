/** Reaches the screen as a short code it knows how to explain. */
export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}
