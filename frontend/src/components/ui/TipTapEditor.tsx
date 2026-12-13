import React, { useEffect, useRef } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import Table from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'
import Link from '@tiptap/extension-link'
import Image from '@tiptap/extension-image'
import { cn } from '../../lib/utils'

interface TipTapEditorProps {
  content: string
  onChange: (content: string) => void
  placeholder?: string
  className?: string
  editable?: boolean
}

export const TipTapEditor: React.FC<TipTapEditorProps> = ({
  content,
  onChange,
  placeholder = 'Start writing...',
  className,
  editable = true,
}) => {
  const editorRef = useRef<ReturnType<typeof useEditor> | null>(null)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        codeBlock: false,
      }),
      Placeholder.configure({
        placeholder,
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
      Table.configure({
        resizable: true,
      }),
      TableRow,
      TableCell,
      TableHeader,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          class: 'text-accent-gold underline',
        },
      }),
      Image.configure({
        HTMLAttributes: {
          class: 'rounded-lg max-w-full',
        },
      }),
    ],
    content,
    editable,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML())
    },
    editorProps: {
      attributes: {
        class: cn(
          'prose prose-sm max-w-none focus:outline-none min-h-[200px]',
          'prose-headings:font-heading prose-headings:text-text-primary',
          'prose-p:text-text-secondary prose-a:text-accent-gold',
          'prose-code:bg-bg-tertiary prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded',
          'prose-pre:bg-bg-tertiary prose-pre:p-4 prose-pre:rounded-lg',
          'prose-table:border-border-light prose-th:bg-bg-tertiary prose-td:border-border-light',
          className
        ),
      },
    },
  })

  useEffect(() => {
    editorRef.current = editor
    return () => {
      editorRef.current = null
    }
  }, [editor])

  if (!editor) {
    return <div className={cn('min-h-[200px]', className)} />
  }

  return (
    <div className={cn('border border-border-light rounded-lg bg-bg-primary', className)}>
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border-light bg-bg-tertiary">
        <button
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          className="p-1.5 rounded hover:bg-border-light transition-colors"
          title="Heading 1"
        >
          <span className="text-heading-sm font-bold text-text-primary">H1</span>
        </button>
        <button
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          className="p-1.5 rounded hover:bg-border-light transition-colors"
          title="Heading 2"
        >
          <span className="text-body font-semibold text-text-primary">H2</span>
        </button>
        <button
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          className="p-1.5 rounded hover:bg-border-light transition-colors"
          title="Heading 3"
        >
          <span className="text-body-sm font-semibold text-text-primary">H3</span>
        </button>
        <div className="w-px h-6 bg-border-light mx-1" />
        <button
          onClick={() => editor.chain().focus().toggleBold().run()}
          className={cn('p-1.5 rounded hover:bg-border-light transition-colors', editor.isActive('bold') && 'bg-border-light')}
          title="Bold"
        >
          <span className="font-bold text-text-primary">B</span>
        </button>
        <button
          onClick={() => editor.chain().focus().toggleItalic().run()}
          className={cn('p-1.5 rounded hover:bg-border-light transition-colors', editor.isActive('italic') && 'bg-border-light')}
          title="Italic"
        >
          <span className="italic text-text-primary">I</span>
        </button>
        <button
          onClick={() => editor.chain().focus().toggleStrike().run()}
          className={cn('p-1.5 rounded hover:bg-border-light transition-colors', editor.isActive('strike') && 'bg-border-light')}
          title="Strikethrough"
        >
          <span className="line-through text-text-primary">S</span>
        </button>
        <button
          onClick={() => editor.chain().focus().toggleCode().run()}
          className={cn('p-1.5 rounded hover:bg-border-light transition-colors', editor.isActive('code') && 'bg-border-light')}
          title="Inline Code"
        >
          <span className="font-mono text-text-primary">{'</>'}</span>
        </button>
        <div className="w-px h-6 bg-border-light mx-1" />
        <button
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          className={cn('p-1.5 rounded hover:bg-border-light transition-colors', editor.isActive('bulletList') && 'bg-border-light')}
          title="Bullet List"
        >
          <svg className="w-5 h-5 text-text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <button
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          className={cn('p-1.5 rounded hover:bg-border-light transition-colors', editor.isActive('orderedList') && 'bg-border-light')}
          title="Numbered List"
        >
          <svg className="w-5 h-5 text-text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <button
          onClick={() => editor.chain().focus().toggleTaskList().run()}
          className={cn('p-1.5 rounded hover:bg-border-light transition-colors', editor.isActive('taskList') && 'bg-border-light')}
          title="Task List"
        >
          <svg className="w-5 h-5 text-text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
          </svg>
        </button>
        <button
          onClick={() => (editor.chain().focus() as any).addTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
          className="p-1.5 rounded hover:bg-border-light transition-colors"
          title="Insert Table"
        >
          <svg className="w-5 h-5 text-text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M3 14h18m-9-4v8m-7 0v8m0-8h18m-7 0h.01" />
          </svg>
        </button>
        <div className="flex-1" />
        <div className="text-caption text-text-muted px-2">
          {editor.getText().split(/\s+/).filter(Boolean).length} words
        </div>
      </div>
      <EditorContent editor={editor} />
    </div>
  )
}