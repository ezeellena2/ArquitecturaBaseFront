import { useState } from "react";
import { calendarDateInZone } from "@/shared/lib/dateTime";
import { FormField } from "@/shared/ui/FormField";
import { Input } from "@/shared/ui/input";
import { receivedDateBoundary } from "../responses";

/** When it was received, from and to, in the profile's zone: both dates apply together, and an inverted range waits with its message. */
export function ReceivedRangeFields({ fromUtc, toUtc, zone, labels, onApply }: {
  fromUtc?: string; toUtc?: string; zone: string;
  labels: { readonly from: string; readonly to: string; readonly inverted: string };
  onApply: (fromUtc: string | undefined, toUtc: string | undefined) => void;
}) {
  const from = fromUtc ? calendarDateInZone(fromUtc, zone) : "";
  const to = toUtc ? calendarDateInZone(new Date(Date.parse(toUtc) - 1).toISOString(), zone) : "";
  const [range, setRange] = useState({ from, to, applied: from + "|" + to });
  if (range.applied !== from + "|" + to) setRange({ from, to, applied: from + "|" + to });
  const inverted = !!range.from && !!range.to && range.from > range.to;
  const change = (nextFrom: string, nextTo: string) => {
    setRange(previous => ({ ...previous, from: nextFrom, to: nextTo }));
    if (!nextFrom || !nextTo || nextFrom <= nextTo) onApply(receivedDateBoundary(nextFrom, zone), receivedDateBoundary(nextTo, zone, true));
  };
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
    <FormField label={labels.from} error={inverted ? labels.inverted : undefined}><Input type="date" value={range.from} onChange={event => change(event.target.value, range.to)}/></FormField>
    <FormField label={labels.to}><Input type="date" value={range.to} onChange={event => change(range.from, event.target.value)}/></FormField>
  </div>;
}
