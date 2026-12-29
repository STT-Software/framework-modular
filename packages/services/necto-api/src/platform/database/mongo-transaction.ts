import { AsyncLocalStorage } from 'node:async_hooks';
import type { ClientSession, Connection } from 'mongoose';

const active = new AsyncLocalStorage<{ connection: Connection; session: ClientSession }>();

/** A nested connection.transaction() commits independently. Join the caller's session for cross-module writes. */
export async function inMongoTransaction<T>(connection: Connection, write: (session: ClientSession) => Promise<T>): Promise<T> {
  const current = active.getStore();
  if (current?.connection === connection) return write(current.session);

  const commit = () => connection.transaction(
    session => active.run({ connection, session }, () => write(session)),
    { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
  );
  try {
    return await commit();
  } catch (error) {
    // Concurrent first upserts may collide on _id without a transient label. Retry the whole unit once.
    if (!(error instanceof Error && 'code' in error && error.code === 11000
      && 'keyPattern' in error && (error.keyPattern as Record<string, unknown>)?._id)) throw error;
    return commit();
  }
}
