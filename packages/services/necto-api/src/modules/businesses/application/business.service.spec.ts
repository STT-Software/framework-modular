import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EventBus } from '../../../platform/events/event-bus';
import { FixedClock } from '../../../platform/time/fixed-clock.spec';
import type { BusinessDraft } from '../domain/business';
import {
  BusinessDeleteConfirmationError,
  BusinessNotFoundError,
  ConcurrentModificationError,
  IdempotencyKeyReusedError,
} from '../domain/errors';
import { BossAssigned, BusinessDeleted } from '../domain/events';
import { InMemoryBusinessRepository } from '../fakes.spec';
import { AdministeredBusinessProfilesService } from './administered-business-profiles.service';
import { BusinessDirectoryService, BusinessModuleAccessService } from './business-directory.service';
import { BusinessService } from './business.service';

const OWNER = 'owner-1';
const OTHER_OWNER = 'owner-2';

function draft(overrides: Partial<BusinessDraft['profile']> = {}, boss: Partial<BusinessDraft['boss']> = {}): BusinessDraft {
  return {
    profile: {
      name: 'Café Central',
      legalName: 'Café Central S.A.S.',
      taxId: '900123456-7',
      phone: '+573001234567',
      address: 'Calle 10 # 5-20',
      supportEmail: 'ayuda@cafecentral.co',
      website: 'https://cafecentral.co',
      category: 'gastronomy',
      categoryOther: null,
      currency: 'COP',
      timezone: 'America/Bogota',
      modules: ['reservas', 'pedidos'],
      ...overrides,
    },
    boss: { name: 'Ana Gómez', email: 'ana@cafecentral.co', ...boss },
  };
}

function setup() {
  const repository = new InMemoryBusinessRepository();
  const events = new EventBus();
  const announced: BossAssigned[] = [];
  const deleted: BusinessDeleted[] = [];
  events.subscribe(BossAssigned, (event) => {
    announced.push(event);
  });
  events.subscribe(BusinessDeleted, (event) => {
    deleted.push(event);
  });
  const clock = new FixedClock();
  const service = new BusinessService(repository, events, clock);
  return { repository, service, announced, deleted, clock };
}

describe('BusinessService.create', () => {
  it('creates the business with its boss, owned by the session user, and announces the boss once', async () => {
    const { service, announced } = setup();
    const { business, created } = await service.create(OWNER, draft(), 'key-0000001');

    assert.equal(created, true);
    assert.equal(business.ownerId, OWNER);
    assert.equal(business.status, 'active');
    assert.equal(business.boss.email, 'ana@cafecentral.co');
    assert.ok(business.boss.assignmentId);
    assert.equal(announced.length, 1);
    assert.equal(announced[0].businessId, business.id);
    assert.equal(announced[0].assignmentId, business.boss.assignmentId);
    assert.equal(announced[0].replacedAssignmentId, null);
  });

  it('normalizes the boss email to lowercase without touching dots or suffixes', async () => {
    const { service } = setup();
    const { business } = await service.create(OWNER, draft({}, { email: '  Ana.Gomez+ventas@CafeCentral.co ' }), 'key-0000001');
    assert.equal(business.boss.email, 'ana.gomez+ventas@cafecentral.co');
  });

  it('is safe to repeat: the same key returns the same business and does not announce a second boss', async () => {
    const { service, repository, announced } = setup();
    const first = await service.create(OWNER, draft(), 'key-0000001');
    const second = await service.create(OWNER, draft(), 'key-0000001');

    assert.equal(second.created, false);
    assert.equal(second.business.id, first.business.id);
    assert.equal(repository.items.size, 1);
    assert.equal(announced.length, 1);
  });

  it('refuses the same key with a different request', async () => {
    const { service } = setup();
    await service.create(OWNER, draft(), 'key-0000001');
    await assert.rejects(service.create(OWNER, draft({ name: 'Otro nombre' }), 'key-0000001'), IdempotencyKeyReusedError);
  });

  it('does not require unique names, phones or tax ids: two branches may share them', async () => {
    const { service, repository } = setup();
    await service.create(OWNER, draft(), 'key-0000001');
    await service.create(OWNER, draft(), 'key-0000002');
    await service.create(OTHER_OWNER, draft(), 'key-0000001');
    assert.equal(repository.items.size, 3);
  });

  it('lets the same email be the boss of several businesses', async () => {
    const { service } = setup();
    const a = await service.create(OWNER, draft({ name: 'Sede norte' }), 'key-0000001');
    const b = await service.create(OWNER, draft({ name: 'Sede sur' }), 'key-0000002');
    assert.equal(a.business.boss.email, b.business.boss.email);
    assert.notEqual(a.business.boss.assignmentId, b.business.boss.assignmentId);
  });

  it('keeps the free-text category only for "other"', async () => {
    const { service } = setup();
    const kept = await service.create(OWNER, draft({ category: 'other', categoryOther: 'Floristería' }), 'key-0000001');
    const dropped = await service.create(OWNER, draft({ category: 'retail', categoryOther: 'Floristería' }), 'key-0000002');
    assert.equal(kept.business.categoryOther, 'Floristería');
    assert.equal(dropped.business.categoryOther, null);
  });
});

describe('BusinessService ownership', () => {
  it('shows each super admin only their own businesses, and answers "not found" for someone else\'s', async () => {
    const { service } = setup();
    const mine = await service.create(OWNER, draft({ name: 'Mío' }), 'key-0000001');
    await service.create(OTHER_OWNER, draft({ name: 'Ajeno' }), 'key-0000001');

    const listed = await service.list(OWNER, { page: 1, pageSize: 10 });
    assert.deepEqual(listed.items.map((b) => b.name), ['Mío']);
    await assert.rejects(service.get(OTHER_OWNER, mine.business.id), BusinessNotFoundError);
    await assert.rejects(service.update(OTHER_OWNER, mine.business.id, draft()), BusinessNotFoundError);
    await assert.rejects(service.pause(OTHER_OWNER, mine.business.id), BusinessNotFoundError);
    await assert.rejects(service.resume(OTHER_OWNER, mine.business.id), BusinessNotFoundError);
  });
});

describe('BusinessService.list', () => {
  it('paginates, searches name, boss and address, and filters by category and status', async () => {
    const { service } = setup();
    await service.create(OWNER, draft({ name: 'Café Central', address: 'Calle 10' }), 'key-0000001');
    await service.create(OWNER, draft({ name: 'Boutique Luna', category: 'retail', address: 'Carrera 7' }, { name: 'Luis Pérez', email: 'luis@luna.co' }), 'key-0000002');
    const third = await service.create(OWNER, draft({ name: 'Clínica Sol', category: 'health-wellness' }), 'key-0000003');
    await service.pause(OWNER, third.business.id);

    assert.equal((await service.list(OWNER, { page: 1, pageSize: 2 })).items.length, 2);
    assert.equal((await service.list(OWNER, { page: 2, pageSize: 2 })).items.length, 1);
    assert.equal((await service.list(OWNER, { page: 1, pageSize: 10 })).total, 3);
    assert.deepEqual((await service.list(OWNER, { page: 1, pageSize: 10, q: 'luna' })).items.map((b) => b.name), ['Boutique Luna']);
    assert.deepEqual((await service.list(OWNER, { page: 1, pageSize: 10, q: 'pérez' })).items.map((b) => b.name), ['Boutique Luna']);
    assert.deepEqual((await service.list(OWNER, { page: 1, pageSize: 10, q: 'carrera 7' })).items.map((b) => b.name), ['Boutique Luna']);
    assert.deepEqual((await service.list(OWNER, { page: 1, pageSize: 10, category: 'retail' })).items.map((b) => b.name), ['Boutique Luna']);
    assert.deepEqual((await service.list(OWNER, { page: 1, pageSize: 10, status: 'paused' })).items.map((b) => b.name), ['Clínica Sol']);
  });
});

describe('BusinessService.update', () => {
  it('edits the data keeping the same id and creation date, without creating another business', async () => {
    const { service, repository, announced } = setup();
    const { business } = await service.create(OWNER, draft(), 'key-0000001');
    const updated = await service.update(OWNER, business.id, draft({ name: 'Café Central Norte', modules: ['turnos'] }));

    assert.equal(updated.id, business.id);
    assert.equal(updated.createdAt.getTime(), business.createdAt.getTime());
    assert.equal(updated.name, 'Café Central Norte');
    assert.deepEqual(updated.modules, ['turnos']);
    assert.equal(repository.items.size, 1);
    assert.equal(announced.length, 1);
  });

  it('keeps the boss assignment when only the boss name changes', async () => {
    const { service, announced } = setup();
    const { business } = await service.create(OWNER, draft(), 'key-0000001');
    const updated = await service.update(OWNER, business.id, draft({}, { name: 'Ana María Gómez' }));

    assert.equal(updated.boss.assignmentId, business.boss.assignmentId);
    assert.equal(updated.boss.name, 'Ana María Gómez');
    assert.equal(announced.length, 1, 'no new invitation for the same boss');
  });

  it('replaces the boss when the email changes: a new assignment, and an announcement that names the replaced one', async () => {
    const { service, announced, repository } = setup();
    const { business } = await service.create(OWNER, draft(), 'key-0000001');
    const updated = await service.update(OWNER, business.id, draft({}, { name: 'Luis Pérez', email: 'luis@cafecentral.co' }));

    assert.notEqual(updated.boss.assignmentId, business.boss.assignmentId);
    assert.equal(updated.boss.email, 'luis@cafecentral.co');
    assert.equal(announced.length, 2);
    assert.equal(announced[1].replacedAssignmentId, business.boss.assignmentId);
    assert.deepEqual(repository.items.get(business.id)?.bossHistory.map((h) => h.email), ['ana@cafecentral.co']);
  });

  it('refuses to overwrite a change someone else made in between', async () => {
    const { service, repository } = setup();
    const { business } = await service.create(OWNER, draft(), 'key-0000001');
    repository.raceOnce = true;
    await assert.rejects(service.update(OWNER, business.id, draft({ name: 'Cambio tardío' })), ConcurrentModificationError);
    assert.equal(repository.items.get(business.id)?.name, 'Café Central');
  });
});

describe('BusinessService pause and resume', () => {
  it('pauses and resumes without touching the boss', async () => {
    const { service } = setup();
    const { business } = await service.create(OWNER, draft(), 'key-0000001');

    const paused = await service.pause(OWNER, business.id);
    assert.equal(paused.status, 'paused');
    const resumed = await service.resume(OWNER, business.id);
    assert.equal(resumed.status, 'active');
    assert.equal(resumed.boss.assignmentId, business.boss.assignmentId);
  });
});

describe('BusinessService.delete', () => {
  it('deletes with the exact name: the business disappears from list, get, export, the directory and the boss lookup, and the deletion is announced', async () => {
    const { service, repository, deleted, clock } = setup();
    const { business } = await service.create(OWNER, draft(), 'key-0000001');
    const directory = new BusinessDirectoryService(repository);
    const access = new BusinessModuleAccessService(repository);

    await service.delete(OWNER, business.id, '  Café Central  ');

    assert.equal(deleted.length, 1);
    assert.equal(deleted[0].businessId, business.id);
    assert.equal(deleted[0].businessName, 'Café Central');
    assert.equal(deleted[0].ownerId, OWNER);
    assert.equal(deleted[0].deletedAt.getTime(), clock.now().getTime());

    assert.deepEqual((await service.list(OWNER, { page: 1, pageSize: 10 })).items, []);
    assert.equal((await service.list(OWNER, { page: 1, pageSize: 10 })).total, 0);
    await assert.rejects(service.get(OWNER, business.id), BusinessNotFoundError);
    assert.ok(!(await service.exportCsv(OWNER, {})).includes('Café Central'), 'a deleted business is not exported');
    assert.equal(await directory.find(business.id), null);
    assert.equal(await directory.findOwned(OWNER, business.id), null);
    assert.deepEqual(await directory.findActiveByBossEmail('ana@cafecentral.co'), []);
    assert.equal(await access.isEnabled(business.id, 'reservas'), false, 'its modules stop working');

    const stored = repository.items.get(business.id);
    assert.equal(stored?.status, 'paused', 'a deleted business is never left active');
    assert.equal(stored?.deletedBy, OWNER);
    assert.equal(stored?.deletedAt?.getTime(), clock.now().getTime());
    assert.equal(stored?.name, 'Café Central', 'the document stays, with its data, for audit');
  });

  it('refuses a different name: nothing is deleted and no event is published', async () => {
    const { service, repository, deleted } = setup();
    const { business } = await service.create(OWNER, draft(), 'key-0000001');

    await assert.rejects(service.delete(OWNER, business.id, 'Café Central Norte'), BusinessDeleteConfirmationError);
    assert.equal(deleted.length, 0);
    assert.equal(repository.items.get(business.id)?.deletedAt, null);
    assert.equal((await service.get(OWNER, business.id)).name, 'Café Central');
  });

  it('answers "not found" for another owner\'s business and for one already deleted', async () => {
    const { service, deleted } = setup();
    const { business } = await service.create(OWNER, draft(), 'key-0000001');

    await assert.rejects(service.delete(OTHER_OWNER, business.id, 'Café Central'), BusinessNotFoundError);
    await service.delete(OWNER, business.id, 'Café Central');
    await assert.rejects(service.delete(OWNER, business.id, 'Café Central'), BusinessNotFoundError);
    await assert.rejects(service.delete(OWNER, 'missing', 'Café Central'), BusinessNotFoundError);
    assert.equal(deleted.length, 1, 'deleting twice does not announce a second deletion');
  });

  it('a deleted business cannot be edited, paused or resumed', async () => {
    const { service, repository } = setup();
    const { business } = await service.create(OWNER, draft(), 'key-0000001');
    await service.delete(OWNER, business.id, 'Café Central');

    await assert.rejects(service.update(OWNER, business.id, draft({ name: 'Cambio tardío' })), BusinessNotFoundError);
    await assert.rejects(service.pause(OWNER, business.id), BusinessNotFoundError);
    await assert.rejects(service.resume(OWNER, business.id), BusinessNotFoundError);
    assert.equal(repository.items.get(business.id)?.name, 'Café Central');
    assert.equal(repository.items.get(business.id)?.status, 'paused');
  });

  it('can also delete a paused business and hides it from administered profiles', async () => {
    const { service, repository, deleted } = setup();
    const { business } = await service.create(OWNER, draft(), 'key-0000001');
    const profiles = new AdministeredBusinessProfilesService(repository);
    await service.pause(OWNER, business.id);

    await service.delete(OWNER, business.id, 'Café Central');

    assert.equal(deleted.length, 1);
    assert.equal(await profiles.find('ana@cafecentral.co', business.id), null);
    assert.equal(await profiles.updateCategory('ana@cafecentral.co', business.id, { category: 'retail', categoryOther: null }), null);
  });

  it('rejects a concurrent change during delete without publishing BusinessDeleted', async () => {
    const { service, repository, deleted } = setup();
    const { business } = await service.create(OWNER, draft(), 'key-0000001');
    repository.raceOnce = true;

    await assert.rejects(service.delete(OWNER, business.id, 'Café Central'), ConcurrentModificationError);
    assert.equal(deleted.length, 0);
    assert.equal(repository.items.get(business.id)?.deletedAt, null);
  });
});

describe('BusinessService.exportCsv', () => {
  it('exports only the owner\'s businesses and neutralizes spreadsheet formulas', async () => {
    const { service } = setup();
    await service.create(OWNER, draft({ name: '=HYPERLINK("http://malo.example","clic")', address: 'Calle 1, local 2' }), 'key-0000001');
    await service.create(OTHER_OWNER, draft({ name: 'Ajeno' }), 'key-0000001');

    const csv = await service.exportCsv(OWNER, {});
    assert.ok(csv.startsWith('\uFEFFNombre comercial,'));
    assert.ok(csv.includes(`"'=HYPERLINK(""http://malo.example"",""clic"")"`), 'the formula is turned into text and quoted');
    assert.ok(csv.includes('"Calle 1, local 2"'), 'commas are quoted');
    assert.ok(!csv.includes('Ajeno'));
  });
});

describe('public contracts of the businesses module', () => {
  it('the directory finds a business, and by owner only the owner\'s', async () => {
    const { service, repository } = setup();
    const { business } = await service.create(OWNER, draft(), 'key-0000001');
    const directory = new BusinessDirectoryService(repository);

    assert.equal((await directory.find(business.id))?.boss.email, 'ana@cafecentral.co');
    assert.equal((await directory.findOwned(OWNER, business.id))?.id, business.id);
    assert.equal(await directory.findOwned(OTHER_OWNER, business.id), null);
    assert.equal(await directory.find('missing'), null);
  });

  it('a module is enabled only if the business is active and has it selected', async () => {
    const { service, repository } = setup();
    const { business } = await service.create(OWNER, draft({ modules: ['reservas'] }), 'key-0000001');
    const access = new BusinessModuleAccessService(repository);

    assert.equal(await access.isEnabled(business.id, 'reservas'), true);
    assert.equal(await access.isEnabled(business.id, 'turnos'), false);
    await service.pause(OWNER, business.id);
    assert.equal(await access.isEnabled(business.id, 'reservas'), false, 'a paused business blocks its functionalities');
    assert.equal(await access.isEnabled('missing', 'reservas'), false);
  });
});

describe('what the administrator of a business may change of it', () => {
  const contact = {
    name: 'Café Central Chapinero',
    legalName: null,
    taxId: '900999888-1',
    phone: null,
    address: 'Carrera 13 # 60-10',
    supportEmail: null,
    website: null,
  };

  async function created() {
    const { service, repository } = setup();
    const { business } = await service.create(OWNER, draft({ modules: ['reservas', 'pedidos'] }), 'key-0000001');
    return { service, repository, business, profiles: new AdministeredBusinessProfilesService(repository) };
  }

  it('is visible and editable only for the current boss of an active business', async () => {
    const { service, business, profiles } = await created();
    assert.equal((await profiles.find('ana@cafecentral.co', business.id))?.name, 'Café Central');
    assert.equal(await profiles.find('luis@otro.co', business.id), null);
    assert.equal(await profiles.find('ana@cafecentral.co', 'missing'), null);
    assert.equal(await profiles.updateContact('luis@otro.co', business.id, contact), null);
    assert.equal(await profiles.updateCategory('luis@otro.co', business.id, { category: 'retail', categoryOther: null }), null);

    await service.pause(OWNER, business.id);
    assert.equal(await profiles.find('ana@cafecentral.co', business.id), null, 'a paused business closes the door');
    assert.equal(await profiles.updateContact('ana@cafecentral.co', business.id, contact), null);
  });

  it('loses access the moment the owner replaces the boss', async () => {
    const { service, business, profiles } = await created();
    await service.update(OWNER, business.id, draft({ modules: ['reservas', 'pedidos'] }, { name: 'Luis', email: 'luis@cafecentral.co' }));
    assert.equal(await profiles.find('ana@cafecentral.co', business.id), null);
    assert.equal(await profiles.updateContact('ana@cafecentral.co', business.id, contact), null);
    assert.equal((await profiles.find('luis@cafecentral.co', business.id))?.id, business.id);
  });

  it('changes the contact data on the owner\'s own business, and the owner sees it', async () => {
    const { service, business, profiles } = await created();
    const updated = await profiles.updateContact('ana@cafecentral.co', business.id, contact);
    assert.equal(updated?.name, 'Café Central Chapinero');
    assert.equal(updated?.phone, null);
    const seenByOwner = await service.get(OWNER, business.id);
    assert.equal(seenByOwner.name, 'Café Central Chapinero');
    assert.equal(seenByOwner.address, 'Carrera 13 # 60-10');
    assert.equal(seenByOwner.version, business.version + 1, 'it counts as a change, so an owner editing a stale copy gets a conflict instead of overwriting it');
  });

  it('cannot change the modules, the boss, the status, the currency or the time zone', async () => {
    const { service, business, profiles } = await created();
    await profiles.updateContact('ana@cafecentral.co', business.id, contact);
    await profiles.updateCategory('ana@cafecentral.co', business.id, { category: 'retail', categoryOther: null });
    const after = await service.get(OWNER, business.id);
    assert.deepEqual(after.modules, ['reservas', 'pedidos']);
    assert.equal(after.boss.email, 'ana@cafecentral.co');
    assert.equal(after.boss.assignmentId, business.boss.assignmentId);
    assert.equal(after.status, 'active');
    assert.equal(after.currency, 'COP');
    assert.equal(after.timezone, 'America/Bogota');
    assert.equal(after.ownerId, OWNER);
  });

  it('keeps the text of the category only for "other"', async () => {
    const { business, profiles } = await created();
    const other = await profiles.updateCategory('ana@cafecentral.co', business.id, { category: 'other', categoryOther: 'Coworking' });
    assert.equal(other?.categoryOther, 'Coworking');
    const retail = await profiles.updateCategory('ana@cafecentral.co', business.id, { category: 'retail', categoryOther: 'Coworking' });
    assert.equal(retail?.categoryOther, null);
  });
});
