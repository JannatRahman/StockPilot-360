export type OwnerMembershipApiStatus = "INVITED" | "ACTIVE" | "SUSPENDED";

export type OwnerInvitationApiStatus =
  | "PENDING"
  | "ACCEPTED"
  | "REVOKED"
  | "EXPIRED";

export interface OwnerApiRoleAssignment {
  id: string;
  key: string;
  name: string;
}

export interface OwnerMembershipApiRecord {
  id: string;
  organizationId: string;
  userId: string;
  status: OwnerMembershipApiStatus;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  };
  roles: Array<{ role: OwnerApiRoleAssignment }>;
}

export interface OwnerInvitationApiRecord {
  id: string;
  organizationId: string;
  email: string;
  roleId: string;
  status: OwnerInvitationApiStatus;
  invitedByUserId: string;
  acceptedByUserId: string | null;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  updatedAt: string;
  // These relations are present on list responses but not on the create response.
  role?: OwnerApiRoleAssignment;
  invitedBy?: {
    id: string;
    name: string | null;
    email: string;
  };
}

export interface OwnerRoleApiRecord {
  id: string;
  organizationId: string;
  name: string;
  key: string;
  description: string | null;
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
  permissions: Array<{
    permission: {
      id: string;
      key: string;
      description: string;
    };
  }>;
  _count: { memberships: number };
}

export interface OwnerPaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface OwnerApiPage<T> extends OwnerPaginationMeta {
  items: T[];
}

export interface OwnerInvitationCreateResponse {
  invitation: OwnerInvitationApiRecord;
  acceptToken: string;
}

/**
 * A truthful API-backed member view. Fields absent from the membership API,
 * such as department and last activity, are intentionally not included.
 */
export interface OwnerMembershipView {
  id: string;
  organizationId: string;
  userId: string;
  name: string | null;
  email: string;
  image: string | null;
  roles: OwnerApiRoleAssignment[];
  status: "invited" | "active" | "inactive";
  apiStatus: OwnerMembershipApiStatus;
  createdAt: string;
  updatedAt: string;
}

/**
 * Invitation UI data uses creation/expiry times. It does not imply that mail
 * was sent; the backend currently persists an invitation and returns a token.
 */
export interface OwnerInvitationView {
  id: string;
  organizationId: string;
  email: string;
  roleId: string;
  role: OwnerApiRoleAssignment | null;
  invitedByUserId: string;
  invitedBy: { id: string; name: string | null; email: string } | null;
  status: "pending" | "accepted" | "cancelled" | "expired";
  apiStatus: OwnerInvitationApiStatus;
  createdAt: string;
  expiresAt: string;
  acceptedByUserId: string | null;
  acceptedAt: string | null;
  revokedAt: string | null;
  updatedAt: string;
}
