import { db } from "./client";
import { users } from "./schema";
import { sha256 } from "@/shared/utils/hash";

/**
 * Ensure a default administrator exists on first launch.
 * Credentials: usuario `admin` / contraseña `admin` (stored as a SHA-256 hash).
 * Additional users are created manually in the database.
 */
export async function seedDefaults(): Promise<void> {
  const existing = await db.select({ id: users.id }).from(users).limit(1);
  if (existing.length > 0) return;

  await db.insert(users).values({
    username: "admin",
    password: await sha256("admin"),
    name: "Administrador",
    role: "admin",
  });
}
