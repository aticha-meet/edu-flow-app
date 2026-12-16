/**
 * Single source of truth for role-based access in the frontend.
 * Mirrors the backend `requireRoles(...)` rules in apps/edu-flow-api.
 * UI checks are for UX only — the API still enforces every rule.
 */

export type Role = 'ADMIN' | 'TEACHER' | 'STUDENT';

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: 'ผู้ดูแลระบบ',
  TEACHER: 'ครูผู้สอน',
  STUDENT: 'นักเรียน',
};

const STAFF: Role[] = ['ADMIN', 'TEACHER'];

export const PERMISSIONS = {
  'course:create': STAFF,
  'classroom:import': STAFF,
  'course:assign-teacher': ['ADMIN'], // choose any teacher when creating a course
  'course:edit': STAFF,
  'course:delete': STAFF,
  'syllabus:edit': STAFF,
  'students:manage': STAFF,
  'test:manage': STAFF,
  'test:dashboard': STAFF,
  'test:take': ['STUDENT'],
  'profile:create-student': STAFF,
  'profile:create-teacher': ['ADMIN'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export const isRole = (value: unknown): value is Role =>
  value === 'ADMIN' || value === 'TEACHER' || value === 'STUDENT';

export const can = (role: Role | null | undefined, permission: Permission) =>
  !!role && (PERMISSIONS[permission] as readonly Role[]).includes(role);

/**
 * Route rules checked by the proxy (server) before a page renders.
 * First match wins. Paths not listed are open to any signed-in user.
 */
export const ROUTE_RULES: { pattern: RegExp; roles: readonly Role[]; fallback: (path: string) => string }[] = [
  {
    pattern: /^\/course\/([^/]+)\/(students|settings|test\/manage|test\/dashboard)(\/|$)/,
    roles: STAFF,
    fallback: (path) => `/course/${path.split('/')[2]}`,
  },
];

export const findRouteRule = (pathname: string) =>
  ROUTE_RULES.find((rule) => rule.pattern.test(pathname));
