import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EventBus } from '../../platform/events/event-bus';
import { FixedClock } from '../../platform/time/fixed-clock.spec';
import { AccessGrantsService } from '../business-access/application/access-grants.service';
import { MemberAccessRegistry } from '../business-access/application/member-access.registry';
import { setupProgress } from '../business-dashboard/domain/dashboard';
import { BusinessSetupOverviewService } from '../business-setup/application/business-setup-overview.service';
import { BusinessSetupService } from '../business-setup/application/business-setup.service';
import { ModuleNotAssignedError } from '../business-setup/domain/errors';
import { setupBusinessSetup } from '../business-setup/fakes.spec';
import { PedidosModule } from '../pedidos/public';
import { AgendamientoModule } from '../agendamiento/public';
import { PedidosConversationsController, PipelineAppointmentsController } from '../pedidos/api/pedidos-conversations.controller';
import { toBusinessResponse } from './api/business.response';
import { BusinessesController } from './api/businesses.controller';
import { toBusinessDraft } from './api/dto/business.dto';
import { AdministeredBusinessProfilesService } from './application/administered-business-profiles.service';
import { BusinessDirectoryService, BusinessModuleAccessService } from './application/business-directory.service';
import { BusinessService } from './application/business.service';
import type { BusinessModuleId } from './domain/catalog';
import { InMemoryBusinessRepository } from './fakes.spec';

const owner = 'owner-1';
const boss = { name: 'Ana', email: 'ana@necto.test' };
const hidden = ['agendamiento', 'reservas', 'referidos', 'inventario'] as const;
const draft = (modules: BusinessModuleId[]) => toBusinessDraft({ name: 'Café', category: 'gastronomy', modules, boss });

async function legacyBusiness(visible: BusinessModuleId[]) {
  const repository = new InMemoryBusinessRepository();
  const service = new BusinessService(repository, new EventBus(), new FixedClock());
  const { business: { id } } = await service.create(owner, draft(visible), 'key-0000001');
  // Pretend these modules were assigned before the current catalog took effect.
  repository.items.get(id)!.modules = [...visible, ...hidden];
  return { id, service, repository };
}

describe('available business modules', () => {
  it('filters the catalog, business and CSV without losing historical assignments on edit', async () => {
    const { service, repository, id } = await legacyBusiness(['turnos']);
    const controller = new BusinessesController(service);
    assert.deepEqual(controller.catalog().modules.map(({ id }) => id), ['turnos', 'pedidos']);
    assert.deepEqual(toBusinessResponse(await service.get(owner, id)).modules, ['turnos']);
    assert.doesNotMatch(await service.exportCsv(owner, {}), /agendamiento|reservas|referidos|inventario/);

    const none = await service.update(owner, id, draft([]));
    assert.deepEqual(toBusinessResponse(none).modules, []);
    assert.deepEqual(repository.items.get(id)?.modules, hidden);
    const updated = await service.update(owner, id, draft(['pedidos']));
    assert.deepEqual(toBusinessResponse(updated).modules, ['pedidos']);
    assert.deepEqual(repository.items.get(id)?.modules, ['pedidos', ...hidden]);
  });

  it('excludes legacy assignments from the owner, administrator and operator grants', async () => {
    const { id, repository } = await legacyBusiness(['turnos']);
    const directory = new BusinessDirectoryService(repository);
    const access = new BusinessModuleAccessService(repository);
    const registry = new MemberAccessRegistry();
    const operator = 'operator@necto.test';
    registry.register({
      async assignmentsOf(email) {
        return email === operator ? [{ businessId: id, moduleId: 'agendamiento', role: 'operator', personName: 'Alex' }] : [];
      },
    });
    const grants = new AccessGrantsService(directory, access, registry);
    for (const moduleId of hidden) assert.equal(await access.isEnabled(id, moduleId), false);
    assert.deepEqual((await directory.findOwned(owner, id))?.modules, ['turnos']);
    assert.deepEqual((await grants.list(boss.email))[0].modules, ['turnos']);
    assert.deepEqual((await grants.list(boss.email, id))[0].modules, ['turnos']);
    assert.equal(await grants.person(operator), null);
  });

  it('does not let a hidden module block the dashboard or accept schedule edits', async () => {
    const { id, repository } = await legacyBusiness([]);
    const world = setupBusinessSetup();
    const profiles = new AdministeredBusinessProfilesService(repository);
    const setup = new BusinessSetupService(profiles, world.repository, world.clock, world.turnos, world.statusRegistry);
    const overview = new BusinessSetupOverviewService(setup, world.statusRegistry);
    world.statusRegistry.register({ moduleId: 'agendamiento', async statusOf() { return { ready: false }; } });

    await assert.rejects(setup.saveModuleSchedule(boss.email, id, 'agendamiento', { inherit: false }), ModuleNotAssignedError);
    await setup.complete(boss.email, id);
    const state = await overview.overviewOf(boss.email, id);
    assert.deepEqual(state.modules, []);
    assert.equal(setupProgress(state).entry, 'dashboard');
  });

  it('keeps conversations active without indirectly mounting Agendamiento through Pedidos', () => {
    const controllers = Reflect.getMetadata('controllers', PedidosModule);
    assert.ok(controllers.includes(PedidosConversationsController));
    assert.ok(!controllers.includes(PipelineAppointmentsController));
    assert.ok(!Reflect.getMetadata('imports', PedidosModule).includes(AgendamientoModule));
  });
});
