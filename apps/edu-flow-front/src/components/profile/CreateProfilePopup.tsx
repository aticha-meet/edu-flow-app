'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import styles from './createProfilePopup.module.scss';
import {
  createTeacherProfile,
  createStudentProfile,
} from '@/api/profile/controller';
import { getListUsers, createUser } from '@/api/user/controller';
import { useToast } from '@/components/ToastProvider';

type ProfileRole = 'teacher' | 'student';

interface SelectableUser {
  id: string;
  email: string;
  name?: string | null;
  sureName?: string | null;
  studentProfile?: { studentId?: string | null } | null;
  teacherProfile?: { department?: string | null } | null;
}

interface CreateProfilePopupProps {
  isOpen: boolean;
  onClose: () => void;
  allowedRoles?: ProfileRole[];
}

const getFullName = (user: SelectableUser) =>
  [user.name, user.sureName].filter(Boolean).join(' ').trim();

const getInitial = (user: SelectableUser) => {
  const source = getFullName(user) || user.email || 'U';
  return source.charAt(0).toUpperCase();
};

const hasExistingProfile = (user: SelectableUser, role: ProfileRole) =>
  role === 'student' ? Boolean(user.studentProfile) : Boolean(user.teacherProfile);

export const CreateProfilePopup = ({
  isOpen,
  onClose,
  allowedRoles,
}: CreateProfilePopupProps) => {
  const notify = useToast();
  const defaultRole: ProfileRole =
    allowedRoles && allowedRoles.length === 1 ? allowedRoles[0] : 'teacher';
  const [role, setRole] = useState<ProfileRole>(defaultRole);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [isNewUser, setIsNewUser] = useState(true);

  // Shared User fields
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [sureName, setSureName] = useState('');

  // Teacher-specific
  const [department, setDepartment] = useState('');

  // Student-specific
  const [studentId, setStudentId] = useState('');

  // Existing User Selection
  const [users, setUsers] = useState<SelectableUser[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [hasLoadedUsers, setHasLoadedUsers] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [userSearch, setUserSearch] = useState('');

  const pickerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Keep role aligned with allowedRoles whenever popup opens
  useEffect(() => {
    if (!isOpen) return;
    if (allowedRoles && !allowedRoles.includes(role)) {
      setRole(defaultRole);
      setHasLoadedUsers(false);
      setSelectedUserId('');
    }
  }, [isOpen, allowedRoles, role, defaultRole]);

  const loadUsers = async (force = false) => {
    if (hasLoadedUsers && !force) return;
    setIsLoadingUsers(true);
    try {
      const res = await getListUsers(
        `/users/${role === 'teacher' ? 'teacher' : 'student'}`,
      );
      const rawList = role === 'student' ? res.data?.users : res.data;
      setUsers(Array.isArray(rawList) ? rawList : []);
      setHasLoadedUsers(true);
    } catch (err) {
      console.error('Failed to fetch users:', err);
      setUsers([]);
    } finally {
      setIsLoadingUsers(false);
    }
  };

  useEffect(() => {
    if (isOpen && !isNewUser && !hasLoadedUsers && !isLoadingUsers) {
      void loadUsers();
    }
  }, [isOpen, isNewUser, role, hasLoadedUsers, isLoadingUsers]);

  // Focus search input when picker opens & close picker on outside click
  useEffect(() => {
    if (!isPickerOpen) return;

    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 40);

    const handleClickOutside = (event: MouseEvent) => {
      if (
        pickerRef.current &&
        !pickerRef.current.contains(event.target as Node)
      ) {
        setIsPickerOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isPickerOpen]);

  // Escape key handling
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (isPickerOpen) {
          event.stopPropagation();
          setIsPickerOpen(false);
        } else if (!isSubmitting) {
          handleClose();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isPickerOpen, isSubmitting]);

  const sortedAndFilteredUsers = useMemo(() => {
    const query = userSearch.trim().toLowerCase();
    const filtered = query
      ? users.filter((u) => {
          const fullName = getFullName(u).toLowerCase();
          const mail = (u.email || '').toLowerCase();
          const code = (u.studentProfile?.studentId || '').toLowerCase();
          return (
            fullName.includes(query) ||
            mail.includes(query) ||
            code.includes(query)
          );
        })
      : users;

    return [...filtered].sort((a, b) => {
      const aHas = hasExistingProfile(a, role) ? 1 : 0;
      const bHas = hasExistingProfile(b, role) ? 1 : 0;
      if (aHas !== bHas) return aHas - bHas;
      return (getFullName(a) || a.email).localeCompare(
        getFullName(b) || b.email,
        'th',
      );
    });
  }, [users, userSearch, role]);

  const availableCount = useMemo(
    () => users.filter((u) => !hasExistingProfile(u, role)).length,
    [users, role],
  );

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) ?? null,
    [users, selectedUserId],
  );

  const resetForm = () => {
    setEmail('');
    setName('');
    setSureName('');
    setDepartment('');
    setStudentId('');
    setSelectedUserId('');
    setUserSearch('');
    setIsPickerOpen(false);
    setFormError('');
    setFormSuccess('');
  };

  const handleClose = () => {
    if (isSubmitting) return;
    resetForm();
    setHasLoadedUsers(false);
    onClose();
  };

  const handleRoleSwitch = (newRole: ProfileRole) => {
    if (allowedRoles && !allowedRoles.includes(newRole)) return;
    if (newRole === role) return;
    setRole(newRole);
    setSelectedUserId('');
    setUserSearch('');
    setIsPickerOpen(false);
    setHasLoadedUsers(false);
    setFormError('');
    setFormSuccess('');
  };

  const handleModeSwitch = (newModeIsNew: boolean) => {
    setIsNewUser(newModeIsNew);
    setIsPickerOpen(false);
    setFormError('');
  };

  const handleSelectUser = (user: SelectableUser) => {
    if (hasExistingProfile(user, role)) return;
    setSelectedUserId(user.id);
    setIsPickerOpen(false);
    setUserSearch('');
    setFormError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!isNewUser && !selectedUserId) {
      setFormError('กรุณาเลือกผู้ใช้จากรายการ');
      return;
    }

    if (isNewUser) {
      if (!email.trim() || !name.trim() || !sureName.trim()) {
        setFormError('กรุณากรอกข้อมูลผู้ใช้ให้ครบถ้วน');
        return;
      }
    }

    if (role === 'teacher' && !department.trim()) {
      setFormError('กรุณากรอกภาควิชา');
      return;
    } else if (role === 'student' && !studentId.trim()) {
      setFormError('กรุณากรอกรหัสนักเรียน');
      return;
    }

    setIsSubmitting(true);
    try {
      let targetUserId = selectedUserId;

      if (isNewUser) {
        const userRes = await createUser({
          email: email.trim(),
          name: name.trim(),
          sureName: sureName.trim(),
          role: role === 'teacher' ? 'TEACHER' : 'STUDENT',
        });
        targetUserId = userRes.data.id;
      }

      if (role === 'teacher') {
        await createTeacherProfile({
          userId: targetUserId,
          department: department.trim(),
        });
        setFormSuccess('สร้างโปรไฟล์ครูสำเร็จ!');
        notify('เพิ่มครูสำเร็จ');
      } else {
        await createStudentProfile({
          userId: targetUserId,
          studentId: studentId.trim(),
        });
        setFormSuccess('สร้างโปรไฟล์นักเรียนสำเร็จ!');
        notify('เพิ่มนักเรียนสำเร็จ');
        window.dispatchEvent(new Event('students-updated'));
      }

      setTimeout(() => {
        resetForm();
        setHasLoadedUsers(false);
        onClose();
      }, 1200);
    } catch (err: any) {
      const msg =
        err?.response?.data?.message || 'เกิดข้อผิดพลาดในการสร้างโปรไฟล์';
      setFormError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const showRoleTabs = !allowedRoles || allowedRoles.length > 1;

  return (
    <div
      className={styles.modalOverlay}
      onClick={handleClose}
      id="create-profile-modal-overlay"
    >
      <div
        className={styles.modalContent}
        data-role={role}
        onClick={(e) => e.stopPropagation()}
        id="create-profile-modal"
      >
        <button
          type="button"
          className={styles.modalClose}
          onClick={handleClose}
          id="profile-modal-close-btn"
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

        <div className={styles.modalHeader}>
          <div className={styles.modalIcon} data-role={role}>
            {role === 'teacher' ? (
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                <path d="M6 12v5c3 3 9 3 12 0v-5" />
              </svg>
            ) : (
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            )}
          </div>
          <h2 className={styles.modalTitle}>
            {role === 'teacher' ? 'สร้างโปรไฟล์ครู' : 'สร้างโปรไฟล์นักเรียน'}
          </h2>
          <p className={styles.modalSubtitle}>
            {role === 'teacher'
              ? 'เพิ่มบัญชีครูผู้สอนใหม่ หรือผูกโปรไฟล์เข้ากับผู้ใช้ในระบบ'
              : 'เพิ่มข้อมูลรหัสนักเรียนให้กับบัญชีใหม่ หรือเลือกจากรายชื่อที่มีอยู่'}
          </p>
        </div>

        {showRoleTabs && (
          <div className={styles.roleTabs} role="tablist" aria-label="เลือกบทบาทโปรไฟล์">
            {(!allowedRoles || allowedRoles.includes('teacher')) && (
              <button
                type="button"
                role="tab"
                aria-selected={role === 'teacher'}
                className={
                  role === 'teacher' ? styles.roleTabActive : styles.roleTab
                }
                data-role="teacher"
                onClick={() => handleRoleSwitch('teacher')}
              >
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
                  <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                  <path d="M6 12v5c3 3 9 3 12 0v-5" />
                </svg>
                <span>โปรไฟล์ครู</span>
              </button>
            )}
            {(!allowedRoles || allowedRoles.includes('student')) && (
              <button
                type="button"
                role="tab"
                aria-selected={role === 'student'}
                className={
                  role === 'student' ? styles.roleTabActive : styles.roleTab
                }
                data-role="student"
                onClick={() => handleRoleSwitch('student')}
              >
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
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <span>โปรไฟล์นักเรียน</span>
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className={styles.modalForm}>
          {/* User Mode Segmented Toggle */}
          <div className={styles.modeSection}>
            <span className={styles.formLabel}>รูปแบบการเพิ่มข้อมูล</span>
            <div
              className={styles.modeSwitch}
              role="radiogroup"
              aria-label="รูปแบบการเลือกบัญชีผู้ใช้"
            >
              <button
                type="button"
                role="radio"
                aria-checked={isNewUser}
                data-role={role}
                className={isNewUser ? styles.modeBtnActive : styles.modeBtn}
                onClick={() => handleModeSwitch(true)}
              >
                <span className={styles.modeBtnIcon}>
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
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <line x1="19" y1="8" x2="19" y2="14" />
                    <line x1="22" y1="11" x2="16" y2="11" />
                  </svg>
                </span>
                <span className={styles.modeBtnText}>
                  <span className={styles.modeBtnTitle}>สร้างผู้ใช้ใหม่</span>
                  <span className={styles.modeBtnDesc}>กรอกชื่อและอีเมลใหม่</span>
                </span>
                <span className={styles.modeCheckDot} aria-hidden="true" />
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={!isNewUser}
                data-role={role}
                className={!isNewUser ? styles.modeBtnActive : styles.modeBtn}
                onClick={() => handleModeSwitch(false)}
              >
                <span className={styles.modeBtnIcon}>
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
                    <polyline points="16 11 18 13 22 9" />
                  </svg>
                </span>
                <span className={styles.modeBtnText}>
                  <span className={styles.modeBtnTitle}>เลือกที่มีอยู่แล้ว</span>
                  <span className={styles.modeBtnDesc}>ค้นหาจากบัญชีในระบบ</span>
                </span>
                <span className={styles.modeCheckDot} aria-hidden="true" />
              </button>
            </div>
          </div>

          {isNewUser ? (
            <>
              <div className={styles.formGroup}>
                <label htmlFor="newProfileEmail" className={styles.formLabel}>
                  อีเมล <span className={styles.required}>*</span>
                </label>
                <input
                  id="newProfileEmail"
                  type="email"
                  className={styles.formInput}
                  data-role={role}
                  placeholder="example@eduflow.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setFormError('');
                  }}
                />
              </div>
              <div className={styles.formRow}>
                <div className={styles.formGroup}>
                  <label htmlFor="newProfileName" className={styles.formLabel}>
                    ชื่อ <span className={styles.required}>*</span>
                  </label>
                  <input
                    id="newProfileName"
                    type="text"
                    className={styles.formInput}
                    data-role={role}
                    placeholder="ชื่อจริง"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setFormError('');
                    }}
                  />
                </div>
                <div className={styles.formGroup}>
                  <label htmlFor="newProfileSurname" className={styles.formLabel}>
                    นามสกุล <span className={styles.required}>*</span>
                  </label>
                  <input
                    id="newProfileSurname"
                    type="text"
                    className={styles.formInput}
                    data-role={role}
                    placeholder="นามสกุล"
                    value={sureName}
                    onChange={(e) => {
                      setSureName(e.target.value);
                      setFormError('');
                    }}
                  />
                </div>
              </div>
            </>
          ) : (
            <div className={styles.formGroup} ref={pickerRef}>
              <div className={styles.pickerLabelRow}>
                <label className={styles.formLabel}>
                  เลือกบัญชี{role === 'teacher' ? 'ครู' : 'นักเรียน'}ในระบบ{' '}
                  <span className={styles.required}>*</span>
                </label>
                {hasLoadedUsers && !isLoadingUsers && (
                  <span className={styles.pickerCountBadge} data-role={role}>
                    พร้อมเลือก {availableCount} คน
                  </span>
                )}
              </div>

              <div className={styles.pickerContainer}>
                <button
                  type="button"
                  id="profileUserId"
                  data-role={role}
                  className={`${styles.pickerTrigger} ${isPickerOpen ? styles.pickerTriggerOpen : ''} ${selectedUser ? styles.pickerTriggerSelected : ''}`}
                  onClick={() => setIsPickerOpen((prev) => !prev)}
                  disabled={isLoadingUsers && !hasLoadedUsers}
                  aria-haspopup="listbox"
                  aria-expanded={isPickerOpen}
                >
                  {selectedUser ? (
                    <span className={styles.selectedUserPreview}>
                      <span className={styles.userAvatar} data-role={role}>
                        {getInitial(selectedUser)}
                      </span>
                      <span className={styles.userTextGroup}>
                        <span className={styles.userPrimaryText}>
                          {getFullName(selectedUser) || selectedUser.email}
                        </span>
                        <span className={styles.userSecondaryText}>
                          {selectedUser.email}
                        </span>
                      </span>
                    </span>
                  ) : (
                    <span className={styles.pickerPlaceholder}>
                      <span className={styles.pickerPlaceholderIcon} data-role={role}>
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
                          <circle cx="11" cy="11" r="8" />
                          <line x1="21" y1="21" x2="16.65" y2="16.65" />
                        </svg>
                      </span>
                      <span>
                        {isLoadingUsers
                          ? 'กำลังดึงรายชื่อผู้ใช้...'
                          : `คลิกเพื่อค้นหาหรือเลือก${role === 'teacher' ? 'ครู' : 'นักเรียน'}...`}
                      </span>
                    </span>
                  )}

                  <span className={styles.pickerTriggerRight}>
                    {selectedUser && (
                      <span className={styles.changePill} data-role={role}>
                        เปลี่ยน
                      </span>
                    )}
                    <svg
                      className={`${styles.pickerChevron} ${isPickerOpen ? styles.pickerChevronOpen : ''}`}
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </span>
                </button>

                {isPickerOpen && (
                  <div className={styles.pickerDropdown} data-role={role}>
                    <div className={styles.pickerSearchWrap}>
                      <svg
                        className={styles.pickerSearchIcon}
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
                        ref={searchInputRef}
                        type="text"
                        className={styles.pickerSearchInput}
                        placeholder="ค้นหาชื่อ นามสกุล หรืออีเมล..."
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                      />
                      {userSearch ? (
                        <button
                          type="button"
                          className={styles.pickerIconBtn}
                          onClick={() => setUserSearch('')}
                          aria-label="ล้างคำค้นหา"
                          title="ล้างคำค้นหา"
                        >
                          <svg
                            width="14"
                            height="14"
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
                      ) : (
                        <button
                          type="button"
                          className={styles.pickerIconBtn}
                          onClick={() => void loadUsers(true)}
                          disabled={isLoadingUsers}
                          aria-label="รีเฟรชรายชื่อ"
                          title="รีเฟรชรายชื่อ"
                        >
                          <svg
                            className={isLoadingUsers ? styles.spinningIcon : ''}
                            width="14"
                            height="14"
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
                      )}
                    </div>

                    <div
                      className={styles.pickerList}
                      role="listbox"
                      aria-label="รายชื่อผู้ใช้"
                    >
                      {isLoadingUsers ? (
                        <div className={styles.pickerSkeletonList}>
                          {[1, 2, 3].map((item) => (
                            <div key={item} className={styles.pickerSkeletonRow}>
                              <span className={styles.pickerSkeletonAvatar} />
                              <span className={styles.pickerSkeletonLines}>
                                <span className={styles.pickerSkeletonLinePrimary} />
                                <span className={styles.pickerSkeletonLineSecondary} />
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : sortedAndFilteredUsers.length === 0 ? (
                        <div className={styles.pickerEmpty}>
                          <p className={styles.pickerEmptyTitle}>
                            {userSearch
                              ? 'ไม่พบผู้ใช้ที่ตรงกับคำค้นหา'
                              : `ยังไม่มีบัญชี${role === 'teacher' ? 'ครู' : 'นักเรียน'}ที่รอสร้างโปรไฟล์`}
                          </p>
                          <button
                            type="button"
                            className={styles.pickerEmptyAction}
                            data-role={role}
                            onClick={() => handleModeSwitch(true)}
                          >
                            + สลับไปสร้างผู้ใช้ใหม่
                          </button>
                        </div>
                      ) : (
                        sortedAndFilteredUsers.map((user) => {
                          const isSelected = user.id === selectedUserId;
                          const alreadyHasProfile = hasExistingProfile(user, role);
                          const displayName = getFullName(user);

                          return (
                            <button
                              key={user.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              disabled={alreadyHasProfile}
                              data-role={role}
                              className={`${styles.pickerOption} ${isSelected ? styles.pickerOptionSelected : ''} ${alreadyHasProfile ? styles.pickerOptionDisabled : ''}`}
                              onClick={() => handleSelectUser(user)}
                            >
                              <span
                                className={styles.userAvatar}
                                data-role={alreadyHasProfile ? 'muted' : role}
                              >
                                {getInitial(user)}
                              </span>

                              <span className={styles.userTextGroup}>
                                <span className={styles.userPrimaryText}>
                                  {displayName || user.email}
                                </span>
                                <span className={styles.userSecondaryText}>
                                  {displayName ? user.email : 'ยังไม่ได้ระบุชื่อ-นามสกุล'}
                                </span>
                              </span>

                              {alreadyHasProfile ? (
                                <span className={styles.alreadyBadge}>
                                  มีโปรไฟล์แล้ว
                                  {user.studentProfile?.studentId
                                    ? ` · ${user.studentProfile.studentId}`
                                    : ''}
                                </span>
                              ) : isSelected ? (
                                <span
                                  className={styles.selectedCheck}
                                  data-role={role}
                                  aria-hidden="true"
                                >
                                  <svg
                                    width="14"
                                    height="14"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <polyline points="20 6 9 17 4 12" />
                                  </svg>
                                </span>
                              ) : null}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Teacher: Department */}
          {role === 'teacher' && (
            <div className={styles.formGroup}>
              <label htmlFor="department" className={styles.formLabel}>
                ภาควิชา / สาขาวิชา <span className={styles.required}>*</span>
              </label>
              <input
                type="text"
                id="department"
                className={styles.formInput}
                data-role="teacher"
                placeholder="เช่น ครุศาสตร์ไฟฟ้า (Electrical Education)"
                value={department}
                onChange={(e) => {
                  setDepartment(e.target.value);
                  setFormError('');
                }}
              />
            </div>
          )}

          {/* Student: Student ID */}
          {role === 'student' && (
            <div className={styles.formGroup}>
              <label htmlFor="studentIdInput" className={styles.formLabel}>
                รหัสนักเรียน <span className={styles.required}>*</span>
              </label>
              <input
                type="text"
                id="studentIdInput"
                className={styles.formInput}
                data-role="student"
                placeholder="เช่น 65010001"
                value={studentId}
                onChange={(e) => {
                  setStudentId(e.target.value);
                  setFormError('');
                }}
              />
            </div>
          )}

          {formError && (
            <div className={styles.formMessage} data-type="error">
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
                <circle cx="12" cy="12" r="10" />
                <line x1="15" y1="9" x2="9" y2="15" />
                <line x1="9" y1="9" x2="15" y2="15" />
              </svg>
              <span>{formError}</span>
            </div>
          )}
          {formSuccess && (
            <div className={styles.formMessage} data-type="success">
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
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
              <span>{formSuccess}</span>
            </div>
          )}

          <div className={styles.modalActions}>
            <button
              type="button"
              className={styles.cancelBtn}
              onClick={handleClose}
              disabled={isSubmitting}
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className={styles.submitBtn}
              data-role={role}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <span className={styles.spinner} />
                  <span>กำลังบันทึก...</span>
                </>
              ) : (
                <>
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <line x1="19" y1="8" x2="19" y2="14" />
                    <line x1="22" y1="11" x2="16" y2="11" />
                  </svg>
                  <span>
                    {role === 'teacher'
                      ? 'สร้างโปรไฟล์ครู'
                      : 'สร้างโปรไฟล์นักเรียน'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
