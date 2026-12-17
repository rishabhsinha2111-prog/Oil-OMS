export const STATUS_LABEL: Record<string, string> = {
  pending: "Awaiting accounts approval",
  held: "Held by accounts",
  approved: "Approved – awaiting dispatch",
  dispatched: "Dispatched",
  rejected: "Rejected",
  cancelled: "Cancelled",
};
export const STATUS_TONE: Record<string, string> = {
  pending: "bg-violet-100 text-violet-800",
  held: "bg-orange-100 text-orange-800",
  approved: "bg-amber-100 text-amber-800",
  dispatched: "bg-green-100 text-green-800",
  rejected: "bg-red-100 text-red-700",
  cancelled: "bg-slate-100 text-slate-600",
};
