import axiosInstance from '@/config/axiosConfig';
import { PAGE_PATH } from '@/config/pagePath';

export const GOOGLE_CLASSROOM_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/classroom.courses.readonly',
  'https://www.googleapis.com/auth/classroom.rosters.readonly',
  'https://www.googleapis.com/auth/classroom.profile.emails',
].join(' ');

export type ClassroomCourseState =
  | 'ACTIVE'
  | 'ARCHIVED'
  | 'PROVISIONED'
  | 'DECLINED'
  | 'SUSPENDED';

export interface ClassroomCourseItem {
  id: string;
  name: string;
  section: string | null;
  description: string | null;
  room: string | null;
  ownerId: string | null;
  enrollmentCode: string | null;
  state: ClassroomCourseState | null;
  link: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  alreadyImported?: boolean;
  existingCourseId?: string | null;
}

export interface ImportClassroomResult {
  importedCoursesCount: number;
  skippedCoursesCount: number;
  createdStudentsCount: number;
  enrolledStudentsCount: number;
  studentsMissingEmailCount: number;
  courses: Array<{
    id: string;
    code: string;
    className: string;
    googleCourseId: string;
    enrolledStudents: number;
  }>;
}

export const getClassroomCourses = async (params?: {
  courseStates?: string;
  teacherId?: 'me' | 'all';
}): Promise<ClassroomCourseItem[]> => {
  const response = await axiosInstance.get(
    `${PAGE_PATH.API_URL}/classroom/courses`,
    { params },
  );
  return (response.data?.data ?? []) as ClassroomCourseItem[];
};

export const importClassroomCourses = async (payload: {
  courseIds: string[];
  teacherId?: string;
  importStudents?: boolean;
}): Promise<ImportClassroomResult> => {
  const response = await axiosInstance.post(
    `${PAGE_PATH.API_URL}/classroom/import`,
    payload,
  );
  return response.data?.data as ImportClassroomResult;
};
