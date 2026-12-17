export type ExamTextSegment =
  | { type: 'text'; content: string }
  | { type: 'inline-code'; content: string }
  | { type: 'code-block'; content: string; language: string };

export type CodeTokenType =
  | 'plain'
  | 'keyword'
  | 'builtin'
  | 'string'
  | 'comment'
  | 'number'
  | 'func';

export interface CodeToken {
  type: CodeTokenType;
  value: string;
}

const BRACE_LANGUAGES = new Set([
  'js',
  'javascript',
  'jsx',
  'ts',
  'typescript',
  'tsx',
  'c',
  'cpp',
  'c++',
  'h',
  'java',
  'cs',
  'csharp',
  'css',
  'scss',
  'go',
  'rust',
  'php',
  'kotlin',
  'swift',
  'dart',
]);

const LANGUAGE_DISPLAY: Record<string, string> = {
  js: 'JavaScript',
  javascript: 'JavaScript',
  jsx: 'JSX',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  tsx: 'TSX',
  py: 'Python',
  python: 'Python',
  c: 'C',
  cpp: 'C++',
  'c++': 'C++',
  java: 'Java',
  cs: 'C#',
  csharp: 'C#',
  html: 'HTML',
  css: 'CSS',
  scss: 'SCSS',
  sql: 'SQL',
  json: 'JSON',
  bash: 'Bash',
  sh: 'Shell',
  go: 'Go',
  rust: 'Rust',
  php: 'PHP',
};

export const getLanguageLabel = (lang?: string): string => {
  const key = (lang ?? '').trim().toLowerCase();
  if (!key) return 'CODE';
  return LANGUAGE_DISPLAY[key] ?? key.toUpperCase();
};

/**
 * จัดรูปแบบการตัดบรรทัดและการเยื้องย่อหน้า (Auto-Indent) ตามโครงสร้าง `{ ... ; }`
 * สำหรับกรณีที่โค้ดไหลต่อกันเป็นแถวเดียว หรือลืมเคาะย่อหน้า
 */
function autoFormatBraceSingleLine(source: string): string {
  const out: string[] = [];
  let current = '';
  let indent = 0;
  let parenDepth = 0;
  let inString: '"' | "'" | '`' | null = null;

  const pushLine = () => {
    const trimmed = current.trim();
    if (trimmed) {
      out.push(`${'  '.repeat(Math.max(0, indent))}${trimmed}`);
    }
    current = '';
  };

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const prev = i > 0 ? source[i - 1] : '';
    const next = i + 1 < source.length ? source[i + 1] : '';

    if (inString) {
      current += ch;
      if (ch === inString && prev !== '\\') {
        inString = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      inString = ch;
      current += ch;
      continue;
    }

    if (ch === '(' || ch === '[') {
      parenDepth++;
      current += ch;
      continue;
    }

    if (ch === ')' || ch === ']') {
      parenDepth = Math.max(0, parenDepth - 1);
      current += ch;
      continue;
    }

    if (ch === '{' && parenDepth === 0) {
      current += ' {';
      pushLine();
      indent++;
      continue;
    }

    if (ch === '}' && parenDepth === 0) {
      if (current.trim()) {
        pushLine();
      }
      indent = Math.max(0, indent - 1);
      // รองรับ `} else` หรือ `} catch` ให้อยู่บรรทัดเดียวกันอย่างสวยงาม
      const rest = source.slice(i + 1);
      const elseMatch = rest.match(/^\s*(else\b|catch\b|finally\b|while\b)/);
      if (elseMatch) {
        current = '} ';
      } else if (next === ';') {
        current = '};';
        i++;
        pushLine();
      } else {
        current = '}';
        pushLine();
      }
      continue;
    }

    if (ch === ';' && parenDepth === 0) {
      current += ';';
      pushLine();
      continue;
    }

    current += ch;
  }

  if (current.trim()) {
    pushLine();
  }

  return out.join('\n');
}

/** จัดย่อหน้าให้โค้ดหลายบรรทัดที่ใช้ `{ ... }` แต่ทุกบรรทัดชิดซ้ายหมด */
function autoIndentMultiLineBraceCode(lines: string[]): string {
  let indent = 0;
  const formatted: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      formatted.push('');
      continue;
    }

    const startsWithClosing = /^[}\])]/.test(trimmed);
    if (startsWithClosing) {
      indent = Math.max(0, indent - 1);
    }

    formatted.push(`${'  '.repeat(indent)}${trimmed}`);

    // นับ { และ } นอก string อย่างง่ายเพื่อปรับระดับบรรทัดถัดไป
    let netBraces = 0;
    let inStr: string | null = null;
    for (let i = 0; i < trimmed.length; i++) {
      const c = trimmed[i];
      if (inStr) {
        if (c === inStr && trimmed[i - 1] !== '\\') inStr = null;
        continue;
      }
      if (c === '"' || c === "'" || c === '`') {
        inStr = c;
      } else if (c === '{') {
        netBraces++;
      } else if (c === '}') {
        netBraces--;
      }
    }

    if (startsWithClosing) {
      netBraces += 1;
    }
    indent = Math.max(0, indent + netBraces);
  }

  return formatted.join('\n');
}

/** Dedent ช่องว่างส่วนเกินด้านนอกสุดโดยรักษาระดับย่อหน้าภายในไว้ครบถ้วน */
function dedentPreservingRelativeIndent(lines: string[]): string {
  const nonEmpty = lines.filter((line) => line.trim().length > 0);
  if (nonEmpty.length === 0) return '';

  const minIndent = Math.min(
    ...nonEmpty.map((line) => line.match(/^ */)?.[0].length ?? 0),
  );

  return lines
    .map((line) => (line.length >= minIndent ? line.slice(minIndent) : line.trim()))
    .join('\n');
}

export function formatCodeSnippet(rawCode: string, language = ''): string {
  const normalized = (rawCode ?? '').replace(/\r\n/g, '\n').replace(/\t/g, '  ');

  // ตัดบรรทัดว่างหัว-ท้ายออก แต่เก็บช่องว่างหน้าบรรทัดแรกไว้
  const rawLines = normalized.split('\n');
  while (rawLines.length > 0 && rawLines[0].trim() === '') rawLines.shift();
  while (rawLines.length > 0 && rawLines[rawLines.length - 1].trim() === '') {
    rawLines.pop();
  }
  if (rawLines.length === 0) return '';

  const lang = language.trim().toLowerCase();
  const isPythonLike = lang === 'py' || lang === 'python';
  const hasBracesOrSemis = /[{};]/.test(normalized);
  const isBraceLang =
    !isPythonLike &&
    (BRACE_LANGUAGES.has(lang) || (lang === '' && /\{[\s\S]*\}/.test(normalized)));

  // กรณีที่ 1: โค้ดไหลต่อกันเป็น 1 บรรทัดเดียว
  if (rawLines.length === 1 && isBraceLang && hasBracesOrSemis) {
    const single = rawLines[0].trim();
    if (single.includes('{') || (single.split(';').filter((s) => s.trim()).length > 1)) {
      return autoFormatBraceSingleLine(single);
    }
  }

  // กรณีที่ 2: โค้ดหลายบรรทัดที่ใช้ { } แต่ไม่มีการเคาะย่อหน้าเลยสักบรรทัด
  const hasAnyIndentation = rawLines.some((line) => /^ {2,}\S/.test(line));
  if (
    rawLines.length > 1 &&
    isBraceLang &&
    !hasAnyIndentation &&
    /\{/.test(normalized)
  ) {
    return autoIndentMultiLineBraceCode(rawLines);
  }

  // กรณีที่ 3: มีการจัดย่อหน้ามาแล้ว (เช่น Python / SQL / HTML / โค้ดที่จัดมาดีแล้ว)
  return dedentPreservingRelativeIndent(rawLines);
}

const CODE_FENCE_REGEX = /```([a-zA-Z0-9_+#.-]*)(?:\r?\n|\s+)([\s\S]*?)```/g;

/** จัดย่อหน้าทุกบล็อก ```...``` ที่อยู่ในข้อความโจทย์หรือตัวเลือก */
export function formatCodeFencesInText(text: string): string {
  if (!text || !text.includes('```')) return text;
  return text.replace(CODE_FENCE_REGEX, (_match, lang: string, code: string) => {
    const formatted = formatCodeSnippet(code, lang);
    return `\`\`\`${lang || ''}\n${formatted}\n\`\`\``;
  });
}

/** แปลงข้อความโจทย์/ตัวเลือกสำหรับการส่งออก PDF (เอาเครื่องหมาย ``` ออกแต่คงรูปย่อหน้า) */
export function stripMarkdownForPDF(text: string): string {
  if (!text) return '';
  return text
    .replace(CODE_FENCE_REGEX, (_match, lang: string, code: string) => {
      const formatted = formatCodeSnippet(code, lang);
      return `\n${formatted}\n`;
    })
    .replace(/`([^`\n]+)`/g, '$1')
    .trim();
}

function parseInlineCode(text: string): ExamTextSegment[] {
  if (!text) return [];
  const segments: ExamTextSegment[] = [];
  const inlineRegex = /`([^`\n]+)`/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = inlineRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        content: text.slice(lastIndex, match.index),
      });
    }
    segments.push({
      type: 'inline-code',
      content: match[1],
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({
      type: 'text',
      content: text.slice(lastIndex),
    });
  }

  return segments;
}

/** แยกข้อความข้อสอบออกเป็น ข้อความปกติ, `inline code` และ ```code block``` */
export function parseExamSegments(rawText: string): ExamTextSegment[] {
  const source = (rawText ?? '').replace(/\r\n/g, '\n');
  if (!source) return [];

  const segments: ExamTextSegment[] = [];
  const fenceRegex = new RegExp(CODE_FENCE_REGEX.source, 'g');
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(source)) !== null) {
    if (match.index > lastIndex) {
      const before = source.slice(lastIndex, match.index).replace(/\n$/, '');
      if (before) {
        segments.push(...parseInlineCode(before));
      }
    }

    const language = (match[1] ?? '').trim();
    const formattedCode = formatCodeSnippet(match[2] ?? '', language);
    segments.push({
      type: 'code-block',
      language,
      content: formattedCode,
    });

    lastIndex = match.index + match[0].length;
    if (source[lastIndex] === '\n') {
      lastIndex++;
    }
  }

  if (lastIndex < source.length) {
    const remaining = source.slice(lastIndex);
    if (remaining) {
      segments.push(...parseInlineCode(remaining));
    }
  }

  return segments;
}

// ─── Lightweight Syntax Highlighter ──────────────────────────────
const KEYWORDS = new Set([
  'function',
  'return',
  'if',
  'else',
  'elif',
  'for',
  'while',
  'do',
  'switch',
  'case',
  'break',
  'continue',
  'default',
  'const',
  'let',
  'var',
  'class',
  'extends',
  'new',
  'this',
  'super',
  'import',
  'from',
  'export',
  'async',
  'await',
  'try',
  'catch',
  'finally',
  'throw',
  'typeof',
  'instanceof',
  'in',
  'of',
  'def',
  'lambda',
  'pass',
  'yield',
  'with',
  'as',
  'and',
  'or',
  'not',
  'is',
  'global',
  'nonlocal',
  'int',
  'float',
  'double',
  'char',
  'void',
  'bool',
  'boolean',
  'string',
  'long',
  'short',
  'unsigned',
  'signed',
  'struct',
  'enum',
  'typedef',
  'static',
  'public',
  'private',
  'protected',
  'final',
  'include',
  'define',
  'select',
  'where',
  'insert',
  'into',
  'values',
  'update',
  'set',
  'delete',
  'join',
  'left',
  'right',
  'inner',
  'on',
  'group',
  'by',
  'order',
  'limit',
  'create',
  'table',
]);

const BUILTINS = new Set([
  'true',
  'false',
  'null',
  'undefined',
  'True',
  'False',
  'None',
  'NaN',
  'Infinity',
  'console',
  'Math',
  'JSON',
  'Array',
  'Object',
  'String',
  'Number',
  'Boolean',
  'Promise',
  'print',
  'printf',
  'scanf',
  'cout',
  'cin',
  'endl',
  'System',
  'range',
  'len',
  'str',
  'list',
  'dict',
  'input',
]);

const TOKEN_REGEX =
  /(\/\/.*$|#.*$|--\s.*$|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\b(0x[0-9a-fA-F]+|\d+(?:\.\d+)?)\b|\b([A-Za-z_][A-Za-z0-9_]*)\b/g;

export function tokenizeCodeLine(line: string, lang = ''): CodeToken[] {
  if (!line) return [{ type: 'plain', value: ' ' }];

  const isCLikePreprocessor =
    (lang === 'c' || lang === 'cpp' || lang === 'c++') &&
    /^\s*#\s*(include|define|ifdef|ifndef|endif|pragma)\b/.test(line);

  if (isCLikePreprocessor) {
    return [{ type: 'keyword', value: line }];
  }

  const tokens: CodeToken[] = [];
  const regex = new RegExp(TOKEN_REGEX.source, 'g');
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'plain', value: line.slice(lastIndex, match.index) });
    }

    const [full, comment, str, num, ident] = match;
    if (comment !== undefined) {
      tokens.push({ type: 'comment', value: full });
    } else if (str !== undefined) {
      tokens.push({ type: 'string', value: full });
    } else if (num !== undefined) {
      tokens.push({ type: 'number', value: full });
    } else if (ident !== undefined) {
      const lower = ident.toLowerCase();
      const nextChar = line[match.index + full.length];
      if (BUILTINS.has(ident)) {
        tokens.push({ type: 'builtin', value: full });
      } else if (KEYWORDS.has(ident) || KEYWORDS.has(lower)) {
        tokens.push({ type: 'keyword', value: full });
      } else if (nextChar === '(') {
        tokens.push({ type: 'func', value: full });
      } else {
        tokens.push({ type: 'plain', value: full });
      }
    }

    lastIndex = match.index + full.length;
  }

  if (lastIndex < line.length) {
    tokens.push({ type: 'plain', value: line.slice(lastIndex) });
  }

  return tokens;
}
