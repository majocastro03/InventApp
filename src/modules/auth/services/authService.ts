import { and, eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { users, type User } from "@/shared/db/schema";
import { sha256 } from "@/shared/utils/hash";

/** Verify credentials. Returns the user on success, or null if they don't match. */
export async function login(username: string, password: string): Promise<User | null> {
  const hash = await sha256(password);
  const [row] = await db
    .select()
    .from(users)
    .where(and(eq(users.username, username), eq(users.password, hash)))
    .limit(1);
  return row ?? null;
}

/** Look up a user by id — used to restore a saved session. */
export async function getUserById(id: number): Promise<User | null> {
  const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return row ?? null;
}
