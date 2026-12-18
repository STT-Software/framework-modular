import assert from 'node:assert/strict';
import { it } from 'node:test';
import { newConversation, appendMessage } from './conversation-operations';
import { runAnalysis, scheduleAnalysis, startOpportunity } from './opportunity';
import { PIPELINE_STAGES, type AutomationRule } from './opportunity-types';
import { validateRules } from './pipeline-assistance';

const at = new Date('2026-12-17T12:00:00Z');
const due = new Date(at.getTime() + 60_000);
function fixture(text = 'Ya transferí', threshold: AutomationRule['threshold'] = 'high') {
  const thread = newConversation('shop', { phone: '3001234567', channel: 'whatsapp' }, at);
  const sale = startOpportunity(thread, at);
  for (let i = 0; i < 5; i++) appendMessage(thread, at, { author: 'customer', text });
  const settings = { enabled: true, version: 2, rules: PIPELINE_STAGES.map(stage => ({ stage, phrase: '', threshold })) };
  scheduleAnalysis(thread, settings);
  thread.version++;
  return { thread, sale, settings };
}

it('honors local thresholds and keeps negative messages and low confidence under human review', () => {
  for (const [text, threshold, stage] of [
    ['Ya transferí', 'high', 'payment_validation'], ['Ya transferí', 'suggest', 'initial_contact'],
    ['No pagué', 'medium', 'initial_contact'], ['¿Ya transferí?', 'medium', 'initial_contact'],
    ['Necesito el precio', 'high', 'initial_contact'], ['Necesito el precio', 'medium', 'follow_up'],
  ] as const) {
    const { thread, sale, settings } = fixture(text, threshold);
    assert.equal(runAnalysis(thread, settings, at), false);
    assert.equal(runAnalysis(thread, settings, due), true);
    assert.equal(sale.stage, stage);
    assert.equal(sale.outcome, 'open');
    assert.equal(thread.messages.length, 5);
    assert.equal(runAnalysis(thread, settings, due), false);
  }
});

it('honors exact normalized criteria and rejects ambiguous stage mappings', () => {
  const { thread, sale, settings } = fixture('  Envíame  la oferta ');
  settings.rules[1].phrase = 'enviame la oferta';
  validateRules(settings.rules);
  runAnalysis(thread, settings, due);
  assert.equal(sale.stage, 'offer_sent');
  settings.rules[2].phrase = 'ENVÍAME LA OFERTA';
  assert.throws(() => validateRules(settings.rules));
});

it('protects overrides and linked orders and invalidates stale jobs', () => {
  for (const flag of ['manual', 'order', 'paused', 'closed', 'disabled', 'version', 'settings', 'resolved']) {
    const { thread, settings, sale } = fixture();
    if (flag === 'manual') sale.manual = true;
    if (flag === 'order') sale.orderId = 'order';
    if (flag === 'paused') sale.assistancePaused = true;
    if (flag === 'closed') thread.status = 'closed';
    if (flag === 'disabled') settings.enabled = false;
    if (flag === 'version') thread.version++;
    if (flag === 'settings') settings.version++;
    if (flag === 'resolved') sale.outcome = 'lost';
    assert.equal(runAnalysis(thread, settings, due), flag === 'manual' || flag === 'order');
    assert.equal(sale.stage, 'initial_contact');
  }
});
