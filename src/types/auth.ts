import type {
  MembershipStatus,
  OrganizationStatus,
} from "../generated/prisma-client/enums.ts";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  emailVerified: boolean;
  image: string | null;
}

export interface AuthenticatedSessionRecord {
  id: string;
  token: string;
  expiresAt: Date;
  userId: string;
}

export interface AuthenticatedSession {
  user: AuthenticatedUser;
  session: AuthenticatedSessionRecord;
}

export interface TenantOrganization {
  id: string;
  name: string;
  slug: string;
  status: OrganizationStatus;
}

export interface TenantMembership {
  id: string;
  organizationId: string;
  userId: string;
  status: MembershipStatus;
}

export interface TenantRoleSummary {
  id: string;
  key: string;
  name: string;
}

export interface TenantContext {
  user: AuthenticatedUser;
  session: AuthenticatedSessionRecord;
  organization: TenantOrganization;
  membership: TenantMembership;
  roles: TenantRoleSummary[];
  permissions: ReadonlySet<string>;
}
