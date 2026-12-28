import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { mongo } from 'mongoose';
import { IDENTITY_DOCUMENT_INDEX } from '../src/modules/auth/infrastructure/super-admin.schema';
import { PERSONAL_PHONE_INDEX } from '../src/modules/onboarding/infrastructure/onboarding-profile.schema';

/** Mongoose creates the partial indexes on startup, but the old indexes still reject a second missing value. */
export async function migrateOptionalProfileIndexes(admins: mongo.Collection, profiles: mongo.Collection, apply: boolean) {
  const targets = [
    { collection: admins, legacy: 'identityDocumentType_1_identityDocument_1', replacement: IDENTITY_DOCUMENT_INDEX },
    { collection: profiles, legacy: 'phone_1', replacement: PERSONAL_PHONE_INDEX },
  ];
  const changes: string[] = [];
  const pending: typeof targets = [];
  for (const target of targets) {
    const { collection, legacy, replacement } = target;
    const indexes = await collection.listIndexes().toArray().catch((error: unknown) => {
      if (error instanceof mongo.MongoServerError && error.code === 26) return []; // No collection yet.
      throw error;
    });
    if (!indexes.length) continue;
    const previous = indexes.find((index) => index.name === legacy);
    if (previous && (!previous.unique || previous.sparse || previous.partialFilterExpression || previous.collation ||
      !isDeepStrictEqual(Object.entries(previous.key), Object.entries(replacement.key)))) {
      throw new Error(`Unexpected definition of ${legacy}. No indexes changed.`);
    }
    if (previous) {
      pending.push(target);
      changes.push(`${collection.collectionName}: replace ${legacy} with ${replacement.options.name}.`);
    }
  }
  // Create both replacements first. MongoDB rejects any incompatible existing definition before we drop anything.
  if (apply) {
    for (const { collection, replacement } of pending) {
      await collection.createIndex(replacement.key, replacement.options);
    }
    for (const { collection, legacy } of pending) await collection.dropIndex(legacy);
  }
  return changes;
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
    const apply = args.includes('--apply');
    const changes = await migrateOptionalProfileIndexes(
      db.collection('super_admins'), db.collection('onboarding_profiles'), apply,
    );
    console.log(apply ? 'Migration applied.' : 'Dry run. Use --apply to migrate.');
    console.log(changes.join('\n') || 'No legacy profile indexes found.');
  } finally {
    await client.close();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    // A database error may include the complete identity document or phone.
    console.error(error instanceof mongo.MongoServerError
      ? `MongoDB rejected the index migration (code ${error.code}).`
      : error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
