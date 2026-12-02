import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AgendaError, dateValue, isPast, localTime, overlaps, slotStarts } from './appointment';
import type { Professional } from './configuration';

const monday = '2026-12-07';
const professional: Professional = {
  id: 'professional',
  name: 'Andrea',
  specialty: '',
  slotMinutes: 30,
  availability: [{ day: 'mon', ranges: [{ start: '08:15', end: '09:45' }, { start: '10:15', end: '11:00' }] }],
};

test('slots start on the professional’s blocks and fit wholly within a work range', () => {
  assert.deepEqual(slotStarts(professional, monday, 45), ['08:15', '08:45', '10:15']);
  assert.deepEqual(slotStarts(professional, monday, 60), ['08:15', '08:45']);
  assert.deepEqual(slotStarts(professional, '2026-12-08', 45), []);
});

test('different starting times can overlap, but adjacent or different dates do not', () => {
  const first = { date: monday, time: '08:15', durationMinutes: 45 } as const;
  assert.equal(overlaps(first, { ...first, time: '08:45' }), true);
  assert.equal(overlaps(first, { ...first, time: '09:00' }), false);
  assert.equal(overlaps(first, { ...first, date: '2026-12-08' }), false);
});

test('elapsed slots follow the local business date and invalid calendar dates are rejected', () => {
  const now = localTime(new Date('2026-12-08T01:10:00Z'), 'America/Bogota');
  assert.deepEqual(now, { date: monday, time: '20:10' });
  assert.equal(isPast({ date: monday, time: '20:00' }, now), true);
  assert.equal(isPast({ date: '2026-12-08', time: '00:00' }, now), false);
  assert.throws(() => dateValue('2026-02-30'), AgendaError);
});
