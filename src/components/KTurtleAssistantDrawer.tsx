import React, { useEffect, useRef, useState } from 'react';
import { Send, Trash2, X } from 'lucide-react';
import { AssistantMessage } from '../kturtle/assistant';
import { KTurtleTheme } from '../kturtle/themes';
import { AssistantMarkdown } from './AssistantMarkdown';

interface KTurtleAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  messages: AssistantMessage[];
  loading: boolean;
  onSend: (text: string) => void;
  onClear: () => void;
  theme: KTurtleTheme;
}

export const KTurtleAssistantDrawer: React.FC<KTurtleAssistantDrawerProps> = ({
  open,
  onClose,
  messages,
  loading,
  onSend,
  onClear,
  theme,
}) => {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [open, messages, loading]);

  if (!open) return null;

  const submit = () => {
    const trimmed = draft.trim();
    if (!trimmed || loading) return;
    setDraft('');
    onSend(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-[9400] bg-black/25 backdrop-blur-[1px] flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[340px] h-full flex flex-col border-l shadow-2xl"
        style={{
          backgroundColor: theme.editorBg,
          borderColor: theme.border,
          color: theme.text,
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Assistant"
      >
        {/* Header */}
        <div
          className="min-h-[34px] py-1 shrink-0 px-2.5 border-b flex items-center justify-between text-[12px]"
          style={{
            backgroundColor: theme.barBg,
            borderColor: theme.barBorder,
          }}
        >
          <span className="font-medium">Assistant</span>
          <div className="flex items-center gap-0.5">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                className="h-[24px] w-[24px] flex items-center justify-center rounded-[2px] hover:opacity-80"
                style={{ color: theme.mutedText }}
                title="Clear history"
                aria-label="Clear history"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-[24px] w-[24px] flex items-center justify-center rounded-[2px] hover:opacity-80"
              style={{ color: theme.mutedText }}
              title="Close"
              aria-label="Close"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div
          ref={listRef}
          className="flex-1 min-h-0 overflow-y-auto breeze-scroll p-2.5 space-y-2 text-[12px]"
        >
          {messages.length === 0 ? (
            <div
              className="h-full flex items-center justify-center text-center px-4 text-[11.5px]"
              style={{ color: theme.mutedText }}
            >
              Ask to write, explain, fix, save, or run a script.
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`rounded-[6px] px-2.5 py-1.5 border ${
                      isUser
                        ? 'max-w-[88%] whitespace-pre-wrap break-words leading-[1.42]'
                        : 'max-w-[94%] min-w-0 break-words leading-[1.45]'
                    }`}
                    style={
                      isUser
                        ? {
                            backgroundColor: theme.accentSoft,
                            borderColor: theme.accentBorder,
                            color: theme.text,
                          }
                        : {
                            backgroundColor: theme.barBg,
                            borderColor: theme.barBorder,
                            color: theme.text,
                          }
                    }
                  >
                    {isUser ? msg.text : <AssistantMarkdown text={msg.text} theme={theme} />}
                  </div>
                  {msg.actions && msg.actions.length > 0 && (
                    <div
                      className="mt-1 flex flex-wrap gap-1 px-0.5 text-[10px]"
                      style={{ color: theme.accentText }}
                    >
                      {msg.actions.map((label, i) => (
                        <span key={i} className="opacity-90">
                          • {label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {loading && (
            <div className="flex items-start">
              <div
                className="rounded-[6px] px-2.5 py-1.5 border text-[11.5px]"
                style={{
                  backgroundColor: theme.barBg,
                  borderColor: theme.barBorder,
                  color: theme.mutedText,
                }}
              >
                Thinking…
              </div>
            </div>
          )}
        </div>

        {/* Input */}
        <div
          className="shrink-0 p-2 border-t flex items-end gap-1.5"
          style={{
            backgroundColor: theme.barBg,
            borderColor: theme.barBorder,
          }}
        >
          <textarea
            ref={inputRef}
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder="Message…"
            className="flex-1 min-h-[30px] max-h-[96px] resize-none px-2 py-1.5 text-[12px] border rounded-[3px] outline-none breeze-scroll"
            style={{
              backgroundColor: theme.editorBg,
              borderColor: theme.divider,
              color: theme.text,
            }}
          />
          <button
            type="button"
            onClick={submit}
            disabled={!draft.trim() || loading}
            className="h-[30px] w-[30px] shrink-0 flex items-center justify-center rounded-[3px] text-white disabled:opacity-40"
            style={{ backgroundColor: theme.accent }}
            title="Send"
            aria-label="Send"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
