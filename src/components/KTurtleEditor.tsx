import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { highlightLineTokens, Token } from '../kturtle/engine';
import {
  EditorFontFamily,
  getTheme,
  KTurtleTheme,
  resolveEditorFont,
} from '../kturtle/themes';

interface KTurtleEditorProps {
  code: string;
  onChange: (code: string) => void;
  showLineNumbers: boolean;
  syntaxHighlight: boolean;
  activeLine: number | null;
  errorLine: number | null;
  onCursorChange: (line: number, column: number) => void;
  onWordChange?: (word: string) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  findOpen: boolean;
  onCloseFind: () => void;
  replaceOpen: boolean;
  onCloseReplace: () => void;
  findNavCommand?: { dir: 'next' | 'prev'; seq: number } | null;
  overwriteMode: boolean;
  theme?: KTurtleTheme;
  fontSize?: number;
  lineSpacing?: number;
  tabSize?: 2 | 4;
  fontFamily?: EditorFontFamily;
}

const PAD_TOP = 6;
const PAD_BOTTOM = 48;
const PAD_X = 8;

function tokenColorHex(token: Token, theme: KTurtleTheme): string {
  switch (token.type) {
    case 'keyword':
      if (['and', 'or', 'not'].includes(token.value.toLowerCase())) {
        return theme.tokens.logicalOp;
      }
      return theme.tokens.keyword;
    case 'command':
      return theme.tokens.command;
    case 'number':
    case 'boolean':
      return theme.tokens.number;
    case 'string':
      return theme.tokens.string;
    case 'variable':
      return theme.tokens.variable;
    case 'comment':
      return theme.tokens.comment;
    case 'operator':
      if (['==', '!=', '<', '>', '<=', '>='].includes(token.value)) {
        return theme.tokens.comparison;
      }
      if (token.value === '=') {
        return theme.tokens.assign;
      }
      return theme.tokens.operator;
    case 'punctuation':
      if (token.value === '{' || token.value === '}') {
        return theme.tokens.brace;
      }
      return theme.tokens.punctuation;
    case 'error':
      return theme.isDark ? '#ff6b6b' : '#c62828';
    default:
      return theme.tokens.plain;
  }
}

function getWordAt(text: string, pos: number): string {
  const isWordChar = (ch: string) => /[a-zA-Z0-9_$]/.test(ch);
  let start = pos;
  let end = pos;
  while (start > 0 && isWordChar(text[start - 1])) start--;
  while (end < text.length && isWordChar(text[end])) end++;
  return text.slice(start, end).replace(/^\$/, '').trim();
}

export const KTurtleEditor: React.FC<KTurtleEditorProps> = ({
  code,
  onChange,
  showLineNumbers,
  syntaxHighlight,
  activeLine,
  errorLine,
  onCursorChange,
  onWordChange,
  textareaRef,
  findOpen,
  onCloseFind,
  replaceOpen,
  onCloseReplace,
  findNavCommand,
  overwriteMode,
  theme = getTheme('breeze-light'),
  fontSize = 12,
  lineSpacing = 1.5,
  tabSize = 2,
  fontFamily = 'ibm-plex',
}) => {
  const highlightInnerRef = useRef<HTMLPreElement>(null);
  const gutterInnerRef = useRef<HTMLDivElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);
  const probeTaRef = useRef<HTMLTextAreaElement>(null);
  const probePreRef = useRef<HTMLPreElement>(null);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [matchIndex, setMatchIndex] = useState(0);
  const lastNavSeqRef = useRef<number>(0);

  // Calibrated line height and font size matching what the browser actually renders inside <textarea>
  // (defeats Android WebView / Samsung system textZoom scaling mismatches between <pre> and <textarea>)
  const targetLineHeightPx = Math.max(14, Math.round(fontSize * lineSpacing));
  const [calibrated, setCalibrated] = useState<{ fontSizePx: number; lineHeightPx: number } | null>(
    null
  );

  const lineHeightPx = calibrated?.lineHeightPx ?? targetLineHeightPx;
  const overlayFontSizePx = calibrated?.fontSizePx ?? fontSize;
  const resolvedFont = resolveEditorFont(fontFamily);
  const lines = useMemo(() => code.split('\n'), [code]);

  // Exact width for line number gutter based on digit count
  const gutterDigits = Math.max(2, String(lines.length).length);
  const gutterFontSize = Math.max(9.5, overlayFontSizePx - 1);
  const gutterWidthPx = Math.round(gutterDigits * (gutterFontSize * 0.65) + 12);

  // Pixel-identical typography & padding shared between <textarea> and highlight layer.
  const baseTextMetrics = useMemo<React.CSSProperties>(
    () => ({
      fontFamily: resolvedFont,
      fontSize: `${fontSize}px`,
      lineHeight: `${targetLineHeightPx}px`,
      fontWeight: 400,
      fontStyle: 'normal',
      letterSpacing: '0px',
      wordSpacing: '0px',
      fontVariantLigatures: 'none',
      fontVariantNumeric: 'normal',
      fontKerning: 'none',
      tabSize,
      paddingTop: `${PAD_TOP}px`,
      paddingBottom: `${PAD_BOTTOM}px`,
      paddingLeft: `${PAD_X}px`,
      paddingRight: `${PAD_X}px`,
      margin: 0,
      border: 0,
      boxSizing: 'border-box',
      whiteSpace: 'pre',
      overflowWrap: 'normal',
      wordBreak: 'normal',
      WebkitTextSizeAdjust: '100%',
      textSizeAdjust: '100%',
      maxHeight: '999999px',
    }),
    [fontSize, targetLineHeightPx, resolvedFont, tabSize]
  );

  const overlayTextMetrics = useMemo<React.CSSProperties>(
    () => ({
      ...baseTextMetrics,
      fontSize: `${overlayFontSizePx}px`,
      lineHeight: `${lineHeightPx}px`,
    }),
    [baseTextMetrics, lineHeightPx, overlayFontSizePx]
  );

  // Measure actual rendered <textarea> vs <pre> metrics (handles WebView textZoom differences)
  const calibrateMetrics = useCallback(() => {
    const pTa = probeTaRef.current;
    const pPre = probePreRef.current;
    if (!pTa || !pPre) return;

    const taLineH = pTa.scrollHeight / 10;
    const preLineH = pPre.scrollHeight / 10;
    const taWidth = pTa.scrollWidth;
    const preWidth = pPre.scrollWidth;

    let nextFontSize = fontSize;
    if (preWidth > 0 && taWidth > 0) {
      const widthRatio = taWidth / preWidth;
      if (Math.abs(widthRatio - 1) > 0.02 && widthRatio > 0.5 && widthRatio < 2) {
        nextFontSize = Number((fontSize * widthRatio).toFixed(2));
      }
    }
    let nextLineH = targetLineHeightPx;
    if (preLineH > 0 && taLineH > 8 && taLineH < 80) {
      const lineRatio = taLineH / preLineH;
      if (Math.abs(lineRatio - 1) > 0.02 && lineRatio > 0.5 && lineRatio < 2) {
        nextLineH = Number((targetLineHeightPx * lineRatio).toFixed(2));
      } else if (Math.abs(taLineH - targetLineHeightPx) > 0.4) {
        nextLineH = Number(taLineH.toFixed(2));
      }
    }

    setCalibrated((prev) => {
      if (
        prev &&
        Math.abs(prev.fontSizePx - nextFontSize) < 0.1 &&
        Math.abs(prev.lineHeightPx - nextLineH) < 0.1
      ) {
        return prev;
      }
      return { fontSizePx: nextFontSize, lineHeightPx: nextLineH };
    });
  }, [fontSize, targetLineHeightPx]);

  useLayoutEffect(() => {
    calibrateMetrics();
    const onResize = () => calibrateMetrics();
    window.addEventListener('resize', onResize);
    if (document.fonts && document.fonts.ready) {
      void document.fonts.ready.then(calibrateMetrics);
    }
    return () => window.removeEventListener('resize', onResize);
  }, [calibrateMetrics, fontFamily, tabSize]);

  const matches = useMemo(() => {
    if (!findQuery) return [];
    const lowerCode = code.toLowerCase();
    const lowerQ = findQuery.toLowerCase();
    const result: number[] = [];
    let pos = 0;
    while (pos <= lowerCode.length - lowerQ.length) {
      const idx = lowerCode.indexOf(lowerQ, pos);
      if (idx === -1) break;
      result.push(idx);
      pos = idx + Math.max(1, lowerQ.length);
    }
    return result;
  }, [code, findQuery]);

  useEffect(() => {
    if (findOpen || replaceOpen) {
      setTimeout(() => findInputRef.current?.focus(), 20);
    }
  }, [findOpen, replaceOpen]);

  useEffect(() => {
    setMatchIndex(0);
  }, [findQuery]);

  // GPU transform scroll sync never clamps at bottom/right scroll edges like scrollTop assignment
  const syncScroll = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const tx = -ta.scrollLeft;
    const ty = -ta.scrollTop;
    if (highlightInnerRef.current) {
      highlightInnerRef.current.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
    }
    if (gutterInnerRef.current) {
      gutterInnerRef.current.style.transform = `translate3d(0, ${ty}px, 0)`;
    }
  }, [textareaRef]);

  useLayoutEffect(() => {
    syncScroll();
  }, [code, fontSize, lineSpacing, tabSize, fontFamily, showLineNumbers, activeLine, errorLine, syncScroll]);

  const jumpToMatch = (idx: number) => {
    if (matches.length === 0) return;
    const wrapped = ((idx % matches.length) + matches.length) % matches.length;
    setMatchIndex(wrapped);
    const ta = textareaRef.current;
    if (!ta) return;
    const start = matches[wrapped];
    ta.focus();
    ta.setSelectionRange(start, start + findQuery.length);
    const lineBefore = code.slice(0, start).split('\n').length;
    ta.scrollTop = Math.max(0, (lineBefore - 3) * lineHeightPx);
    syncScroll();
  };

  useEffect(() => {
    if (!findNavCommand || findNavCommand.seq === lastNavSeqRef.current) return;
    lastNavSeqRef.current = findNavCommand.seq;
    if (!findQuery) return;
    jumpToMatch(findNavCommand.dir === 'next' ? matchIndex + 1 : matchIndex - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findNavCommand]);

  const handleReplaceOne = () => {
    if (!findQuery || matches.length === 0) return;
    const safeIdx = matchIndex % matches.length;
    const start = matches[safeIdx];
    const nextCode =
      code.slice(0, start) + replaceQuery + code.slice(start + findQuery.length);
    onChange(nextCode);
    requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (ta) {
        ta.focus();
        ta.setSelectionRange(start, start + replaceQuery.length);
      }
    });
  };

  const handleReplaceAll = () => {
    if (!findQuery || matches.length === 0) return;
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'gi');
    onChange(code.replace(regex, replaceQuery));
  };

  useEffect(() => {
    if (activeLine === null) return;
    const ta = textareaRef.current;
    if (!ta) return;
    const top = PAD_TOP + (activeLine - 1) * lineHeightPx;
    const bottom = top + lineHeightPx;
    const viewTop = ta.scrollTop;
    const viewBottom = viewTop + ta.clientHeight;
    if (top < viewTop + 10) {
      ta.scrollTop = Math.max(0, top - 18);
      syncScroll();
    } else if (bottom > viewBottom - 10) {
      ta.scrollTop = Math.max(0, bottom - ta.clientHeight + 22);
      syncScroll();
    }
  }, [activeLine, lineHeightPx, syncScroll, textareaRef]);

  const reportCursor = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    const pos = ta.selectionStart ?? 0;
    const before = code.slice(0, pos);
    const split = before.split('\n');
    onCursorChange(split.length, split[split.length - 1].length + 1);
    onWordChange?.(getWordAt(code, pos));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    if (e.key === 'Tab') {
      e.preventDefault();
      const spaces = ' '.repeat(tabSize);
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const next = code.slice(0, start) + spaces + code.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + spaces.length;
        reportCursor();
        syncScroll();
      });
      return;
    }

    // Overwrite mode (INS/OVR) for single printable characters
    if (
      overwriteMode &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      e.key.length === 1
    ) {
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      if (start === end && start < code.length && code[start] !== '\n') {
        e.preventDefault();
        const next = code.slice(0, start) + e.key + code.slice(start + 1);
        onChange(next);
        requestAnimationFrame(() => {
          ta.selectionStart = ta.selectionEnd = start + 1;
          reportCursor();
          syncScroll();
        });
      }
    }
  };

  return (
    <div
      className="flex flex-col flex-1 min-h-0 overflow-hidden"
      style={{ backgroundColor: theme.editorBg, color: theme.text }}
    >
      {/* Inline Find Bar (Ctrl+F) */}
      {(findOpen || replaceOpen) && (
        <div
          className="shrink-0 border-b px-1.5 py-1 flex flex-col gap-1 text-[11px]"
          style={{
            backgroundColor: theme.barBg,
            borderColor: theme.barBorder,
            color: theme.text,
          }}
        >
          <div className="flex items-center gap-1 h-[20px]">
            <input
              ref={findInputRef}
              type="text"
              value={findQuery}
              onChange={(e) => setFindQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  jumpToMatch(e.shiftKey ? matchIndex - 1 : matchIndex + 1);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  onCloseFind();
                  onCloseReplace();
                }
              }}
              placeholder="Find in script..."
              className="flex-1 min-w-0 h-[19px] px-1.5 border rounded-[2px] outline-none text-[11px]"
              style={{
                backgroundColor: theme.editorBg,
                borderColor: theme.divider,
                color: theme.text,
              }}
            />
            <span
              className="text-[10px] kturtle-mono shrink-0 px-0.5"
              style={{ color: theme.mutedText }}
            >
              {matches.length === 0 ? '0/0' : `${matchIndex + 1}/${matches.length}`}
            </span>
            <button
              type="button"
              onClick={() => jumpToMatch(matchIndex - 1)}
              disabled={matches.length === 0}
              className="h-[19px] w-[19px] flex items-center justify-center rounded-[2px] hover:opacity-80 disabled:opacity-40"
              style={{ color: theme.text }}
              title="Previous match"
            >
              <ChevronUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => jumpToMatch(matchIndex + 1)}
              disabled={matches.length === 0}
              className="h-[19px] w-[19px] flex items-center justify-center rounded-[2px] hover:opacity-80 disabled:opacity-40"
              style={{ color: theme.text }}
              title="Next match"
            >
              <ChevronDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                onCloseFind();
                onCloseReplace();
              }}
              className="h-[19px] w-[19px] flex items-center justify-center rounded-[2px] hover:opacity-80"
              style={{ color: theme.text }}
              title="Close Find"
            >
              <X className="w-3 h-3" />
            </button>
          </div>

          {replaceOpen && (
            <div className="flex items-center gap-1 h-[20px]">
              <input
                type="text"
                value={replaceQuery}
                onChange={(e) => setReplaceQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleReplaceOne();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    onCloseReplace();
                  }
                }}
                placeholder="Replace with..."
                className="flex-1 min-w-0 h-[19px] px-1.5 border rounded-[2px] outline-none text-[11px]"
                style={{
                  backgroundColor: theme.editorBg,
                  borderColor: theme.divider,
                  color: theme.text,
                }}
              />
              <button
                type="button"
                onClick={handleReplaceOne}
                disabled={matches.length === 0}
                className="h-[19px] px-1.5 rounded-[2px] border text-[10.5px] disabled:opacity-40"
                style={{
                  backgroundColor: theme.buttonBg,
                  borderColor: theme.divider,
                  color: theme.text,
                }}
              >
                Replace
              </button>
              <button
                type="button"
                onClick={handleReplaceAll}
                disabled={matches.length === 0}
                className="h-[19px] px-1.5 rounded-[2px] border text-[10.5px] disabled:opacity-40"
                style={{
                  backgroundColor: theme.buttonBg,
                  borderColor: theme.divider,
                  color: theme.text,
                }}
              >
                All
              </button>
            </div>
          )}
        </div>
      )}

      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {showLineNumbers && (
          <div
            className="shrink-0 border-r overflow-hidden select-none"
            style={{
              width: `${gutterWidthPx}px`,
              backgroundColor: theme.gutterBg,
              borderColor: theme.barBorder,
              color: theme.gutterText,
            }}
          >
            <div
              ref={gutterInnerRef}
              style={{
                paddingTop: `${PAD_TOP}px`,
                paddingBottom: `${PAD_BOTTOM}px`,
                fontFamily: resolvedFont,
                fontSize: `${gutterFontSize}px`,
                lineHeight: `${lineHeightPx}px`,
                willChange: 'transform',
              }}
            >
              {lines.map((_, idx) => {
                const lineNo = idx + 1;
                const isExec = activeLine === lineNo;
                const isErr = errorLine === lineNo;
                return (
                  <div
                    key={lineNo}
                    className="text-right pr-1.5"
                    style={{
                      height: `${lineHeightPx}px`,
                      lineHeight: `${lineHeightPx}px`,
                      overflow: 'hidden',
                      backgroundColor: isErr
                        ? theme.errGutterBg
                        : isExec
                        ? theme.execGutterBg
                        : undefined,
                      color: isErr
                        ? theme.errGutterText
                        : isExec
                        ? theme.execGutterText
                        : undefined,
                    }}
                  >
                    {lineNo}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="relative flex-1 min-w-0 min-h-0 overflow-hidden">
          {/* Hidden measurement probes to keep <pre> locked 1:1 with <textarea> on all mobile WebViews */}
          <div
            aria-hidden="true"
            style={{
              position: 'fixed',
              left: '-9999px',
              top: '-9999px',
              visibility: 'hidden',
              pointerEvents: 'none',
              width: '100px',
              height: '100px',
              overflow: 'hidden',
            }}
          >
            <textarea
              ref={probeTaRef}
              readOnly
              tabIndex={-1}
              wrap="off"
              rows={1}
              defaultValue={'MMMMMMMMMMMMMMMMMMMM\nM\nM\nM\nM\nM\nM\nM\nM\nM'}
              style={{
                ...baseTextMetrics,
                padding: 0,
                width: '1px',
                height: '1px',
                overflow: 'hidden',
                resize: 'none',
                display: 'block',
                WebkitAppearance: 'none',
                appearance: 'none',
              }}
            />
            <pre
              ref={probePreRef}
              style={{
                ...baseTextMetrics,
                padding: 0,
                width: '1px',
                height: '1px',
                overflow: 'hidden',
                display: 'block',
              }}
            >
              {'MMMMMMMMMMMMMMMMMMMM\nM\nM\nM\nM\nM\nM\nM\nM\nM'}
            </pre>
          </div>

          {/* Highlight <pre> translated by exact -scrollLeft / -scrollTop (zero drift) */}
          <div
            aria-hidden="true"
            className="absolute inset-0 overflow-hidden pointer-events-none"
          >
            <pre
              ref={highlightInnerRef}
              style={{
                ...overlayTextMetrics,
                minWidth: '100%',
                width: 'max-content',
                willChange: 'transform',
              }}
            >
              {lines.map((lineText, idx) => {
                const lineNo = idx + 1;
                const isExec = activeLine === lineNo;
                const isErr = errorLine === lineNo;
                const tokens = syntaxHighlight ? highlightLineTokens(lineText) : null;
                return (
                  <div
                    key={lineNo}
                    style={{
                      height: `${lineHeightPx}px`,
                      lineHeight: `${lineHeightPx}px`,
                      overflow: 'hidden',
                      marginLeft: `-${PAD_X}px`,
                      marginRight: `-${PAD_X}px`,
                      paddingLeft: `${PAD_X}px`,
                      paddingRight: `${PAD_X}px`,
                      backgroundColor: isErr
                        ? theme.errLineBg
                        : isExec
                        ? theme.execLineBg
                        : undefined,
                    }}
                  >
                    {tokens ? (
                      tokens.length === 0 ? (
                        '\u200b'
                      ) : (
                        tokens.map((tok, tIdx) => (
                          <span
                            key={tIdx}
                            style={{
                              color: tokenColorHex(tok, theme),
                              fontWeight: 400,
                              fontStyle: 'normal',
                              lineHeight: 'inherit',
                              textDecoration: tok.type === 'error' ? 'underline wavy #ef4444' : undefined,
                            }}
                          >
                            {tok.value}
                          </span>
                        ))
                      )
                    ) : (
                      <span style={{ color: theme.tokens.plain }}>
                        {lineText || '\u200b'}
                      </span>
                    )}
                  </div>
                );
              })}
            </pre>
          </div>

          <textarea
            ref={textareaRef}
            value={code}
            wrap="off"
            onChange={(e) => {
              onChange(e.target.value);
              syncScroll();
              requestAnimationFrame(() => {
                reportCursor();
                syncScroll();
              });
            }}
            onInput={syncScroll}
            onScroll={syncScroll}
            onClick={reportCursor}
            onKeyUp={reportCursor}
            onSelect={reportCursor}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            inputMode="text"
            enterKeyHint="enter"
            data-editor="true"
            style={{
              ...baseTextMetrics,
              color: 'transparent',
              WebkitTextFillColor: 'transparent',
              caretColor: theme.caret,
              WebkitAppearance: 'none',
              appearance: 'none',
            }}
            className="relative z-10 w-full h-full resize-none border-0 outline-none bg-transparent overflow-auto breeze-scroll block"
            aria-label="Kturtle code editor"
          />
        </div>
      </div>
    </div>
  );
};
