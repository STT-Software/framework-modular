import type { CloudMessage } from './cloud-api';
import type { WhatsAppContact } from './channel';
import type { AssignedRoute } from './events';
import type { Line, OutgoingJob, PendingText } from './queue';
import type { MenuState } from './welcome-menu';

export const WINDOW_MS = 24 * 60 * 60 * 1000;
export const menuKey = (id: string) => 'menu/' + id;

export interface MenuActivation extends Line {
  version: string;
  activatedAt: Date;
}

export interface Conversation {
  state: MenuState;
  version: string;
  lastAt: Date;
  sourceId: string;
  route?: AssignedRoute;
  advisorGroup?: string;
}

export interface MenuStep {
  state: MenuState;
  route?: AssignedRoute;
  reply?: CloudMessage['content'];
  modules: string;
}

export abstract class WhatsAppMenuStore {
  abstract lastOptOut(line: Line, contact: WhatsAppContact): Promise<Date | null>;
  abstract activation(line: Line): Promise<MenuActivation | null>;
  abstract configure(line: Line, enabled: boolean, now: Date): Promise<boolean>;
  /** undefined delegates to ordinary routing, null means the entry was already handled or lost its lease. */
  abstract transition(entry: PendingText, activation: MenuActivation | null, now: Date,
    decide: (previous: Conversation | null, prompt: OutgoingJob | null) => MenuStep): Promise<MenuStep | null | undefined>;
  abstract canDispatch(job: OutgoingJob, now: Date): Promise<boolean>;
  /** null means a normal pending message, [] means a stale request for a handoff. */
  abstract resolveAdvisor(line: Line, id: string, route: AssignedRoute | null, actorId: string, now: Date): Promise<PendingText[] | null>;
}
