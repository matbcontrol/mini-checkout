import { rmSync } from 'node:fs';
import { startLocalDatabase } from '../server/local-database';

/** Starts one PostgreSQL server for the whole run, unless DATABASE_URL points to another one. */
export default async function setup() {
  if (process.env.DATABASE_URL) return;

  const directory = `.data/test-${process.pid}`;
  const database = await startLocalDatabase(directory);
  process.env.DATABASE_URL = database.url; // The test workers inherit it.

  return () => {
    database.stop();
    rmSync(directory, { recursive: true, force: true });
  };
}
