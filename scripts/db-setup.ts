// Creates or updates the tables. Safe to run again. Needs DATABASE_URL.
import pg from "pg";
import { SCHEMA } from "../src/lib/schema.ts";

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL first");
const c = new pg.Client({ connectionString: url });
await c.connect();
try {
  await c.query("begin");
  await c.query("select pg_advisory_xact_lock(727274)"); // One setup at a time.
  await c.query(SCHEMA);
  await c.query("commit");
  const { rows } = await c.query("select count(*)::int as n from information_schema.tables where table_schema = 'public'");
  console.log(`Database ready: ${rows[0].n} tables`);
} finally {
  await c.end();
}
