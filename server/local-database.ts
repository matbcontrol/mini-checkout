import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { type AddressInfo, createServer } from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * For development and tests only: runs a real PostgreSQL from the embedded-postgres package,
 * so nobody has to install a server first.
 *
 * The binaries are driven by pg_ctl and not by the package's own start(). That one launches
 * postgres.exe directly, which refuses to run in an administrator terminal on Windows.
 * pg_ctl gives up those rights first, and it can stop the server cleanly.
 */
export async function startLocalDatabase(directory: string) {
  const dataDir = path.resolve(directory);
  const logFile = path.join(dataDir, 'server.log');
  try {
    const { initdb, pg_ctl } = await loadBinaries();
    const pgCtl = (...args: string[]) =>
      execFileSync(pg_ctl, [...args, '-D', dataDir], { stdio: 'ignore', windowsHide: true });
    const stop = () => {
      try {
        pgCtl('stop', '-m', 'fast');
      } catch {
        // It was not running.
      }
    };

    stop(); // A killed run leaves its server behind.
    if (!existsSync(dataDir)) {
      const options = ['-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C', '--no-sync'];
      execFileSync(initdb, [...options, '-D', dataDir], { stdio: 'pipe' });
    }
    const port = await findFreePort();
    pgCtl('start', '-l', logFile, '-o', `-h 127.0.0.1 -p ${port}`);
    process.once('exit', stop); // The server is a separate process and would outlive this one.
    return { url: `postgres://postgres@127.0.0.1:${port}/postgres`, stop };
  } catch (cause) {
    throw new Error(
      `The local PostgreSQL did not start. Look into ${logFile}, delete ${dataDir} to begin ` +
        'from scratch, or set DATABASE_URL to use a server of your own.',
      { cause },
    );
  }
}

async function loadBinaries(): Promise<{ initdb: string; pg_ctl: string }> {
  const platform = process.platform === 'win32' ? 'windows' : process.platform;
  const binaries = await import(`@embedded-postgres/${platform}-${process.arch}`);

  // Links the shared libraries on Linux and macOS. The package does this in its install script,
  // and npm 12 does not run install scripts by default.
  const script = path.resolve(binaries.initdb, '../../../scripts/hydrate-symlinks.js');
  const { hydrateSymlinks } = await import(pathToFileURL(script).href);
  await hydrateSymlinks();
  return binaries;
}

async function findFreePort(): Promise<number> {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  server.close();
  await once(server, 'close');
  return port;
}
