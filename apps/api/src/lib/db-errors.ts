function extractPgCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined;
  const err = error as { code?: unknown; cause?: { code?: unknown } };
  if (typeof err.code === "string") return err.code;
  if (typeof err.cause?.code === "string") return err.cause.code;
  return undefined;
}

export function isUniqueViolation(error: unknown): boolean {
  return extractPgCode(error) === "23505";
}

export function isForeignKeyViolation(error: unknown): boolean {
  return extractPgCode(error) === "23503";
}

export function parsePositiveId(raw: string): number | null {
  const id = Number.parseInt(raw, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}
