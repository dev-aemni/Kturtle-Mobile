import React, { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { KTurtleTheme } from '../kturtle/themes';

interface AssistantMarkdownProps {
  text: string;
  theme: KTurtleTheme;
}

function sanitizeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:'
    ) {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy copy
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

const CodeBlock: React.FC<{ code: string; lang: string; theme: KTurtleTheme }> = ({
  code,
  lang,
  theme,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyText(code);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    }
  };

  return (
    <div
      className="my-1.5 rounded-[4px] border overflow-hidden"
      style={{
        backgroundColor: theme.editorBg,
        borderColor: theme.divider,
      }}
    >
      <div
        className="px-2 py-0.5 border-b flex items-center justify-between gap-2 text-[10px]"
        style={{
          backgroundColor: theme.gutterBg,
          borderColor: theme.divider,
          color: theme.mutedText,
        }}
      >
        <span className="uppercase tracking-wide font-medium truncate">
          {lang || 'code'}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 px-1 py-0.5 rounded-[2px] hover:opacity-100 opacity-85"
          style={{ color: copied ? theme.accentText : theme.text }}
          aria-label="Copy code"
        >
          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre
        className="m-0 px-2.5 py-2 overflow-x-auto breeze-scroll kturtle-mono text-[11px] leading-[1.45] whitespace-pre"
        style={{ color: theme.text }}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
};

// Recursively parse inline Markdown into safe React nodes
function parseInline(src: string, theme: KTurtleTheme, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let i = 0;
  let buf = '';
  let k = 0;

  const flushBuf = () => {
    if (buf) {
      nodes.push(buf);
      buf = '';
    }
  };

  const nextKey = (tag: string) => `${keyPrefix}-${tag}-${k++}`;

  while (i < src.length) {
    const ch = src[i];

    // Hard backslash escape
    if (ch === '\\' && i + 1 < src.length && /[\\`*_{}[\]()#+\-.!~|>]/.test(src[i + 1])) {
      buf += src[i + 1];
      i += 2;
      continue;
    }

    // Inline code span (supports single or multi-backtick delimiters)
    if (ch === '`') {
      let tickLen = 0;
      while (i + tickLen < src.length && src[i + tickLen] === '`') tickLen++;
      const delim = '`'.repeat(tickLen);
      const closeIdx = src.indexOf(delim, i + tickLen);
      if (closeIdx !== -1) {
        flushBuf();
        let inner = src.slice(i + tickLen, closeIdx);
        if (inner.length >= 2 && inner.startsWith(' ') && inner.endsWith(' ') && inner.trim().length > 0) {
          inner = inner.slice(1, -1);
        }
        nodes.push(
          <code
            key={nextKey('c')}
            className="kturtle-mono text-[11px] px-1 py-[1px] rounded-[3px] border"
            style={{
              backgroundColor: theme.editorBg,
              borderColor: theme.divider,
              color: theme.tokens.command,
            }}
          >
            {inner}
          </code>
        );
        i = closeIdx + tickLen;
        continue;
      }
      buf += delim;
      i += tickLen;
      continue;
    }

    // Markdown link [label](url)
    if (ch === '[') {
      const mid = src.indexOf('](', i + 1);
      if (mid !== -1) {
        let depth = 1;
        let end = mid + 2;
        while (end < src.length && depth > 0) {
          if (src[end] === '(') depth++;
          else if (src[end] === ')') depth--;
          if (depth === 0) break;
          end++;
        }
        if (depth === 0) {
          const label = src.slice(i + 1, mid);
          const rawUrl = src.slice(mid + 2, end).trim().split(/\s+/)[0] || '';
          const safeHref = sanitizeUrl(rawUrl);
          if (safeHref) {
            flushBuf();
            nodes.push(
              <a
                key={nextKey('a')}
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="underline break-all"
                style={{ color: theme.accentText }}
              >
                {parseInline(label, theme, nextKey('al'))}
              </a>
            );
            i = end + 1;
            continue;
          }
        }
      }
    }

    // Bare http(s) autolink
    if (
      (ch === 'h' || ch === 'H') &&
      /^https?:\/\/[^\s<>()]+/i.test(src.slice(i))
    ) {
      const m = src.slice(i).match(/^https?:\/\/[^\s<>()]+/i);
      if (m) {
        let urlStr = m[0];
        let trailing = '';
        while (urlStr.length > 8 && /[.,;:!?'"\]]$/.test(urlStr)) {
          trailing = urlStr[urlStr.length - 1] + trailing;
          urlStr = urlStr.slice(0, -1);
        }
        const safeHref = sanitizeUrl(urlStr);
        if (safeHref) {
          flushBuf();
          nodes.push(
            <a
              key={nextKey('u')}
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="underline break-all"
              style={{ color: theme.accentText }}
            >
              {urlStr}
            </a>
          );
          buf += trailing;
          i += m[0].length;
          continue;
        }
      }
    }

    // Strikethrough ~~text~~
    if (src.startsWith('~~', i)) {
      const close = src.indexOf('~~', i + 2);
      if (close > i + 2) {
        flushBuf();
        nodes.push(
          <del key={nextKey('s')} className="opacity-75">
            {parseInline(src.slice(i + 2, close), theme, nextKey('si'))}
          </del>
        );
        i = close + 2;
        continue;
      }
    }

    // Bold + Italic ***text*** or ___text___
    if (src.startsWith('***', i) || src.startsWith('___', i)) {
      const delim = src.slice(i, i + 3);
      const close = src.indexOf(delim, i + 3);
      if (close > i + 3 && !/\s/.test(src[i + 3])) {
        flushBuf();
        nodes.push(
          <strong key={nextKey('bi')} className="font-semibold italic">
            {parseInline(src.slice(i + 3, close), theme, nextKey('bii'))}
          </strong>
        );
        i = close + 3;
        continue;
      }
    }

    // Bold **text** or __text__
    if (src.startsWith('**', i) || src.startsWith('__', i)) {
      const delim = src.slice(i, i + 2);
      const prevOk = delim === '**' || i === 0 || !/[a-zA-Z0-9]/.test(src[i - 1]);
      if (prevOk) {
        const close = src.indexOf(delim, i + 2);
        const afterOk =
          delim === '**' ||
          close + 2 >= src.length ||
          !/[a-zA-Z0-9]/.test(src[close + 2]);
        if (close > i + 2 && afterOk && !/\s/.test(src[i + 2])) {
          flushBuf();
          nodes.push(
            <strong key={nextKey('b')} className="font-semibold">
              {parseInline(src.slice(i + 2, close), theme, nextKey('b_i'))}
            </strong>
          );
          i = close + 2;
          continue;
        }
      }
    }

    // Italic *text* or _text_
    if (ch === '*' || ch === '_') {
      const prevOk = ch === '*' || i === 0 || !/[a-zA-Z0-9]/.test(src[i - 1]);
      if (prevOk && i + 1 < src.length && !/\s/.test(src[i + 1])) {
        const close = src.indexOf(ch, i + 1);
        const afterOk =
          ch === '*' ||
          close + 1 >= src.length ||
          !/[a-zA-Z0-9]/.test(src[close + 1]);
        if (close > i + 1 && afterOk && !/\s/.test(src[close - 1])) {
          flushBuf();
          nodes.push(
            <em key={nextKey('em')} className="italic">
              {parseInline(src.slice(i + 1, close), theme, nextKey('emi'))}
            </em>
          );
          i = close + 1;
          continue;
        }
      }
    }

    buf += ch;
    i++;
  }

  flushBuf();
  return nodes;
}

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  const cells: string[] = [];
  let cur = '';
  let inCode = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '\\' && i + 1 < trimmed.length && trimmed[i + 1] === '|') {
      cur += '|';
      i++;
      continue;
    }
    if (ch === '`') inCode = !inCode;
    if (ch === '|' && !inCode) {
      cells.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

function isTableSeparator(line: string): ('left' | 'center' | 'right')[] | null {
  const trimmed = line.trim();
  if (!trimmed.includes('|') && !trimmed.includes('-')) return null;
  const cells = splitTableRow(trimmed);
  if (cells.length === 0) return null;
  const aligns: ('left' | 'center' | 'right')[] = [];
  for (const c of cells) {
    if (!/^:?-{3,}:?$/.test(c)) return null;
    if (c.startsWith(':') && c.endsWith(':')) aligns.push('center');
    else if (c.endsWith(':')) aligns.push('right');
    else aligns.push('left');
  }
  return aligns;
}

function renderLinesWithBreaks(
  lines: string[],
  theme: KTurtleTheme,
  keyPrefix: string
): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  lines.forEach((line, idx) => {
    if (idx > 0) out.push(<br key={`${keyPrefix}-br-${idx}`} />);
    out.push(...parseInline(line, theme, `${keyPrefix}-l${idx}`));
  });
  return out;
}

function parseBlocks(
  rawText: string,
  theme: KTurtleTheme,
  keyPrefix: string
): React.ReactNode[] {
  const lines = rawText.replace(/\r\n?/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let bk = 0;
  const nextKey = (tag: string) => `${keyPrefix}-${tag}-${bk++}`;

  const isSpecialStart = (ln: string, nextLn?: string): boolean => {
    const t = ln.trim();
    if (!t) return true;
    if (/^(`{3,}|~{3,})/.test(t)) return true;
    if (/^#{1,6}\s+/.test(t)) return true;
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) return true;
    if (/^>\s?/.test(t)) return true;
    if (/^[-*+]\s+/.test(ln.trimStart())) return true;
    if (/^\d+\.\s+/.test(ln.trimStart())) return true;
    if (nextLn && ln.includes('|') && isTableSeparator(nextLn)) return true;
    return false;
  };

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block (``` or ~~~)
    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})\s*([^\s`~]*)?/);
    if (fenceMatch) {
      const fence = fenceMatch[1];
      const fenceChar = fence[0];
      const lang = (fenceMatch[2] || '').trim();
      const closeRe = new RegExp(`^\\s*${fenceChar}{${fence.length},}\\s*$`);
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !closeRe.test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // skip closing fence
      blocks.push(
        <CodeBlock
          key={nextKey('pre')}
          code={codeLines.join('\n')}
          lang={lang}
          theme={theme}
        />
      );
      continue;
    }

    // Heading (# .. ######)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = parseInline(headingMatch[2], theme, nextKey('h'));
      const sizeClass =
        level === 1
          ? 'text-[14px] font-bold mt-2 mb-1'
          : level === 2
          ? 'text-[12.5px] font-bold mt-1.5 mb-0.5'
          : level === 3
          ? 'text-[12px] font-semibold mt-1.5 mb-0.5'
          : 'text-[11.5px] font-semibold mt-1 mb-0.5';
      blocks.push(
        <div key={nextKey('hd')} className={`${sizeClass} leading-snug`}>
          {content}
        </div>
      );
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(
        <hr
          key={nextKey('hr')}
          className="my-2 border-0 border-t"
          style={{ borderColor: theme.divider }}
        />
      );
      i++;
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      blocks.push(
        <blockquote
          key={nextKey('bq')}
          className="my-1 pl-2.5 border-l-2 opacity-90 space-y-1"
          style={{ borderColor: theme.accent, color: theme.mutedText }}
        >
          {parseBlocks(quoteLines.join('\n'), theme, nextKey('bqi'))}
        </blockquote>
      );
      continue;
    }

    // GFM Table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const aligns = isTableSeparator(lines[i + 1])!;
      const headerCells = splitTableRow(line);
      const bodyRows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        bodyRows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push(
        <div
          key={nextKey('tbl')}
          className="my-1.5 overflow-x-auto breeze-scroll border rounded-[3px]"
          style={{ borderColor: theme.divider }}
        >
          <table className="w-full border-collapse text-[11px]">
            <thead style={{ backgroundColor: theme.gutterBg }}>
              <tr>
                {headerCells.map((cell, ci) => (
                  <th
                    key={ci}
                    className="px-2 py-1 font-semibold border-b border-r last:border-r-0 whitespace-nowrap"
                    style={{
                      borderColor: theme.divider,
                      textAlign: aligns[ci] || 'left',
                    }}
                  >
                    {parseInline(cell, theme, nextKey(`th${ci}`))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, ri) => (
                <tr key={ri} className="border-b last:border-b-0" style={{ borderColor: theme.divider }}>
                  {headerCells.map((_, ci) => (
                    <td
                      key={ci}
                      className="px-2 py-1 border-r last:border-r-0 align-top"
                      style={{
                        borderColor: theme.divider,
                        textAlign: aligns[ci] || 'left',
                      }}
                    >
                      {parseInline(row[ci] || '', theme, nextKey(`td${ri}_${ci}`))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Unordered or task list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: { indent: number; text: string; checked?: boolean }[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const m = lines[i].match(/^(\s*)[-*+]\s+(.*)$/);
        if (!m) break;
        const indent = Math.min(3, Math.floor(m[1].length / 2));
        let itemText = m[2];
        let checked: boolean | undefined;
        const taskMatch = itemText.match(/^\[([ xX])\]\s+(.*)$/);
        if (taskMatch) {
          checked = taskMatch[1].toLowerCase() === 'x';
          itemText = taskMatch[2];
        }
        items.push({ indent, text: itemText, checked });
        i++;
      }
      blocks.push(
        <ul key={nextKey('ul')} className="my-1 space-y-0.5 list-none pl-0">
          {items.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-1.5 leading-[1.42]"
              style={{ paddingLeft: `${item.indent * 12}px` }}
            >
              {item.checked !== undefined ? (
                <span
                  className="mt-[2px] w-3 h-3 shrink-0 rounded-[2px] border flex items-center justify-center text-[9px] leading-none"
                  style={{
                    borderColor: item.checked ? theme.accent : theme.divider,
                    backgroundColor: item.checked ? theme.accent : 'transparent',
                    color: '#fff',
                  }}
                >
                  {item.checked ? '✓' : ''}
                </span>
              ) : (
                <span className="shrink-0 opacity-70" style={{ color: theme.accentText }}>
                  •
                </span>
              )}
              <span className="min-w-0 flex-1 break-words">
                {parseInline(item.text, theme, nextKey(`uli${idx}`))}
              </span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: { indent: number; num: string; text: string }[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const m = lines[i].match(/^(\s*)(\d+)\.\s+(.*)$/);
        if (!m) break;
        const indent = Math.min(3, Math.floor(m[1].length / 2));
        items.push({ indent, num: m[2], text: m[3] });
        i++;
      }
      blocks.push(
        <ol key={nextKey('ol')} className="my-1 space-y-0.5 list-none pl-0">
          {items.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-1.5 leading-[1.42]"
              style={{ paddingLeft: `${item.indent * 12}px` }}
            >
              <span
                className="shrink-0 tabular-nums font-medium opacity-80"
                style={{ color: theme.accentText }}
              >
                {item.num}.
              </span>
              <span className="min-w-0 flex-1 break-words">
                {parseInline(item.text, theme, nextKey(`oli${idx}`))}
              </span>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Normal paragraph
    const paraLines: string[] = [];
    while (i < lines.length && !isSpecialStart(lines[i], lines[i + 1])) {
      paraLines.push(lines[i]);
      i++;
    }
    if (paraLines.length === 0) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push(
      <p key={nextKey('p')} className="my-1 first:mt-0 last:mb-0 leading-[1.45] break-words">
        {renderLinesWithBreaks(paraLines, theme, nextKey('pl'))}
      </p>
    );
  }

  return blocks;
}

export const AssistantMarkdown: React.FC<AssistantMarkdownProps> = ({ text, theme }) => {
  const rendered = useMemo(() => parseBlocks(text, theme, 'md'), [text, theme]);
  return <div className="space-y-0.5 min-w-0">{rendered}</div>;
};
