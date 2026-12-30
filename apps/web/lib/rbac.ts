export type AegisRole = 'admin' | 'investigator' | 'analyst' | 'viewer';

export type AegisPermission =
  | 'cases:read'
  | 'cases:write'
  | 'cases:delete'
  | 'evidence:upload'
  | 'evidence:verify'
  | 'ai:analyze'
  | 'plugins:webhook'
  | 'settings:admin';

const ROLE_PERMISSIONS: Record<AegisRole, ReadonlySet<AegisPermission>> = {
  admin: new Set<AegisPermission>([
    'cases:read',
    'cases:write',
    'cases:delete',
    'evidence:upload',
    'evidence:verify',
    'ai:analyze',
    'plugins:webhook',
    'settings:admin',
  ]),
  investigator: new Set<AegisPermission>([
    'cases:read',
    'cases:write',
    'evidence:upload',
    'evidence:verify',
    'ai:analyze',
    'plugins:webhook',
  ]),
  analyst: new Set<AegisPermission>([
    'cases:read',
    'cases:write',
    'evidence:upload',
    'evidence:verify',
    'ai:analyze',
  ]),
  viewer: new Set<AegisPermission>(['cases:read', 'evidence:verify']),
};

/**
 * Extracts an Aegis RBAC role from Clerk user publicMetadata.
 * Defaults to 'analyst' for signed-in users when no role is configured yet.
 */
export function resolveAegisRole(publicMetadata: unknown): AegisRole {
  if (publicMetadata && typeof publicMetadata === 'object') {
    const raw = (publicMetadata as { role?: unknown }).role;
    if (
      raw === 'admin' ||
      raw === 'investigator' ||
      raw === 'analyst' ||
      raw === 'viewer'
    ) {
      return raw;
    }
  }
  return 'analyst';
}

export function hasPermission(role: AegisRole, permission: AegisPermission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}
