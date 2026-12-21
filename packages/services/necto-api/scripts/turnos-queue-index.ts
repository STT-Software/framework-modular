import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { mongo } from 'mongoose';
import { ATTENDING_INDEX } from '../src/modules/turnos/infrastructure/ticket.schema';

const legacyName = 'businessId_1_attendedBy.operatorId_1';
const legacyKey = { businessId: 1, 'attendedBy.operatorId': 1 };

/** Mongoose creates the new index on startup but leaves the old, more restrictive one in place. */
export async function migrateQueueIndex(tickets: mongo.Collection, apply: boolean) {
  const indexes = await tickets.listIndexes().toArray();
  const previous = indexes.find((index) => index.name === legacyName);
  if (!previous) return 'No legacy attendance index found.';
  if (!isDeepStrictEqual(previous.key, legacyKey) || !previous.unique ||
    !isDeepStrictEqual(previous.partialFilterExpression, ATTENDING_INDEX.options.partialFilterExpression)) {
    throw new Error('Unexpected legacy index definition. No indexes changed.');
  }
  if (!apply) return 'Dry run. Use --apply to replace the business-wide limit with the per-queue limit.';
  // Wait for the replacement to exist before relaxing the old constraint. Never sync or drop unrelated indexes.
  await tickets.createIndex(ATTENDING_INDEX.key, ATTENDING_INDEX.options);
  await tickets.dropIndex(legacyName);
  return 'Replaced the legacy attendance index. No tickets changed.';
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--apply')) throw new Error('The only supported option is --apply.');
  const env = resolve(__dirname, '../.env');
  if (!process.env.MONGODB_URI && existsSync(env)) process.loadEnvFile(env);
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required.');
  const client = new mongo.MongoClient(process.env.MONGODB_URI);
  try {
    const db = client.db();
    if (!(await db.listCollections({ name: 'turnos_tickets' }).hasNext())) {
      console.log('No existing turnos_tickets collection to migrate.');
      return;
    }
    console.log(await migrateQueueIndex(db.collection('turnos_tickets'), args.includes('--apply')));
  } finally {
    await client.close();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
