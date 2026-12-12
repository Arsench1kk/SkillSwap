import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";
import { appDatabaseUrl } from "../services/demo/environment";

const hosted = process.env.SKILLSWAP_HOSTED_COURSE === "true";
const maximum = Number(process.env.SKILLSWAP_DB_POOL_MAX ?? (hosted ? 8 : 10));

export const pool = new Pool({
  connectionString: appDatabaseUrl(),
  max:
    Number.isInteger(maximum) && maximum >= 1 && maximum <= (hosted ? 8 : 10)
      ? maximum
      : hosted
        ? 8
        : 10,
  ...(hosted ? { connectionTimeoutMillis: 5_000 } : {}),
});

pool.on("error", () => console.error("[db] idle connection failed"));
export const db = drizzle(pool, { schema });
