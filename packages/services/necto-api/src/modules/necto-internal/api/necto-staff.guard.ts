import { type CanActivate, type ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SuperAdminDirectory, type SuperAdminIdentity } from '../../auth/public';
import { isNectoInternalLocalAccessEnabled } from '../../../platform/config/necto-internal-local-access';
import type { AuthenticatedRequest } from '../../../platform/security/authenticated-user';
import { AuthenticationGuard } from '../../../platform/security/authentication.guard';
import { LOCAL_STAFF_ID } from '../domain/local-staff';

export type NectoStaffRequest = AuthenticatedRequest & { nectoStaff: SuperAdminIdentity };

const LOCAL_STAFF: Readonly<SuperAdminIdentity> = { id: LOCAL_STAFF_ID, username: 'Equipo local', email: '' };

function isLoopbackAddress(address: string | undefined): boolean {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

function isLoopbackHost(host: string | undefined): boolean {
  return host !== undefined && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(host);
}

function isLocalForwardedHeader(value: string | string[] | undefined, isLocal: (part: string) => boolean): boolean {
  if (value === undefined) return true;
  return typeof value === 'string' && value.split(',').every((part) => isLocal(part.trim()));
}

function isLocalPanelRequest(request: AuthenticatedRequest): boolean {
  const headers = request.headers;
  // Vite preserves the request Host and appends the actual incoming peer to X-Forwarded-For.
  // Treat each forwarded hop as an additional restriction, never as evidence of a local peer.
  return isLoopbackAddress(request.socket.remoteAddress)
    && isLoopbackHost(headers.host)
    && headers.forwarded === undefined
    && isLocalForwardedHeader(headers['x-forwarded-for'], isLoopbackAddress)
    && isLocalForwardedHeader(headers['x-forwarded-host'], isLoopbackHost)
    && isLocalForwardedHeader(headers['x-real-ip'], isLoopbackAddress)
    && headers['sec-fetch-site'] !== 'cross-site'
    && (headers.origin === undefined || isLoopbackHost(/^https?:\/\/(.+)$/.exec(headers.origin)?.[1]));
}

/** Validates the staff allowlist, with a direct path for loopback-only development. */
@Injectable()
export class NectoStaffGuard implements CanActivate {
  private readonly allowedIds: ReadonlySet<string>;
  private readonly localAccessEnabled: boolean;

  constructor(
    config: ConfigService,
    private readonly accounts: SuperAdminDirectory,
    private readonly authentication: AuthenticationGuard,
  ) {
    this.allowedIds = new Set(config.get<string>('NECTO_STAFF_ACCOUNT_IDS', '').split(',').map((id) => id.trim()).filter(Boolean));
    this.localAccessEnabled = isNectoInternalLocalAccessEnabled(config);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest & { nectoStaff?: SuperAdminIdentity }>();
    if (this.localAccessEnabled && isLocalPanelRequest(request)) {
      request.nectoStaff = { ...LOCAL_STAFF };
      return true;
    }

    await this.authentication.canActivate(context);
    const user = request.user;
    if (!user) throw new UnauthorizedException();
    if (user.role !== 'superadmin' || !this.allowedIds.has(user.userId)) throw new ForbiddenException();

    const staff = await this.accounts.findById(user.userId);
    if (!staff) throw new ForbiddenException();
    request.nectoStaff = staff;
    return true;
  }
}
