import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";

it.each(["src/jobs/sessions/expire-feedback.ts", "src/db/expire-feedback.ts"])(
  "%s requires an explicit database",
  (script) => {
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      ["--import", "tsx", script],
      {
        env: { ...process.env, DATABASE_URL: " " },
        encoding: "utf8",
        timeout: 5_000,
      },
    );

    expect(status).toBe(1);
    expect(stdout).toBe("");
    expect(stderr.trim()).toBe("Set DATABASE_URL to the target environment.");
  },
);
