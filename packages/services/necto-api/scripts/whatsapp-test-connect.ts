import { createInterface } from 'node:readline/promises';
import { ConfigService } from '@nestjs/config';
import { createConnection, mongo, Types } from 'mongoose';
import { sameLine, type Line } from '../src/modules/whatsapp/domain/queue';
import {
  MongoWhatsAppConnectionRepository, WhatsAppConnectionRecord, WhatsAppConnectionSchema,
} from '../src/modules/whatsapp/infrastructure/mongo-whatsapp-connection.repository';
import { WhatsAppTokenCipher } from '../src/modules/whatsapp/infrastructure/whatsapp-token.cipher';
import { isWhatsAppTestEnvironment, validateEnv } from '../src/platform/config/env.validation';

/** Only these messages may be printed. Driver, terminal and Graph errors may contain secrets. */
class SetupError extends Error {}

function isLocalMongo(uri: string): boolean {
  if (!uri.startsWith('mongodb://')) return false;
  try {
    // Parse with the same driver that will connect. No socket is opened by the constructor.
    const { hosts, proxyHost } = new mongo.MongoClient(uri, { directConnection: true }).options;
    return !proxyHost && hosts.length === 1 && ['localhost', '127.0.0.1', '::1'].includes(hosts[0].host ?? '');
  } catch {
    return false;
  }
}

export function testSettings(env: NodeJS.ProcessEnv, args: string[]) {
  if (args.length) throw new SetupError('No command-line arguments are accepted. Use the hidden token prompt.');
  if (!isWhatsAppTestEnvironment(env.NODE_ENV)) throw new SetupError('Only local development or test is allowed.');
  const required = (name: string) => {
    const value = env[name];
    if (!value?.trim()) throw new SetupError(`Missing ${name}.`);
    return value;
  };
  const uri = required('MONGODB_URI');
  if (!isLocalMongo(uri)) throw new SetupError('MONGODB_URI must point directly to one loopback host.');
  const line: Line = {
    businessId: required('WHATSAPP_TEST_BUSINESS_ID'),
    wabaId: required('WHATSAPP_TEST_WABA_ID'),
    phoneNumberId: required('WHATSAPP_TEST_PHONE_NUMBER_ID'),
  };
  const version = required('WHATSAPP_GRAPH_VERSION');
  required('WHATSAPP_APP_SECRET');
  required('WHATSAPP_VERIFY_TOKEN');
  required('WHATSAPP_TEST_RECIPIENT');
  required('NECTO_WHATSAPP_ENCRYPTION_KEY');
  try {
    validateEnv(env);
  } catch (error) {
    // The platform validator only identifies variable names and constraints.
    throw new SetupError(error instanceof Error ? error.message : 'Invalid server configuration.');
  }
  return { uri, line, version };
}

function requireTerminal(input: { isTTY?: boolean }, output: { isTTY?: boolean }) {
  if (!input.isTTY || !output.isTTY) throw new SetupError('An interactive terminal is required.');
}

export async function promptToken(
  input: NodeJS.ReadableStream & { isTTY?: boolean } = process.stdin,
  output: NodeJS.WritableStream & { isTTY?: boolean } = process.stdout,
): Promise<string> {
  requireTerminal(input, output);
  // Terminal mode disables local echo. No output stream is attached to the line editor.
  const editor = createInterface({ input, terminal: true, historySize: 0 });
  const abort = new AbortController();
  editor.once('SIGINT', () => abort.abort());
  editor.once('close', () => abort.abort());
  try {
    output.write('Temporary WhatsApp access token (hidden): ');
    return await editor.question('', { signal: abort.signal });
  } catch {
    throw new SetupError('Token entry cancelled.');
  } finally {
    editor.close();
    output.write('\n');
  }
}

async function verifyLine(line: Line, version: string, token: string): Promise<boolean> {
  const url = new URL(`https://graph.facebook.com/${version}/${line.wabaId}/phone_numbers?fields=id`);
  const signal = AbortSignal.timeout(10_000);
  while (!signal.aborted) {
    const response = await fetch(url.href, {
      method: 'GET', headers: { Authorization: `Bearer ${token}` }, redirect: 'error', signal,
    });
    if (!response.ok) return false;
    const page = await response.json() as {
      data?: { id?: string }[];
      error?: unknown;
      paging?: { next?: string; cursors?: { after?: string } };
    };
    if (!Array.isArray(page?.data) || page.error !== undefined) return false;
    if (page.data.some(number => number?.id === line.phoneNumberId)) return true;
    // Never follow a provider-supplied URL with the bearer token.
    const cursor = page.paging?.next && page.paging.cursors?.after;
    if (typeof cursor !== 'string' || !cursor || cursor === url.searchParams.get('after')) return false;
    url.searchParams.set('after', cursor);
  }
  return false;
}

export async function connectTestLine(
  { line, version }: Pick<ReturnType<typeof testSettings>, 'line' | 'version'>,
  repository: Pick<MongoWhatsAppConnectionRepository, 'find' | 'save'>,
  readToken = promptToken,
): Promise<void> {
  const current = await repository.find(line.businessId);
  if (current && !sameLine(current, line)) throw new SetupError('The business already has a different WhatsApp line.');
  const accessToken = await readToken();
  if (!/^[!-~]+$/.test(accessToken)) throw new SetupError('Invalid access token format.');
  if (!await verifyLine(line, version, accessToken).catch(() => false)) {
    throw new SetupError('Cannot verify the WhatsApp line. Check the token, permissions, account and phone number ID.');
  }
  // The write repeats the ownership check atomically if another process connected a line meanwhile.
  await repository.save({ ...line, accessToken }, true);
}

async function main() {
  const settings = testSettings(process.env, process.argv.slice(2));
  requireTerminal(process.stdin, process.stdout);
  const connection = createConnection(settings.uri, { directConnection: true, serverSelectionTimeoutMS: 5000 });
  try {
    await connection.asPromise();
    const business = await connection.collection('businesses').findOne({
      _id: new Types.ObjectId(settings.line.businessId), status: 'active', deletedAt: null,
    }, { projection: { _id: 1 } });
    if (!business) throw new SetupError('An active local business is required.');
    const model = connection.model<WhatsAppConnectionRecord>(WhatsAppConnectionRecord.name, WhatsAppConnectionSchema);
    const repository = new MongoWhatsAppConnectionRepository(model, new WhatsAppTokenCipher(new ConfigService(process.env)));
    await repository.onModuleInit();
    await connectTestLine(settings, repository);
    console.log('WhatsApp line verified and encrypted credential saved locally. No message was sent.');
  } finally {
    await connection.close();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error instanceof SetupError ? error.message : 'Local WhatsApp connection failed. Check MongoDB and line ownership.');
    process.exitCode = 1;
  });
}
