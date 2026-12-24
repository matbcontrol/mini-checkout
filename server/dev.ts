import { createServer } from 'node:http';
import express from 'express';
import { createServer as createVite } from 'vite';
import { createApi } from './api';
import { createPool } from './db';
import { closeServer, listen, onStop, port } from './lifecycle';
import { migrate } from './migrate';
import { seed } from './seed';

// Development entry: the database, the API and the web app with hot reload in one process.

// Check the port before anything else. A second `npm run dev` has to stop here,
// it must not take the local database away from the first one.
const probe = createServer();
await listen(probe);
probe.close();

let databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  const { startLocalDatabase } = await import('./local-database');
  databaseUrl = (await startLocalDatabase('.data/dev')).url;
  console.log(`Local PostgreSQL: ${databaseUrl}`);
}
const pool = createPool(databaseUrl);
await migrate(pool);
await seed(pool);

const app = express();
const server = createServer(app);
const vite = await createVite({ server: { middlewareMode: true, hmr: { server } } });
app.use('/api', createApi(pool));
app.use(vite.middlewares);

await listen(server);
console.log(`Shop is running on http://localhost:${port}`);

onStop(async () => {
  await vite.close();
  await closeServer(server);
  await pool.end();
});
