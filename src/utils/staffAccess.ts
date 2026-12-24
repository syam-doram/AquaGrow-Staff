// UI access checks mirror the required API permissions. The server remains
// authoritative; never infer grants from a role name or a missing/empty list.
export type StaffAccessUser = { active: boolean; permissions?: string[] };

export function hasStaffPermission(user: StaffAccessUser | null | undefined, permission: string): boolean {
  return Boolean(user?.active && Array.isArray(user.permissions) && user.permissions.includes(permission));
}

const billing = ['sales:view', 'sales:create', 'products:view', 'farmers:view'] as const;
const routePermissions: Readonly<Record<string, readonly string[]>> = {
  '/': [],
  '/stock-inward': ['purchases:view'],
  '/products': ['products:view'],
  '/invoice': billing,
  '/invoice/select': billing,
  '/invoice/cash': billing,
  '/invoice/credit': billing,
  '/sales-bills': ['sales:view'],
  '/payments': ['sales:view', 'sales:create'],
  '/credit': ['farmers:view', 'sales:view', 'finance:ledger:view', 'farmers:credit:manage'],
  '/farmers': ['farmers:view'],
  '/cultures': ['farmers:view', 'cultures:manage'],
  '/buyers': ['buyers:view'],
  '/day-close': ['dayclose:submit', 'products:view'],
  '/harvests': ['harvests:view'],
  '/harvest-draft': ['harvests:view'],
  '/buyer-payments': ['buyer_payments:view'],
  '/statement': ['farmers:view', 'finance:ledger:view'],
};

export function canAccessStaffPage(user: StaffAccessUser | null | undefined, pathname: string): boolean {
  if (!user?.active) return false;
  const path = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const required = Object.prototype.hasOwnProperty.call(routePermissions, path) ? routePermissions[path] : undefined;
  return Boolean(required && required.every(permission => hasStaffPermission(user, permission)));
}

export function canReceiveStock(user: StaffAccessUser | null | undefined): boolean {
  return canAccessStaffPage(user, '/stock-inward') && hasStaffPermission(user, 'purchases:receive');
}
