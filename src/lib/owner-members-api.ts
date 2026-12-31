import { apiRequest } from "@/lib/api-client";
import type {
  OwnerApiPage,
  OwnerApiRoleAssignment,
  OwnerInvitationApiRecord,
  OwnerInvitationCreateResponse,
  OwnerInvitationView,
  OwnerMembershipApiRecord,
  OwnerMembershipView,
  OwnerRoleApiRecord,
} from "@/types/owner-api";

export interface OwnerMembershipListOptions {
  page?: number;
  pageSize?: number;
  status?: OwnerMembershipApiRecord["status"];
  search?: string;
}

export interface OwnerInvitationListOptions {
  page?: number;
  pageSize?: number;
  status?: OwnerInvitationApiRecord["status"];
}

export interface CreateOwnerInvitationInput {
  email: string;
  roleId: string;
  expiresInHours?: number;
}

export type OwnerMemberRoleInput = string[];

function organizationHeaders(organizationId: string, json = false) {
  const selectedId = organizationId.trim();
  if (!selectedId) {
    throw new Error("Select an organization before loading its members.");
  }
  return {
    "x-organization-id": selectedId,
    ...(json ? { "Content-Type": "application/json" } : {}),
  };
}

export function mapOwnerMembership(
  record: OwnerMembershipApiRecord,
): OwnerMembershipView {
  return {
    id: record.id,
    organizationId: record.organizationId,
    userId: record.userId,
    name: record.user.name,
    email: record.user.email,
    image: record.user.image,
    roles: record.roles.map(({ role }) => ({ ...role })),
    status:
      record.status === "ACTIVE"
        ? "active"
        : record.status === "INVITED"
          ? "invited"
          : "inactive",
    apiStatus: record.status,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export function mapOwnerInvitation(
  record: OwnerInvitationApiRecord,
): OwnerInvitationView {
  return {
    id: record.id,
    organizationId: record.organizationId,
    email: record.email,
    roleId: record.roleId,
    role: record.role ? { ...record.role } : null,
    invitedByUserId: record.invitedByUserId,
    invitedBy: record.invitedBy ? { ...record.invitedBy } : null,
    status:
      record.status === "PENDING"
        ? "pending"
        : record.status === "ACCEPTED"
          ? "accepted"
          : record.status === "REVOKED"
            ? "cancelled"
            : "expired",
    apiStatus: record.status,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    acceptedByUserId: record.acceptedByUserId,
    acceptedAt: record.acceptedAt,
    revokedAt: record.revokedAt,
    updatedAt: record.updatedAt,
  };
}

function mapOwnerPage<TApi, TView>(
  page: OwnerApiPage<TApi>,
  map: (record: TApi) => TView,
): OwnerApiPage<TView> {
  return { ...page, items: page.items.map(map) };
}

export async function listOwnerMemberships(
  organizationId: string,
  options: OwnerMembershipListOptions = {},
): Promise<OwnerApiPage<OwnerMembershipView>> {
  const page = await apiRequest<OwnerApiPage<OwnerMembershipApiRecord>>(
    "/api/v1/memberships",
    {
      headers: organizationHeaders(organizationId),
      cache: "no-store",
      query: {
        page: options.page,
        pageSize: options.pageSize,
        status: options.status,
        search: options.search,
      },
    },
  );
  return mapOwnerPage(page, mapOwnerMembership);
}

export async function listAllOwnerMemberships(
  organizationId: string,
  options: Omit<OwnerMembershipListOptions, "page" | "pageSize"> = {},
): Promise<OwnerMembershipView[]> {
  const first = await listOwnerMemberships(organizationId, {
    ...options,
    page: 1,
    pageSize: 100,
  });
  const remaining = await Promise.all(
    Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) =>
      listOwnerMemberships(organizationId, {
        ...options,
        page: index + 2,
        pageSize: 100,
      }),
    ),
  );
  return [first, ...remaining].flatMap((page) => page.items);
}

export async function listOwnerInvitations(
  organizationId: string,
  options: OwnerInvitationListOptions = {},
): Promise<OwnerApiPage<OwnerInvitationView>> {
  const page = await apiRequest<OwnerApiPage<OwnerInvitationApiRecord>>(
    "/api/v1/invitations",
    {
      headers: organizationHeaders(organizationId),
      cache: "no-store",
      query: {
        page: options.page,
        pageSize: options.pageSize,
        status: options.status,
      },
    },
  );
  return mapOwnerPage(page, mapOwnerInvitation);
}

export async function listAllOwnerInvitations(
  organizationId: string,
  options: Omit<OwnerInvitationListOptions, "page" | "pageSize"> = {},
): Promise<OwnerInvitationView[]> {
  const first = await listOwnerInvitations(organizationId, {
    ...options,
    page: 1,
    pageSize: 100,
  });
  const remaining = await Promise.all(
    Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) =>
      listOwnerInvitations(organizationId, {
        ...options,
        page: index + 2,
        pageSize: 100,
      }),
    ),
  );
  return [first, ...remaining].flatMap((page) => page.items);
}

export function listOwnerRoles(
  organizationId: string,
): Promise<OwnerRoleApiRecord[]> {
  return apiRequest<OwnerRoleApiRecord[]>("/api/v1/roles", {
    headers: organizationHeaders(organizationId),
    cache: "no-store",
  });
}

export function createOwnerInvitation(
  organizationId: string,
  input: CreateOwnerInvitationInput,
): Promise<OwnerInvitationCreateResponse> {
  return apiRequest<OwnerInvitationCreateResponse>("/api/v1/invitations", {
    method: "POST",
    headers: organizationHeaders(organizationId, true),
    body: JSON.stringify(input),
  });
}

export function assignOwnerMembershipRoles(
  organizationId: string,
  membershipId: string,
  roleIds: OwnerMemberRoleInput,
): Promise<OwnerMembershipApiRecord> {
  return apiRequest<OwnerMembershipApiRecord>(
    `/api/v1/memberships/${encodeURIComponent(membershipId)}/roles`,
    {
      method: "PUT",
      headers: organizationHeaders(organizationId, true),
      body: JSON.stringify({ roleIds }),
    },
  );
}

export function updateOwnerMembershipStatus(
  organizationId: string,
  membershipId: string,
  status: OwnerMembershipApiRecord["status"],
): Promise<OwnerMembershipApiRecord> {
  return apiRequest<OwnerMembershipApiRecord>(
    `/api/v1/memberships/${encodeURIComponent(membershipId)}`,
    {
      method: "PATCH",
      headers: organizationHeaders(organizationId, true),
      body: JSON.stringify({ status }),
    },
  );
}

export function removeOwnerMembership(
  organizationId: string,
  membershipId: string,
): Promise<{ removed: true; membershipId: string }> {
  return apiRequest<{ removed: true; membershipId: string }>(
    `/api/v1/memberships/${encodeURIComponent(membershipId)}`,
    {
      method: "DELETE",
      headers: organizationHeaders(organizationId),
    },
  );
}

export function revokeOwnerInvitation(
  organizationId: string,
  invitationId: string,
): Promise<OwnerInvitationApiRecord> {
  return apiRequest<OwnerInvitationApiRecord>(
    `/api/v1/invitations/${encodeURIComponent(invitationId)}/revoke`,
    {
      method: "POST",
      headers: organizationHeaders(organizationId),
    },
  );
}

export type { OwnerApiRoleAssignment };
