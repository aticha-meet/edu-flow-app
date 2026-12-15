'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getListCourse } from '@/api/course/controller';
import { CourseCatalog } from '@/components/course/catalog/CourseCatalog';
import type { CourseStatus, CourseSummary } from '@/components/course/catalog/types';
import { CreateClassPopup } from '@/components/course/CreateClassPopup';
import { usePermission } from '@/utils/useRoleGuard';
import type { Role } from '@/utils/permissions';
import styles from './course.module.scss';

type CourseForm = {
  className: string;
  description: string;
  teacherId: string;
  roomId: string;
  code: string;
  maxStudents: number;
  status: CourseStatus;
};

const emptyCourseForm = (teacherId = ''): CourseForm => ({
  className: '',
  description: '',
  teacherId,
  roomId: '',
  code: '',
  maxStudents: 50,
  status: 'upcoming',
});

const PAGE_COPY: Record<Role, { title: string; subtitle: string }> = {
  ADMIN: { title: 'รายวิชาทั้งหมด', subtitle: 'ภาพรวมและจัดการทุกรายวิชาในระบบ' },
  TEACHER: { title: 'รายวิชาที่สอน', subtitle: 'จัดการเนื้อหา แบบทดสอบ และนักเรียนในรายวิชาของคุณ' },
  STUDENT: { title: 'ห้องเรียนของฉัน', subtitle: 'รายวิชาที่คุณลงทะเบียน — เข้าไปดูเนื้อหาและทำแบบทดสอบ' },
};

export default function ClassPage() {
  const router = useRouter();
  const { session, role, can } = usePermission();
  const user = session?.user as { id?: string } | undefined;
  const canCreateCourse = can('course:create');
  const isStaff = role === 'ADMIN' || role === 'TEACHER';
  const copy = PAGE_COPY[role ?? 'STUDENT'];

  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState<'all' | CourseStatus>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState<CourseForm>(() => emptyCourseForm());
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  const fetchCourses = useCallback(async () => {
    if (!user?.id) return;
    setIsLoading(true);
    try {
      const data = await getListCourse('/course', {}, {});
      setCourses(data);
    } catch (error) {
      console.error('Error fetching classes:', error);
      setCourses([]);
    } finally {
      setIsLoading(false);
    }
  }, [user?.id]);

  useEffect(() => { void fetchCourses(); }, [fetchCourses]);

  const openCreateModal = () => {
    // ADMIN เลือกครูเอง; TEACHER ถูกล็อกเป็นตัวเอง (backend บังคับเช่นกัน)
    setFormData(emptyCourseForm(can('course:assign-teacher') ? '' : user?.id));
    setFormError('');
    setFormSuccess('');
    setIsModalOpen(true);
  };

  const activeCount = courses.filter((course) => course.status === 'active').length;
  const upcomingCount = courses.filter((course) => course.status === 'upcoming').length;
  const totalStudents = courses.reduce((sum, course) => sum + course._count.enrollments, 0);

  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <header className={styles.header}>
          <div className={styles.headerLeft}>
            <h1 className={styles.title}>{copy.title}</h1>
            <p className={styles.subtitle}>{copy.subtitle}</p>
          </div>
          {canCreateCourse && <button className={styles.addBtn} id="add-class-btn" onClick={openCreateModal}>เพิ่มรายวิชา</button>}
        </header>

        <section className={styles.statsRow} aria-label="สรุปรายวิชา">
          <Stat label="รายวิชาทั้งหมด" value={isLoading ? '—' : courses.length} />
          <Stat label="กำลังเรียน" value={isLoading ? '—' : activeCount} />
          {isStaff ? (
            <Stat label="นักศึกษารวม" value={isLoading ? '—' : totalStudents.toLocaleString()} />
          ) : (
            <Stat label="เร็วๆ นี้" value={isLoading ? '—' : upcomingCount} />
          )}
        </section>

        <CourseCatalog
          courses={courses}
          status={status}
          isLoading={isLoading}
          showEnrollment={isStaff}
          onStatusChange={setStatus}
          onOpenCourse={(courseId) => router.push(`/course/${courseId}`)}
        />
      </main>

      {isModalOpen && (
        <CreateClassPopup
          styles={styles}
          setFormData={setFormData}
          setIsModalOpen={setIsModalOpen}
          setFormError={setFormError}
          setFormSuccess={setFormSuccess}
          setIsSubmitting={setIsSubmitting}
          isSubmitting={isSubmitting}
          formData={formData}
          canAssignTeacher={can('course:assign-teacher')}
          currentUserName={session?.user?.name ?? session?.user?.email ?? ''}
          fetchClasses={fetchCourses}
          formError={formError}
          formSuccess={formSuccess}
        />
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return <div className={styles.statCard}><span className={styles.statValue}>{value}</span><span className={styles.statLabel}>{label}</span></div>;
}
