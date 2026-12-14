import { Injectable } from '@nestjs/common';
import { SuperAdminCustomerDirectory, type SuperAdminIdentity } from '../../auth/public';
import { BusinessSetupCustomerDirectory } from '../../business-setup/public';
import { BusinessCustomerDirectory } from '../../businesses/public';
import { OnboardingCustomerDirectory } from '../../onboarding/public';
import { LOCAL_STAFF_ID } from '../domain/local-staff';
import { SupportCasesService } from './support-cases.service';

interface CustomerBusiness {
  id: string;
  name: string;
  category: string;
  active: boolean;
  baseReady: boolean;
  modules: { id: string; name: string; ready: boolean }[];
}

@Injectable()
export class ClientDashboardService {
  constructor(
    private readonly accounts: SuperAdminCustomerDirectory,
    private readonly onboarding: OnboardingCustomerDirectory,
    private readonly businesses: BusinessCustomerDirectory,
    private readonly setup: BusinessSetupCustomerDirectory,
    private readonly cases: SupportCasesService,
  ) {}

  async read(staff: SuperAdminIdentity) {
    const [accounts, cases] = await Promise.all([this.accounts.list(), this.cases.list()]);
    const accountIds = accounts.map(({ id }) => id);
    const [profiles, businesses] = await Promise.all([
      this.onboarding.listForUsers(accountIds),
      this.businesses.listForOwners(accountIds),
    ]);
    const setup = await this.setup.listForBusinesses(businesses);
    const profilesByUser = new Map(profiles.map((profile) => [profile.userId, profile]));
    const setupByBusiness = new Map(setup.map((state) => [state.businessId, state]));
    const businessesByOwner = new Map<string, CustomerBusiness[]>();

    for (const business of businesses) {
      const { id, ownerId, name, category, active, modules } = business;
      const state = setupByBusiness.get(id);
      const view: CustomerBusiness = {
        id, name, category, active,
        baseReady: state?.baseReady ?? false,
        modules: modules.map((module) => ({ ...module, ready: state?.readyModuleIds.includes(module.id) ?? false })),
      };
      const owned = businessesByOwner.get(ownerId);
      if (owned) owned.push(view);
      else businessesByOwner.set(ownerId, [view]);
    }

    return {
      staff: { username: staff.username, email: staff.email },
      localAccess: staff.id === LOCAL_STAFF_ID,
      clients: accounts.map(({ id, username, email, createdAt }) => {
        const profile = profilesByUser.get(id);
        return {
          id, username, email, createdAt,
          onboardingCompleted: profile?.completed ?? false,
          sources: profile?.sources ?? [],
          sourceOther: profile?.sourceOther ?? null,
          businesses: businessesByOwner.get(id) ?? [],
        };
      }),
      cases,
    };
  }
}
