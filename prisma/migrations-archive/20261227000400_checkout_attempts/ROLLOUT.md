# CheckoutAttempt rollout

This additive migration creates the organization-scoped durable checkout
attempt table, its lifecycle enum, uniqueness constraints, reconciliation
indexes, persisted lease expiry, and a restrictive organization foreign key.
It does not update or delete existing billing records and does not create
subscription rows.

Prerequisites:

1. Complete and review the read-only Stripe customer/payment consistency
   preflight recorded in the preceding Organization customer mapping rollout
   note.
2. Apply the Organization-level Stripe customer mapping migration before this
   migration so the checkout flow can resolve and persist customer ownership.
3. Regenerate the Prisma client only through the approved local/database
   workflow before code begins using the `CheckoutAttempt` model.

Do not deploy checkout-attempt repository or route code before the table and
generated client are available. This migration has not been applied. No
database connection or record changes were made while preparing it.

## Claim protocol

Workers claim `SESSION_CREATING` attempts with a conditional database update
that succeeds only when the attempt has no lease or its `leaseExpiresAt` is at
or before the current time. The update sets a future lease expiry, records the
first session-create attempt time once, records the latest attempt time, and
increments the attempt count. The safe retry window is anchored to the first
attempt and cannot be extended by repeated claims. A worker
may also claim a `SESSION_CREATED` attempt to apply an authoritative completion
or expiry transition; that claim does not increment the session-create count.
Only the worker whose conditional update returns the claimed row may process
it while that lease remains unexpired.

Treat the exact returned `leaseExpiresAt` value as a fencing token. Every later
database write by a processing worker must include the organization and
attempt IDs, expected status, matching lease expiry, and an unexpired-lease
condition. This applies to persisting the session ID, completion/expiry, and
explicit reconciliation results. A stale worker whose lease was reclaimed
must not persist results. Expired leases may be reclaimed by another
conditional update. Reconciliation workers claim `RECONCILIATION_REQUIRED`
attempts separately; this never authorizes session creation. All session
creation retries for one attempt derive the same Stripe idempotency key from
the persisted attempt ID and send identical Stripe request parameters; the
lease token is not part of that key. The repository applies one server-only
20-hour safe retry window; callers cannot override it. Stripe requests must
run outside database transactions.

## Lifecycle and immutable request data

Legal transitions are:

- New attempt to `SESSION_CREATING`.
- `SESSION_CREATING` to `SESSION_CREATED` after persisting the Stripe session
  ID and creation timestamp; clear the lease. A known Stripe expiry is stored
  when available.
- `SESSION_CREATING` to `RECONCILIATION_REQUIRED` when the Stripe result is
  ambiguous and it is no longer safe to retry creation; clear the lease.
- `SESSION_CREATED` to `COMPLETED` after authoritative confirmation, or to
  `EXPIRED` after confirming expiry. Both retain the Stripe session ID and
  clear the lease.
- `RECONCILIATION_REQUIRED` may leave that state only after explicit
  reconciliation establishes the existing session's state, transitioning to
  `SESSION_CREATED`, `COMPLETED`, or `EXPIRED` as appropriate. If reconciliation
  authoritatively confirms that no session was created, transition to
  `NO_SESSION_CONFIRMED`; only then may a genuinely new attempt use a new
  request key. If reconciliation cannot establish whether a session exists,
  leave the attempt blocked and do not create a session under the same or a
  new key.

Every transition out of `RECONCILIATION_REQUIRED` requires an explicit
reconciliation lease and a server-verified actor identity plus evidence
reference and evidence type. The state transition and append-only
`CheckoutAttemptReconciliation` audit insert commit atomically; the database
generates the audit timestamp. Repeated identical reconciliation calls are
idempotent and do not append duplicate audit records. An organization
with any unresolved `RECONCILIATION_REQUIRED` attempt or a reconciled attempt
that established an existing session cannot create another attempt under a
new key. Only `NO_SESSION_CONFIRMED` explicitly permits a new attempt after
ambiguity. Attempt creation, claims that can move an attempt to
reconciliation, and explicit reconciliation state changes are serialized on
the organization row.

`SESSION_CREATED`, `COMPLETED`, and `EXPIRED` require a non-null Stripe
Checkout Session ID. `COMPLETED`, `EXPIRED`, and `NO_SESSION_CONFIRMED`
attempts are terminal for automatic session creation. Repeated requests for a
created, open session reuse it; completed or expired attempts do not create a
replacement session. Database checks enforce required session IDs and cleared
leases for terminal states, including a sessionless `NO_SESSION_CONFIRMED`.

`requestKey`, `requestFingerprint`, `planId`, `billingInterval`, and resolved
`stripePriceId` are immutable after attempt creation. The fingerprint is
computed server-side from canonical request data. Bind `stripeCustomerId`
before the first Stripe session request and do not change it for that attempt.

## Ambiguous results and organization deletion

If Stripe may have created a session but its ID was not persisted, retry the
same attempt with the same attempt-derived Stripe idempotency key only within
the conservative server-configured provider idempotency window. After that
window, transition to `RECONCILIATION_REQUIRED`; never automatically create
another session for that attempt. Reconciliation must identify the existing
Stripe session or conclusively establish that no session was created. If
neither result can be established, leave the attempt blocked for operator
resolution, including requests that arrive with a new key.

The `RESTRICT` organization foreign key prevents hard deletion while any
checkout attempt exists. Open and ambiguous attempts must first be reconciled
or otherwise explicitly resolved; they must not silently lose recovery
history. Deleting terminal attempt records requires a separately approved
retention/cleanup process.
