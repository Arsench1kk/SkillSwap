import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";
import { appDatabaseUrl } from "../services/demo/environment";

export const pool = new Pool({ connectionString: appDatabaseUrl() });
export const db = drizzle(pool, { schema });
