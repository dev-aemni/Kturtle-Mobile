import React, { useRef } from 'react';
import { KTurtleWorkspace } from './components/KTurtleWorkspace';

export default function App() {
  const editorTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const consoleInputRef = useRef<HTMLInputElement | null>(null);
  const askInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="w-screen h-[100dvh] overflow-hidden bg-[#eff0f1]">
      <KTurtleWorkspace
        editorTextareaRef={editorTextareaRef}
        consoleInputRef={consoleInputRef}
        askInputRef={askInputRef}
      />
    </div>
  );
}
