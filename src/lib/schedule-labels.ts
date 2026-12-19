import type { ScheduledListing } from "@costride/shared"

export const scheduleLabels: Record<ScheduledListing["status"], string> = {
  OPEN: "Scheduled",
  RECONFIRMED: "Ready to activate",
  ACTIVATED: "Activated",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
};
