/**
 * The slice of the server runtime that {@link RoomEngine} needs. `party/index.ts`
 * adapts a PartyServer Durable Object to this; tests pass an in-memory fake.
 * No runtime imports, so it type-checks under both the app and Worker configs.
 */

/** One live client socket. */
export interface RoomConnectionHandle {
  readonly id: string;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export interface RoomHost {
  readonly id: string;
  readonly storage: {
    get<T>(key: string): Promise<T | undefined>;
    put<T>(key: string, value: T): Promise<void>;
    deleteAll(): Promise<void>;
  };
  broadcast(data: string, without?: string[]): void;
  getConnection(id: string): RoomConnectionHandle | undefined;
}
