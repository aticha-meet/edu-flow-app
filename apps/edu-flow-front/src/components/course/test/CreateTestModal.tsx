'use client';

import { useState, useRef } from 'react';
import { ExamFormattedText } from '@/components/exam/ExamFormattedText';
import { formatCodeFencesInText } from '@/utils/formatExamCode';
import styles from './create-test-modal.module.scss';

// ─── Types ────────────────────────────────────────────────────────
interface ChoiceInput {
  value: string;
  isCorrect: boolean;
}

interface QuestionInput {
  questionText: string;
  choices: ChoiceInput[];
}

interface CreateTestModalProps {
  courseId: string;
  createdById: string;
  onClose: () => void;
  onCreate: (
    title: string,
    questions: QuestionInput[],
    durationMinutes: number,
    allowAnswerReview: boolean,
  ) => Promise<void>;
}

const CODE_LANGUAGES = [
  { value: 'javascript', label: 'JavaScript' },
  { value: 'python', label: 'Python' },
  { value: 'c', label: 'C' },
  { value: 'cpp', label: 'C++' },
  { value: 'java', label: 'Java' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'sql', label: 'SQL' },
];

// ─── Helpers ──────────────────────────────────────────────────────
const emptyChoice = (): ChoiceInput => ({ value: '', isCorrect: false });
const emptyQuestion = (): QuestionInput => ({
  questionText: '',
  choices: [emptyChoice(), emptyChoice(), emptyChoice(), emptyChoice()],
});

// JSON template ให้ download เป็นตัวอย่าง (พร้อมตัวอย่างกล่องโค้ดแบบ Markdown)
const JSON_TEMPLATE = {
  title: 'แบบทดสอบการเขียนโปรแกรมเบื้องต้น',
  durationMinutes: 45,
  allowAnswerReview: false,
  questions: [
    {
      questionText:
        'จากโค้ดต่อไปนี้ ผลลัพธ์ที่ได้คือข้อใด?\n```javascript\nfunction calc(x) {\n  if (x > 5) {\n    return x * 2;\n  }\n  return x + 1;\n}\nconsole.log(calc(6));\n```',
      choices: [
        { value: '`7`', isCorrect: false },
        { value: '`12`', isCorrect: true },
        { value: '`6`', isCorrect: false },
        { value: '`undefined`', isCorrect: false },
      ],
    },
    {
      questionText: 'คำสั่งใดในภาษา Python ใช้แสดงผลข้อมูลออกทางหน้าจอ?',
      choices: [
        { value: '`print()`', isCorrect: true },
        { value: '`echo()`', isCorrect: false },
        { value: '`console.log()`', isCorrect: false },
        { value: '`printf()`', isCorrect: false },
      ],
    },
  ],
};

const downloadTemplate = () => {
  const blob = new Blob([JSON.stringify(JSON_TEMPLATE, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'exam-template.json';
  a.click();
  URL.revokeObjectURL(url);
};

// ─── Component ────────────────────────────────────────────────────
export const CreateTestModal = ({
  onClose,
  onCreate,
}: CreateTestModalProps) => {
  const [title, setTitle] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [allowAnswerReview, setAllowAnswerReview] = useState(false);
  const [questions, setQuestions] = useState<QuestionInput[]>([
    emptyQuestion(),
  ]);
  const [selectedLang, setSelectedLang] = useState('javascript');
  const [previewIndices, setPreviewIndices] = useState<Set<number>>(new Set());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [importSuccess, setImportSuccess] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRefs = useRef<Record<number, HTMLTextAreaElement | null>>({});

  // ─── JSON Import handler ─────────────────────────────────────────
  const handleImportClick = () => fileInputRef.current?.click();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    e.target.value = '';

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);

        if (!Array.isArray(json.questions) || json.questions.length === 0) {
          setError(
            'ไฟล์ JSON ไม่ถูกต้อง: ต้องมี questions เป็น array ที่ไม่ว่างเปล่า',
          );
          return;
        }

        const parsed: QuestionInput[] = [];
        for (let i = 0; i < json.questions.length; i++) {
          const q = json.questions[i];
          if (!q.questionText || typeof q.questionText !== 'string') {
            setError(`ข้อที่ ${i + 1}: ไม่มี questionText`);
            return;
          }
          if (!Array.isArray(q.choices) || q.choices.length < 2) {
            setError(`ข้อที่ ${i + 1}: choices ต้องมีอย่างน้อย 2 ตัวเลือก`);
            return;
          }
          const hasCorrect = q.choices.some((c: any) => c.isCorrect === true);
          if (!hasCorrect) {
            setError(
              `ข้อที่ ${i + 1}: ต้องมีตัวเลือกที่ถูกต้อง (isCorrect: true) อย่างน้อย 1 ข้อ`,
            );
            return;
          }
          parsed.push({
            questionText: formatCodeFencesInText(q.questionText),
            choices: q.choices.map((c: any) => ({
              value: formatCodeFencesInText(String(c.value ?? '')),
              isCorrect: Boolean(c.isCorrect),
            })),
          });
        }

        if (json.title && typeof json.title === 'string') {
          setTitle(json.title);
        }
        if (typeof json.durationMinutes === 'number') {
          setDurationMinutes(
            Math.max(1, Math.min(300, Math.round(json.durationMinutes))),
          );
        }
        if (typeof json.allowAnswerReview === 'boolean') {
          setAllowAnswerReview(json.allowAnswerReview);
        }
        setQuestions(parsed);
        setError('');
        setImportSuccess(
          `นำเข้าสำเร็จ ${parsed.length} ข้อ${json.title ? ` — "${json.title}"` : ''}`,
        );
        setTimeout(() => setImportSuccess(''), 4000);
      } catch {
        setError('ไม่สามารถอ่านไฟล์ JSON ได้ กรุณาตรวจสอบรูปแบบไฟล์');
      }
    };
    reader.readAsText(file);
  };

  // ─── Question handlers ──────────────────────────────────────────
  const addQuestion = () => setQuestions((prev) => [...prev, emptyQuestion()]);

  const removeQuestion = (qi: number) =>
    setQuestions((prev) => prev.filter((_, i) => i !== qi));

  const updateQuestionText = (qi: number, text: string) =>
    setQuestions((prev) =>
      prev.map((q, i) => (i === qi ? { ...q, questionText: text } : q)),
    );

  const insertCodeBlock = (qi: number) => {
    const el = textareaRefs.current[qi];
    const current = questions[qi]?.questionText ?? '';
    const snippet = `${current && !current.endsWith('\n') ? '\n' : ''}\`\`\`${selectedLang}\n\n\`\`\``;

    if (!el) {
      updateQuestionText(qi, current + snippet);
      return;
    }

    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const selectedText = current.slice(start, end);
    const needLeadingNewline = start > 0 && current[start - 1] !== '\n';
    const block = `${needLeadingNewline ? '\n' : ''}\`\`\`${selectedLang}\n${selectedText || '// พิมพ์โค้ดที่นี่'}\n\`\`\``;
    const nextValue = current.slice(0, start) + block + current.slice(end);

    updateQuestionText(qi, nextValue);
    window.setTimeout(() => {
      el.focus();
      const cursorStart =
        start + (needLeadingNewline ? 1 : 0) + 3 + selectedLang.length + 1;
      const cursorEnd =
        cursorStart + (selectedText ? selectedText.length : '// พิมพ์โค้ดที่นี่'.length);
      el.setSelectionRange(cursorStart, cursorEnd);
    }, 10);
  };

  const handleFormatQuestionCode = (qi: number) => {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i !== qi
          ? q
          : {
              questionText: formatCodeFencesInText(q.questionText),
              choices: q.choices.map((c) => ({
                ...c,
                value: formatCodeFencesInText(c.value),
              })),
            },
      ),
    );
  };

  const togglePreview = (qi: number) => {
    setPreviewIndices((prev) => {
      const next = new Set(prev);
      if (next.has(qi)) next.delete(qi);
      else next.add(qi);
      return next;
    });
  };

  const handleTextareaKeyDown = (
    qi: number,
    e: React.KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const val = questions[qi]?.questionText ?? '';
    const next = `${val.slice(0, start)}  ${val.slice(end)}`;
    updateQuestionText(qi, next);
    window.setTimeout(() => {
      el.selectionStart = el.selectionEnd = start + 2;
    }, 0);
  };

  // ─── Choice handlers ────────────────────────────────────────────
  const updateChoiceValue = (qi: number, ci: number, value: string) =>
    setQuestions((prev) =>
      prev.map((q, i) =>
        i !== qi
          ? q
          : {
              ...q,
              choices: q.choices.map((c, j) =>
                j === ci ? { ...c, value } : c,
              ),
            },
      ),
    );

  const setCorrectChoice = (qi: number, ci: number) =>
    setQuestions((prev) =>
      prev.map((q, i) =>
        i !== qi
          ? q
          : {
              ...q,
              choices: q.choices.map((c, j) => ({
                ...c,
                isCorrect: j === ci,
              })),
            },
      ),
    );

  const addChoice = (qi: number) =>
    setQuestions((prev) =>
      prev.map((q, i) =>
        i !== qi ? q : { ...q, choices: [...q.choices, emptyChoice()] },
      ),
    );

  const removeChoice = (qi: number, ci: number) =>
    setQuestions((prev) =>
      prev.map((q, i) =>
        i !== qi ? q : { ...q, choices: q.choices.filter((_, j) => j !== ci) },
      ),
    );

  // ─── Submit ─────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) {
      setError('กรุณาระบุชื่อแบบทดสอบ');
      return;
    }

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.questionText.trim()) {
        setError(`กรุณาระบุข้อความของข้อที่ ${i + 1}`);
        return;
      }
      if (q.choices.some((c) => !c.value.trim())) {
        setError(`กรุณาระบุตัวเลือกให้ครบทุกข้อในข้อที่ ${i + 1}`);
        return;
      }
      if (!q.choices.some((c) => c.isCorrect)) {
        setError(`กรุณาเลือกคำตอบที่ถูกต้องสำหรับข้อที่ ${i + 1}`);
        return;
      }
    }

    const formattedQuestions = questions.map((q) => ({
      questionText: formatCodeFencesInText(q.questionText),
      choices: q.choices.map((c) => ({
        ...c,
        value: formatCodeFencesInText(c.value),
      })),
    }));

    setIsSubmitting(true);
    try {
      await onCreate(
        title.trim(),
        formattedQuestions,
        durationMinutes,
        allowAnswerReview,
      );
    } catch {
      setError('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.backdrop} role="presentation" onMouseDown={onClose}>
      <section
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-test-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className={styles.modalHeader}>
          <div>
            <span className={styles.eyebrow}>NEW TEST</span>
            <h2 id="create-test-title">สร้างแบบทดสอบ</h2>
          </div>
          <div className={styles.headerActions}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              style={{ display: 'none' }}
              id="json-file-input"
            />
            <button
              type="button"
              className={styles.templateBtn}
              onClick={downloadTemplate}
              title="ดาวน์โหลดไฟล์ JSON ตัวอย่าง (รองรับกล่องโค้ด)"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Template
            </button>
            <button
              type="button"
              className={styles.importBtn}
              onClick={handleImportClick}
              id="import-json-btn"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              Import JSON
            </button>
            <button
              className={styles.closeBtn}
              type="button"
              onClick={onClose}
              aria-label="ปิด"
            >
              ×
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className={styles.form}>
          {/* ชื่อแบบทดสอบ */}
          <div className={styles.fieldGroup}>
            <label className={styles.label} htmlFor="test-title">
              ชื่อแบบทดสอบ
            </label>
            <input
              id="test-title"
              className={styles.input}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="เช่น แบบทดสอบบทที่ 1"
              autoFocus
              required
            />
          </div>

          {/* ระยะเวลาสอบ + การอนุญาตให้ดูเฉลย */}
          <div className={styles.settingsGrid}>
            <div className={styles.fieldGroup}>
              <label className={styles.label} htmlFor="test-duration">
                ระยะเวลาสอบ (นาที)
              </label>
              <div className={styles.durationRow}>
                <input
                  id="test-duration"
                  type="number"
                  className={styles.input}
                  value={durationMinutes}
                  min={1}
                  max={300}
                  onChange={(e) =>
                    setDurationMinutes(
                      Math.max(1, Math.min(300, Number(e.target.value) || 45)),
                    )
                  }
                  style={{ maxWidth: '110px' }}
                  required
                />
                <span className={styles.durationHint}>
                  ⏱{' '}
                  {Math.floor(durationMinutes / 60) > 0
                    ? `${Math.floor(durationMinutes / 60)} ชม. `
                    : ''}
                  {durationMinutes % 60 > 0 ? `${durationMinutes % 60} นาที` : ''}
                </span>
              </div>
            </div>

            <div className={styles.fieldGroup}>
              <span className={styles.label}>สิทธิ์การดูเฉลยของนักเรียน</span>
              <label className={styles.reviewToggleCard}>
                <input
                  type="checkbox"
                  checked={allowAnswerReview}
                  onChange={(e) => setAllowAnswerReview(e.target.checked)}
                />
                <span className={styles.reviewToggleText}>
                  <span className={styles.reviewToggleTitle}>
                    {allowAnswerReview
                      ? 'อนุญาตให้ดูเฉลยได้ทันทีหลังส่ง'
                      : 'ต้องทำครบทั้ง 2 รอบก่อนจึงดูเฉลยได้'}
                  </span>
                  <span className={styles.reviewToggleSub}>
                    สามารถสลับเปิด/ปิดทีหลังได้ในหน้าจัดการข้อสอบ
                  </span>
                </span>
              </label>
            </div>
          </div>

          {/* Questions */}
          <div className={styles.questionSection}>
            <div className={styles.sectionTitle}>
              <span>ข้อสอบ</span>
              <span className={styles.questionCount}>
                {questions.length} ข้อ
              </span>
            </div>

            {questions.map((q, qi) => {
              const isPreviewOpen = previewIndices.has(qi);
              const hasCode =
                q.questionText.includes('`') ||
                q.choices.some((c) => c.value.includes('`'));

              return (
                <div className={styles.questionCard} key={qi}>
                  {/* Question header */}
                  <div className={styles.questionHeader}>
                    <span className={styles.questionNum}>ข้อ {qi + 1}</span>
                    <div className={styles.codeToolbar}>
                      <select
                        className={styles.langSelect}
                        value={selectedLang}
                        onChange={(e) => setSelectedLang(e.target.value)}
                        aria-label="เลือกภาษาโค้ด"
                      >
                        {CODE_LANGUAGES.map((l) => (
                          <option key={l.value} value={l.value}>
                            {l.label}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        className={styles.codeToolBtn}
                        onClick={() => insertCodeBlock(qi)}
                        title="แทรกกรอบโค้ดแบบ Markdown (```)"
                      >
                        &lt;/&gt; แทรกโค้ด
                      </button>

                      {hasCode && (
                        <button
                          type="button"
                          className={styles.codeToolBtn}
                          onClick={() => handleFormatQuestionCode(qi)}
                          title="จัดย่อหน้าโค้ดใน ```...``` ตาม Syntax อัตโนมัติ"
                        >
                          จัดย่อหน้า
                        </button>
                      )}

                      <button
                        type="button"
                        className={`${styles.codeToolBtn} ${isPreviewOpen ? styles.codeToolBtnActive : ''}`}
                        onClick={() => togglePreview(qi)}
                      >
                        {isPreviewOpen ? 'ซ่อนตัวอย่าง' : 'ดูตัวอย่าง'}
                      </button>

                      {questions.length > 1 && (
                        <button
                          type="button"
                          className={styles.removeBtn}
                          onClick={() => removeQuestion(qi)}
                          aria-label={`ลบข้อที่ ${qi + 1}`}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Question text */}
                  <textarea
                    ref={(el) => {
                      textareaRefs.current[qi] = el;
                    }}
                    className={`${styles.textarea} ${q.questionText.includes('```') ? styles.codeTextarea : ''}`}
                    value={q.questionText}
                    onChange={(e) => updateQuestionText(qi, e.target.value)}
                    onKeyDown={(e) => handleTextareaKeyDown(qi, e)}
                    placeholder={`คำถามข้อที่ ${qi + 1}... (ครอบโค้ดด้วย \`\`\`ภาษา ... \`\`\` หรือกดปุ่ม "</> แทรกโค้ด")`}
                    rows={q.questionText.includes('```') ? 6 : 3}
                    required
                  />

                  {isPreviewOpen && q.questionText.trim() && (
                    <div className={styles.previewBox}>
                      <span className={styles.previewBadge}>
                        ตัวอย่างที่นักเรียนเห็น
                      </span>
                      <div className={styles.previewContent}>
                        <ExamFormattedText
                          text={q.questionText}
                          variant="question"
                        />
                      </div>
                    </div>
                  )}

                  {/* Choices */}
                  <div className={styles.choicesLabel}>
                    ตัวเลือก{' '}
                    <span className={styles.choiceHint}>
                      (คลิก ○ เพื่อเลือกคำตอบที่ถูก · ใช้ `โค้ด` หรือ ```โค้ด``` ได้)
                    </span>
                  </div>
                  <div className={styles.choices}>
                    {q.choices.map((c, ci) => (
                      <div className={styles.choiceRow} key={ci}>
                        <button
                          type="button"
                          className={`${styles.correctToggle} ${c.isCorrect ? styles.correct : ''}`}
                          onClick={() => setCorrectChoice(qi, ci)}
                          aria-label={`เลือกตัวเลือก ${ci + 1} เป็นคำตอบที่ถูก`}
                          title="คลิกเพื่อตั้งเป็นคำตอบที่ถูก"
                        >
                          {c.isCorrect ? '✓' : '○'}
                        </button>
                        <textarea
                          className={`${styles.choiceInput} ${c.isCorrect ? styles.choiceInputCorrect : ''} ${c.value.includes('```') ? styles.codeTextarea : ''}`}
                          value={c.value}
                          onChange={(e) =>
                            updateChoiceValue(qi, ci, e.target.value)
                          }
                          placeholder={`ตัวเลือก ${ci + 1}`}
                          rows={c.value.includes('\n') ? 3 : 1}
                          required
                        />
                        {q.choices.length > 2 && (
                          <button
                            type="button"
                            className={styles.removeChoiceBtn}
                            onClick={() => removeChoice(qi, ci)}
                            aria-label="ลบตัวเลือก"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      className={styles.addChoiceBtn}
                      onClick={() => addChoice(qi)}
                    >
                      + เพิ่มตัวเลือก
                    </button>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              className={styles.addQuestionBtn}
              onClick={addQuestion}
            >
              + เพิ่มข้อสอบ
            </button>
          </div>

          {/* Import success / Error */}
          {importSuccess && (
            <p className={styles.successMsg}>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
              {importSuccess}
            </p>
          )}
          {error && <p className={styles.error}>{error}</p>}

          {/* Actions */}
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.cancelBtn}
              onClick={onClose}
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className={styles.submitBtn}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'กำลังบันทึก...' : 'สร้างแบบทดสอบ'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
