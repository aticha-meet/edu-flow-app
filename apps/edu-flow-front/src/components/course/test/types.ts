export interface CourseTestDetail {
  id: string;
  code: string | null;
  className: string;
}

import type { Role } from '@/utils/permissions';

export type CourseUserRole = Role | undefined;
