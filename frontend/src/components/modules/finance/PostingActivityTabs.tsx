"use client";

import React, { useState } from "react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { MessageSquare, Send, Trash2 } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import { BareButton, Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useUserContext } from "@/context/UserContext";
import {
    usePostingComments,
    useCreatePostingComment,
    useDeletePostingComment,
} from "@/hooks/use-finance";
import { cn } from "@/lib/utils";

interface PostingActivityTabsProps {
    postingId?: number | null;
    initialObservation?: string;
    onObservationChange?: (val: string) => void;
    className?: string;
}

export function PostingActivityTabs({
    postingId,
    initialObservation,
    onObservationChange,
    className,
}: PostingActivityTabsProps) {
    const [commentText, setCommentText] = useState("");
    const { currentUser } = useUserContext();
    const { data: comments = [], isLoading: isLoadingComments } = usePostingComments(postingId);
    const { mutateAsync: createComment, isPending: isSubmittingComment } = useCreatePostingComment();
    const { mutateAsync: deleteComment, isPending: isDeletingComment } = useDeletePostingComment();

    const handleSendComment = async () => {
        if (!commentText.trim()) return;
        if (!postingId) {
            if (onObservationChange) {
                onObservationChange(commentText.trim());
                setCommentText("");
                toast.success("Observação salva como rascunho inicial!");
            }
            return;
        }

        try {
            await createComment({ postingId, content: commentText.trim() });
            setCommentText("");
            toast.success("Comentário adicionado!");
        } catch {
            toast.error("Erro ao enviar comentário.");
        }
    };

    const handleDeleteComment = async (commentId: number) => {
        if (!postingId) return;
        try {
            await deleteComment({ postingId, commentId });
            toast.success("Comentário removido!");
        } catch {
            toast.error("Erro ao excluir comentário.");
        }
    };

    return (
        <div className={cn("rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-4 space-y-4 transition-[border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]", className)}>
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <MessageSquare className="size-4 text-muted-foreground" />
                <span>Comentários</span>
            </div>

            <div key={postingId ?? "draft"} className="space-y-3 text-xs animate-enter-smooth motion-reduce:animate-none">
                {postingId ? (
                    isLoadingComments ? (
                        <div className="py-6 flex items-center justify-center gap-2 text-muted-foreground animate-enter-smooth motion-reduce:animate-none">
                            <Spinner size="sm" variant="primary" />
                            <span className="text-[11px]">Carregando comentários...</span>
                        </div>
                    ) : comments.length === 0 ? (
                        <div className="py-4 text-center space-y-1 text-muted-foreground animate-enter-smooth motion-reduce:animate-none">
                            <MessageSquare className="size-5 mx-auto text-muted-foreground/60 mb-1" />
                            <p className="font-medium text-foreground">Nenhum comentário registrado</p>
                            <p className="text-[11px]">
                                Adicione notas operacionais ou alinhamentos sobre este lançamento abaixo.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
                            {comments.map((comment, index) => (
                                <div
                                    key={comment.id}
                                    className="p-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] space-y-1.5 group relative transition-[border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-zinc-300/90 dark:hover:border-zinc-700/80 animate-enter-smooth motion-reduce:animate-none motion-reduce:transform-none"
                                    style={{ animationDelay: `${Math.min(index * 30, 180)}ms` }}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <Avatar className="size-5">
                                                {comment.user_avatar && <AvatarImage src={comment.user_avatar} />}
                                                <AvatarFallback className="text-[9px] font-bold">
                                                    {comment.user_name.substring(0, 2).toUpperCase()}
                                                </AvatarFallback>
                                            </Avatar>
                                            <span className="font-semibold text-foreground text-xs">
                                                {comment.user_name}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-mono tabular-nums text-muted-foreground">
                                                {format(parseISO(comment.created_at), "dd MMM, HH:mm", { locale: ptBR })}
                                            </span>
                                            {(currentUser?.id === comment.user_id || currentUser?.role === "admin") && (
                                                <BareButton
                                                    type="button"
                                                    onClick={() => handleDeleteComment(comment.id)}
                                                    disabled={isDeletingComment}
                                                    className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-muted-foreground hover:text-destructive transition-[opacity,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 cursor-pointer p-0.5 motion-reduce:transform-none"
                                                    title="Excluir comentário"
                                                >
                                                    <Trash2 className="size-3" />
                                                </BareButton>
                                            )}
                                        </div>
                                    </div>
                                    <p className="text-foreground text-xs whitespace-pre-wrap leading-relaxed pl-7">
                                        {comment.content}
                                    </p>
                                </div>
                            ))}
                        </div>
                    )
                ) : initialObservation ? (
                    <div className="p-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] space-y-1 animate-enter-smooth motion-reduce:animate-none">
                        <div className="text-[11px] font-semibold text-foreground">Observação do Rascunho:</div>
                        <p className="text-muted-foreground text-xs whitespace-pre-wrap leading-relaxed">
                            {initialObservation}
                        </p>
                    </div>
                ) : null}

                <div className="space-y-2 pt-1 border-t border-zinc-200/80 dark:border-zinc-800/80">
                    <Textarea
                        placeholder={postingId ? "Adicione uma nota ou comentário interno... (Ctrl+Enter para enviar)" : "Adicione uma observação inicial para este lançamento..."}
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                                e.preventDefault();
                                handleSendComment();
                            }
                        }}
                        rows={2}
                        className="text-xs resize-none transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    />
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] text-muted-foreground">
                            Dica: Pressione Ctrl+Enter para enviar
                        </span>
                        <Button
                            type="button"
                            size="sm"
                            onClick={handleSendComment}
                            disabled={isSubmittingComment || !commentText.trim()}
                            className="h-7 px-3 text-xs gap-1.5 cursor-pointer transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96] motion-reduce:transform-none"
                        >
                            {isSubmittingComment ? <Spinner size="xs" /> : <Send className="size-3" />}
                            <span>{postingId ? "Comentar" : "Salvar Nota"}</span>
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
