export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: string[];
  createdAt: number;
}

export type AssistantAction =
  | { type: 'set_code'; code: string }
  | { type: 'fix_and_run'; code: string }
  | { type: 'run'; code?: string }
  | { type: 'save_as'; name: string; code?: string }
  | { type: 'open_project'; name: string }
  | { type: 'reset_canvas' }
  | { type: 'open_canvas' };

export interface AssistantWorkspaceSnapshot {
  filename: string;
  code: string;
  errorLine: number | null;
  errorMessage: string | null;
  savedProjects: string[];
  canvasWidth: number;
  canvasHeight: number;
  turtleX: number;
  turtleY: number;
  direction: number;
  penDown: boolean;
}

const CHAT_STORAGE_KEY = 'kturtle_assistant_history_v1';
const MAX_HISTORY_ITEMS = 60;

export function loadChatHistory(): AssistantMessage[] {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is AssistantMessage =>
          m &&
          typeof m.id === 'string' &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.text === 'string' &&
          typeof m.createdAt === 'number'
      )
      .slice(-MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function saveChatHistory(messages: AssistantMessage[]): void {
  try {
    localStorage.setItem(
      CHAT_STORAGE_KEY,
      JSON.stringify(messages.slice(-MAX_HISTORY_ITEMS))
    );
  } catch {
    // Storage quota full or unavailable
  }
}

export function clearChatHistory(): void {
  try {
    localStorage.removeItem(CHAT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function validateAction(raw: unknown): AssistantAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const type = obj.type;

  if (type === 'set_code' && typeof obj.code === 'string') {
    return { type: 'set_code', code: obj.code };
  }
  if (type === 'fix_and_run' && typeof obj.code === 'string') {
    return { type: 'fix_and_run', code: obj.code };
  }
  if (type === 'run') {
    return {
      type: 'run',
      code: typeof obj.code === 'string' && obj.code.trim() ? obj.code : undefined,
    };
  }
  if (type === 'save_as' && typeof obj.name === 'string' && obj.name.trim()) {
    return {
      type: 'save_as',
      name: obj.name.trim().slice(0, 80),
      code: typeof obj.code === 'string' && obj.code.trim() ? obj.code : undefined,
    };
  }
  if (type === 'open_project' && typeof obj.name === 'string' && obj.name.trim()) {
    return { type: 'open_project', name: obj.name.trim().slice(0, 80) };
  }
  if (type === 'reset_canvas') {
    return { type: 'reset_canvas' };
  }
  if (type === 'open_canvas') {
    return { type: 'open_canvas' };
  }
  return null;
}

export function parseAssistantReply(raw: string): {
  displayText: string;
  actions: AssistantAction[];
} {
  const actions: AssistantAction[] = [];
  const blockRegex = /```kturtle-action\s*([\s\S]*?)```/gi;

  const stripped = raw
    .replace(blockRegex, (_match, body: string) => {
      try {
        const parsed = JSON.parse(body.trim());
        if (Array.isArray(parsed)) {
          for (const entry of parsed) {
            const act = validateAction(entry);
            if (act) actions.push(act);
          }
        } else {
          const act = validateAction(parsed);
          if (act) actions.push(act);
        }
      } catch {
        // Ignore malformed action JSON cleanly
      }
      return '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    displayText: stripped || (actions.length > 0 ? 'Done.' : 'Couldn’t generate a reply for that.'),
    actions,
  };
}

interface NativeAssistantBridge {
  chat: (options: {
    messages: { role: 'user' | 'assistant'; content: string }[];
    workspace: AssistantWorkspaceSnapshot;
  }) => Promise<{ reply?: unknown }>;
}

function getNativeAssistant(): NativeAssistantBridge | null {
  try {
    const cap = (
      window as unknown as {
        Capacitor?: {
          isNativePlatform?: () => boolean;
          Plugins?: { KturtleAssistant?: NativeAssistantBridge };
        };
      }
    ).Capacitor;
    if (cap?.isNativePlatform?.() && typeof cap.Plugins?.KturtleAssistant?.chat === 'function') {
      return cap.Plugins.KturtleAssistant;
    }
  } catch {
    // Ignore bridge detection errors
  }
  return null;
}

export async function sendAssistantMessage(
  history: AssistantMessage[],
  workspace: AssistantWorkspaceSnapshot
): Promise<string> {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';
  const payload = {
    messages: history.slice(-16).map((m) => ({ role: m.role, content: m.text })),
    workspace,
  };

  // On Android APK without a configured remote backend URL, use the native BuildConfig bridge
  if (!baseUrl) {
    const nativeAssistant = getNativeAssistant();
    if (nativeAssistant) {
      try {
        const data = await nativeAssistant.chat(payload);
        if (data && typeof data.reply === 'string' && data.reply.trim()) {
          return data.reply;
        }
        return 'Couldn’t get a response right now. Please try again in a moment.';
      } catch {
        return 'Couldn’t reach the assistant right now. Please try again in a moment.';
      }
    }
  }

  const endpoint = `${baseUrl}/api/chat`;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = (await res.json().catch(() => null)) as { reply?: unknown } | null;
    if (data && typeof data.reply === 'string' && data.reply.trim()) {
      return data.reply;
    }

    return 'Couldn’t reach the assistant right now. Please try again in a moment.';
  } catch {
    return 'Couldn’t reach the assistant right now. Please try again in a moment.';
  }
}
