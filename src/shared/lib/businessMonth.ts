import { calendarDateInZone } from "./dateTime";

/** The month of the business now (PR16): it starts at midnight in the time zone of the general settings, not in UTC. */
export function currentMonth(now: Date, timeZone: string): string {
  return calendarDateInZone(now.toISOString(), timeZone).slice(0, 7);
}
