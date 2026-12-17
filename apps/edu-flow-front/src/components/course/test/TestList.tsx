import { useRouter } from 'next/navigation';
import type { TestSummary } from '@/types/test-type';
import styles from '@/app/(main)/course/[id]/test/test.module.scss';

interface TestListProps {
  tests: TestSummary[];
  isManageMode?: boolean;
  togglingReviewId?: string | null;
  onToggleReview?: (testId: string, nextValue: boolean) => void;
  onDelete?: (testId: string) => void;
}

export const truncateTestTitle = (text: string, maxChars = 10): string => {
  const trimmed = (text ?? '').trim();
  if (!trimmed) return '';

  const graphemes =
    typeof Intl !== 'undefined' && 'Segmenter' in Intl
      ? Array.from(
          new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(trimmed),
          (part) => part.segment,
        )
      : Array.from(trimmed);

  return graphemes.length > maxChars
    ? `${graphemes.slice(0, maxChars).join('')}...`
    : trimmed;
};

function TestDocumentIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="8" y1="13" x2="16" y2="13" />
      <line x1="8" y1="17" x2="13" y2="17" />
    </svg>
  );
}

export const TestList = ({
  tests,
  isManageMode = false,
  togglingReviewId = null,
  onToggleReview,
  onDelete,
}: TestListProps) => {
  const router = useRouter();

  if (tests.length === 0) {
    return (
      <section className={styles.emptyState} aria-label="ไม่มีแบบทดสอบ">
        <div className={styles.emptyIcon}>
          <TestDocumentIcon />
        </div>
        <p>ยังไม่มีแบบทดสอบในรายวิชานี้</p>
        {isManageMode && <span>กด “สร้างแบบทดสอบใหม่” เพื่อเริ่มต้น</span>}
      </section>
    );
  }

  return (
    <section className={styles.testList} aria-label="Test list">
      {tests.map((test, index) => {
        const isReviewAllowed = Boolean(test.allowAnswerReview);
        const isToggling = togglingReviewId === test.id;

        return (
          <article className={styles.testCard} key={test.id}>
            <div className={styles.testNumber}>
              {String(index + 1).padStart(2, '0')}
            </div>
            <div className={styles.testInfo}>
              <span className={styles.testLabel}>แบบทดสอบ</span>
              <h2 title={test.title}>{truncateTestTitle(test.title, 10)}</h2>
              <p>
                <span className={styles.metaItem}>
                  {test._count.questions} ข้อ
                </span>
                <span className={styles.metaDivider}>·</span>
                <span className={styles.metaItem}>
                  {test.durationMinutes} นาที
                </span>
              </p>
            </div>
            <div className={styles.cardActions}>
              {isManageMode && onToggleReview && (
                <button
                  type="button"
                  id={`toggle-review-${test.id}`}
                  disabled={isToggling}
                  data-open={String(isReviewAllowed)}
                  className={styles.reviewPermBtn}
                  onClick={() => onToggleReview(test.id, !isReviewAllowed)}
                  title={
                    isReviewAllowed
                      ? 'นักเรียนดูเฉลยได้ทันทีหลังส่ง — คลิกเพื่อบังคับให้ทำครบ 2 รอบก่อน'
                      : 'ต้องทำครบ 2 รอบจึงดูเฉลยได้ — คลิกเพื่ออนุญาตให้ดูเฉลยได้เลย'
                  }
                >
                  {isReviewAllowed ? (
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
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  ) : (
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
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  )}
                  <span className={styles.reviewPermText}>
                    {isReviewAllowed ? 'เปิดเฉลยแล้ว' : 'รอครบ 2 รอบ'}
                  </span>
                </button>
              )}

              <button
                className={styles.startButton}
                type="button"
                onClick={() => router.push(`/test/${test.id}`)}
                id={`start-test-${test.id}`}
              >
                <span className={styles.startTextFull}>เริ่มทำแบบทดสอบ</span>
                <span className={styles.startTextShort}>เริ่มทำ</span>
                <span aria-hidden="true">→</span>
              </button>

              {isManageMode && onDelete && (
                <button
                  className={styles.deleteButton}
                  type="button"
                  onClick={() => {
                    if (
                      confirm(`คุณแน่ใจหรือไม่ว่าต้องการลบ "${test.title}"?`)
                    ) {
                      onDelete(test.id);
                    }
                  }}
                  id={`delete-test-${test.id}`}
                  aria-label={`ลบแบบทดสอบ ${test.title}`}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M3 6h18"></path>
                    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path>
                    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path>
                  </svg>
                </button>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
};
