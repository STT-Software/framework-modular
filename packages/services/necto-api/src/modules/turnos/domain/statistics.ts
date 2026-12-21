import type { TurnosConfiguration } from './configuration';
import { dailySeries, hourlySeries, totalsOf } from './metrics';
import type { DayRange } from './range';
import type { MetricTicket } from './ticket.repository';

function groupTotals(rows: readonly MetricTicket[], labels: Map<string, string>, group: 'queues' | 'operators') {
  const buckets = new Map<string, MetricTicket[]>();
  for (const row of rows) {
    const id = group === 'queues' ? row.queueId : row.attendedBy?.operatorId;
    if (!id) continue;
    const bucket = buckets.get(id) ?? [];
    bucket.push(row);
    buckets.set(id, bucket);
    // Preserve historical activity of a deleted queue or a former team member.
    if (!labels.has(id)) labels.set(id, group === 'queues' ? row.queueName : row.attendedBy!.name);
  }
  return [...labels].map(([id, name]) => ({ name, ...totalsOf(buckets.get(id) ?? []) }))
    .sort((a, b) => b.created - a.created || a.name.localeCompare(b.name));
}

export function periodStatistics(rows: MetricTicket[], range: DayRange, timezone: string, limit: number) {
  const tickets = rows.slice(0, limit);
  return {
    range: { from: range.fromDay, to: range.toDay, days: range.days },
    totals: {
      ...totalsOf(tickets),
      waiting: tickets.filter(ticket => ticket.status === 'waiting').length,
      attending: tickets.filter(ticket => ticket.status === 'attending').length,
    },
    daily: dailySeries(tickets, range, timezone),
    hourly: hourlySeries(tickets, timezone),
    truncated: rows.length > limit,
  };
}

export function breakdown(rows: MetricTicket[], config: TurnosConfiguration, queueId?: string) {
  const queues = config.queues.filter(q => !queueId || q.id === queueId);
  const operators = config.operators.filter(op => !queueId || op.queueIds.includes(queueId));
  return {
    queues: groupTotals(rows, new Map(queues.map(q => [q.id, q.name])), 'queues'),
    operators: groupTotals(rows, new Map(operators.map(op => [op.id, op.name])), 'operators'),
  };
}
