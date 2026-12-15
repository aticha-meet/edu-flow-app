'use client';

import styles from './course-components.module.scss';
import { useRouter } from 'next/navigation';
import { can, type Role } from '@/utils/permissions';

export type MenuKey =
  | 'syllabus'
  | 'test'
  | 'test-manage'
  | 'test-dashboard'
  | 'manage-students'
  | 'settings';

interface MenuItem {
  key: MenuKey;
  label: string;
  icon: React.ReactNode;
  badge?: number;
  hide?: boolean;
}

interface CourseSidebarProps {
  courseId: string;
  courseCode: string;
  courseName: string;
  activeMenu: MenuKey;
  userRole?: Role;
}

const MenuIcon = ({ name }: { name: string }) => {
  const icons: Record<string, React.ReactNode> = {
    assignment: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="9" y="2" width="6" height="4" rx="1" ry="1" />
        <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
        <path d="M12 11h4M12 16h4M8 11h.01M8 16h.01" />
      </svg>
    ),
    syllabus: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
        <polyline points="10 9 9 9 8 9" />
      </svg>
    ),
    test: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M9 11l3 3L22 4" />
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </svg>
    ),
    'test-manage': (
      <svg
        width="16"
        height="16"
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
    ),
    'test-dashboard': (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <line x1="18" y1="20" x2="18" y2="10" />
        <line x1="12" y1="20" x2="12" y2="4" />
        <line x1="6" y1="20" x2="6" y2="14" />
      </svg>
    ),
    'manage-students': (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
    settings: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    ),
  };
  return <>{icons[name]}</>;
};

export const CourseSidebar = ({
  courseId,
  courseCode,
  courseName,
  activeMenu,
  userRole,
}: CourseSidebarProps) => {
  const router = useRouter();

  const menuItems: MenuItem[] = [
    {
      key: 'syllabus',
      label: 'Course Syllabus',
      icon: <MenuIcon name="syllabus" />,
    },
    {
      key: 'test',
      label: 'Test Practice',
      icon: <MenuIcon name="test" />,
    },
    {
      key: 'test-manage',
      label: 'Manage Tests',
      icon: <MenuIcon name="test-manage" />,
      hide: !can(userRole, 'test:manage'),
    },
    {
      key: 'test-dashboard',
      label: 'Dashboard Score',
      icon: <MenuIcon name="test-dashboard" />,
      hide: !can(userRole, 'test:dashboard'),
    },
    {
      key: 'manage-students',
      label: 'Manage Students',
      icon: <MenuIcon name="manage-students" />,
      hide: !can(userRole, 'students:manage'),
    },
    {
      key: 'settings',
      label: 'Course Settings',
      icon: <MenuIcon name="settings" />,
      hide: !can(userRole, 'course:edit'),
    },
  ];

  const routes: Record<MenuKey, string> = {
    syllabus: `/course/${courseId}`,
    test: `/course/${courseId}/test`,
    'test-manage': `/course/${courseId}/test/manage`,
    'test-dashboard': `/course/${courseId}/test/dashboard`,
    'manage-students': `/course/${courseId}/students`,
    settings: `/course/${courseId}/settings`,
  };

  const visibleMenuItems = menuItems.filter((item) => !item.hide);

  const navigateTo = (key: MenuKey) => {
    router.push(routes[key]);
  };

  return (
    <>
      <div className={styles.mobileCourseNav} aria-label="Course navigation">
        <details className={styles.mobileCourseDetails}>
          <summary className={styles.mobileCourseSummary}>
            <span>
              <span className={styles.mobileCourseSummaryLabel}>เมนูรายวิชา</span>
              <span className={styles.mobileCourseSummaryValue}>
                {visibleMenuItems.find((item) => item.key === activeMenu)?.label ?? 'เลือกเมนู'}
              </span>
            </span>
            <span className={styles.mobileCourseChevron} aria-hidden="true">⌄</span>
          </summary>
          <nav className={styles.mobileCourseMenu} aria-label="Mobile course navigation">
            {visibleMenuItems.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`${styles.mobileCourseButton} ${activeMenu === item.key ? styles.mobileCourseButtonActive : ''}`}
                onClick={() => navigateTo(item.key)}
                aria-current={activeMenu === item.key ? 'page' : undefined}
              >
                <span className={styles.navIcon}>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </details>
      </div>

      <aside className={styles.sidebar} aria-label="Course navigation">
        {/* Banner */}
        <div className={styles.courseBanner}>
          <div className={styles.bannerBg} />
          <div className={styles.bannerPattern} />
          <div className={styles.bannerContent}>
            <h2 className={styles.courseCode}>{courseCode || '—'}</h2>
            <p className={styles.courseName}>{courseName || 'รายวิชา'}</p>
          </div>
        </div>

        {/* Section Label */}
        <div className={styles.sectionLabel}>เมนูรายวิชา</div>

        {/* Nav Menu */}
        <ul className={styles.navMenu} role="menubar">
          {visibleMenuItems.map((item, idx) => (
            <li key={item.key} className={styles.navItem} role="none">
              {idx > 0 && <div className={styles.navDivider} />}
              <button
                type="button"
                role="menuitem"
                id={`sidebar-${item.key}`}
                className={`${styles.navBtn} ${activeMenu === item.key ? styles.active : ''}`}
                onClick={() => navigateTo(item.key)}
                aria-current={activeMenu === item.key ? 'page' : undefined}
              >
                <span className={styles.navIcon}>{item.icon}</span>
                <span className={styles.navLabel}>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className={styles.navBadge}>{item.badge}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </>
  );
};
