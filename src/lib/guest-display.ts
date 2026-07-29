import type { Prisma } from "@prisma/client";

type GuestUserFields = {
  email?: string | null;
  name?: string | null;
  phoneNumber?: string | null;
  guestReferenceNumber?: number | null;
};

/** Next sequential guest reference (call inside a transaction). */
export async function getNextGuestReferenceNumber(
  tx: Prisma.TransactionClient
): Promise<number> {
  const aggregate = await tx.user.aggregate({
    _max: { guestReferenceNumber: true },
  });
  return (aggregate._max.guestReferenceNumber ?? 0) + 1;
}

/** Agent-facing label for anonymous guests. */
export function formatGuestLabelForAgent(ref: number): string {
  return `Guest #${ref}`;
}

/** Small reference line shown under "You" for guests. */
export function formatGuestRefText(ref: number): string {
  return `Ref #${ref}`;
}

/** Display label for conversation list / headers. */
export function formatCustomerDisplayName(user: GuestUserFields): string {
  if (user.name && user.email && user.phoneNumber) {
    return `${user.name} (${user.email} · ${user.phoneNumber})`;
  }
  if (user.name && user.email) return `${user.name} (${user.email})`;
  if (user.name && user.phoneNumber) return `${user.name} (${user.phoneNumber})`;
  if (user.email && user.phoneNumber) return `${user.email} (${user.phoneNumber})`;
  if (user.name) return user.name;
  if (user.email) return user.email;
  if (user.phoneNumber) return user.phoneNumber;
  if (user.guestReferenceNumber != null) {
    return formatGuestLabelForAgent(user.guestReferenceNumber);
  }
  return "Guest customer";
}

export function isGuestUser(user: GuestUserFields): boolean {
  return !user.email && user.guestReferenceNumber != null;
}
