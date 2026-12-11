'use client';

import { useMemo } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { python } from '@codemirror/lang-python';
import { vscodeDark, vscodeLight } from '@uiw/codemirror-theme-vscode';
import { EditorView } from '@codemirror/view';
import { PYTHON_CODE_EDITOR_HEIGHT } from '@/components/live-bots/pythonCodeEditorConfig';
import { useThemeAppearance } from '@/providers/ThemeAppearanceProvider';

const editorTheme = EditorView.theme({
  '&': {
    fontSize: '13px',
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  },
  '.cm-scroller': {
    lineHeight: '1.55',
    overflow: 'auto',
  },
  '&.cm-focused': {
    outline: 'none',
  },
});

type Props = {
  value: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  height?: string;
  'aria-label'?: string;
};

export function PythonCodeEditor({
  value,
  onChange,
  readOnly = false,
  height = PYTHON_CODE_EDITOR_HEIGHT,
  'aria-label': ariaLabel,
}: Props) {
  const { appearance } = useThemeAppearance();
  const theme = appearance === 'dark' ? vscodeDark : vscodeLight;

  const extensions = useMemo(
    () => [
      python(),
      editorTheme,
      EditorView.lineWrapping,
      ...(readOnly ? [EditorView.editable.of(false)] : []),
    ],
    [readOnly]
  );

  return (
    <CodeMirror
      value={value}
      height={height}
      theme={theme}
      extensions={extensions}
      onChange={readOnly ? undefined : (v) => onChange?.(v)}
      basicSetup={{
        lineNumbers: true,
        foldGutter: true,
        highlightActiveLine: !readOnly,
        highlightActiveLineGutter: !readOnly,
        indentOnInput: true,
        bracketMatching: true,
        closeBrackets: true,
        autocompletion: false,
      }}
      aria-label={ariaLabel}
      style={{
        width: '100%',
        border: '1px solid var(--gray-a5)',
        borderRadius: 'var(--radius-2)',
        overflow: 'hidden',
        background: 'var(--gray-a2)',
      }}
    />
  );
}
