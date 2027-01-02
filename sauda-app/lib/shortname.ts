// Sales reps see the short product name. Billing / Sales Order always use the full name.
export const itemLabel = (role: string | undefined, alias = "i") =>
  role === "sales"
    ? `COALESCE((SELECT rp.short_name FROM report_products rp WHERE rp.id = ${alias}.report_product_id), ${alias}.name)`
    : `${alias}.name`;
