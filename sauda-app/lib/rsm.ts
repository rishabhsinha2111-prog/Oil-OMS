// SQL fragments for parties that can have several RSMs.
// Main RSM = parties.salesman_name; extra RSMs = rows in party_rsms.

/** TRUE when the party in alias `p` is mapped to the user name given as parameter `$n`. */
export const mappedTo = (p: string, n: string) => `(
  lower(btrim(regexp_replace(coalesce(${p}.salesman_name,''), '\\s+', ' ', 'g'))) = lower(btrim(regexp_replace(${n}::text, '\\s+', ' ', 'g')))
  OR EXISTS (SELECT 1 FROM party_rsms pr WHERE pr.party_id = ${p}.id
             AND lower(btrim(regexp_replace(pr.rsm_name, '\\s+', ' ', 'g'))) = lower(btrim(regexp_replace(${n}::text, '\\s+', ' ', 'g'))))
)`;

/** The RSM name (as in Focus) of the login that booked a sauda. */
const repRsm = (ss: string) => `COALESCE((SELECT NULLIF(btrim(u.rsm_name),'') FROM users u WHERE lower(u.name) = lower(btrim(${ss}.created_by)) LIMIT 1), ${ss}.created_by)`;

/** The RSM shown against a sauda (Focus name): the booking rep's RSM name if he is one of the party's RSMs, else the party's main RSM. */
export const effRsm = (p: string, ss: string) => `(
  CASE WHEN lower(btrim(${repRsm(ss)})) = lower(btrim(coalesce(${p}.salesman_name,'')))
         OR EXISTS (SELECT 1 FROM party_rsms pr WHERE pr.party_id = ${p}.id AND lower(btrim(pr.rsm_name)) = lower(btrim(${repRsm(ss)})))
       THEN ${repRsm(ss)}
       ELSE COALESCE(NULLIF(btrim(${p}.salesman_name),''), ${repRsm(ss)}) END
)`;

/** The Focus RSM name for a login name (falls back to the login name). */
export async function rsmNameOf(loginName: string): Promise<string> {
  const { query } = await import("@/lib/db");
  const r = await query<any>(`SELECT COALESCE(NULLIF(btrim(rsm_name),''), name) AS n FROM users WHERE lower(name) = lower($1) LIMIT 1`, [loginName]);
  return r[0]?.n || loginName;
}
