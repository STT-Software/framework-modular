import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {
  PEDIDOS_LIMITS,
  PEDIDOS_PROFILE_IDS,
  PEDIDOS_STEPS,
  type PedidosProfileId,
  type PedidosStep,
} from './catalog';
import {
  defaultsForProfile,
  policyContent,
  type PedidosConfiguration,
  type PedidosPublishedSnapshot,
} from './configuration';
import {
  DuplicatePedidosOperatorError,
  InvalidPedidosDataError,
  PedidosIncompleteError,
  PedidosOperatorNotFoundError,
} from './errors';
import {
  normalizeEmail,
  validateFulfillment,
  validateModalities,
  validateOperatorInput,
  validatePayments,
  validateReadiness,
  validateSla,
  type FulfillmentInput,
  type PaymentsInput,
  type PedidosOperatorInput,
  type SlaInput,
} from './validation';

export type IdGenerator = () => string;

function hasErrors(errors: Record<string, string[]>): boolean {
  return Object.keys(errors).length > 0;
}

function edited(config: PedidosConfiguration, now: Date, touched = true): PedidosConfiguration {
  const published = config.publishedSnapshot;
  const unchanged = published && isDeepStrictEqual(policyContent(published), policyContent(config));
  return { ...config, touched, readyAt: unchanged ? published.publishedAt : null, updatedAt: now };
}

// Team assignments take effect immediately and are not part of a published policy.
function withTeam(config: PedidosConfiguration, now: Date): PedidosConfiguration {
  return { ...config, updatedAt: now };
}

function buildPublishedSnapshot(config: PedidosConfiguration, publishedAt: Date): PedidosPublishedSnapshot {
  return {
    version: config.version + 1,
    profile: config.profile,
    modalities: [...config.modalities],
    onSiteMode: config.onSiteMode,
    fulfillment: {
      ...config.fulfillment,
      carriers: config.fulfillment.carriers.map((carrier) => ({ ...carrier })),
    },
    payments: {
      ...config.payments,
      methods: [...config.payments.methods],
    },
    sla: { ...config.sla },
    publishedAt,
  };
}

/**
 * Seeds the configuration once on first open using the business category's suggested profile.
 * Keeps `touched: false` and `readyAt: null`; subsequent calls are a no-op returning the exact same reference.
 */
export function ensureSeeded(
  config: PedidosConfiguration,
  suggestedProfile: PedidosProfileId,
  now: Date,
): PedidosConfiguration {
  if (config.seeded) {
    // Preserve legacy publications before the first draft edit.
    if (config.readyAt && !config.publishedSnapshot) {
      const snapshot = buildPublishedSnapshot(config, config.readyAt);
      return { ...config, publishedSnapshot: { ...snapshot, version: config.version } };
    }
    return config;
  }
  const defaults = defaultsForProfile(suggestedProfile);
  return {
    ...config,
    profile: suggestedProfile,
    seeded: true,
    touched: false,
    readyAt: null,
    modalities: defaults.modalities,
    onSiteMode: defaults.onSiteMode,
    fulfillment: defaults.fulfillment,
    payments: defaults.payments,
    sla: defaults.sla,
    updatedAt: now,
  };
}

/**
 * Switches the operational profile: resets modalities, onSiteMode, fulfillment (with fresh DEFAULT_CARRIERS), payments,
 * and SLA to the new profile's preset, preserves existing operators, sets `touched: false` and restores readiness if the preset matches the publication.
 * Returns `config` unchanged when already cleanly seeded on that profile with `touched === false` and `readyAt === null`.
 */
export function changeProfile(config: PedidosConfiguration, profile: string, now: Date): PedidosConfiguration {
  const chosen = PEDIDOS_PROFILE_IDS.find((candidate) => candidate === profile);
  if (!chosen) {
    throw new InvalidPedidosDataError({ profile: [`profile must be one of: ${PEDIDOS_PROFILE_IDS.join(', ')}`] });
  }
  if (config.seeded && config.profile === chosen && !config.touched && config.readyAt === null) {
    return config;
  }
  const defaults = defaultsForProfile(chosen);
  return edited({
    ...config,
    profile: chosen,
    seeded: true,
    touched: false,
    readyAt: null,
    modalities: defaults.modalities,
    onSiteMode: defaults.onSiteMode,
    fulfillment: defaults.fulfillment,
    payments: defaults.payments,
    sla: defaults.sla,
  }, now, false);
}

export function updateModalities(
  config: PedidosConfiguration,
  modalities: readonly string[],
  onSiteMode: string,
  now: Date,
): PedidosConfiguration {
  const result = validateModalities(modalities, onSiteMode);
  if (hasErrors(result.errors)) throw new InvalidPedidosDataError(result.errors);
  return edited({ ...config, modalities: result.modalities, onSiteMode: result.onSiteMode }, now);
}

export function updateFulfillment(
  config: PedidosConfiguration,
  input: FulfillmentInput,
  now: Date,
): PedidosConfiguration {
  const result = validateFulfillment(input, config.modalities);
  if (hasErrors(result.errors)) throw new InvalidPedidosDataError(result.errors);
  return edited({ ...config, fulfillment: result.value }, now);
}

export function updatePayments(
  config: PedidosConfiguration,
  input: PaymentsInput,
  now: Date,
): PedidosConfiguration {
  const result = validatePayments(input);
  if (hasErrors(result.errors)) throw new InvalidPedidosDataError(result.errors);
  return edited({ ...config, payments: result.value }, now);
}

export function updateSla(config: PedidosConfiguration, input: SlaInput, now: Date): PedidosConfiguration {
  const result = validateSla(input, config.modalities, config.fulfillment.confirmationMode);
  if (hasErrors(result.errors)) throw new InvalidPedidosDataError(result.errors);
  return edited({ ...config, sla: result.value }, now);
}

export function addOperator(
  config: PedidosConfiguration,
  input: PedidosOperatorInput,
  now: Date,
  ids: IdGenerator = randomUUID,
  actorEmail = 'system',
): PedidosConfiguration {
  if (config.operators.length >= PEDIDOS_LIMITS.maxOperators) {
    throw new InvalidPedidosDataError({
      operators: [`A business can have at most ${PEDIDOS_LIMITS.maxOperators} operators`],
    });
  }
  const result = validateOperatorInput(input);
  if (hasErrors(result.errors)) throw new InvalidPedidosDataError(result.errors);

  if (config.operators.some((existing) => normalizeEmail(existing.email) === result.value.email)) {
    throw new DuplicatePedidosOperatorError(result.value.email);
  }

  const canCollectCash = result.value.canCollectCash === true;
  const normalizedActor = normalizeEmail(actorEmail) || 'system';

  return withTeam(
    {
      ...config,
      operators: [
        ...config.operators,
        {
          id: ids(),
          name: result.value.name,
          email: result.value.email,
          phone: result.value.phone,
          stages: result.value.stages,
          canCollectCash,
          cashGrant: canCollectCash ? { grantedBy: normalizedActor, grantedAt: now } : null,
          cashRevokedAt: null,
          createdAt: now,
        },
      ],
    },
    now,
  );
}

export function updateOperator(
  config: PedidosConfiguration,
  operatorId: string,
  input: PedidosOperatorInput,
  now: Date,
  actorEmail = 'system',
): PedidosConfiguration {
  if (!config.operators.some((operator) => operator.id === operatorId)) {
    throw new PedidosOperatorNotFoundError();
  }
  const result = validateOperatorInput(input);
  if (hasErrors(result.errors)) throw new InvalidPedidosDataError(result.errors);

  const collides = config.operators.some(
    (other) => other.id !== operatorId && normalizeEmail(other.email) === result.value.email,
  );
  if (collides) {
    throw new DuplicatePedidosOperatorError(result.value.email);
  }

  const normalizedActor = normalizeEmail(actorEmail) || 'system';

  return withTeam(
    {
      ...config,
      operators: config.operators.map((operator) => {
        if (operator.id !== operatorId) return operator;

        const nextCanCollectCash =
          result.value.canCollectCash === undefined ? operator.canCollectCash : result.value.canCollectCash;
        let cashGrant = operator.cashGrant;
        let cashRevokedAt = operator.cashRevokedAt;

        if (!operator.canCollectCash && nextCanCollectCash) {
          cashGrant = { grantedBy: normalizedActor, grantedAt: now };
          cashRevokedAt = null;
        } else if (operator.canCollectCash && !nextCanCollectCash) {
          cashGrant = null;
          cashRevokedAt = now;
        }

        return {
          ...operator,
          name: result.value.name,
          email: result.value.email,
          phone: result.value.phone,
          stages: result.value.stages,
          canCollectCash: nextCanCollectCash,
          cashGrant,
          cashRevokedAt,
        };
      }),
    },
    now,
  );
}

export function removeOperator(config: PedidosConfiguration, operatorId: string, now: Date): PedidosConfiguration {
  if (!config.operators.some((operator) => operator.id === operatorId)) {
    throw new PedidosOperatorNotFoundError();
  }
  return withTeam(
    {
      ...config,
      operators: config.operators.filter((operator) => operator.id !== operatorId),
    },
    now,
  );
}

/**
 * Records wizard navigation progress (`currentStep` and `visitedSteps`).
 * Does NOT mark the configuration as `touched` and does NOT clear `readyAt`.
 */
export function saveProgress(
  config: PedidosConfiguration,
  currentStep: string,
  visitedSteps: readonly string[] | undefined,
  now: Date,
): PedidosConfiguration {
  const errors: Record<string, string[]> = {};
  if (!(PEDIDOS_STEPS as readonly string[]).includes(currentStep)) {
    errors.currentStep = [`currentStep must be one of: ${PEDIDOS_STEPS.join(', ')}`];
  }
  const merged = new Set<PedidosStep>(config.visitedSteps);
  if (visitedSteps !== undefined) {
    for (const step of visitedSteps) {
      if (!(PEDIDOS_STEPS as readonly string[]).includes(step)) {
        (errors.visitedSteps ??= []).push(`Unknown step "${step}"`);
      } else {
        merged.add(step as PedidosStep);
      }
    }
  }
  if (hasErrors(errors)) throw new InvalidPedidosDataError(errors);

  const validStep = currentStep as PedidosStep;
  merged.add(validStep);
  const nextVisited = [...merged];

  const sameStep = config.currentStep === validStep;
  const sameVisited =
    nextVisited.length === config.visitedSteps.length &&
    nextVisited.every((step, index) => config.visitedSteps[index] === step);
  if (sameStep && sameVisited) return config;

  return {
    ...config,
    currentStep: validStep,
    visitedSteps: nextVisited,
    updatedAt: now,
  };
}

/**
 * Validates the entire configuration, marks it ready, and captures an immutable `publishedSnapshot`.
 * Idempotent when already ready with a snapshot (keeps the original `readyAt` and snapshot).
 */
export function completeConfiguration(config: PedidosConfiguration, now: Date): PedidosConfiguration {
  const problems = validateReadiness(config);
  if (hasErrors(problems)) throw new PedidosIncompleteError(problems);
  if (config.readyAt !== null) {
    if (config.publishedSnapshot !== null) return config;
    return {
      ...config,
      publishedSnapshot: buildPublishedSnapshot(config, config.readyAt),
      updatedAt: now,
    };
  }
  const visitedSteps = config.visitedSteps.includes('review')
    ? config.visitedSteps
    : [...config.visitedSteps, 'review' as PedidosStep];
  return {
    ...config,
    readyAt: now,
    publishedSnapshot: buildPublishedSnapshot(config, now),
    currentStep: 'review',
    visitedSteps,
    updatedAt: now,
  };
}
