import type { Conversation, MenuStep } from './conversation';
import type { AssignedRoute } from './events';
import { type OutgoingJob, type PendingText, sameLine } from './queue';
import { moduleRoute } from './routing';
import { decideMenu, type MenuChoice, type MenuModule, type MenuResult } from './welcome-menu';

const buttonId = (source: string, choice: MenuChoice) => 'necto:' + source + ':' + choice;

function sentPrompt(entry: PendingText, prompt: OutgoingJob | null, previous: Conversation | null) {
  const { from } = entry.event;
  return !!prompt && !!prompt.messageId
    && ['accepted', 'sent', 'delivered', 'read'].includes(prompt.status)
    && sameLine(entry, prompt) && prompt.menuVersion === previous?.version
    && prompt.message.recipient.kind === from.kind && prompt.message.recipient.value === from.value;
}

export function routeMenu(name: string, modules: MenuModule[], entry: PendingText, previous: Conversation | null,
  prompt: OutgoingJob | null, quoted: AssignedRoute | null): MenuStep {
  const { event } = entry;
  const delivered = sentPrompt(entry, prompt, previous);
  const matches = delivered && prompt?.messageId === event.replyToMessageId;
  // Two consecutive greetings may arrive together, before the customer could possibly have seen an option.
  const state = previous?.state === 'menu' && !delivered ? 'idle' : previous?.state ?? 'idle';
  const base = { modules: modules.join(',') };
  if (state === 'opted-out') return { ...base, state };
  const restart = () => decideMenu(name, modules, 'idle', { text: 'Menú' });
  let result: MenuResult;
  if (event.buttonId) {
    const content = prompt?.message.content;
    const choices: MenuChoice[] = [...modules, 'advisor'];
    const choice = previous && matches && content?.kind === 'buttons'
      && content.buttons.some(button => button.id === event.buttonId && button.title === event.text)
      && choices.find(id => buttonId(previous.sourceId, id) === event.buttonId);
    // The visible label of an unrecognized or stale button must never select a module.
    if (!choice && state === 'advisor') return { ...base, state };
    result = choice ? decideMenu(name, modules, state, { choice }) : restart();
  } else {
    const destination = event.replyToMessageId && !matches ? quoted?.module ?? null : undefined;
    result = decideMenu(name, modules, state, { text: event.text }, destination);
  }

  const step: MenuStep = { ...base, state: result.state };
  if (result.state === 'turnos' || result.state === 'pedidos') {
    if (quoted?.module === result.state) step.route = quoted;
    else step.route = previous?.route?.module === result.state ? previous.route : moduleRoute(result.state);
  }
  if (result.reply) {
    const body = { text: result.reply, replyToMessageId: event.messageId };
    step.reply = result.buttons.length
      ? { ...body, kind: 'buttons', buttons: result.buttons.map(({ id, title }) => ({ id: buttonId(entry._id, id), title })) }
      : { ...body, kind: 'text' };
  }
  return step;
}
