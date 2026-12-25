import { z } from "zod";

const POSTGRES_URL = /^postgres(?:ql)?:\/\//;

const requiredUrl = (name: string) =>
  z.string({ error: `${name} is required` }).pipe(z.url(`${name} must be a valid URL`));

const databaseSchema = z.object({
  DATABASE_URL: requiredUrl("DATABASE_URL").refine(
    (value) => POSTGRES_URL.test(value),
    "DATABASE_URL must be a PostgreSQL URL",
  ),
});

const authSchema = z.object({
  NEON_AUTH_BASE_URL: requiredUrl("NEON_AUTH_BASE_URL"),
  NEON_AUTH_COOKIE_SECRET: z
    .string({ error: "NEON_AUTH_COOKIE_SECRET is required" })
    .min(32, "NEON_AUTH_COOKIE_SECRET must be at least 32 characters"),
});

const encryptionSchema = z.object({
  ENCRYPTION_KEY: z
    .string({ error: "ENCRYPTION_KEY is required" })
    .regex(/^[0-9a-f]{64}$/i, "ENCRYPTION_KEY must be 64 hex characters"),
});

const appUrlSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.url("NEXT_PUBLIC_APP_URL must be a valid URL").optional(),
});

const cronSchema = z.object({
  CRON_SECRET: z.string().min(1, "CRON_SECRET must not be empty").optional(),
});

export function parse<T>(schema: z.ZodType<T>, value: unknown = process.env): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error(result.error.issues[0]?.message ?? "invalid input");
  return result.data;
}

export const databaseEnv = () => parse(databaseSchema);
export const authEnv = () => parse(authSchema);
export const encryptionEnv = () => parse(encryptionSchema);
export const appUrlEnv = () => parse(appUrlSchema);
export const cronEnv = () => parse(cronSchema);
