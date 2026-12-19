/**
 * CouchCircle — realtime Worker entry and main room server (§7 of ARCHITECTURE.md).
 *
 * `Main` is a thin PartyServer Durable Object that delegates every lifecycle
 * event to {@link RoomEngine}, which owns the authoritative {@link RoomState},
 * the private password, all timers, and the broadcast/persist logic.
 *
 * The class names are the public URL: `routePartykitRequest` maps the `Main` and
 * `Lobby` bindings in wrangler.jsonc to `/parties/main/:id` and
 * `/parties/lobby/:id`.
 *
 * Hibernation stays off (the PartyServer default): the engine keeps live state
 * and timers in memory.
 */
import { routePartykitRequest, Server } from 'partyserver';
import type { Connection, WSMessage } from 'partyserver';
import { Lobby } from './lobby';
import { RoomEngine, SNAPSHOT_MAX_AGE_MS } from './room';

export { Lobby };

export interface Env {
  Main: DurableObjectNamespace<Main>;
  Lobby: DurableObjectNamespace<Lobby>;
  /** Comma-separated CORS allowlist for the lobby. Unset = permissive dev mode. */
  ALLOWED_ORIGINS?: string;
}

export class Main extends Server<Env> {
  private readonly engine: RoomEngine;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const server = this;
    this.engine = new RoomEngine({
      get id() {
        return server.name;
      },
      storage: {
        get: <T>(key: string) => ctx.storage.get<T>(key),
        put: async <T>(key: string, value: T) => {
          await ctx.storage.put<T>(key, value);
          // Timers don't survive eviction; the alarm does. See onAlarm.
          await ctx.storage.setAlarm(Date.now() + SNAPSHOT_MAX_AGE_MS);
        },
        deleteAll: () => ctx.storage.deleteAll(),
      },
      broadcast: (data, without) => server.broadcast(data, without),
      getConnection: (id) => server.getConnection(id),
    });
  }

  /** Restore a recent snapshot before any connection or request is handled. */
  onStart(): Promise<void> {
    return this.engine.onStart();
  }

  /**
   * Delete an abandoned room's snapshot (which holds its password) once it is
   * too old to be restored. A room with open sockets is checked again later.
   */
  async onAlarm(): Promise<void> {
    if (this.getConnections()[Symbol.iterator]().next().done) {
      await this.ctx.storage.deleteAll();
    } else {
      await this.ctx.storage.setAlarm(Date.now() + SNAPSHOT_MAX_AGE_MS);
    }
  }

  onConnect(conn: Connection): void {
    this.engine.onConnect(conn);
  }

  onMessage(sender: Connection, message: WSMessage): void {
    this.engine.onMessage(message, sender);
  }

  onClose(conn: Connection): void {
    this.engine.onClose(conn);
  }

  onError(conn: Connection): void {
    // A socket-level error is effectively a disconnect; reuse close handling.
    this.engine.onClose(conn);
  }
}

function notFound(): Response {
  return new Response('Not found', { status: 404 });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // The lobby is one HTTP-only instance, "index". Any other name would get its
    // own storage and a fresh per-IP rate limiter, so never create one.
    const routed = await routePartykitRequest(request, env, {
      onBeforeRequest: (_req, { className, name }) =>
        className === 'Lobby' && name !== 'index' ? notFound() : undefined,
      onBeforeConnect: (_req, { className }) =>
        className === 'Lobby' ? notFound() : undefined,
    });
    return routed ?? notFound();
  },
} satisfies ExportedHandler<Env>;
