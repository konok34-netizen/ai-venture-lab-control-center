import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Pool, type PoolClient } from "pg";

const directory = dirname(fileURLToPath(import.meta.url));
const migrationsDirectory = join(directory, "../../migrations");
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to run migrations");
}

const pool = new Pool({ connectionString: databaseUrl, max: 1 });

async function applyMigrations(client: PoolClient): Promise<void> {
  await client.query("SELECT pg_advisory_lock($1)", [7419202601]);
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name text PRIMARY KEY,
        checksum_sha256 text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const names = (await readdir(migrationsDirectory))
      .filter(name => /^\d+_[a-z0-9_]+\.sql$/.test(name))
      .sort();

    for (const name of names) {
      const sql = await readFile(join(migrationsDirectory, name), "utf8");
      const existing = await client.query<{ checksum_sha256: string }>(
        "SELECT checksum_sha256 FROM schema_migrations WHERE name = $1",
        [name]
      );
      const { createHash } = await import("node:crypto");
      const checksum = createHash("sha256").update(sql).digest("hex");

      if (existing.rowCount) {
        if (existing.rows[0]?.checksum_sha256 !== checksum) {
          throw new Error(`Applied migration was modified: ${name}`);
        }
        continue;
      }

      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (name, checksum_sha256) VALUES ($1, $2)",
          [name, checksum]
        );
        await client.query("COMMIT");
        process.stdout.write(`Applied ${name}\n`);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    await client.query("SELECT pg_advisory_unlock($1)", [7419202601]);
  }
}

const client = await pool.connect();
try {
  await applyMigrations(client);
} finally {
  client.release();
  await pool.end();
}
