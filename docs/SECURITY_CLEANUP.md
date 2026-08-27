# Limpeza de credenciais e dados históricos

Os arquivos locais sensíveis deixaram de ser rastreados no estado atual do Git,
mas commits anteriores ainda podem contê-los. A remoção do histórico não foi
automatizada porque reescreve hashes e exige coordenação com todos os clones.

## Ações externas obrigatórias

1. Rotacionar as credenciais que estavam em `backend/.env`.
2. Rotacionar as credenciais que estavam em `frontend/.env.local`.
3. Rotacionar a chave da Evolution API e renovar a sessão do WhatsApp.
4. Avaliar a exposição dos bancos, dump SQL e documentos enviados.
5. Depois da rotação, limpar o histórico com `git filter-repo` ou BFG em uma
   janela coordenada e exigir novo clone dos colaboradores.

Antes do push, execute `python scripts/project.py hygiene`. Essa validação evita
que os mesmos tipos de arquivo sejam adicionados novamente, mas não substitui um
scanner de segredos oferecido pelo provedor do repositório.
