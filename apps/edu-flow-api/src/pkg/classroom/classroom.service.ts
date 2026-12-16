/**
 * Google Classroom REST client (v1) + Import into EduFlow Prisma DB
 * Docs: https://developers.google.com/classroom/reference/rest
 *
 * ต้องใช้ Google OAuth token ของผู้ใช้ที่มี scope:
 *  - https://www.googleapis.com/auth/classroom.courses.readonly
 *  - https://www.googleapis.com/auth/classroom.rosters.readonly
 *  - https://www.googleapis.com/auth/classroom.profile.emails   (ถ้าต้องการอีเมลนักเรียน)
 */

import prisma from '../../configs/prisma';

const CLASSROOM_API = 'https://classroom.googleapis.com/v1';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';

export type CourseState =
  | 'ACTIVE'
  | 'ARCHIVED'
  | 'PROVISIONED'
  | 'DECLINED'
  | 'SUSPENDED';

const VALID_COURSE_STATES = new Set<string>([
  'ACTIVE',
  'ARCHIVED',
  'PROVISIONED',
  'DECLINED',
  'SUSPENDED',
]);

export class GoogleClassroomError extends Error {
  constructor(
    public status: number,
    message: string,
    public reason?: string,
  ) {
    super(message);
  }
}

interface GoogleCourse {
  id: string;
  name: string;
  section?: string;
  descriptionHeading?: string;
  description?: string;
  room?: string;
  ownerId?: string;
  enrollmentCode?: string;
  courseState?: CourseState;
  alternateLink?: string;
  creationTime?: string;
  updateTime?: string;
}

interface GoogleStudent {
  courseId: string;
  userId: string;
  profile?: {
    id: string;
    name?: { givenName?: string; familyName?: string; fullName?: string };
    emailAddress?: string;
    photoUrl?: string;
  };
}

export interface MappedClassroomCourse {
  id: string;
  name: string;
  section: string | null;
  description: string | null;
  room: string | null;
  ownerId: string | null;
  enrollmentCode: string | null;
  state: CourseState | null;
  link: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  alreadyImported?: boolean;
  existingCourseId?: string | null;
}

export interface MappedClassroomStudent {
  courseId: string;
  googleUserId: string;
  fullName: string | null;
  givenName: string | null;
  familyName: string | null;
  email: string | null;
  photoUrl: string | null;
}

type QueryParams = Record<string, string | string[] | undefined>;

/** แลก Google Refresh Token เป็น Access Token ใหม่ด้วย GOOGLE_CLIENT_ID / SECRET */
export async function exchangeGoogleRefreshToken(
  refreshToken: string,
): Promise<string> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new GoogleClassroomError(
      500,
      'GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET is not configured on backend',
      'CONFIGURATION_ERROR',
    );
  }

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  const body = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !body.access_token) {
    throw new GoogleClassroomError(
      401,
      body.error_description || 'ไม่สามารถแลก Google Refresh Token เป็น Access Token ได้',
      body.error || 'INVALID_REFRESH_TOKEN',
    );
  }

  return body.access_token;
}

export function parseCourseStates(
  raw: string | string[] | undefined,
): CourseState[] | undefined {
  if (!raw) return ['ACTIVE'];

  const parts = (Array.isArray(raw) ? raw : [raw])
    .flatMap((item) => item.split(','))
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean);

  if (parts.length === 0 || parts.includes('ALL')) {
    return undefined;
  }

  const invalid = parts.filter((state) => !VALID_COURSE_STATES.has(state));
  if (invalid.length > 0) {
    throw new GoogleClassroomError(
      400,
      `Invalid courseStates: ${invalid.join(', ')}. Allowed: ACTIVE, ARCHIVED, PROVISIONED, DECLINED, SUSPENDED, ALL`,
      'INVALID_ARGUMENT',
    );
  }

  return parts as CourseState[];
}

async function classroomFetch<T>(
  accessToken: string,
  path: string,
  params: QueryParams = {},
): Promise<T> {
  const url = new URL(`${CLASSROOM_API}${path}`);
  Object.entries(params).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      value.forEach((v) => {
        if (v) url.searchParams.append(key, v);
      });
    } else if (value) {
      url.searchParams.set(key, value);
    }
  });

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as {
      error?: { message?: string; status?: string };
    };
    throw new GoogleClassroomError(
      res.status,
      body.error?.message || `Google Classroom API error (${res.status})`,
      body.error?.status,
    );
  }

  return (await res.json()) as T;
}

/** วนดึงทุกหน้า (Classroom คืนผลทีละหน้าผ่าน nextPageToken) */
async function listAllPages<T>(
  accessToken: string,
  path: string,
  key: string,
  params: QueryParams = {},
): Promise<T[]> {
  const items: T[] = [];
  let pageToken: string | undefined;

  do {
    const page = await classroomFetch<Record<string, unknown>>(
      accessToken,
      path,
      {
        ...params,
        pageSize: '100',
        pageToken,
      },
    );
    items.push(...((page[key] as T[] | undefined) ?? []));
    pageToken = page.nextPageToken as string | undefined;
  } while (pageToken);

  return items;
}

const normalizePhotoUrl = (photoUrl?: string) => {
  if (!photoUrl) return null;
  return photoUrl.startsWith('//') ? `https:${photoUrl}` : photoUrl;
};

const toCourse = (course: GoogleCourse): MappedClassroomCourse => ({
  id: course.id,
  name: course.name,
  section: course.section ?? null,
  description: course.description ?? course.descriptionHeading ?? null,
  room: course.room ?? null,
  ownerId: course.ownerId ?? null,
  enrollmentCode: course.enrollmentCode ?? null,
  state: course.courseState ?? null,
  link: course.alternateLink ?? null,
  createdAt: course.creationTime ?? null,
  updatedAt: course.updateTime ?? null,
});

const toStudent = (student: GoogleStudent): MappedClassroomStudent => ({
  courseId: student.courseId,
  googleUserId: student.userId,
  fullName: student.profile?.name?.fullName ?? null,
  givenName: student.profile?.name?.givenName ?? null,
  familyName: student.profile?.name?.familyName ?? null,
  email: student.profile?.emailAddress ?? null,
  photoUrl: normalizePhotoUrl(student.profile?.photoUrl),
});

/** รหัสวิชาที่เป็นไปได้สำหรับเช็กว่าเคยนำเข้า Classroom คลาสนี้ลง DB แล้วหรือยัง */
const getCandidateCourseCodes = (course: {
  id: string;
  enrollmentCode: string | null;
}) => {
  const codes = [`GC-${course.id}`];
  if (course.enrollmentCode?.trim()) {
    codes.unshift(`GC-${course.enrollmentCode.trim().toUpperCase()}`);
  }
  return codes;
};

const mapClassroomStateToStatus = (
  state: CourseState | null,
): 'active' | 'upcoming' | 'complete' => {
  if (state === 'PROVISIONED') return 'upcoming';
  if (state === 'ARCHIVED' || state === 'DECLINED' || state === 'SUSPENDED') {
    return 'complete';
  }
  return 'active';
};

async function resolveUniqueStudentId(
  email: string,
  googleUserId: string,
): Promise<string> {
  const localPart = email.split('@')[0]?.trim() ?? '';
  if (/^\d{5,15}$/.test(localPart)) {
    const taken = await prisma.studentProfile.findUnique({
      where: { studentId: localPart },
      select: { id: true },
    });
    if (!taken) return localPart;
  }

  const fallback = `GC-${googleUserId}`;
  const fallbackTaken = await prisma.studentProfile.findUnique({
    where: { studentId: fallback },
    select: { id: true },
  });
  return fallbackTaken ? `GC-${googleUserId}-${Date.now().toString(36)}` : fallback;
}

export class ClassroomService {
  /** รายวิชาที่ผู้ใช้เป็นครู (teacherId=me) หรือทั้งหมดที่เข้าถึงได้ (teacherId=all) */
  async listCourses(
    accessToken: string,
    options: {
      courseStates?: CourseState[];
      teacherId?: string;
      studentId?: string;
      includeStudents?: boolean;
    } = {},
  ) {
    const rawCourses = await listAllPages<GoogleCourse>(
      accessToken,
      '/courses',
      'courses',
      {
        courseStates: options.courseStates,
        teacherId: options.teacherId,
        studentId: options.studentId,
      },
    );

    const baseCourses = rawCourses.map(toCourse);

    // ตรวจสอบกับ DB ว่าคลาสไหนเคยถูก import เข้ามาแล้ว
    const allCandidateCodes = baseCourses.flatMap(getCandidateCourseCodes);
    const existingDbCourses =
      allCandidateCodes.length > 0
        ? await prisma.course.findMany({
            where: { code: { in: allCandidateCodes } },
            select: { id: true, code: true },
          })
        : [];
    const codeToDbId = new Map(existingDbCourses.map((c) => [c.code, c.id]));

    const courses = baseCourses.map((course) => {
      const matchedId =
        getCandidateCourseCodes(course)
          .map((code) => codeToDbId.get(code))
          .find(Boolean) ?? null;

      return {
        ...course,
        alreadyImported: Boolean(matchedId),
        existingCourseId: matchedId,
      };
    });

    if (!options.includeStudents) return courses;

    return Promise.all(
      courses.map(async (course) => {
        const students = await this.listStudents(accessToken, course.id);
        return {
          ...course,
          studentsCount: students.length,
          students,
        };
      }),
    );
  }

  async getCourse(
    accessToken: string,
    courseId: string,
    options: { includeStudents?: boolean } = {},
  ) {
    const rawCourse = await classroomFetch<GoogleCourse>(
      accessToken,
      `/courses/${encodeURIComponent(courseId)}`,
    );
    const course = toCourse(rawCourse);

    if (!options.includeStudents) return course;

    const students = await this.listStudents(accessToken, courseId);
    return {
      ...course,
      studentsCount: students.length,
      students,
    };
  }

  async listStudents(accessToken: string, courseId: string) {
    const students = await listAllPages<GoogleStudent>(
      accessToken,
      `/courses/${encodeURIComponent(courseId)}/students`,
      'students',
    );
    return students.map(toStudent);
  }

  /**
   * นำเข้ารายวิชาที่เลือกจาก Google Classroom ลงตาราง Course (+ นักเรียนลง User/StudentProfile/Enrollment)
   */
  async importCoursesToDb(
    accessToken: string,
    params: {
      courseIds: string[];
      teacherId: string;
      importStudents?: boolean;
    },
  ) {
    const uniqueCourseIds = Array.from(
      new Set(params.courseIds.map((id) => id.trim()).filter(Boolean)),
    );
    const shouldImportStudents = params.importStudents !== false;

    const importedCourses: Array<{
      id: string;
      code: string;
      className: string;
      googleCourseId: string;
      enrolledStudents: number;
    }> = [];
    let skippedCoursesCount = 0;
    let createdStudentsCount = 0;
    let enrolledStudentsCount = 0;
    let studentsMissingEmailCount = 0;

    for (const googleCourseId of uniqueCourseIds) {
      const gCourse = (await this.getCourse(
        accessToken,
        googleCourseId,
      )) as MappedClassroomCourse;

      const candidateCodes = getCandidateCourseCodes(gCourse);
      const existing = await prisma.course.findFirst({
        where: { code: { in: candidateCodes } },
        select: { id: true, code: true },
      });

      if (existing) {
        skippedCoursesCount++;
        continue;
      }

      const students = shouldImportStudents
        ? await this.listStudents(accessToken, googleCourseId).catch(() => [])
        : [];

      const chosenCode = candidateCodes[0];
      const fullClassName = gCourse.section
        ? `${gCourse.name} (${gCourse.section})`
        : gCourse.name;

      const createdCourse = await prisma.course.create({
        data: {
          code: chosenCode,
          className: fullClassName,
          description: gCourse.description,
          roomId: gCourse.room,
          teacherId: params.teacherId,
          maxStudents: Math.max(50, students.length),
          status: mapClassroomStateToStatus(gCourse.state),
        },
      });

      let courseEnrolledCount = 0;

      if (shouldImportStudents && students.length > 0) {
        const studentUserIds: string[] = [];

        for (const student of students) {
          const email = student.email?.trim().toLowerCase();
          if (!email) {
            studentsMissingEmailCount++;
            continue;
          }

          const existingUser = await prisma.user.findUnique({
            where: { email },
            include: { studentProfile: true },
          });

          if (existingUser) {
            if (existingUser.role !== 'STUDENT') continue;

            if (!existingUser.studentProfile) {
              const sid = await resolveUniqueStudentId(
                email,
                student.googleUserId,
              );
              await prisma.studentProfile.create({
                data: {
                  userId: existingUser.id,
                  studentId: sid,
                  section: gCourse.section,
                },
              });
            }

            studentUserIds.push(existingUser.id);
          } else {
            const nameParts = (student.fullName ?? '').trim().split(/\s+/);
            const firstName =
              student.givenName?.trim() ||
              nameParts[0] ||
              email.split('@')[0] ||
              'Student';
            const lastName =
              student.familyName?.trim() ||
              (nameParts.length > 1 ? nameParts.slice(1).join(' ') : null);
            const sid = await resolveUniqueStudentId(
              email,
              student.googleUserId,
            );

            const createdStudent = await prisma.user.create({
              data: {
                email,
                name: firstName,
                sureName: lastName,
                role: 'STUDENT',
                studentProfile: {
                  create: {
                    studentId: sid,
                    section: gCourse.section,
                  },
                },
              },
            });

            createdStudentsCount++;
            studentUserIds.push(createdStudent.id);
          }
        }

        if (studentUserIds.length > 0) {
          const uniqueStudentUserIds = Array.from(new Set(studentUserIds));
          const enrollResult = await prisma.enrollment.createMany({
            data: uniqueStudentUserIds.map((studentId) => ({
              courseId: createdCourse.id,
              studentId,
            })),
            skipDuplicates: true,
          });
          courseEnrolledCount = enrollResult.count;
          enrolledStudentsCount += enrollResult.count;
        }
      }

      importedCourses.push({
        id: createdCourse.id,
        code: createdCourse.code,
        className: createdCourse.className,
        googleCourseId,
        enrolledStudents: courseEnrolledCount,
      });
    }

    return {
      importedCoursesCount: importedCourses.length,
      skippedCoursesCount,
      createdStudentsCount,
      enrolledStudentsCount,
      studentsMissingEmailCount,
      courses: importedCourses,
    };
  }
}

export const classroomService = new ClassroomService();
