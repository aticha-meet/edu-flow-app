import { Router } from 'express';
import { classroomController } from './classroom.controller';
import { requireRoles } from '../../middleware/requireRoles';

/**
 * Google Classroom Integration
 * ต้องส่ง:
 *  - Authorization: Bearer <backendToken>         → สิทธิ์ในระบบ EduFlow
 *  - X-Google-Access-Token / X-Google-Refresh-Token → สิทธิ์เรียก Google Classroom API
 */
export const ClassroomRouter: Router = Router();

ClassroomRouter.get(
  '/classroom/courses',
  requireRoles('ADMIN', 'TEACHER'),
  (req, res) => classroomController.listCourses(req, res),
);

ClassroomRouter.get(
  '/classroom/courses/:courseId',
  requireRoles('ADMIN', 'TEACHER'),
  (req, res) => classroomController.getCourse(req, res),
);

ClassroomRouter.get(
  '/classroom/courses/:courseId/students',
  requireRoles('ADMIN', 'TEACHER'),
  (req, res) => classroomController.listStudents(req, res),
);

ClassroomRouter.post(
  '/classroom/import',
  requireRoles('ADMIN', 'TEACHER'),
  (req, res) => classroomController.importCourses(req, res),
);
