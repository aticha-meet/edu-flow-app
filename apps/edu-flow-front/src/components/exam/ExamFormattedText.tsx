import {
  getLanguageLabel,
  parseExamSegments,
  tokenizeCodeLine,
} from '@/utils/formatExamCode';
import styles from './exam-formatted-text.module.scss';

interface ExamFormattedTextProps {
  text: string;
  variant?: 'question' | 'choice';
}

export function ExamFormattedText({
  text,
  variant = 'question',
}: ExamFormattedTextProps) {
  const segments = parseExamSegments(text);

  if (segments.length === 0) return null;

  return (
    <div
      className={`${styles.root} ${variant === 'choice' ? styles.choiceRoot : ''}`}
    >
      {segments.map((seg, idx) => {
        if (seg.type === 'inline-code') {
          return (
            <code key={idx} className={styles.inlineCode}>
              {seg.content}
            </code>
          );
        }

        if (seg.type === 'code-block') {
          const lines = seg.content.split('\n');
          return (
            <div
              key={idx}
              className={`${styles.codeFrame} ${variant === 'choice' ? styles.codeFrameCompact : ''}`}
            >
              <div className={styles.codeHeader}>
                <div className={styles.windowDots} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <span className={styles.langBadge}>
                  {getLanguageLabel(seg.language)}
                </span>
              </div>

              <div className={styles.codeScroll}>
                <pre className={styles.pre}>
                  <code>
                    {lines.map((line, lineIdx) => {
                      const tokens = tokenizeCodeLine(line, seg.language);
                      return (
                        <span key={lineIdx} className={styles.codeLine}>
                          <span className={styles.lineNumber} aria-hidden="true">
                            {lineIdx + 1}
                          </span>
                          <span className={styles.lineContent}>
                            {tokens.map((tok, tokIdx) => (
                              <span
                                key={tokIdx}
                                className={styles[`tok_${tok.type}`]}
                              >
                                {tok.value}
                              </span>
                            ))}
                          </span>
                        </span>
                      );
                    })}
                  </code>
                </pre>
              </div>
            </div>
          );
        }

        return (
          <span key={idx} className={styles.plainText}>
            {seg.content}
          </span>
        );
      })}
    </div>
  );
}
