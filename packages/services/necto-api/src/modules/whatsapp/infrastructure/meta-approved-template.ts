import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type ApprovedTemplate, selectApprovedTemplate, TEMPLATE_NAMES, type TemplateEvent, WhatsAppTemplateDirectory,
} from '../domain/approved-template';
import type { CloudCredentials } from '../domain/cloud-api';

const TIMEOUT_MS = 5_000;
const MAX_ROWS = 10;
const MAX_BYTES = 64 * 1024;

async function readPage(response: Response): Promise<unknown[] | null> {
  if (response.status !== 200 || !response.body || Number(response.headers.get('content-length')) > MAX_BYTES) {
    await response.body?.cancel();
    return null;
  }
  // Enforce the limit on decoded bytes even for compressed or chunked Graph responses.
  const chunks: Uint8Array[] = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.byteLength;
    if (length > MAX_BYTES) return null;
    chunks.push(chunk);
  }
  const page: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  if (!page || typeof page !== 'object' || 'error' in page || !('data' in page)
    || !Array.isArray(page.data) || page.data.length > MAX_ROWS) return null;
  // Never follow an opaque next URL or choose from a partial set of translations.
  if ('paging' in page && (!page.paging || typeof page.paging !== 'object' || 'next' in page.paging)) return null;
  return page.data;
}

@Injectable()
export class MetaApprovedTemplateDirectory extends WhatsAppTemplateDirectory {
  private readonly version: string | undefined;

  constructor(config: ConfigService) {
    super();
    this.version = config.get<string>('WHATSAPP_GRAPH_VERSION');
  }

  async approved({ wabaId, accessToken }: CloudCredentials, event: TemplateEvent): Promise<ApprovedTemplate | null> {
    if (!Object.hasOwn(TEMPLATE_NAMES, event) || !this.version || !/^v[1-9]\d*\.\d+$/.test(this.version)
      || typeof wabaId !== 'string' || !/^\d+$/.test(wabaId)
      || typeof accessToken !== 'string' || !accessToken || /\s/.test(accessToken)) return null;

    const url = new URL(`https://graph.facebook.com/${this.version}/${wabaId}/message_templates`);
    url.searchParams.set('fields', 'id,name,language,status,category,parameter_format,components');
    url.searchParams.set('name', TEMPLATE_NAMES[event]);
    url.searchParams.set('language', JSON.stringify(['es', 'es_CO']));
    url.searchParams.set('limit', String(MAX_ROWS));
    try {
      const response = await fetch(url, {
        method: 'GET', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const candidates = await readPage(response);
      return candidates && selectApprovedTemplate(event, candidates);
    } catch {
      // A failed lookup cannot authorize dispatch. Graph errors and credentials stay out of the queue.
      return null;
    }
  }
}
