import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { highlightLineTokens, Token } from '../kturtle/engine';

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
  darkMode?: boolean;
}

const LINE_HEIGHT = 17;

// Official KDE KTurtle 26.12.0 highlighter.cpp palette (Light + Breeze Dark)
function tokenColor(token: Token, darkMode: boolean): string {
  if (darkMode) {
    switch (token.type) {
      case 'keyword':
        if (['and', 'or', 'not'].includes(token.value.toLowerCase())) {
          return 'text-[#e07ee0] font-semibold';
        }
        return 'text-[#f0f3f5] font-semibold';
      case 'command':
        return 'text-[#6cb6ff]';
      case 'number':
      case 'boolean':
        return 'text-[#f6a168]';
      case 'string':
        return 'text-[#f47c7c]';
      case 'variable':
        return 'text-[#c995ff] font-semibold';
      case 'comment':
        return 'text-[#7f8c8d] italic';
      case 'operator':
        if (['==', '!=', '<', '>', '<=', '>='].includes(token.value)) {
          return 'text-[#89a5ff] font-semibold';
        }
        if (token.value === '=') {
          return 'text-[#eff0f1] font-semibold';
        }
        return 'text-[#b6bec4] font-semibold';
      case 'punctuation':
        if (token.value === '{' || token.value === '}') {
          return 'text-[#68d391] font-semibold';
        }
        return 'text-[#cfd4d8]';
      default:
        return 'text-[#eff0f1]';
    }
  }

  switch (token.type) {
    case 'keyword':
      if (['and', 'or', 'not'].includes(token.value.toLowerCase())) {
        return 'text-[#b400b4] font-semibold';
      }
      return 'text-[#111111] font-semibold';
    case 'command':
      return 'text-[#00008b]';
    case 'number':
    case 'boolean':
      return 'text-[#8b0000]';
    case 'string':
      return 'text-[#c40000]';
    case 'variable':
      return 'text-[#8b008b] font-semibold';
    case 'comment':
      return 'text-[#787d82] italic';
    case 'operator':
      if (['==', '!=', '<', '>', '<=', '>='].includes(token.value)) {
        return 'text-[#4050e8] font-semibold';
      }
      if (token.value === '=') {
        return 'text-[#111111] font-semibold';
      }
      return 'text-[#505559] font-semibold';
    case 'punctuation':
      if (token.value === '{' || token.value === '}') {
        return 'text-[#006400] font-semibold';
      }
      return 'text-[#31363b]';
    default:
      return 'text-[#232629]';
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
  darkMode = false,
}) => {
  const highlightRef = useRef<HTMLDivElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [matchIndex, setMatchIndex] = useState(0);
  const lastNavSeqRef = useRef<number>(0);

  const lines = useMemo(() => code.split('\n'), [code]);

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

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = ta.scrollTop;
      highlightRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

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
    ta.scrollTop = Math.max(0, (lineBefore - 3) * LINE_HEIGHT);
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
    const top = (activeLine - 1) * LINE_HEIGHT;
    const bottom = top + LINE_HEIGHT;
    const viewTop = ta.scrollTop;
    const viewBottom = viewTop + ta.clientHeight;
    if (top < viewTop + 10) {
      ta.scrollTop = Math.max(0, top - 18);
      syncScroll();
    } else if (bottom > viewBottom - 10) {
      ta.scrollTop = Math.max(0, bottom - ta.clientHeight + 22);
      syncScroll();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLine, textareaRef]);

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
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const next = code.slice(0, start) + '  ' + code.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + 2;
        reportCursor();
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
        });
      }
    }
  };

  const barBg = darkMode
    ? 'bg-[#2a2e32] border-[#3d4247] text-[#eff0f1]'
    : 'bg-[#eff0f1] border-[#d4d6d8] text-[#232629]';
  const inputCls = darkMode
    ? 'flex-1 min-w-0 h-[19px] px-1.5 bg-[#1b1e20] border border-[#454b52] focus:border-[#3daee9] rounded-[2px] outline-none text-[11px] text-[#eff0f1] placeholder:text-[#7f8c8d]'
    : 'flex-1 min-w-0 h-[19px] px-1.5 bg-white border border-[#bfc4c8] focus:border-[#3daee9] rounded-[2px] outline-none text-[11px] text-[#232629]';

  return (
    <div
      className={`flex flex-col flex-1 min-h-0 overflow-hidden ${
        darkMode ? 'bg-[#1b1e20]' : 'bg-[#fcfcfc]'
      }`}
    >
      {/* Inline Find Bar (Ctrl+F) */}
      {(findOpen || replaceOpen) && (
        <div className={`shrink-0 border-b px-1.5 py-1 flex flex-col gap-1 text-[11px] ${barBg}`}>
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
              className={inputCls}
            />
            <span
              className={`text-[10px] kturtle-mono shrink-0 px-0.5 ${
                darkMode ? 'text-[#a3abb2]' : 'text-[#5a6066]'
              }`}
            >
              {matches.length === 0 ? '0/0' : `${matchIndex + 1}/${matches.length}`}
            </span>
            <button
              type="button"
              onClick={() => jumpToMatch(matchIndex - 1)}
              disabled={matches.length === 0}
              className="h-[19px] w-[19px] flex items-center justify-center rounded-[2px] hover:bg-[#3daee9]/20 disabled:opacity-40"
              title="Previous match"
            >
              <ChevronUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => jumpToMatch(matchIndex + 1)}
              disabled={matches.length === 0}
              className="h-[19px] w-[19px] flex items-center justify-center rounded-[2px] hover:bg-[#3daee9]/20 disabled:opacity-40"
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
              className="h-[19px] w-[19px] flex items-center justify-center rounded-[2px] hover:bg-[#3daee9]/20"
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
                className={inputCls}
              />
              <button
                type="button"
                onClick={handleReplaceOne}
                disabled={matches.length === 0}
                className={`h-[19px] px-1.5 rounded-[2px] border text-[10.5px] disabled:opacity-40 ${
                  darkMode
                    ? 'bg-[#31363b] border-[#4f565e] hover:border-[#3daee9]'
                    : 'bg-[#fcfcfc] border-[#bfc4c8] hover:border-[#3daee9]'
                }`}
              >
                Replace
              </button>
              <button
                type="button"
                onClick={handleReplaceAll}
                disabled={matches.length === 0}
                className={`h-[19px] px-1.5 rounded-[2px] border text-[10.5px] disabled:opacity-40 ${
                  darkMode
                    ? 'bg-[#31363b] border-[#4f565e] hover:border-[#3daee9]'
                    : 'bg-[#fcfcfc] border-[#bfc4c8] hover:border-[#3daee9]'
                }`}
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
            ref={gutterRef}
            className={`w-7 shrink-0 border-r text-right py-1.5 pr-1 overflow-hidden select-none kturtle-mono text-[10.5px] leading-[17px] ${
              darkMode
                ? 'bg-[#232629] border-[#3d4247] text-[#7f8c8d]'
                : 'bg-[#f0f1f2] border-[#d4d6d8] text-[#7f8c8d]'
            }`}
          >
            {lines.map((_, idx) => {
              const lineNo = idx + 1;
              const isExec = activeLine === lineNo;
              const isErr = errorLine === lineNo;
              return (
                <div
                  key={lineNo}
                  className={
                    isErr
                      ? darkMode
                        ? 'bg-[#5c262b] text-[#ffb3b8] font-semibold -mr-1 pr-1'
                        : 'bg-[#f8d7da] text-[#a80000] font-semibold -mr-1 pr-1'
                      : isExec
                      ? darkMode
                        ? 'bg-[#1c4b6e] text-[#9bd6ff] font-semibold -mr-1 pr-1'
                        : 'bg-[#cfe8fa] text-[#1d5b85] font-semibold -mr-1 pr-1'
                      : ''
                  }
                >
                  {lineNo}
                </div>
              );
            })}
          </div>
        )}

        <div className="relative flex-1 min-w-0 min-h-0 overflow-hidden">
          <div
            ref={highlightRef}
            aria-hidden="true"
            className="absolute inset-0 py-1.5 px-2 overflow-hidden whitespace-pre kturtle-mono text-[11.5px] leading-[17px] pointer-events-none"
          >
            {lines.map((lineText, idx) => {
              const lineNo = idx + 1;
              const isExec = activeLine === lineNo;
              const isErr = errorLine === lineNo;
              const tokens = syntaxHighlight ? highlightLineTokens(lineText) : null;
              return (
                <div
                  key={lineNo}
                  className={`min-h-[17px] ${
                    isErr
                      ? darkMode
                        ? 'bg-[#4b1f23] -mx-2 px-2'
                        : 'bg-[#fce8e6] -mx-2 px-2'
                      : isExec
                      ? darkMode
                        ? 'bg-[#1c3d57] -mx-2 px-2'
                        : 'bg-[#dff1fd] -mx-2 px-2'
                      : ''
                  }`}
                >
                  {tokens ? (
                    tokens.length === 0 ? (
                      '\u200b'
                    ) : (
                      tokens.map((tok, tIdx) => (
                        <span key={tIdx} className={tokenColor(tok, darkMode)}>
                          {tok.value}
                        </span>
                      ))
                    )
                  ) : (
                    <span className={darkMode ? 'text-[#eff0f1]' : 'text-[#232629]'}>
                      {lineText || '\u200b'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <textarea
            ref={textareaRef}
            value={code}
            onChange={(e) => {
              onChange(e.target.value);
              requestAnimationFrame(reportCursor);
            }}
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
            className={`relative z-10 w-full h-full py-1.5 px-2 resize-none border-0 outline-none bg-transparent text-transparent selection:bg-[#3daee9]/35 selection:text-transparent whitespace-pre overflow-auto breeze-scroll kturtle-mono text-[11.5px] leading-[17px] ${
              darkMode ? 'caret-[#eff0f1]' : 'caret-[#232629]'
            }`}
            aria-label="KTurtle code editor"
          />
        </div>
      </div>
    </div>
  );
};
