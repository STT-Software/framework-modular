import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { Model } from 'mongoose';
import { initialConfiguration } from '../domain/configuration';
import { type AgendamientoConfigurationRecord, MongoAgendamientoRepository } from './mongo-configuration.repository';

it('resumes a draft saved on a retired step without changing its settings or revision', async () => {
  const initial = initialConfiguration('health-wellness');
  for (const currentStep of ['business', 'schedule']) {
    const configuration = {
      ...initial,
      currentStep,
      revision: 4,
      visitedSteps: ['business', 'schedule', 'profile'],
      rules: { ...initial.rules, durationMinutes: 60 },
    };
    const model = {
      findById: () => ({ lean: () => ({ exec: async () => ({ configuration }) }) }),
    };
    const repository = new MongoAgendamientoRepository(model as unknown as Model<AgendamientoConfigurationRecord>);

    assert.deepEqual(await repository.find('business-id'), {
      ...configuration,
      currentStep: 'profile',
      visitedSteps: ['profile'],
    });
  }
});
