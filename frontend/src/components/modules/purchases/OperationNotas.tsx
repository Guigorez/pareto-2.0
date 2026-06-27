import React, { useState, useEffect, useRef } from 'react';
import { useUserContext } from '@/context/UserContext';
import { OperationNote, getOperationNotes, createOperationNote, deleteOperationNote, getMentionableUsers } from '@/api/purchase';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Trash2, Send, Loader2, MessageSquare } from 'lucide-react';
import { toast } from 'sonner';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface UserItem {
    id: string;
    name: string;
    email: string;
}

export function OperationNotas({ operationId }: { operationId: number }) {
    const { currentUser } = useUserContext();
    const [notes, setNotes] = useState<OperationNote[]>([]);
    const [loading, setLoading] = useState(true);
    const [inputValue, setInputValue] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    // For mentions
    const [users, setUsers] = useState<UserItem[]>([]);
    const [mentionSearch, setMentionSearch] = useState<string | null>(null);
    const [mentionCursor, setMentionCursor] = useState<{ start: number, end: number } | null>(null);
    const [noteToDelete, setNoteToDelete] = useState<number | null>(null);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const inputRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        loadData();
    }, [operationId]);

    async function loadData() {
        setLoading(true);
        try {
            const [notesData, usersData] = await Promise.all([
                getOperationNotes(operationId),
                getMentionableUsers()
            ]);
            setNotes(notesData);
            setUsers(usersData);
        } catch (error) {
            console.error("Error loading notes", error);
            toast.error("Erro ao carregar notas.");
        } finally {
            setLoading(false);
        }
    }

    const handleDeleteClick = (noteId: number) => {
        setNoteToDelete(noteId);
        setIsDeleteDialogOpen(true);
    };

    const confirmDelete = async () => {
        if (noteToDelete === null) return;
        setIsDeleting(true);
        try {
            await deleteOperationNote(operationId, noteToDelete);
            setNotes(notes.filter(n => n.id !== noteToDelete));
            toast.success('Nota deletada com sucesso.');
        } catch (e) {
            toast.error('Erro ao deletar nota.');
        } finally {
            setIsDeleting(false);
            setIsDeleteDialogOpen(false);
            setNoteToDelete(null);
        }
    }

    const handleSubmit = async () => {
        if (!inputValue.trim()) return;
        setIsSubmitting(true);
        try {
            // Find who was mentioned
            const mentionedIds: string[] = [];
            users.forEach(u => {
                if (inputValue.includes(`@${u.name}`)) {
                    mentionedIds.push(u.id);
                }
            });

            const newNote = await createOperationNote(operationId, inputValue, JSON.stringify(mentionedIds));
            setNotes([...notes, newNote]);
            setInputValue('');
            toast.success('Nota publicada.');
        } catch (e) {
            toast.error('Erro ao criar nota.');
        } finally {
            setIsSubmitting(false);
        }
    }

    const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const value = e.target.value;
        const cursorPosition = e.target.selectionStart;
        setInputValue(value);

        // Simple mention logic
        const textBeforeCursor = value.slice(0, cursorPosition);
        const match = textBeforeCursor.match(/@(\w*)$/);

        if (match) {
            setMentionSearch(match[1].toLowerCase());
            setMentionCursor({ start: cursorPosition - match[1].length - 1, end: cursorPosition });
        } else {
            setMentionSearch(null);
            setMentionCursor(null);
        }
    };

    const handleMentionSelect = (user: UserItem) => {
        if (!mentionCursor) return;
        const before = inputValue.slice(0, mentionCursor.start);
        const after = inputValue.slice(mentionCursor.end);
        const newValue = `${before}@${user.name} ${after}`;
        setInputValue(newValue);
        setMentionSearch(null);
        setMentionCursor(null);

        if (inputRef.current) {
            inputRef.current.focus();
        }
    };

    const filteredUsers = mentionSearch !== null
        ? users.filter(u => u.name.toLowerCase().includes(mentionSearch) || u.email.toLowerCase().includes(mentionSearch))
        : [];

    if (loading) {
        return <div className="p-8 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>;
    }

    return (
        <div className="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col h-[600px] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
                <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Notas da Operação</h3>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {notes.length === 0 ? (
                    <div className="text-center py-10 text-slate-400 text-sm">Nenhuma nota publicada ainda. Comece a discussão abaixo.</div>
                ) : (
                    <div className="relative space-y-6">
                        <div className="absolute left-[19px] top-6 bottom-6 w-px bg-slate-100 -z-10" />
                        {notes.map(note => (
                            <div key={note.id} className="flex gap-4 group">
                                <Avatar className="w-10 h-10 border-2 border-white shadow-sm shrink-0">
                                    <AvatarFallback className="bg-slate-100 text-slate-600 text-[10px] font-bold">
                                        {note.author_name.substring(0, 2).toUpperCase()}
                                    </AvatarFallback>
                                </Avatar>
                                <div className="flex-1 min-w-0 bg-slate-50 rounded-xl p-4 border border-slate-100 shadow-sm relative">
                                    <div className="flex justify-between items-start mb-2">
                                        <div>
                                            <span className="font-semibold text-sm text-slate-800">{note.author_name}</span>
                                            <span className="text-xs text-slate-400 ml-2">
                                                {format(new Date(note.created_at), "d 'de' MMM, yyyy 'às' HH:mm", { locale: ptBR })}
                                            </span>
                                        </div>
                                        {String(note.author_id) === String(currentUser?.id) && (
                                            <button
                                                onClick={() => handleDeleteClick(note.id)}
                                                className="text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>
                                    <p className="text-sm text-slate-600 whitespace-pre-wrap">{note.content}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 relative">
                {mentionSearch !== null && filteredUsers.length > 0 && (
                    <div className="absolute bottom-full left-4 mb-2 w-64 bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden z-10">
                        <div className="max-h-48 overflow-y-auto">
                            {filteredUsers.map(u => (
                                <button
                                    key={u.id}
                                    onClick={() => handleMentionSelect(u)}
                                    className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 border-b border-slate-50 flex items-center gap-2"
                                >
                                    <Avatar className="w-6 h-6 shrink-0">
                                        <AvatarFallback className="bg-slate-100 text-[10px]">{u.name.substring(0, 2).toUpperCase()}</AvatarFallback>
                                    </Avatar>
                                    <span className="truncate">{u.name} <span className="text-slate-400 text-xs">({u.email})</span></span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                <div className="relative">
                    <textarea
                        ref={inputRef}
                        value={inputValue}
                        onChange={handleInputChange}
                        placeholder="Escreva uma nota ou @mencione alguém..."
                        className="w-full pl-4 pr-12 py-3 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-1 focus:ring-slate-300 focus:border-slate-300 transition-all min-h-[80px] resize-none"
                    />
                    <Button
                        size="sm"
                        onClick={handleSubmit}
                        disabled={!inputValue.trim() || isSubmitting}
                        className="absolute right-2 bottom-2 h-8 w-8 rounded-lg p-0 bg-slate-900 hover:bg-slate-800"
                    >
                        {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <Send className="w-4 h-4 text-white" />}
                    </Button>
                </div>
            </div>

            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent className="sm:max-w-[420px] border-slate-200 shadow-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2.5 text-slate-900">
                            <div className="w-8 h-8 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                                <Trash2 className="w-4 h-4 text-red-600" />
                            </div>
                            <span className="text-lg font-bold tracking-tight">Deletar Nota?</span>
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-sm text-slate-500 pt-2 leading-relaxed">
                            Tem certeza que deseja deletar esta nota? Esta ação é permanente e a nota será removida para todos os usuários da operação.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2 mt-4">
                        <AlertDialogCancel className="rounded-lg border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold h-10 px-4">
                            Cancelar
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={(e) => {
                                e.preventDefault();
                                confirmDelete();
                            }}
                            disabled={isDeleting}
                            className="bg-red-600 text-white hover:bg-red-700 rounded-lg font-bold h-10 px-6 transition-colors shadow-md shadow-red-100"
                        >
                            {isDeleting ? "Deletando..." : "Sim, Deletar"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
