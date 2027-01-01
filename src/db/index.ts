import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

function makeDb() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  return drizzle(createClient({ url }), { schema });
}

type Db = ReturnType<typeof makeDb>;
let cached: Db | null = null;

export function getDb(): Db {
  cached ??= makeDb();
  return cached;
}
export type { Db };
export { schema };
