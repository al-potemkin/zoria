/**
 * The three realm roles this app knows (AGENTS.md §7). A customer carries none of them; the
 * list is what `readUser()` copies out of `realm_access.roles`, and apart from the subject it
 * is the only thing in the token this app reads.
 *
 * A role here is a **hint about what to render**, never a permission: the gateway answers
 * `403` to anything the token is not entitled to, and every panel has to show that answer
 * anyway (AGENTS.md §3, owner: “hiding a button in the UI is not security”).
 */
export const managerRoles = ['PRODUCT_MANAGER', 'INVENTORY_MANAGER', 'ORDER_MANAGER'] as const

export type ManagerRole = (typeof managerRoles)[number]

/** Whether this viewer holds one role. Case-sensitive: these are Keycloak claim values. */
export function hasRole(roles: readonly string[], role: ManagerRole): boolean {
  return roles.includes(role)
}
