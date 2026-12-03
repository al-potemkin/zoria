import { managerRoles, type ManagerRole } from '@/lib/auth/roles'
import { strings } from '@/lib/strings'

/**
 * Where the management panels live and how they are called (requirements, "Navigation"):
 * one URL per role under the cabinet, so a link can be bookmarked and the page refreshed.
 * The path segment is part of the contract the owner wrote — it is not chosen here.
 */
const panelSlug: Record<ManagerRole, string> = {
  PRODUCT_MANAGER: 'products',
  INVENTORY_MANAGER: 'stock',
  ORDER_MANAGER: 'orders',
}

export type ManagePanel = {
  role: ManagerRole
  to: string
  label: string
  /**
   * Whether this build has the panel at all. F10 is worked one sub-stage at a time and each
   * needs its own go-ahead (AGENTS.md §1), so the entries below are one per sub-stage that was
   * green-lit: a tile linking to a route that does not exist would be a broken promise, and a panel
   * that was not asked for would be out of scope.
   */
  built: boolean
}

/** The panels this build has: F10a (products), F10b (warehouse) and F10c (orders). */
const builtPanels: readonly ManagerRole[] = ['PRODUCT_MANAGER', 'INVENTORY_MANAGER', 'ORDER_MANAGER']

/** `managerRoles` order, so the tabs cannot reshuffle when the token lists them differently. */
export const managePanels: ManagePanel[] = managerRoles.map((role) => ({
  role,
  to: `/account/manage/${panelSlug[role]}`,
  label: strings.admin.tabs[role],
  built: builtPanels.includes(role),
}))

/** The panels this viewer may open. A role with no panel of its own gets no section (requirements). */
export function panelsForRoles(roles: readonly string[]): ManagePanel[] {
  return managePanels.filter((panel) => panel.built && roles.includes(panel.role))
}
