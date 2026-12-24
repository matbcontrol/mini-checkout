import { once } from 'node:events';
import type { Server } from 'node:http';

export const port = Number(process.env.PORT || 3000);

/** Starts the server or ends the process with a hint when the port is taken. */
export async function listen(server: Server): Promise<void> {
  server.listen(port);
  try {
    await once(server, 'listening');
  } catch (error) {
    console.error(
      `Cannot listen on port ${port} (${(error as NodeJS.ErrnoException).code}). Stop the program ` +
        'that uses it or set another port in the PORT variable, for example PORT=3001 in a .env file.',
    );
    process.exit(1);
  }
}

/** Lets running requests finish. Browsers also keep unused connections open, those are dropped. */
export async function closeServer(server: Server): Promise<void> {
  const closed = once(server, 'close');
  server.close();
  setTimeout(() => server.closeAllConnections(), 2000).unref();
  await closed;
}

/** Runs the cleanup on Ctrl+C, on docker stop and when the terminal window is closed. */
export function onStop(cleanup: () => Promise<void>): void {
  let stopping = false;
  const stop = async () => {
    if (stopping) return; // npm forwards Ctrl+C, so one key press can arrive twice.
    stopping = true;
    await cleanup();
    process.exit();
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, stop);
}
