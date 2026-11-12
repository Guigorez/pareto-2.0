'use client'
import { Input } from "@/components/ui/input"

import React, { useState, useEffect, useRef } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import Underline from '@tiptap/extension-underline'
import Link from '@tiptap/extension-link'
import Image from '@tiptap/extension-image'
import { Pencil, Check } from 'lucide-react'
import { BareButton, Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuGroup,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

interface ProductDescriptionEditorProps {
  initialContent: string
  onSave: (newContent: string) => Promise<void> | void
  isSaving?: boolean
}

export function ProductDescriptionEditor({
  initialContent,
  onSave,
  isSaving = false,
}: ProductDescriptionEditorProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [content, setContent] = useState(initialContent || '')
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setContent(initialContent || '')
  }, [initialContent])

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder: 'Adicione uma descrição detalhada do produto...',
      }),
      Underline,
      Link.configure({
        openOnClick: false,
        autolink: true,
      }),
      Image,
    ],
    content: content,
    editorProps: {
      attributes: {
        style: 'flex: 1; outline: none; padding: 12px 16px; font-size: 13px; min-height: 110px;',
        class: 'tiptap-editor text-foreground'
      }
    },
    onUpdate: ({ editor }) => {
      setContent(editor.getHTML())
    },
  })

  // Sync editor content when content changes externally
  useEffect(() => {
    if (editor && editor.getHTML() !== content) {
      editor.commands.setContent(content)
    }
  }, [content, editor])

  const setLink = () => {
    const previousUrl = editor?.getAttributes('link').href
    const url = window.prompt('URL do link:', previousUrl)

    if (url === null) return
    if (url === '') {
      editor?.chain().focus().extendMarkRange('link').unsetLink().run()
      return
    }

    editor?.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''

    const reader = new FileReader()
    reader.onload = (event) => {
      const base64 = event.target?.result as string
      if (base64) {
        editor?.chain().focus().setImage({ src: base64 }).run()
      }
    }
    reader.readAsDataURL(file)
  }

  const triggerFileUpload = () => {
    fileInputRef.current?.click()
  }

  const handleSave = async () => {
    const html = editor?.getHTML() || content
    await onSave(html)
    setIsEditing(false)
  }

  const handleCancel = () => {
    setContent(initialContent || '')
    editor?.commands.setContent(initialContent || '')
    setIsEditing(false)
  }

  return (
    <div className="flex-1 flex flex-col justify-start">
      <style>{`
        .tiptap-editor p {
          margin-bottom: 0.5rem;
        }
        .tiptap-editor h1 { font-family: var(--font-display); font-size: 1.5rem; font-weight: 600; letter-spacing: -0.025em; margin: 0.75rem 0 0.25rem 0; }
        .tiptap-editor h2 { font-family: var(--font-display); font-size: 1.25rem; font-weight: 600; letter-spacing: -0.025em; margin: 0.65rem 0 0.25rem 0; }
        .tiptap-editor h3 { font-family: var(--font-display); font-size: 1.1rem; font-weight: 600; letter-spacing: -0.025em; margin: 0.5rem 0 0.25rem 0; }
        .tiptap-editor ul { list-style-type: disc; padding-left: 1.25rem; margin: 0.5rem 0; }
        .tiptap-editor ol { list-style-type: decimal; padding-left: 1.25rem; margin: 0.5rem 0; }
        .tiptap-editor blockquote { border-left: 3px solid var(--border); padding-left: 0.75rem; color: var(--muted-foreground); font-style: italic; margin: 0.5rem 0; }
        .tiptap-editor code { background-color: var(--muted); padding: 0.15rem 0.3rem; border-radius: 0.25rem; font-family: var(--font-mono); font-size: 0.85em; }
        .tiptap-editor pre { background-color: var(--muted); padding: 0.6rem 0.8rem; border-radius: 0.375rem; font-family: var(--font-mono); font-size: 0.85em; overflow-x: auto; margin: 0.5rem 0; }
        .toolbar-btn {
          background-color: transparent !important;
          color: var(--muted-foreground) !important;
          border: none !important;
          cursor: pointer !important;
          padding: 3px 6px !important;
          border-radius: 6px !important;
          transition: all 0.1s !important;
          font-size: 13px;
        }
        .toolbar-btn:hover {
          background-color: var(--muted) !important;
          color: var(--foreground) !important;
        }
        .toolbar-btn.is-active, .toolbar-btn[data-state="open"] {
          background-color: rgba(99, 102, 241, 0.12) !important;
          color: #4f46e5 !important;
        }
        .dark .toolbar-btn.is-active, .dark .toolbar-btn[data-state="open"] {
          background-color: rgba(99, 102, 241, 0.2) !important;
          color: #818cf8 !important;
        }
        .tiptap-rendered p { margin-bottom: 0.5rem; }
        .tiptap-rendered p:last-child { margin-bottom: 0; }
        .tiptap-rendered ul { list-style-type: disc; padding-left: 1.25rem; margin: 0.5rem 0; }
        .tiptap-rendered ol { list-style-type: decimal; padding-left: 1.25rem; margin: 0.5rem 0; }
        .tiptap-rendered h1 { font-family: var(--font-display); font-size: 1.35rem; font-weight: 600; letter-spacing: -0.025em; margin: 0.5rem 0 0.25rem 0; }
        .tiptap-rendered h2 { font-family: var(--font-display); font-size: 1.2rem; font-weight: 600; letter-spacing: -0.025em; margin: 0.4rem 0 0.25rem 0; }
        .tiptap-rendered h3 { font-family: var(--font-display); font-size: 1.05rem; font-weight: 600; letter-spacing: -0.025em; margin: 0.35rem 0 0.25rem 0; }
        .tiptap-rendered blockquote { border-left: 3px solid var(--border); padding-left: 0.75rem; color: var(--muted-foreground); font-style: italic; margin: 0.5rem 0; }
        .tiptap-rendered code { background-color: var(--muted); padding: 0.15rem 0.3rem; border-radius: 0.25rem; font-family: var(--font-mono); font-size: 0.85em; }
        .tiptap-rendered pre { background-color: var(--muted); padding: 0.6rem 0.8rem; border-radius: 0.375rem; font-family: var(--font-mono); font-size: 0.85em; overflow-x: auto; margin: 0.5rem 0; }
      `}</style>

      {/* Header with Title and discreet Edit Pencil */}
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-xs font-semibold text-foreground">Descrição</h4>
        {!isEditing && (
          <BareButton
            type="button"
            onClick={() => setIsEditing(true)}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors flex items-center gap-1 text-[11px] cursor-pointer group"
            title="Editar descrição com formatação"
          >
            <Pencil className="w-3 h-3 group-hover:scale-110 transition-transform text-muted-foreground group-hover:text-foreground" />
            <span className="text-[11px] font-medium text-muted-foreground group-hover:text-foreground">Editar</span>
          </BareButton>
        )}
      </div>

      {/* Content Mode vs Editor Mode */}
      {!isEditing ? (
        <div className="text-xs leading-relaxed text-muted-foreground">
          {initialContent && initialContent.trim() && initialContent !== '<p></p>' ? (
            <div 
              className="tiptap-rendered text-foreground/90"
              dangerouslySetInnerHTML={{ __html: initialContent }}
            />
          ) : (
            <p className="text-muted-foreground/80 italic flex items-center gap-1.5 py-1">
              Nenhuma descrição informada. Clique em Editar para adicionar.
            </p>
          )}
        </div>
      ) : (
        /* Rich Text Editor used by the assistance workspace */
        <div className="space-y-2.5 animate-in fade-in duration-200">
          <div className="border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl min-h-[140px] flex flex-col bg-white dark:bg-[#18181b] overflow-hidden">
            {/* Toolbar */}
            <div className="flex items-center justify-between bg-zinc-50/50 dark:bg-zinc-900/30 px-3 py-1.5 border-b border-zinc-200/80 dark:border-zinc-800/80 text-foreground">
              <div className="flex items-center gap-2 flex-wrap">
                
                {/* Tt Dropdown */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <BareButton type="button" className={`toolbar-btn flex items-center gap-1 ${editor?.isActive('heading') ? 'is-active' : ''}`}>
                      <span className="font-semibold text-xs">Tt</span>
                      <svg className="w-3 h-3 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M19 9l-7 7-7-7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>
                    </BareButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-52">
                    <DropdownMenuItem onClick={() => editor?.chain().focus().setParagraph().run()} className="justify-between">
                      <span>Texto normal</span>
                      <DropdownMenuShortcut>Ctrl+Alt+0</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()} className="justify-between font-bold">
                      <span>Título 1</span>
                      <DropdownMenuShortcut>Ctrl+Alt+1</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()} className="justify-between font-semibold">
                      <span>Título 2</span>
                      <DropdownMenuShortcut>Ctrl+Alt+2</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()} className="justify-between font-medium">
                      <span>Título 3</span>
                      <DropdownMenuShortcut>Ctrl+Alt+3</DropdownMenuShortcut>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <div className="h-4 w-px bg-zinc-200/80 dark:bg-zinc-800/80 mx-0.5" />

                {/* Bold & Italic */}
                <BareButton type="button" onClick={() => editor?.chain().focus().toggleBold().run()} className={`toolbar-btn font-bold ${editor?.isActive('bold') ? 'is-active' : ''}`}>B</BareButton>
                <BareButton type="button" onClick={() => editor?.chain().focus().toggleItalic().run()} className={`toolbar-btn italic font-serif ${editor?.isActive('italic') ? 'is-active' : ''}`}>I</BareButton>
                
                {/* More Formatting Dropdown */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <BareButton type="button" className={`toolbar-btn tracking-widest ${editor?.isActive('strike') || editor?.isActive('code') ? 'is-active' : ''}`}>...</BareButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-52">
                    <DropdownMenuItem onClick={() => editor?.chain().focus().toggleStrike().run()} className="justify-between">
                      <span>Tachado</span>
                      <DropdownMenuShortcut>Ctrl+Shift+S</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => editor?.chain().focus().toggleCode().run()} className="justify-between">
                      <span>Código</span>
                      <DropdownMenuShortcut>Ctrl+Shift+M</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()} className="justify-between">
                      <span>Limpar formatação</span>
                      <DropdownMenuShortcut>Ctrl+\</DropdownMenuShortcut>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <div className="h-4 w-px bg-zinc-200/80 dark:bg-zinc-800/80 mx-0.5" />

                {/* List Dropdown */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <div className="flex items-center gap-1 cursor-pointer px-1.5 py-1 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>
                      <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M19 9l-7 7-7-7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>
                    </div>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56">
                    <DropdownMenuItem onClick={() => editor?.chain().focus().toggleBulletList().run()} className="justify-between">
                      <span>Lista de marcadores</span>
                      <DropdownMenuShortcut>Ctrl+Shift+8</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => editor?.chain().focus().toggleOrderedList().run()} className="justify-between">
                      <span>Lista numerada</span>
                      <DropdownMenuShortcut>Ctrl+Shift+7</DropdownMenuShortcut>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <div className="h-4 w-px bg-zinc-200/80 dark:bg-zinc-800/80 mx-0.5" />

                {/* Insert (+) Dropdown */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <div className="flex items-center gap-0.5 cursor-pointer px-1.5 py-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M12 4v16m8-8H4" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>
                      <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M19 9l-7 7-7-7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>
                    </div>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56">
                    <DropdownMenuLabel>Anexar</DropdownMenuLabel>
                    <DropdownMenuGroup>
                      <DropdownMenuItem onClick={setLink}>
                        <div className="bg-muted p-1 rounded text-muted-foreground">
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>
                        </div>
                        <span className="flex-1">Link</span>
                        <DropdownMenuShortcut>Ctrl+K</DropdownMenuShortcut>
                      </DropdownMenuItem>
                      
                      <DropdownMenuItem onClick={triggerFileUpload}>
                        <div className="bg-muted p-1 rounded text-muted-foreground">
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>
                        </div>
                        <span className="flex-1">Imagem</span>
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              {/* Right Toolbar Actions */}
              <div className="flex items-center gap-1">
                <TooltipProvider delayDuration={100}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <BareButton type="button" onClick={triggerFileUpload} className="toolbar-btn flex items-center">
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.414a4 4 0 00-5.656-5.656l-6.415 6.414a6 6 0 108.486 8.486L20.5 13" strokeLinecap="round" strokeLinejoin="round" /></svg>
                      </BareButton>
                    </TooltipTrigger>
                    <TooltipContent sideOffset={6} className="bg-white dark:bg-[#18181b] text-foreground border border-zinc-200/80 dark:border-zinc-800/80 text-xs px-2 py-1 rounded-md">
                      Anexe uma imagem do computador
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
            </div>

            {/* Hidden Image Input */}
            <Input 
              type="file" 
              ref={fileInputRef} 
              className="hidden" 
              accept="image/*" 
              onChange={handleFileUpload} 
            />

            {/* Editor Canvas */}
            <EditorContent 
              editor={editor} 
              className="flex-1 min-h-[100px] bg-transparent flex flex-col" 
            />
          </div>

          {/* Action Buttons: Cancel and Save */}
          <div className="flex items-center justify-end gap-2">
            <Button 
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCancel} 
              disabled={isSaving}
              className="cursor-pointer"
            >
              Cancelar
            </Button>
            <Button 
              type="button"
              variant="default"
              size="sm"
              onClick={handleSave} 
              disabled={isSaving}
              className="cursor-pointer gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              {isSaving ? 'Salvando...' : 'Salvar Descrição'}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
