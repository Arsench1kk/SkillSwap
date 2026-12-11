import { defineConfig } from "drizzle-kit";
import { appDatabaseUrl } from "./src/services/demo/environment";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: appDatabaseUrl(),
  },
});
