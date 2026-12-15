import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { can, isRole, type Permission, type Role } from './permissions';

/** Current user's role + a `can()` bound to it. */
export const usePermission = () => {
  const { data: session, status } = useSession();
  const rawRole = (session?.user as { role?: unknown } | undefined)?.role;
  const role: Role | null = isRole(rawRole) ? rawRole : null;

  return {
    session,
    status,
    role,
    can: (permission: Permission) => can(role, permission),
  };
};

/**
 * Redirects away when the signed-in user's role is not allowed.
 * `isAllowed` stays false until the session is loaded, so pages can avoid
 * firing API calls (or flashing content) for users who will be redirected.
 */
export const useRoleGuard = (
  allowedRoles: readonly Role[],
  fallbackRoute: string = '/',
) => {
  const router = useRouter();
  const { session, status, role, can: canDo } = usePermission();
  const isAllowed = !!role && allowedRoles.includes(role);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace('/login');
    } else if (status === 'authenticated' && !isAllowed) {
      router.replace(fallbackRoute);
    }
  }, [status, isAllowed, fallbackRoute, router]);

  return { session, status, role, isAllowed, can: canDo };
};
