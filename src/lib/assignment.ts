export type AssignmentType =
  | "UNASSIGNED"
  | "CLAIMED"
  | "ADMIN_ASSIGNED"
  | "AGENT_TRANSFERRED"

export const assignmentTypeLabels: Record<AssignmentType, string> = {
  UNASSIGNED: "Unassigned",
  CLAIMED: "Claimed",
  ADMIN_ASSIGNED: "Admin assigned",
  AGENT_TRANSFERRED: "Agent transfer",
}
