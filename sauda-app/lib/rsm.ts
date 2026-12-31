// SQL fragments for parties that can have several RSMs.
// Main RSM = parties.salesman_name; extra RSMs = rows in party_rsms.

/** TRUE when the party in alias `p` is mapped to the user name given as parameter `$n`. */
export const mappedTo = (p: string, n: string) => `(
  lower(btrim(regexp_replace(coalesce(${p}.salesman_name,''), '\\s+', ' ', 'g'))) = lower(btrim(regexp_replace(${n}::text, '\\s+', ' ', 'g')))
  OR EXISTS (SELECT 1 FROM party_rsms pr WHERE pr.party_id = ${p}.id
             AND lower(btrim(regexp_replace(pr.rsm_name, '\\s+', ' ', 'g'))) = lower(btrim(regexp_replace(${n}::text, '\\s+', ' ', 'g'))))
)`;

/** The RSM shown against a sauda: the rep who booked it if he is one of the party's RSMs, else the main RSM. */
export const effRsm = (p: string, ss: string) => `(
  CASE WHEN lower(btrim(${ss}.created_by)) = lower(btrim(coalesce(${p}.salesman_name,'')))
         OR EXISTS (SELECT 1 FROM party_rsms pr WHERE pr.party_id = ${p}.id AND lower(btrim(pr.rsm_name)) = lower(btrim(${ss}.created_by)))
       THEN ${ss}.created_by
       ELSE COALESCE(NULLIF(btrim(${p}.salesman_name),''), ${ss}.created_by) END
)`;
