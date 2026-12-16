import { Request, Response } from 'express';
import {
  classroomService,
  exchangeGoogleRefreshToken,
  GoogleClassroomError,
  parseCourseStates,
} from './classroom.service';
import { courseService } from '../course/course.service';

const GOOGLE_ACCESS_TOKEN_HEADER = 'x-google-access-token';
const GOOGLE_REFRESH_TOKEN_HEADER = 'x-google-refresh-token';

const readHeader = (req: Request, name: string): string | null => {
  const value = req.headers[name];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
};

/**
 * เรียกใช้ฟังก์ชันที่ต้องใช้ Google Access Token พร้อมระบบ Auto-retry ด้วย Refresh Token
 * หาก Access Token หมดอายุ (401) และมี X-Google-Refresh-Token แนบมาด้วย
 */
async function executeWithGoogleToken<T>(
  req: Request,
  fn: (googleAccessToken: string) => Promise<T>,
): Promise<T | null> {
  const directToken = readHeader(req, GOOGLE_ACCESS_TOKEN_HEADER);
  const refreshToken = readHeader(req, GOOGLE_REFRESH_TOKEN_HEADER);

  if (!directToken && !refreshToken) {
    return null;
  }

  if (directToken) {
    try {
      return await fn(directToken);
    } catch (err) {
      if (
        err instanceof GoogleClassroomError &&
        err.status === 401 &&
        refreshToken
      ) {
        const freshToken = await exchangeGoogleRefreshToken(refreshToken);
        return await fn(freshToken);
      }
      throw err;
    }
  }

  const freshToken = await exchangeGoogleRefreshToken(refreshToken!);
  return await fn(freshToken);
}

const isTruthyQuery = (value: unknown) =>
  value === 'true' || value === '1';

const handleError = (res: Response, err: unknown) => {
  if (err instanceof GoogleClassroomError) {
    const hint =
      err.status === 401
        ? 'Google access token หมดอายุหรือไม่ถูกต้อง กรุณาเชื่อมต่อบัญชี Google ใหม่'
        : err.status === 403
          ? 'บัญชี Google นี้ยังไม่ได้อนุญาตสิทธิ์ Google Classroom หรือไม่มีสิทธิ์เข้าถึงคลาสนี้'
          : err.status === 404
            ? 'ไม่พบรายวิชานี้ใน Google Classroom'
            : undefined;

    return res.status(err.status).json({
      message: hint ?? err.message,
      needsGoogleReauth: err.status === 401 || err.status === 403,
      googleError: {
        status: err.status,
        reason: err.reason,
        message: err.message,
      },
    });
  }

  console.error('Classroom API error:', err);
  return res.status(500).json({ message: 'Internal Server Error' });
};

const missingTokenResponse = (res: Response) =>
  res.status(400).json({
    message: 'ไม่พบ Google Token กรุณาเข้าสู่ระบบด้วย Google ใหม่อีกครั้งเพื่ออนุญาตสิทธิ์ Classroom',
    needsGoogleReauth: true,
  });

export class ClassroomController {
  /**
   * GET /classroom/courses
   * Query:
   *  - courseStates: ACTIVE (default) | ARCHIVED | PROVISIONED | ALL | ACTIVE,ARCHIVED
   *  - teacherId: me (default) | all
   *  - includeStudents: true | false (default false)
   */
  async listCourses(req: Request, res: Response) {
    try {
      const courseStates = parseCourseStates(
        req.query.courseStates as string | string[] | undefined,
      );
      const teacherParam = (req.query.teacherId as string) || 'me';
      const studentParam = req.query.studentId as string | undefined;
      const includeStudents = isTruthyQuery(req.query.includeStudents);

      const data = await executeWithGoogleToken(req, (token) =>
        classroomService.listCourses(token, {
          courseStates,
          teacherId:
            studentParam || teacherParam.toLowerCase() === 'all'
              ? undefined
              : teacherParam,
          studentId: studentParam || undefined,
          includeStudents,
        }),
      );

      if (!data) return missingTokenResponse(res);

      return res.status(200).json({
        message: 'Successfully fetched Google Classroom courses',
        count: data.length,
        data,
      });
    } catch (err) {
      return handleError(res, err);
    }
  }

  /**
   * GET /classroom/courses/:courseId?includeStudents=true
   */
  async getCourse(req: Request, res: Response) {
    try {
      const { courseId } = req.params;
      if (!courseId) {
        return res.status(400).json({ message: 'courseId is required' });
      }

      const includeStudents = isTruthyQuery(req.query.includeStudents);
      const data = await executeWithGoogleToken(req, (token) =>
        classroomService.getCourse(token, courseId, { includeStudents }),
      );

      if (!data) return missingTokenResponse(res);

      return res.status(200).json({
        message: 'Successfully fetched Google Classroom course detail',
        data,
      });
    } catch (err) {
      return handleError(res, err);
    }
  }

  /**
   * GET /classroom/courses/:courseId/students
   */
  async listStudents(req: Request, res: Response) {
    try {
      const { courseId } = req.params;
      if (!courseId) {
        return res.status(400).json({ message: 'courseId is required' });
      }

      const data = await executeWithGoogleToken(req, (token) =>
        classroomService.listStudents(token, courseId),
      );

      if (!data) return missingTokenResponse(res);

      return res.status(200).json({
        message: 'Successfully fetched Google Classroom students',
        count: data.length,
        data,
      });
    } catch (err) {
      return handleError(res, err);
    }
  }

  /**
   * POST /classroom/import
   * Body: { courseIds: string[], teacherId?: string, importStudents?: boolean }
   */
  async importCourses(req: Request, res: Response) {
    try {
      const authUser = req.authUser;
      if (!authUser) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const { courseIds, teacherId, importStudents } = req.body as {
        courseIds?: unknown;
        teacherId?: string;
        importStudents?: boolean;
      };

      if (!Array.isArray(courseIds) || courseIds.length === 0) {
        return res
          .status(400)
          .json({ message: 'กรุณาเลือกรายวิชาที่ต้องการนำเข้าอย่างน้อย 1 รายวิชา' });
      }

      const targetTeacherId =
        authUser.role === 'ADMIN' && teacherId?.trim()
          ? teacherId.trim()
          : authUser.id;

      if (authUser.role === 'TEACHER' && targetTeacherId !== authUser.id) {
        return res
          .status(403)
          .json({ message: 'ครูสามารถนำเข้ารายวิชาให้ตัวเองได้เท่านั้น' });
      }

      const teacher = await courseService.findTeacher(targetTeacherId);
      if (!teacher || (teacher.role !== 'TEACHER' && teacher.role !== 'ADMIN')) {
        return res.status(400).json({ message: 'ไม่พบข้อมูลอาจารย์ผู้สอนที่ระบุ' });
      }

      const result = await executeWithGoogleToken(req, (token) =>
        classroomService.importCoursesToDb(token, {
          courseIds: courseIds.map(String),
          teacherId: targetTeacherId,
          importStudents: importStudents !== false,
        }),
      );

      if (!result) return missingTokenResponse(res);

      return res.status(201).json({
        message: 'นำเข้ารายวิชาจาก Google Classroom สำเร็จ',
        data: result,
      });
    } catch (err) {
      return handleError(res, err);
    }
  }
}

export const classroomController = new ClassroomController();
