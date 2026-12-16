'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getListCourse } from '@/api/course/controller';
import { CourseCatalog } from '@/components/course/catalog/CourseCatalog';
import type { CourseStatus, CourseSummary } from '@/components/course/catalog/types';
import { CreateClassPopup } from '@/components/course/CreateClassPopup';
import { ImportClassroomModal } from '@/components/course/ImportClassroomModal';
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
  const canImportClassroom = can('classroom:import');
  const isStaff = role === 'ADMIN' || role === 'TEACHER';
  const copy = PAGE_COPY[role ?? 'STUDENT'];

  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState<'all' | CourseStatus>('all');
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isClassroomModalOpen, setIsClassroomModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState<CourseForm>(() => emptyCourseForm());
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  const addMenuRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    void fetchCourses();
  }, [fetchCourses]);

  // เปิดหน้าต่างดึงข้อมูล Classroom อัตโนมัติหลังครูอนุญาตสิทธิ์ Google Classroom กลับมา
  useEffect(() => {
    if (!canImportClassroom || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('importClassroom') === '1') {
      setIsClassroomModalOpen(true);
      url.searchParams.delete('importClassroom');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  }, [canImportClassroom]);

  useEffect(() => {
    if (!isAddMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        addMenuRef.current &&
        !addMenuRef.current.contains(event.target as Node)
      ) {
        setIsAddMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsAddMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAddMenuOpen]);

  const openCreateModal = () => {
    setIsAddMenuOpen(false);
    // ADMIN เลือกครูเอง; TEACHER ถูกล็อกเป็นตัวเอง (backend บังคับเช่นกัน)
    setFormData(emptyCourseForm(can('course:assign-teacher') ? '' : user?.id));
    setFormError('');
    setFormSuccess('');
    setIsModalOpen(true);
  };

  const openClassroomModal = () => {
    setIsAddMenuOpen(false);
    setIsClassroomModalOpen(true);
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

          {canCreateCourse && (
            <div className={styles.addMenuWrapper} ref={addMenuRef}>
              <button
                type="button"
                className={styles.addBtn}
                id="add-class-btn"
                aria-haspopup="menu"
                aria-expanded={isAddMenuOpen}
                onClick={() => setIsAddMenuOpen((prev) => !prev)}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                <span>เพิ่มรายวิชา</span>
                <svg
                  className={`${styles.addBtnChevron} ${isAddMenuOpen ? styles.addBtnChevronOpen : ''}`}
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              {isAddMenuOpen && (
                <div
                  className={styles.addDropdownMenu}
                  role="menu"
                  aria-label="เมนูเพิ่มรายวิชา"
                >
                  <button
                    type="button"
                    role="menuitem"
                    id="create-manual-course-menu-item"
                    className={styles.addDropdownItem}
                    onClick={openCreateModal}
                  >
                    <span className={styles.addDropdownIconIndigo}>
                      <svg
                        width="17"
                        height="17"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                      </svg>
                    </span>
                    <span className={styles.addDropdownText}>
                      <span className={styles.addDropdownTitle}>
                        สร้างรายวิชาใหม่
                      </span>
                      <span className={styles.addDropdownDesc}>
                        กรอกรายละเอียดรายวิชาด้วยตนเอง
                      </span>
                    </span>
                  </button>

                  {canImportClassroom && (
                    <button
                      type="button"
                      role="menuitem"
                      id="import-classroom-menu-item"
                      className={styles.addDropdownItem}
                      onClick={openClassroomModal}
                    >
                      <span className={styles.addDropdownIconEmerald}>
                        <svg
                          width="17"
                          height="17"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <rect x="2" y="4" width="20" height="16" rx="2.5" />
                          <circle cx="12" cy="11" r="2.5" />
                          <path d="M7.5 17a4.5 4.5 0 0 1 9 0" />
                        </svg>
                      </span>
                      <span className={styles.addDropdownText}>
                        <span className={styles.addDropdownTitle}>
                          ดึงข้อมูลจาก Classroom
                        </span>
                        <span className={styles.addDropdownDesc}>
                          เลือกวิชาและนักเรียนจาก Google Classroom
                        </span>
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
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

      <ImportClassroomModal
        isOpen={isClassroomModalOpen}
        onClose={() => setIsClassroomModalOpen(false)}
        onImported={fetchCourses}
        canAssignTeacher={can('course:assign-teacher')}
        currentUserId={user?.id ?? ''}
        currentUserName={session?.user?.name ?? session?.user?.email ?? ''}
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className={styles.statCard}>
      <span className={styles.statValue}>{value}</span>
      <span className={styles.statLabel}>{label}</span>
    </div>
  );
}
