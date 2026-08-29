"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Superscript from "@tiptap/extension-superscript";
import Highlight from "@tiptap/extension-highlight";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import TextAlign from "@tiptap/extension-text-align";
import {
  Bold as BoldIcon,
  Italic as ItalicIcon,
  Underline as UnderlineIcon,
  Strikethrough as StrikeIcon,
  Superscript as SuperIcon,
  List as BulletListIcon,
  ListOrdered as OrderedListIcon,
  ListTodo as TaskListIcon,
  Link as LinkIcon,
  Unlink as UnlinkIcon,
  Quote as QuoteIcon,
  Code as CodeIcon,
  Heading1,
  Heading2,
  Heading3,
  Pilcrow,
  Undo2,
  Redo2,
  RemoveFormatting,
  Highlighter,
  ChevronDown,
  Check,
  X,
  ExternalLink,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface RichTextEditorProps {
  value?: string;
  onChange?: (content: string) => void;
  placeholder?: string;
  className?: string;
  editorClassName?: string;
  minHeight?: string;
  maxHeight?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  hideToolbar?: boolean;
}

export function RichTextEditor({
  value = "",
  onChange,
  placeholder = "Digite seu texto...",
  className,
  editorClassName,
  minHeight = "120px",
  maxHeight,
  disabled = false,
  autoFocus = false,
  hideToolbar = false,
}: RichTextEditorProps) {
  const [linkUrl, setLinkUrl] = useState("");
  const [isLinkOpen, setIsLinkOpen] = useState(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
      }),
      Underline,
      Superscript,
      Highlight.configure({ multicolor: true }),
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        defaultProtocol: "https",
        HTMLAttributes: {
          class: "text-primary underline underline-offset-2 font-medium hover:opacity-80 cursor-pointer",
        },
      }),
      Placeholder.configure({
        placeholder,
        emptyEditorClass: "is-editor-empty",
      }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
    ],
    content: value,
    editable: !disabled,
    autofocus: autoFocus,
    editorProps: {
      attributes: {
        class: cn(
          "prose dark:prose-invert max-w-none focus:outline-none text-xs text-foreground p-3 leading-relaxed",
          editorClassName
        ),
        style: `min-height: ${minHeight}; ${maxHeight ? `max-height: ${maxHeight}; overflow-y: auto;` : ""}`,
      },
    },
    onUpdate: ({ editor }) => {
      const html = editor.getHTML();
      // If editor only has empty paragraph, send empty string
      const cleanHtml = html === "<p></p>" ? "" : html;
      onChange?.(cleanHtml);
    },
  });

  // Sync external value updates
  useEffect(() => {
    if (!editor) return;
    const currentHtml = editor.getHTML();
    const cleanCurrent = currentHtml === "<p></p>" ? "" : currentHtml;
    if (value !== cleanCurrent && (value !== "" || currentHtml !== "<p></p>")) {
      editor.commands.setContent(value || "");
    }
  }, [value, editor]);

  // Sync editable state
  useEffect(() => {
    if (editor) {
      editor.setEditable(!disabled);
    }
  }, [disabled, editor]);

  const handleApplyLink = useCallback(() => {
    if (!editor) return;
    if (!linkUrl.trim()) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setIsLinkOpen(false);
      return;
    }

    let url = linkUrl.trim();
    if (!/^https?:\/\//i.test(url) && !/^mailto:/i.test(url)) {
      url = `https://${url}`;
    }

    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
    setLinkUrl("");
    setIsLinkOpen(false);
  }, [editor, linkUrl]);

  const handleOpenLinkPopover = useCallback(() => {
    if (!editor) return;
    const previousUrl = editor.getAttributes("link").href || "";
    setLinkUrl(previousUrl);
    setIsLinkOpen(true);
  }, [editor]);

  if (!editor) {
    return (
      <div
        className={cn(
          "w-full rounded-lg border border-border bg-card p-3 text-xs text-muted-foreground/50",
          className
        )}
        style={{ minHeight }}
      >
        {placeholder}
      </div>
    );
  }

  const currentHeading = editor.isActive("heading", { level: 1 })
    ? "H1"
    : editor.isActive("heading", { level: 2 })
    ? "H2"
    : editor.isActive("heading", { level: 3 })
    ? "H3"
    : "P";

  return (
    <div
      className={cn(
        "group relative flex w-full flex-col overflow-hidden rounded-lg border border-border bg-card text-foreground transition-all duration-150 shadow-2xs focus-within:border-ring focus-within:ring-1 focus-within:ring-ring/30",
        disabled && "opacity-60 pointer-events-none bg-muted/20",
        className
      )}
    >
      {/* ── Rich Toolbar ── */}
      {!hideToolbar && (
        <div className="flex flex-wrap items-center gap-0.5 border-b border-border/80 bg-muted/20 px-2 py-1.5 select-none shrink-0">
          {/* Headings Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex h-7 items-center gap-1 rounded px-2 text-xs font-semibold text-muted-foreground hover:bg-muted/80 hover:text-foreground transition-colors cursor-pointer"
                title="Estilo do parágrafo"
              >
                <span>{currentHeading}</span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-36 p-1 text-xs">
              <DropdownMenuItem
                onClick={() => editor.chain().focus().setParagraph().run()}
                className={cn(
                  "cursor-pointer flex items-center gap-2 px-2 py-1.5 rounded text-xs",
                  editor.isActive("paragraph") && !editor.isActive("heading") && "bg-muted font-semibold"
                )}
              >
                <Pilcrow className="h-3.5 w-3.5" />
                <span>Normal</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
                className={cn(
                  "cursor-pointer flex items-center gap-2 px-2 py-1.5 rounded text-xs font-bold",
                  editor.isActive("heading", { level: 1 }) && "bg-muted text-primary"
                )}
              >
                <Heading1 className="h-3.5 w-3.5" />
                <span>Título 1</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                className={cn(
                  "cursor-pointer flex items-center gap-2 px-2 py-1.5 rounded text-xs font-semibold",
                  editor.isActive("heading", { level: 2 }) && "bg-muted text-primary"
                )}
              >
                <Heading2 className="h-3.5 w-3.5" />
                <span>Título 2</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
                className={cn(
                  "cursor-pointer flex items-center gap-2 px-2 py-1.5 rounded text-xs font-medium",
                  editor.isActive("heading", { level: 3 }) && "bg-muted text-primary"
                )}
              >
                <Heading3 className="h-3.5 w-3.5" />
                <span>Título 3</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="h-4 w-px bg-border/80 mx-1 shrink-0" />

          {/* Bold */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded text-xs font-bold text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer",
              editor.isActive("bold") && "bg-muted text-foreground font-extrabold shadow-2xs border border-border/50"
            )}
            title="Negrito (Ctrl+B)"
          >
            <BoldIcon className="h-3.5 w-3.5" />
          </button>

          {/* Italic */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded text-xs italic font-serif text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer",
              editor.isActive("italic") && "bg-muted text-foreground font-semibold shadow-2xs border border-border/50"
            )}
            title="Itálico (Ctrl+I)"
          >
            <ItalicIcon className="h-3.5 w-3.5" />
          </button>

          {/* Underline */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer",
              editor.isActive("underline") && "bg-muted text-foreground font-semibold shadow-2xs border border-border/50"
            )}
            title="Sublinhado (Ctrl+U)"
          >
            <UnderlineIcon className="h-3.5 w-3.5" />
          </button>

          {/* Strikethrough */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleStrike().run()}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer",
              editor.isActive("strike") && "bg-muted text-foreground font-semibold shadow-2xs border border-border/50"
            )}
            title="Tachado (Ctrl+Shift+S)"
          >
            <StrikeIcon className="h-3.5 w-3.5" />
          </button>

          {/* Superscript / Code */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleSuperscript().run()}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded text-[11px] font-mono text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer",
              editor.isActive("superscript") && "bg-muted text-foreground font-semibold shadow-2xs border border-border/50"
            )}
            title="Sobrescrito (x²)"
          >
            <SuperIcon className="h-3.5 w-3.5" />
          </button>

          {/* Inline Code */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleCode().run()}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer",
              editor.isActive("code") && "bg-muted text-foreground font-semibold shadow-2xs border border-border/50"
            )}
            title="Código Inline"
          >
            <CodeIcon className="h-3.5 w-3.5" />
          </button>

          {/* Highlight */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHighlight({ color: "#fef08a" }).run()}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer",
              editor.isActive("highlight") && "bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-semibold shadow-2xs"
            )}
            title="Marca-texto"
          >
            <Highlighter className="h-3.5 w-3.5" />
          </button>

          <div className="h-4 w-px bg-border/80 mx-1 shrink-0" />

          {/* Bullet List */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer",
              editor.isActive("bulletList") && "bg-muted text-foreground font-semibold shadow-2xs border border-border/50"
            )}
            title="Lista com marcadores"
          >
            <BulletListIcon className="h-3.5 w-3.5" />
          </button>

          {/* Numbered List */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer",
              editor.isActive("orderedList") && "bg-muted text-foreground font-semibold shadow-2xs border border-border/50"
            )}
            title="Lista numerada"
          >
            <OrderedListIcon className="h-3.5 w-3.5" />
          </button>

          {/* Task / Checklist */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleTaskList().run()}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer",
              editor.isActive("taskList") && "bg-muted text-foreground font-semibold shadow-2xs border border-border/50"
            )}
            title="Lista de tarefas (Checklist)"
          >
            <TaskListIcon className="h-3.5 w-3.5" />
          </button>

          {/* Blockquote */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer",
              editor.isActive("blockquote") && "bg-muted text-foreground font-semibold shadow-2xs border border-border/50"
            )}
            title="Citação em bloco"
          >
            <QuoteIcon className="h-3.5 w-3.5" />
          </button>

          <div className="h-4 w-px bg-border/80 mx-1 shrink-0" />

          {/* Link Popover */}
          <Popover open={isLinkOpen} onOpenChange={setIsLinkOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                onClick={handleOpenLinkPopover}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer",
                  editor.isActive("link") && "bg-primary/10 text-primary font-semibold shadow-2xs border border-primary/20"
                )}
                title="Inserir/Editar Link (Ctrl+K)"
              >
                <LinkIcon className="h-3.5 w-3.5" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" sideOffset={6} className="w-72 p-2.5 space-y-2 bg-card border border-border shadow-lg rounded-lg">
              <div className="text-[11px] font-semibold text-foreground">Inserir Link</div>
              <div className="flex items-center gap-1.5">
                <Input
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://exemplo.com"
                  className="h-7 text-xs bg-muted/30 flex-1 px-2"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleApplyLink();
                    }
                  }}
                  autoFocus
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={handleApplyLink}
                  className="h-7 px-2 text-xs cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                </Button>
                {editor.isActive("link") && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      editor.chain().focus().unsetLink().run();
                      setIsLinkOpen(false);
                    }}
                    className="h-7 px-2 text-xs text-rose-500 hover:text-rose-600 cursor-pointer"
                    title="Remover link"
                  >
                    <UnlinkIcon className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </PopoverContent>
          </Popover>

          {/* Right Align Tools: Clear formatting, Undo, Redo */}
          <div className="ml-auto flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
              className="flex h-7 w-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
              title="Limpar Formatação"
            >
              <RemoveFormatting className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => editor.chain().focus().undo().run()}
              disabled={!editor.can().undo()}
              className="flex h-7 w-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
              title="Desfazer (Ctrl+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => editor.chain().focus().redo().run()}
              disabled={!editor.can().redo()}
              className="flex h-7 w-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
              title="Refazer (Ctrl+Y)"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ── Editor Canvas Styles ── */}
      <style jsx global>{`
        .ProseMirror {
          outline: none !important;
        }
        .ProseMirror p.is-editor-empty:first-child::before {
          content: attr(data-placeholder);
          float: left;
          color: var(--muted-foreground);
          opacity: 0.5;
          pointer-events: none;
          height: 0;
        }
        .ProseMirror h1 {
          font-size: 1.35rem;
          font-weight: 700;
          margin-top: 0.5rem;
          margin-bottom: 0.25rem;
          line-height: 1.25;
        }
        .ProseMirror h2 {
          font-size: 1.15rem;
          font-weight: 600;
          margin-top: 0.4rem;
          margin-bottom: 0.2rem;
          line-height: 1.3;
        }
        .ProseMirror h3 {
          font-size: 1.05rem;
          font-weight: 600;
          margin-top: 0.35rem;
          margin-bottom: 0.2rem;
          line-height: 1.35;
        }
        .ProseMirror ul:not([data-type="taskList"]) {
          list-style-type: disc;
          padding-left: 1.25rem;
          margin: 0.4rem 0;
        }
        .ProseMirror ol {
          list-style-type: decimal;
          padding-left: 1.25rem;
          margin: 0.4rem 0;
        }
        .ProseMirror li {
          margin: 0.15rem 0;
        }
        .ProseMirror blockquote {
          border-left: 3px solid var(--border);
          padding-left: 0.75rem;
          color: var(--muted-foreground);
          font-style: italic;
          margin: 0.5rem 0;
        }
        .ProseMirror code {
          background-color: var(--muted);
          padding: 0.15rem 0.35rem;
          border-radius: 0.25rem;
          font-family: var(--font-mono, monospace);
          font-size: 0.85em;
          border: 1px solid var(--border);
        }
        .ProseMirror pre {
          background-color: var(--muted);
          padding: 0.6rem 0.8rem;
          border-radius: 0.375rem;
          font-family: var(--font-mono, monospace);
          font-size: 0.85em;
          border: 1px solid var(--border);
          overflow-x: auto;
          margin: 0.5rem 0;
        }
        .ProseMirror pre code {
          background: transparent;
          border: none;
          padding: 0;
        }
        /* Task lists */
        .ProseMirror ul[data-type="taskList"] {
          list-style: none;
          padding: 0;
          margin: 0.4rem 0;
        }
        .ProseMirror ul[data-type="taskList"] li {
          display: flex;
          align-items: flex-start;
          gap: 0.5rem;
          margin: 0.25rem 0;
        }
        .ProseMirror ul[data-type="taskList"] li > label {
          flex: 0 0 auto;
          margin-top: 0.15rem;
          user-select: none;
        }
        .ProseMirror ul[data-type="taskList"] li > label input[type="checkbox"] {
          cursor: pointer;
          accent-color: var(--primary);
        }
        .ProseMirror ul[data-type="taskList"] li > div {
          flex: 1 1 auto;
        }
      `}</style>

      {/* ── Editor Canvas ── */}
      <EditorContent editor={editor} className="flex-1 bg-transparent" />
    </div>
  );
}
