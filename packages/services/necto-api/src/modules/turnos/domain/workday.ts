import type { TicketActor } from './ticket';

export interface WorkdayState {
  revision: number;
  closedDay: string | null;
  closureId: string | null;
}

export interface QueueSummary {
  queueId: string;
  name: string;
  created: number;
  completed: number;
  noShow: number;
  cancelled: number;
  waiting: number;
  attending: number;
  carried: number;
}

export interface Closure {
  id: string;
  day: string;
  timezone: string;
  at: Date;
  by: TicketActor;
  cancelledWaiting: number;
  carried: number;
  queues: QueueSummary[];
  reopenedAt: Date | null;
  reopenedBy: TicketActor | null;
}

export abstract class WorkdayRepository {
  abstract state(businessId: string): Promise<WorkdayState>;
  /** Write the same document inside every issuance, session start and closing transaction. */
  abstract lock(businessId: string): Promise<WorkdayState>;
  abstract summary(businessId: string, from: Date, to: Date): Promise<QueueSummary[]>;
  abstract recent(businessId: string): Promise<Closure[]>;
  abstract cancelWaiting(businessId: string, actor: TicketActor, at: Date): Promise<number>;
  abstract close(businessId: string, closure: Closure): Promise<void>;
  abstract reopen(businessId: string, id: string, actor: TicketActor, at: Date): Promise<void>;
}
