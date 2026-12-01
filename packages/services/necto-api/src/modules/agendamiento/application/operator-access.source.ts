import { Injectable, type OnModuleInit } from '@nestjs/common';
import { MemberAccessRegistry, MemberAccessSource, type MemberAssignment } from '../../business-access/public';
import { AGENDAMIENTO_MODULE_ID, PERMISSIONS, type Permission } from '../domain/configuration';
import { AgendamientoRepository } from '../domain/configuration.repository';

export const OPERATION_VIEWS = PERMISSIONS.filter(view => view !== 'chats');
export type OperationView = Exclude<Permission, 'chats'>;

@Injectable()
export class AgendamientoOperatorAccessSource extends MemberAccessSource implements OnModuleInit {
  constructor(
    private readonly configurations: AgendamientoRepository,
    private readonly registry: MemberAccessRegistry,
  ) { super(); }

  onModuleInit(): void {
    this.registry.register(this);
  }

  async assignmentsOf(email: string): Promise<MemberAssignment[]> {
    const ids = await this.configurations.businessIdsForOperator(email);
    const results = await Promise.all(ids.map(async (businessId): Promise<MemberAssignment | null> => {
      const configuration = await this.configurations.find(businessId);
      const operator = configuration?.operators.find(item => item.email === email && item.active);
      if (!configuration?.readyAt || !operator) return null;
      const views = OPERATION_VIEWS.filter(view => operator.permissions.includes(view));
      if (!views.length || !configuration.professionals.some(person => operator.professionalIds.includes(person.id))) return null;
      return { businessId, moduleId: AGENDAMIENTO_MODULE_ID, role: 'operator', personName: operator.name, views };
    }));
    return results.filter((result): result is MemberAssignment => result !== null);
  }
}
