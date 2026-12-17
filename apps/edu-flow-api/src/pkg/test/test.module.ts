import { Router } from 'express';
import { testController } from './test.controller';
import { requireRoles } from '../../middleware/requireRoles';

export const TestRouter: Router = Router();

// GET /test?courseId=... — รายการ test ของ course
TestRouter.get('/test', (req, res) => testController.getTestsByCourse(req, res));

// GET /test/:id/attempts?studentId=... — ประวัติ attempts ของนักเรียน
TestRouter.get('/test/:id/attempts', (req, res) => testController.getAttempts(req, res));

// GET /test/:id/dashboard — dashboard คะแนนนักเรียน (สำหรับครู/admin)
TestRouter.get('/test/:id/dashboard', requireRoles('ADMIN', 'TEACHER'), (req, res) => testController.getScoreDashboard(req, res));

// POST /test/attempt/:attemptId/submit — ส่งข้อสอบ (วางก่อน /:id เพื่อหลีกเลี่ยง route conflict)
TestRouter.post('/test/attempt/:attemptId/submit', (req, res) =>
  testController.submitAttempt(req, res),
);

// GET /test/:id — ดึง test พร้อม questions+choices
TestRouter.get('/test/:id', (req, res) => testController.getTestById(req, res));

// POST /test — สร้าง test ใหม่พร้อม questions
TestRouter.post('/test', requireRoles('ADMIN', 'TEACHER'), (req, res) => testController.createTest(req, res));

// POST /test/:id/attempt/start — เริ่มทำข้อสอบ (สร้าง Attempt)
TestRouter.post('/test/:id/attempt/start', (req, res) =>
  testController.startAttempt(req, res),
);

// PATCH /test/:id/review-permission — เปิด/ปิดสิทธิ์ดูเฉลย (อาจารย์ประจำคลาส / admin)
TestRouter.patch(
  '/test/:id/review-permission',
  requireRoles('ADMIN', 'TEACHER'),
  (req, res) => testController.updateReviewPermission(req, res),
);

// DELETE /test/:id
TestRouter.delete('/test/:id', requireRoles('ADMIN', 'TEACHER'), (req, res) => testController.deleteTest(req, res));

