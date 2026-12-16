'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { signIn, useSession } from 'next-auth/react';
import {
  getClassroomCourses,
  GOOGLE_CLASSROOM_SCOPES,
  importClassroomCourses,
  type ClassroomCourseItem,
  type ClassroomCourseState,
} from '@/api/classroom/controller';
import { getTeachers } from '@/api/user/controller';
import { useToast } from '@/components/ToastProvider';
import styles from './import-classroom-modal.module.scss';

interface TeacherOption {
  id: string;
  userId: string;
  department: string;
  user: {
    id: string;
    name: string;
    email: string;
  };
}

interface ImportClassroomModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported: () => Promise<void> | void;
  canAssignTeacher?: boolean;
  currentUserId?: string;
  currentUserName?: string;
}

const STATE_LABEL: Record<ClassroomCourseState, string> = {
  ACTIVE: 'กำลังสอน',
  PROVISIONED: 'เตรียมเปิด',
  ARCHIVED: 'เก็บถาวร',
  DECLINED: 'ปฏิเสธ',
  SUSPENDED: 'ระงับ',
};

export function ImportClassroomModal({
  isOpen,
  onClose,
  onImported,
  canAssignTeacher = false,
  currentUserId = '',
  currentUserName = '',
}: ImportClassroomModalProps) {
  const notify = useToast();
  const { data: session, status: sessionStatus } = useSession();

  const [courses, setCourses] = useState<ClassroomCourseItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [needsReauth, setNeedsReauth] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [scopeMode, setScopeMode] = useState<'me' | 'all'>('me');
  const [importStudents, setImportStudents] = useState(true);

  // Teacher selector (for ADMIN)
  const [teachers, setTeachers] = useState<TeacherOption[]>([]);
  const [selectedTeacherId, setSelectedTeacherId] = useState(currentUserId);

  useEffect(() => {
    if (currentUserId && !selectedTeacherId) {
      setSelectedTeacherId(currentUserId);
    }
  }, [currentUserId, selectedTeacherId]);

  const fetchCourses = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    setNeedsReauth(false);

    try {
      const data = await getClassroomCourses({
        courseStates: 'ALL',
        teacherId: scopeMode,
      });
      setCourses(data);
      setSelectedIds((prev) => {
        const validSelectable = new Set(
          data.filter((c) => !c.alreadyImported).map((c) => c.id),
        );
        return new Set([...prev].filter((id) => validSelectable.has(id)));
      });
    } catch (err: any) {
      const status = err?.response?.status;
      const reauth =
        Boolean(err?.response?.data?.needsGoogleReauth) ||
        status === 400 ||
        status === 401 ||
        status === 403;

      setNeedsReauth(reauth);
      setErrorMsg(
        err?.response?.data?.message ||
          'ไม่สามารถดึงรายวิชาจาก Google Classroom ได้ กรุณาลองใหม่อีกครั้ง',
      );
      setCourses([]);
    } finally {
      setIsLoading(false);
    }
  }, [scopeMode]);

  useEffect(() => {
    if (!isOpen || sessionStatus === 'loading') return;
    if (session?.hasClassroomScope === false) {
      setNeedsReauth(true);
      setErrorMsg(
        'เชื่อมต่อสิทธิ์ Google Classroom เฉพาะบัญชีครู/แอดมิน เพื่อดึงรายวิชาและรายชื่อนักเรียน',
      );
      return;
    }
    void fetchCourses();
  }, [isOpen, sessionStatus, session?.hasClassroomScope, fetchCourses]);

  useEffect(() => {
    if (!isOpen || !canAssignTeacher) return;
    getTeachers()
      .then((res) => setTeachers(Array.isArray(res?.data) ? res.data : []))
      .catch(() => setTeachers([]));
  }, [isOpen, canAssignTeacher]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isImporting) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isImporting, onClose]);

  const filteredCourses = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? courses.filter((c) =>
          [c.name, c.section, c.room, c.enrollmentCode]
            .filter(Boolean)
            .some((val) => val!.toLowerCase().includes(q)),
        )
      : courses;

    // เรียงคลาสที่ยังไม่ได้นำเข้าและ ACTIVE ขึ้นก่อน
    return [...list].sort((a, b) => {
      const aImp = a.alreadyImported ? 1 : 0;
      const bImp = b.alreadyImported ? 1 : 0;
      if (aImp !== bImp) return aImp - bImp;
      const aActive = a.state === 'ACTIVE' ? 0 : 1;
      const bActive = b.state === 'ACTIVE' ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      return a.name.localeCompare(b.name, 'th');
    });
  }, [courses, search]);

  const selectableFiltered = useMemo(
    () => filteredCourses.filter((c) => !c.alreadyImported),
    [filteredCourses],
  );

  const allFilteredSelected =
    selectableFiltered.length > 0 &&
    selectableFiltered.every((c) => selectedIds.has(c.id));

  const toggleCourse = (course: ClassroomCourseItem) => {
    if (course.alreadyImported || isImporting) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(course.id)) {
        next.delete(course.id);
      } else {
        next.add(course.id);
      }
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (isImporting || selectableFiltered.length === 0) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        selectableFiltered.forEach((c) => next.delete(c.id));
      } else {
        selectableFiltered.forEach((c) => next.add(c.id));
      }
      return next;
    });
  };

  const handleConnectGoogle = () => {
    void signIn(
      'google',
      { callbackUrl: '/course?importClassroom=1' },
      {
        scope: GOOGLE_CLASSROOM_SCOPES,
        prompt: 'consent',
        access_type: 'offline',
        include_granted_scopes: 'true',
      },
    );
  };

  const handleImport = async () => {
    if (selectedIds.size === 0 || isImporting) return;
    setIsImporting(true);
    setErrorMsg('');

    try {
      const result = await importClassroomCourses({
        courseIds: Array.from(selectedIds),
        teacherId: canAssignTeacher
          ? selectedTeacherId || currentUserId || undefined
          : undefined,
        importStudents,
      });

      const studentNote = importStudents
        ? ` (นักเรียน ${result.enrolledStudentsCount} คน)`
        : '';
      notify(
        `นำเข้าสำเร็จ ${result.importedCoursesCount} รายวิชา${studentNote}`,
      );

      await onImported();
      setSelectedIds(new Set());
      onClose();
    } catch (err: any) {
      const reauth = Boolean(err?.response?.data?.needsGoogleReauth);
      setNeedsReauth(reauth);
      setErrorMsg(
        err?.response?.data?.message || 'เกิดข้อผิดพลาดในการนำเข้ารายวิชา',
      );
    } finally {
      setIsImporting(false);
    }
  };

  const handleBackdropClick = () => {
    if (isImporting) return;
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className={styles.overlay}
      onClick={handleBackdropClick}
      id="import-classroom-modal-overlay"
    >
      <div
        className={styles.modal}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-classroom-title"
      >
        {/* Header */}
        <header className={styles.header}>
          <div className={styles.headerTitleGroup}>
            <div className={styles.classroomBadgeIcon}>
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="2" y="4" width="20" height="16" rx="2.5" />
                <circle cx="12" cy="11" r="2.5" />
                <path d="M7.5 17a4.5 4.5 0 0 1 9 0" />
              </svg>
            </div>
            <div>
              <h2 id="import-classroom-title" className={styles.title}>
                ดึงรายวิชาจาก Google Classroom
              </h2>
              <p className={styles.subtitle}>
                เลือกรายวิชาที่ต้องการนำเข้าลงระบบ EduFlow
              </p>
            </div>
          </div>

          <button
            type="button"
            className={styles.closeBtn}
            onClick={handleBackdropClick}
            disabled={isImporting}
            aria-label="ปิดหน้าต่าง"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </header>

        {/* Toolbar: Scope toggle + Search + Refresh */}
        <div className={styles.toolbar}>
          <div className={styles.scopeTabs}>
            <button
              type="button"
              className={
                scopeMode === 'me' ? styles.scopeTabActive : styles.scopeTab
              }
              onClick={() => setScopeMode('me')}
              disabled={isLoading || isImporting}
            >
              คลาสที่ฉันสอน
            </button>
            <button
              type="button"
              className={
                scopeMode === 'all' ? styles.scopeTabActive : styles.scopeTab
              }
              onClick={() => setScopeMode('all')}
              disabled={isLoading || isImporting}
            >
              ทุกคลาสในบัญชี
            </button>
          </div>

          <div className={styles.searchRow}>
            <div className={styles.searchBox}>
              <svg
                className={styles.searchIcon}
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                className={styles.searchInput}
                placeholder="ค้นหาชื่อรายวิชา, กลุ่มเรียน หรือห้อง..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  className={styles.clearSearchBtn}
                  onClick={() => setSearch('')}
                  aria-label="ล้างคำค้นหา"
                >
                  ✕
                </button>
              )}
            </div>

            <button
              type="button"
              className={styles.refreshBtn}
              onClick={() => void fetchCourses()}
              disabled={isLoading || isImporting}
              title="รีเฟรชข้อมูลจาก Google Classroom"
              aria-label="รีเฟรช"
            >
              <svg
                className={isLoading ? styles.spinning : ''}
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="23 4 23 10 17 10" />
                <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
              </svg>
            </button>
          </div>
        </div>

        {/* Body: Reauth card / Loading / Empty / List */}
        <div className={styles.body}>
          {needsReauth ? (
            <div className={styles.reauthCard}>
              <div className={styles.reauthIcon}>
                <svg
                  width="26"
                  height="26"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </div>
              <h3 className={styles.reauthTitle}>
                ต้องยืนยันสิทธิ์ Google Classroom
              </h3>
              <p className={styles.reauthDesc}>
                {errorMsg ||
                  'กรุณาเชื่อมต่อบัญชี Google อีกครั้งเพื่ออนุญาตให้ระบบอ่านรายวิชาและรายชื่อนักเรียนจาก Google Classroom'}
              </p>
              <button
                type="button"
                className={styles.reauthBtn}
                onClick={handleConnectGoogle}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                  <polyline points="10 17 15 12 10 7" />
                  <line x1="15" y1="12" x2="3" y2="12" />
                </svg>
                เชื่อมต่อบัญชี Google ใหม่
              </button>
            </div>
          ) : isLoading ? (
            <div className={styles.skeletonList}>
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className={styles.skeletonItem}>
                  <span className={styles.skeletonBox} />
                  <div className={styles.skeletonLines}>
                    <span className={styles.skeletonLineTitle} />
                    <span className={styles.skeletonLineMeta} />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className={styles.emptyState}>
              <p className={styles.emptyTitle}>
                {search
                  ? 'ไม่พบรายวิชาที่ตรงกับคำค้นหา'
                  : 'ไม่พบรายวิชาใน Google Classroom ของบัญชีนี้'}
              </p>
              {scopeMode === 'me' && !search && (
                <button
                  type="button"
                  className={styles.emptySwitchBtn}
                  onClick={() => setScopeMode('all')}
                >
                  ลองดูทุกคลาสในบัญชี →
                </button>
              )}
            </div>
          ) : (
            <>
              <div className={styles.selectionBar}>
                <span className={styles.selectionSummary}>
                  พบ {filteredCourses.length} รายวิชา · เลือกแล้ว{' '}
                  <strong>{selectedIds.size}</strong> รายวิชา
                </span>
                {selectableFiltered.length > 0 && (
                  <button
                    type="button"
                    className={styles.selectAllBtn}
                    onClick={toggleSelectAll}
                  >
                    {allFilteredSelected ? 'ล้างที่เลือก' : 'เลือกทั้งหมด'}
                  </button>
                )}
              </div>

              <div className={styles.courseList} role="listbox" aria-multiselectable="true">
                {filteredCourses.map((course) => {
                  const isChecked = selectedIds.has(course.id);
                  const isDisabled = Boolean(course.alreadyImported);
                  const stateKey = course.state ?? 'ACTIVE';

                  return (
                    <button
                      key={course.id}
                      type="button"
                      role="option"
                      aria-selected={isChecked}
                      disabled={isDisabled || isImporting}
                      className={`${styles.courseRow} ${isChecked ? styles.courseRowSelected : ''} ${isDisabled ? styles.courseRowDisabled : ''}`}
                      onClick={() => toggleCourse(course)}
                    >
                      <span
                        className={`${styles.checkbox} ${isChecked ? styles.checkboxChecked : ''}`}
                        aria-hidden="true"
                      >
                        {isChecked && (
                          <svg
                            width="13"
                            height="13"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        )}
                      </span>

                      <div className={styles.courseMain}>
                        <div className={styles.courseTopLine}>
                          <span className={styles.courseName}>
                            {course.name}
                          </span>
                          {course.section && (
                            <span className={styles.sectionChip}>
                              {course.section}
                            </span>
                          )}
                        </div>

                        <div className={styles.courseMetaLine}>
                          {course.room && (
                            <span className={styles.metaText}>
                              ห้อง {course.room}
                            </span>
                          )}
                          {course.enrollmentCode && (
                            <span className={styles.metaCode}>
                              รหัส {course.enrollmentCode}
                            </span>
                          )}
                          {!course.room && !course.enrollmentCode && (
                            <span className={styles.metaText}>
                              ID: {course.id}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className={styles.courseBadges}>
                        {isDisabled ? (
                          <span className={styles.importedBadge}>
                            นำเข้าแล้ว
                          </span>
                        ) : (
                          <span
                            className={styles.stateBadge}
                            data-state={stateKey}
                          >
                            {STATE_LABEL[stateKey] ?? stateKey}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {errorMsg && !needsReauth && (
            <div className={styles.errorBanner}>{errorMsg}</div>
          )}
        </div>

        {/* Footer Options + Action Buttons */}
        <footer className={styles.footer}>
          <div className={styles.optionsBox}>
            <label className={styles.optionCheckboxLabel}>
              <input
                type="checkbox"
                checked={importStudents}
                onChange={(e) => setImportStudents(e.target.checked)}
                disabled={isImporting}
              />
              <span>นำเข้ารายชื่อนักเรียนในคลาสมาด้วยอัตโนมัติ</span>
            </label>

            {canAssignTeacher && (
              <div className={styles.teacherAssignRow}>
                <label
                  htmlFor="classroom-assign-teacher"
                  className={styles.teacherAssignLabel}
                >
                  ผู้สอนในระบบ:
                </label>
                <select
                  id="classroom-assign-teacher"
                  className={styles.teacherAssignSelect}
                  value={selectedTeacherId}
                  onChange={(e) => setSelectedTeacherId(e.target.value)}
                  disabled={isImporting}
                >
                  <option value={currentUserId}>
                    {currentUserName
                      ? `${currentUserName} (บัญชีของฉัน)`
                      : 'บัญชีของฉัน'}
                  </option>
                  {teachers
                    .filter((t) => t.userId !== currentUserId)
                    .map((t) => (
                      <option key={t.userId} value={t.userId}>
                        {t.user?.name || t.user?.email}
                        {t.department ? ` (${t.department})` : ''}
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>

          <div className={styles.footerActions}>
            <button
              type="button"
              className={styles.cancelBtn}
              onClick={handleBackdropClick}
              disabled={isImporting}
            >
              ยกเลิก
            </button>
            <button
              type="button"
              id="confirm-import-classroom-btn"
              className={styles.importBtn}
              onClick={handleImport}
              disabled={selectedIds.size === 0 || isImporting || isLoading}
            >
              {isImporting ? (
                <>
                  <span className={styles.spinner} />
                  <span>กำลังนำเข้าข้อมูล...</span>
                </>
              ) : (
                <span>
                  {selectedIds.size > 0
                    ? `นำเข้า ${selectedIds.size} รายวิชาที่เลือก`
                    : 'เลือกรายวิชาเพื่อนำเข้า'}
                </span>
              )}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
