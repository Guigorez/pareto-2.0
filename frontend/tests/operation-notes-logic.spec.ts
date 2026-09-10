import { expect, test } from "@playwright/test";
import {
    reconcileSnapshot,
    formatMentionToken,
    resolveMentionedUserIds,
    type UserMentionToken,
} from "../src/components/modules/purchases/OperationNotesSidebar";
import type { OperationNote } from "../src/api/purchase";

test.describe("Operation Notes Logic (Ataques 2 a 5)", () => {
    const mockNote = (id: number, content: string, createdAt: string, editedAt?: string): OperationNote => ({
        id,
        operation_id: 1,
        author_id: "user_1",
        author_name: "Alice",
        content,
        category: "geral",
        mentions: "[]",
        created_at: createdAt,
        edited_at: editedAt ?? null,
    });

    test("reconcileSnapshot: remove notas excluídas offline na faixa autoritativa (Ataque 2)", () => {
        const existing: OperationNote[] = [
            mockNote(10, "Nota 10 antiga", "2026-09-01T10:00:00Z"),
            mockNote(20, "Nota 20 deletada offline", "2026-09-02T10:00:00Z"),
            mockNote(30, "Nota 30 mantida", "2026-09-03T10:00:00Z"),
        ];
        // Snapshot autoritativo a partir do ID 20: a nota 20 não veio no snapshot (foi deletada offline)
        const incoming: OperationNote[] = [
            mockNote(30, "Nota 30 mantida", "2026-09-03T10:00:00Z"),
            mockNote(40, "Nota 40 nova", "2026-09-04T10:00:00Z"),
        ];
        const deletedIds = new Set<number>();

        const reconciled = reconcileSnapshot(existing, incoming, deletedIds, {
            isAuthoritativeRange: true,
            rangeMinId: 20,
        });

        const ids = reconciled.map((n) => n.id);
        expect(ids).toContain(10); // Nota anterior ao rangeMinId preservada
        expect(ids).not.toContain(20); // Nota 20 removida porque ausente no range autoritativo
        expect(ids).toContain(30);
        expect(ids).toContain(40);
        expect(deletedIds.has(20)).toBe(true);
    });

    test("reconcileSnapshot: snapshot antigo não sobrescreve edição mais recente (Ataque 3)", () => {
        const existing: OperationNote[] = [
            mockNote(1, "Texto editado recentemente", "2026-09-01T10:00:00Z", "2026-09-01T12:00:00Z"),
        ];
        // Chega um snapshot defasado com a versão anterior à edição
        const staleIncoming: OperationNote[] = [
            mockNote(1, "Texto antigo pré-edição", "2026-09-01T10:00:00Z", "2026-09-01T10:30:00Z"),
        ];
        const deletedIds = new Set<number>();

        const reconciled = reconcileSnapshot(existing, staleIncoming, deletedIds);
        expect(reconciled[0].content).toBe("Texto editado recentemente");
    });

    test("resolveMentionedUserIds: preserva seleção explícita de homônimo específico (Ataque 4)", () => {
        const users = [
            { id: "carlos_1", name: "Carlos Silva", email: "carlos.silva@empresa.com" },
            { id: "carlos_2", name: "Carlos Silva", email: "carlos.vendas@empresa.com" },
        ];
        const explicit: UserMentionToken[] = [
            { id: "carlos_2", name: "Carlos Silva", email: "carlos.vendas@empresa.com", token: "@Carlos Silva (carlos.vendas@empresa.com)" },
        ];

        const mentioned = resolveMentionedUserIds(
            "Olá @Carlos Silva (carlos.vendas@empresa.com), favor checar.",
            users,
            explicit,
        );

        expect(mentioned).toEqual(["carlos_2"]);
    });

    test("resolveMentionedUserIds: digitação ambígua sem seleção não escolhe homônimo arbitrariamente (Ataque 4)", () => {
        const users = [
            { id: "carlos_1", name: "Carlos Silva", email: "carlos.silva@empresa.com" },
            { id: "carlos_2", name: "Carlos Silva", email: "carlos.vendas@empresa.com" },
        ];

        // Usuário apenas digitou @Carlos Silva sem selecionar do dropdown nem especificar email
        const mentioned = resolveMentionedUserIds(
            "Olá @Carlos Silva, favor checar.",
            users,
            [],
        );

        expect(mentioned).toEqual([]);
    });

    test("resolveMentionedUserIds: prioriza nome mais longo @Ana Paula sobre @Ana (Ataque 4)", () => {
        const users = [
            { id: "ana_1", name: "Ana", email: "ana@empresa.com" },
            { id: "ana_paula", name: "Ana Paula", email: "ana.paula@empresa.com" },
        ];

        const mentioned = resolveMentionedUserIds(
            "Favor verificar com @Ana Paula e dar retorno.",
            users,
            [],
        );

        expect(mentioned).toEqual(["ana_paula"]);
        expect(mentioned).not.toContain("ana_1");
    });

    test("formatMentionToken: formata homônimos com email para desambiguação clara (Ataque 4)", () => {
        const users = [
            { id: "carlos_1", name: "Carlos Silva", email: "carlos.silva@empresa.com" },
            { id: "carlos_2", name: "Carlos Silva", email: "carlos.vendas@empresa.com" },
            { id: "pedro", name: "Pedro Santos", email: "pedro@empresa.com" },
        ];

        expect(formatMentionToken(users[0], users)).toBe("@Carlos Silva (carlos.silva@empresa.com)");
        expect(formatMentionToken(users[2], users)).toBe("@Pedro Santos");
    });
});
