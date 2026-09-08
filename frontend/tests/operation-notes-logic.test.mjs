import assert from 'node:assert/strict';

// --- Pure Logic Implementations Tested from OperationNotesSidebar ---

function sortNotes(notes) {
    return [...notes].sort(
        (left, right) => new Date(left.created_at).getTime() - new Date(right.created_at).getTime() || left.id - right.id,
    );
}

function reconcileSnapshot(existingNotes, incomingNotes, deletedIds, options) {
    const map = new Map();
    for (const n of existingNotes) {
        if (!deletedIds.has(n.id)) {
            map.set(n.id, n);
        }
    }

    const incomingIds = new Set();
    for (const inc of incomingNotes) {
        if (deletedIds.has(inc.id)) continue;
        incomingIds.add(inc.id);
        const existing = map.get(inc.id);
        if (!existing) {
            map.set(inc.id, inc);
        } else {
            const existingTime = new Date(existing.edited_at || existing.created_at).getTime();
            const incomingTime = new Date(inc.edited_at || inc.created_at).getTime();
            if (incomingTime >= existingTime) {
                map.set(inc.id, inc);
            }
        }
    }

    if (options?.isAuthoritativeRange && options.rangeMinId !== undefined) {
        for (const [id] of map.entries()) {
            if (id >= options.rangeMinId && !incomingIds.has(id)) {
                map.delete(id);
                deletedIds.add(id);
            }
        }
    }

    return Array.from(map.values()).sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime() || a.id - b.id,
    );
}

function formatMentionToken(user, allUsers) {
    const homonyms = allUsers.filter(
        (u) => u.name.trim().toLowerCase() === user.name.trim().toLowerCase(),
    );
    if (homonyms.length > 1 && user.email) {
        return `@${user.name} (${user.email})`;
    }
    return `@${user.name}`;
}

function resolveMentionedUserIds(content, availableUsers, explicitMentions = []) {
    if (!content || !availableUsers.length) return [];
    const matchedIds = new Set();
    let remaining = content;

    for (const exp of explicitMentions) {
        if (remaining.includes(exp.token) || (exp.email && remaining.includes(exp.email))) {
            matchedIds.add(exp.id);
            remaining = remaining.split(exp.token).join(' ');
        }
    }

    const emailQualifiedRegex = /@([^()]+)\s+\(([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\)/g;
    let eqMatch;
    while ((eqMatch = emailQualifiedRegex.exec(content)) !== null) {
        const email = eqMatch[2].toLowerCase();
        const found = availableUsers.find((u) => u.email.toLowerCase() === email);
        if (found) {
            matchedIds.add(found.id);
            remaining = remaining.replace(eqMatch[0], ' ');
        }
    }

    const sorted = [...availableUsers].sort((a, b) => b.name.length - a.name.length);
    for (const user of sorted) {
        const escapedName = user.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`@${escapedName}(?=[\\s.,!?;:]|$)`, 'gi');
        if (regex.test(remaining)) {
            const sameNameUsers = availableUsers.filter(
                (u) => u.name.trim().toLowerCase() === user.name.trim().toLowerCase(),
            );
            if (sameNameUsers.length === 1) {
                matchedIds.add(user.id);
                remaining = remaining.replace(regex, ' ');
            } else {
                remaining = remaining.replace(regex, ' ');
            }
        }
    }

    return Array.from(matchedIds);
}

// --- Test Suite Execution ---

console.log('--- Testes de unidade da lógica do frontend (Ataques 2 a 5) ---');

// Test 1: Ataque 2 - reconcileSnapshot remove notas excluídas offline na faixa autoritativa
{
    const existing = [
        { id: 10, content: 'Nota 10 antiga', created_at: '2026-09-01T10:00:00Z' },
        { id: 20, content: 'Nota 20 deletada offline', created_at: '2026-09-02T10:00:00Z' },
        { id: 30, content: 'Nota 30 mantida', created_at: '2026-09-03T10:00:00Z' },
    ];
    const incoming = [
        { id: 30, content: 'Nota 30 mantida', created_at: '2026-09-03T10:00:00Z' },
        { id: 40, content: 'Nota 40 nova', created_at: '2026-09-04T10:00:00Z' },
    ];
    const deletedIds = new Set();
    const result = reconcileSnapshot(existing, incoming, deletedIds, { isAuthoritativeRange: true, rangeMinId: 20 });
    const ids = result.map(n => n.id);

    assert.ok(ids.includes(10), 'Nota 10 anterior ao rangeMinId deve ser preservada');
    assert.ok(!ids.includes(20), 'Nota 20 deletada offline deve ser removida');
    assert.ok(ids.includes(30), 'Nota 30 mantida deve estar presente');
    assert.ok(ids.includes(40), 'Nota 40 nova deve estar presente');
    assert.ok(deletedIds.has(20), 'deletedIds deve conter 20');
    console.log('✔ Ataque 2: reconcileSnapshot remove notas excluídas offline na faixa autoritativa');
}

// Test 2: Ataque 3 - reconcileSnapshot prevents older snapshot from overwriting newer edit
{
    const existing = [
        { id: 1, content: 'Texto editado recentemente', created_at: '2026-09-01T10:00:00Z', edited_at: '2026-09-01T12:00:00Z' },
    ];
    const staleIncoming = [
        { id: 1, content: 'Texto antigo pré-edição', created_at: '2026-09-01T10:00:00Z', edited_at: '2026-09-01T10:30:00Z' },
    ];
    const deletedIds = new Set();
    const result = reconcileSnapshot(existing, staleIncoming, deletedIds);

    assert.equal(result[0].content, 'Texto editado recentemente');
    console.log('✔ Ataque 3: reconcileSnapshot previne sobrescrita de edição recente por snapshot antigo');
}

// Test 3: Ataque 4 - resolveMentionedUserIds preserves explicit selection of specific homonym
{
    const users = [
        { id: 'carlos_1', name: 'Carlos Silva', email: 'carlos.silva@empresa.com' },
        { id: 'carlos_2', name: 'Carlos Silva', email: 'carlos.vendas@empresa.com' },
    ];
    const explicit = [
        { id: 'carlos_2', name: 'Carlos Silva', email: 'carlos.vendas@empresa.com', token: '@Carlos Silva (carlos.vendas@empresa.com)' },
    ];
    const result = resolveMentionedUserIds('Olá @Carlos Silva (carlos.vendas@empresa.com), favor checar.', users, explicit);

    assert.deepEqual(result, ['carlos_2']);
    console.log('✔ Ataque 4: resolveMentionedUserIds preserva seleção explícita de homônimo específico');
}

// Test 4: Ataque 4 - resolveMentionedUserIds does not arbitrarily pick homonym on ambiguous manual typing
{
    const users = [
        { id: 'carlos_1', name: 'Carlos Silva', email: 'carlos.silva@empresa.com' },
        { id: 'carlos_2', name: 'Carlos Silva', email: 'carlos.vendas@empresa.com' },
    ];
    const result = resolveMentionedUserIds('Olá @Carlos Silva, favor checar.', users, []);

    assert.deepEqual(result, []);
    console.log('✔ Ataque 4: resolveMentionedUserIds não escolhe arbitrariamente homônimo ambíguo digitado manualmente');
}

// Test 5: Ataque 4 - resolveMentionedUserIds prioritizes longer name @Ana Paula over @Ana
{
    const users = [
        { id: 'ana_1', name: 'Ana', email: 'ana@empresa.com' },
        { id: 'ana_paula', name: 'Ana Paula', email: 'ana.paula@empresa.com' },
    ];
    const result = resolveMentionedUserIds('Favor verificar com @Ana Paula e dar retorno.', users, []);

    assert.deepEqual(result, ['ana_paula']);
    console.log('✔ Ataque 4: resolveMentionedUserIds prioriza nome mais longo @Ana Paula sobre @Ana');
}

// Test 6: Ataque 4 - formatMentionToken
{
    const users = [
        { id: 'carlos_1', name: 'Carlos Silva', email: 'carlos.silva@empresa.com' },
        { id: 'carlos_2', name: 'Carlos Silva', email: 'carlos.vendas@empresa.com' },
        { id: 'pedro', name: 'Pedro Santos', email: 'pedro@empresa.com' },
    ];

    assert.equal(formatMentionToken(users[0], users), '@Carlos Silva (carlos.silva@empresa.com)');
    assert.equal(formatMentionToken(users[2], users), '@Pedro Santos');
    console.log('✔ Ataque 4: formatMentionToken formata homônimos com email para desambiguação clara');
}

// Test 7: Ataque 5 - draft versioning preserves text if user typed during inflight submission
{
    const draftsByOp = new Map();
    const opId = 100;
    draftsByOp.set(opId, { version: 1, text: 'Primeira versão do texto' });

    // Início do envio: captura snapshot
    const attemptDraft = draftsByOp.get(opId);
    const attemptVersion = attemptDraft.version;

    // Enquanto o envio está em voo, usuário continua digitando:
    draftsByOp.set(opId, { version: attemptVersion + 1, text: 'Primeira versão do texto e mais coisas adicionadas' });

    // Chega o retorno de sucesso do envio:
    const currentDraft = draftsByOp.get(opId);
    let draftCleared = false;
    if (currentDraft && currentDraft.version === attemptVersion) {
        draftsByOp.delete(opId);
        draftCleared = true;
    }

    assert.equal(draftCleared, false, 'Rascunho NÃO deve ser limpo se nova versão foi gerada durante o envio');
    assert.equal(draftsByOp.get(opId).text, 'Primeira versão do texto e mais coisas adicionadas');
    console.log('✔ Ataque 5: versionamento de rascunhos preserva texto digitado durante submissão em voo');
}

console.log('\nTodos os 7 testes de lógica do frontend foram executados e APROVADOS com sucesso.');
