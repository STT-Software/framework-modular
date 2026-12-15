import 'reflect-metadata';
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { DEFAULT_CHANNEL_CONFIG } from '../../domain/conversation-config';
import { AgentMessageDto, ChannelConfigDto, ConversationActionDto, InboundDto } from './pedidos-conversations.dto';

function invalid<T extends object>(type: new () => T, body: object) {
  return validateSync(plainToInstance(type, body), { whitelist: true, forbidNonWhitelisted: true }).length > 0;
}

it('accepts supported channels and bounded text, rejects client-controlled identity and unknown fields', () => {
  const inbound = { channel: 'whatsapp', phone: '3001234567', text: 'Hello' };
  assert.equal(invalid(InboundDto, inbound), false);
  for (const patch of [{ channel: 'email' }, { phone: 'abc' }, { apiKey: 'x' }, { businessId: 'other' }, { text: ' ' }]) {
    assert.ok(invalid(InboundDto, { ...inbound, ...patch }));
  }
  assert.equal(invalid(AgentMessageDto, { text: 'x'.repeat(4096), isInternalNote: true }), false);
  assert.ok(invalid(AgentMessageDto, { text: 'x'.repeat(4097) }));
  assert.ok(invalid(AgentMessageDto, { text: 'Hello', author: 'bot' }));
  assert.ok(invalid(ConversationActionDto, { action: 'crmStageOverride', crmStageOverride: 'invalid' }));
  assert.ok(invalid(ConversationActionDto, { action: 'pipelineOverride', pipelineOverride: { stage: 'closing' } }));
});

it('rejects credentials and unknown fields even inside templates and FAQs', () => {
  assert.equal(invalid(ChannelConfigDto, DEFAULT_CHANNEL_CONFIG), false);
  assert.equal(invalid(ChannelConfigDto, { masterAutoReply: false }), false);
  for (const body of [
    { apiKey: 'x' }, { accessToken: 'x' }, { assistantName: null }, { openTime: '27:62' },
    { templates: [{ ...DEFAULT_CHANNEL_CONFIG.templates[0], apiKey: 'x' }] },
    { faqs: [{ ...DEFAULT_CHANNEL_CONFIG.faqs[0], secret: 'x' }] },
  ]) assert.ok(invalid(ChannelConfigDto, body));
});
