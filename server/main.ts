import { createServer } from 'node:http';
import path from 'node:path';
import express from 'express';
import { createApi } from './api';
import { createPool } from './db';
import { closeServer, listen, onStop, port } from './lifecycle';
import { migrate } from './migrate';
import { seed } from './seed';

// Production entry. `npm run build` bundles it into dist/server.js, next to the web app in dist/web.

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('Set DATABASE_URL, for example postgres://user:password@localhost:5432/shop');
  process.exit(1);
}
const pool = createPool(databaseUrl);
await migrate(pool);
await seed(pool);

const webDir = path.join(import.meta.dirname, 'web');
const app = express();
app.use('/api', createApi(pool));
app.use(express.static(webDir));
// Any other address is a page of the web app, react-router decides which one.
app.get('/{*path}', (_req, res) => res.sendFile('index.html', { root: webDir }));

const server = createServer(app);
await listen(server);
console.log(`Shop is running on http://localhost:${port}`);

onStop(async () => {
  await closeServer(server);
  await pool.end();
});
