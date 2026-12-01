import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConfigurationError, initialConfiguration, validateSettings, type Professional } from './configuration';

const professional: Professional = {
  id: 'professional',
  name: 'Ada',
  specialty: 'Consultation',
  slotMinutes: 30,
  availability: [{ day: 'mon', ranges: [{ start: '09:00', end: '12:00' }, { start: '13:00', end: '17:00' }] }],
};

describe('Agendamiento configuration rules', () => {
  it('allows an empty draft and requires a professional only for completion', () => {
    const draft = initialConfiguration('health-wellness');
    assert.doesNotThrow(() => validateSettings(draft, false));
    assert.throws(() => validateSettings(draft, true), (error: unknown) =>
      error instanceof ConfigurationError && Boolean(error.fields.professionals));
    assert.doesNotThrow(() => validateSettings({ ...draft, professionals: [professional] }, true));
  });

  it('rejects overlapping blocks and assignments to professionals that are absent', () => {
    const draft = initialConfiguration('professional-services');
    const overlapping = {
      ...professional,
      availability: [{ day: 'mon' as const, ranges: [{ start: '10:00', end: '12:00' }, { start: '09:00', end: '11:00' }] }],
    };
    assert.throws(() => validateSettings({
      ...draft,
      professionals: [overlapping],
      operators: [{ id: 'operator', name: 'Sam', email: 'sam@example.test', professionalIds: ['missing'], permissions: ['agenda'], active: true }],
    }, false), (error: unknown) =>
      error instanceof ConfigurationError
        && Boolean(error.fields['professionals.0.availability.0.ranges'])
        && Boolean(error.fields['operators.0.professionalIds']));
  });
});
