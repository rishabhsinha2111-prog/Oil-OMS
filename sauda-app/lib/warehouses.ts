export const WAREHOUSES = ["DD", "Jejuri", "Nagpur", "Mumbai"] as const;
export type Warehouse = (typeof WAREHOUSES)[number];
