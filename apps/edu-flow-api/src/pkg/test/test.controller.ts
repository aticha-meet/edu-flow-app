import { Request, Response } from 'express';
import { testService } from './test.service';

export class TestController {
  /**
   * GET /test?courseId=...
   * ดึงรายการ Test ทั้งหมดของ course
   */
  async getTestsByCourse(req: Request, res: Response) {
    try {
      const { courseId } = req.query as { courseId: string };

      if (!courseId) {
        return res.status(400).json({ message: 'courseId is required' });
      }

      const tests = await testService.findByCourse(courseId);
      return res.status(200).json({
        message: 'Successfully fetched tests',
        data: tests,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ message: 'Internal Server Error', error: err });
    }
  }

  /**
   * GET /test/:id
   * ดึง Test พร้อม Questions + Choices สำหรับหน้าสอบ
   */
  async getTestById(req: Request, res: Response) {
    try {
      const { id } = req.params;

      if (!id) {
        return res.status(400).json({ message: 'Test ID is required' });
      }

      const test = await testService.findById(id);

      if (!test) {
        return res.status(404).json({ message: 'Test not found' });
      }

      const authUser = req.authUser;
      const isStaff =
        authUser?.role === 'ADMIN' || authUser?.role === 'TEACHER';

      let canReviewAnswers = isStaff || Boolean(test.allowAnswerReview);
      if (!canReviewAnswers && authUser?.id) {
        const submittedCount = await testService.countSubmittedAttempts(
          id,
          authUser.id,
        );
        canReviewAnswers = submittedCount >= 2;
      }

      // ซ่อน isCorrect ในช้อยส์ถ้าเด็กยังไม่มีสิทธิ์ดูเฉลย (กันเปิด DevTools แอบดูเฉลยรอบแรก)
      const safeQuestions = canReviewAnswers
        ? test.questions
        : test.questions.map((q) => ({
            ...q,
            choices: q.choices.map((c) => ({ ...c, isCorrect: false })),
          }));

      return res.status(200).json({
        message: 'Successfully fetched test',
        data: {
          ...test,
          canReviewAnswers,
          questions: safeQuestions,
        },
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ message: 'Internal Server Error', error: err });
    }
  }

  /**
   * POST /test
   * สร้าง Test พร้อม Questions และ Choices
   */
  async createTest(req: Request, res: Response) {
    try {
      const { title, courseId, durationMinutes, allowAnswerReview, questions } = req.body as {
        title: string;
        courseId: string;
        durationMinutes?: number;
        allowAnswerReview?: boolean;
        questions: Array<{
          questionText: string;
          order: number;
          choices: Array<{
            value: string;
            isCorrect: boolean;
            order: number;
          }>;
        }>;
      };

      // Validate required fields
      if (!title || !courseId || !req.authUser) {
        return res.status(400).json({
          message: 'title and courseId are required',
        });
      }

      if (!questions || questions.length === 0) {
        return res.status(400).json({
          message: 'At least one question is required',
        });
      }

      // Validate each question has at least one correct choice
      for (const q of questions) {
        if (!q.choices || q.choices.length < 2) {
          return res.status(400).json({
            message: 'Each question must have at least 2 choices',
          });
        }
        const hasCorrect = q.choices.some((c) => c.isCorrect);
        if (!hasCorrect) {
          return res.status(400).json({
            message: `Question "${q.questionText}" must have at least one correct choice`,
          });
        }
      }

      // Validate durationMinutes
      const duration = durationMinutes !== undefined ? Number(durationMinutes) : 45;
      if (isNaN(duration) || duration < 1 || duration > 300) {
        return res.status(400).json({
          message: 'durationMinutes must be between 1 and 300',
        });
      }

      const test = await testService.create({
        title,
        courseId,
        createdById: req.authUser.id,
        durationMinutes: duration,
        allowAnswerReview: Boolean(allowAnswerReview),
        questions,
      });

      return res.status(201).json({
        message: 'Test created successfully',
        data: test,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ message: 'Internal Server Error', error: err });
    }
  }

  /**
   * GET /test/:id/dashboard
   * Dashboard คะแนนนักเรียนทุกคนใน test นี้ (สำหรับครู/admin)
   */
  async getScoreDashboard(req: Request, res: Response) {
    try {
      const { id: testId } = req.params;
      if (!testId) {
        return res.status(400).json({ message: 'testId is required' });
      }
      const data = await testService.getScoreDashboard(testId);
      return res.status(200).json({
        message: 'Successfully fetched dashboard',
        data,
      });
    } catch (err: any) {
      if (err?.message === 'TEST_NOT_FOUND') {
        return res.status(404).json({ message: 'Test not found' });
      }
      console.error(err);
      return res.status(500).json({ message: 'Internal Server Error', error: err });
    }
  }

  /**
   * PATCH /test/:id/review-permission
   * เปิด/ปิดอนุญาตให้นักเรียนดูเฉลย (เฉพาะอาจารย์ประจำคลาสหรือ ADMIN)
   */
  async updateReviewPermission(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { allowAnswerReview } = req.body as {
        allowAnswerReview?: unknown;
      };
      const authUser = req.authUser;

      if (!authUser) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      if (typeof allowAnswerReview !== 'boolean') {
        return res
          .status(400)
          .json({ message: 'allowAnswerReview must be a boolean' });
      }

      const test = await testService.findTestWithCourseOwner(id);
      if (!test) {
        return res.status(404).json({ message: 'Test not found' });
      }

      if (
        authUser.role !== 'ADMIN' &&
        test.course.teacherId !== authUser.id
      ) {
        return res.status(403).json({
          message: 'เฉพาะอาจารย์ประจำรายวิชาหรือผู้ดูแลระบบเท่านั้นที่อนุญาตการดูเฉลยได้',
        });
      }

      const updated = await testService.updateReviewPermission(
        id,
        allowAnswerReview,
      );
      return res.status(200).json({
        message: 'Updated review permission successfully',
        data: updated,
      });
    } catch (err) {
      console.error(err);
      return res
        .status(500)
        .json({ message: 'Internal Server Error', error: err });
    }
  }

  /**
   * DELETE /test/:id
   */
  async deleteTest(req: Request, res: Response) {
    try {
      const { id } = req.params;
      await testService.delete(id);
      return res.status(200).json({ message: 'Test deleted successfully' });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ message: 'Internal Server Error', error: err });
    }
  }

  // ─────────────────────────────────────────────────────────────
  // Attempt Endpoints
  // ─────────────────────────────────────────────────────────────

  /**
   * GET /test/:id/attempts?studentId=...
   * ดูว่านักเรียนทำข้อสอบนี้ไปกี่ครั้ง + ผลแต่ละครั้ง
   */
  async getAttempts(req: Request, res: Response) {
    try {
      const { id: testId } = req.params;
      const { studentId } = req.query as { studentId: string };

      if (!testId || !studentId) {
        return res.status(400).json({ message: 'testId and studentId are required' });
      }

      const attempts = await testService.getAttemptsByStudent(testId, studentId);

      // แปลง response ให้ใช้งานง่ายฝั่ง frontend
      const data = attempts.map((a) => {
        const answersMap: Record<string, string> = {};
        for (const ans of a.answers ?? []) {
          answersMap[ans.questionId] = ans.choiceId;
        }
        return {
          id: a.id,
          attemptNumber: a.attemptNumber,
          score: a.score,
          submittedAt: a.submittedAt,
          submittedByCheat: a.submittedByCheat,
          totalQuestions: a.test._count.questions,
          answers: answersMap,
        };
      });

      return res.status(200).json({
        message: 'Successfully fetched attempts',
        data,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ message: 'Internal Server Error', error: err });
    }
  }

  /**
   * POST /test/:id/attempt/start
   * body: { studentId: string }
   * เริ่มทำข้อสอบ — สร้าง Attempt ใหม่ (ตรวจสิทธิ์ก่อน)
   */
  async startAttempt(req: Request, res: Response) {
    try {
      const { id: testId } = req.params;
      const { studentId } = req.body as { studentId: string };

      if (!testId || !studentId) {
        return res.status(400).json({ message: 'testId and studentId are required' });
      }

      const attempt = await testService.startAttempt(testId, studentId, 2);

      return res.status(201).json({
        message: 'Attempt started',
        data: { attemptId: attempt.id, attemptNumber: attempt.attemptNumber },
      });
    } catch (err: any) {
      if (err?.message === 'ATTEMPT_LIMIT_REACHED') {
        return res.status(403).json({ message: 'ATTEMPT_LIMIT_REACHED' });
      }
      console.error(err);
      return res.status(500).json({ message: 'Internal Server Error', error: err });
    }
  }

  /**
   * POST /test/attempt/:attemptId/submit
   * body: { answers: Record<questionId, choiceId>, submittedByCheat?: boolean }
   * ส่งข้อสอบ + บันทึกคะแนน
   */
  async submitAttempt(req: Request, res: Response) {
    try {
      const { attemptId } = req.params;
      const { answers, submittedByCheat = false } = req.body as {
        answers: Record<string, string>;
        submittedByCheat?: boolean;
      };

      if (!attemptId || !answers) {
        return res.status(400).json({ message: 'attemptId and answers are required' });
      }

      const result = await testService.submitAttempt(attemptId, answers, submittedByCheat);

      // result เป็น array จาก $transaction — element สุดท้ายคือ updated Attempt
      const updatedAttempt = result[result.length - 1] as any;
      const submittedCount = await testService.countSubmittedAttempts(
        updatedAttempt.testId,
        updatedAttempt.studentId,
      );
      const testOwnerInfo = await testService.findTestWithCourseOwner(
        updatedAttempt.testId,
      );
      const canReviewAnswers =
        Boolean(testOwnerInfo?.allowAnswerReview) || submittedCount >= 2;

      return res.status(200).json({
        message: 'Attempt submitted successfully',
        data: {
          attemptId,
          score: updatedAttempt.score,
          submittedAt: updatedAttempt.submittedAt,
          submittedByCheat: updatedAttempt.submittedByCheat,
          canReviewAnswers,
        },
      });
    } catch (err: any) {
      if (err?.message === 'ATTEMPT_NOT_FOUND') {
        return res.status(404).json({ message: 'Attempt not found' });
      }
      if (err?.message === 'ALREADY_SUBMITTED') {
        return res.status(409).json({ message: 'Attempt already submitted' });
      }
      console.error(err);
      return res.status(500).json({ message: 'Internal Server Error', error: err });
    }
  }
}

export const testController = new TestController();
