const DEFAULT_PORT = 3000;
const DEFAULT_DB_POOL_MAX = 5;

function readPositiveInteger(
  value: string | undefined,
  fallback: number,
): number {
  if (value === undefined || value.trim() === "") {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Expected a positive integer, received: ${value}`);
  }

  return parsed;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  host: process.env.HOST ?? "127.0.0.1",
  port: readPositiveInteger(process.env.PORT, DEFAULT_PORT),
  databaseUrl: process.env.DATABASE_URL?.trim() ?? "",
  dbPoolMax: readPositiveInteger(process.env.DB_POOL_MAX, DEFAULT_DB_POOL_MAX),
} as const;

export function hasDatabaseConfiguration(): boolean {
  return (
    Boolean(env.databaseUrl) && !env.databaseUrl.startsWith("replace-with-")
  );
}
