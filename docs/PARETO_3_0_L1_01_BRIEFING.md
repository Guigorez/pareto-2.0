# Pareto 3.0 — Briefing de implementação L1-01

- Data: 07/09/2026. Estado: **PRONTO PARA ENCAMINHAMENTO**; despacho e execução ainda não confirmados nesta conversa.
- Responsável: Gemini 3.8 Flash, conforme executor informado por Matheus; implementação direta, sem criar subagentes. Aceite pelo Codex na conversa de planejamento.
- Referências obrigatórias: [centro](../PARETO_3_0_CENTRO_DE_OPERACOES.md), [plano e cartão L1-01](PARETO_3_0_LEVA_01.md), [AGENTS raiz](../AGENTS.md), [AGENTS frontend](../frontend/AGENTS.md).
- Liberação delimitada: LOG-011. Caminhos de interface conferidos; os contratos de backend do baseline continuam sob revisão. Este pacote não depende de implementá-los.

Leia o AGENTS.md raiz, a seção 0 do centro, o cartão L1-01 e as instruções locais referenciadas. Não é necessário reler o histórico completo da reforma para executar este pacote. Entregue código e verificações; não assuma o papel de coordenador nem substitua a implementação por um novo plano.

## Objetivo e escopo

Corrigir estados e ações da Home atual e do menu de notificações para que ausência, falha e dados anteriores não pareçam operação normal ou valores atuais confirmados.

Áreas de escrita: `frontend/src/app/home/page.tsx`, `frontend/src/components/layout/NotificationMenu.tsx` e hooks/APIs frontend estritamente necessários a esses fluxos. Testes de comportamento delimitados ao pacote são permitidos. Inspecionar consumidores antes de alterar hooks compartilhados e documentar impactos. Não modificar backend, contratos novos de disponibilidade, dependências, migrations, tipos gerados ou configurações compartilhadas neste despacho. Se identificar dependência material fora do recorte, entregar evidência ao coordenador e continuar o trabalho independente.

Antes de editar, conferir checkout e alterações alheias; ler instruções locais e guias Next.js indicados em `frontend/AGENTS.md`. Não duplicar um implementador já trabalhando nesses arquivos. O centro tem redator único: enviar relatório, sem editá-lo.

## Comportamento a entregar

### Home

- Remover a série de junho de 2026 usada como fallback da consulta real. Dado ausente não vira faturamento zero; série vazia válida recebe mensagem de ausência de registros no período consultado.
- Tratar carregamento, falha inicial, vazio válido, falta de permissão e falha de atualização com dado anterior. Usar os estados das consultas; não criar novo cálculo de estoque ou faturamento.
- Remover afirmações fixas de madrugada normal, tempo real e estabilidade global sem evidência. A Home consulta `useInventory(1000)`: contagem e mensagem devem respeitar o conjunto consultado, sem afirmar cobertura de todo o catálogo.
- Falha de estoque não pode produzir “não há rupturas”. Falha de um bloco deve permitir consulta aos demais quando independentes.
- Tratar também falha de `/home/hub`, hoje apenas registrada no console; não apresentar contagens substitutas como fatos. Evitar carregamento indefinido quando não há usuário/contexto pronto.
- Quando houver dados anteriores da mesma empresa, mostrar claramente falha de atualização. Data de consulta no navegador não é data de sincronização do ERP; não inventar freshness operacional ou tolerância de negócio.

### Notificações

- Carregamento e erro não podem cair em “Tudo limpo por aqui”. Oferecer tentativa de recarga; vazio válido deve se referir às notificações consultadas, não à saúde geral da empresa.
- Usar o endpoint existente `DELETE /notifications/read-all`, que marca como lidas na empresa ativa. Aguardar confirmação ou implementar atualização otimista com recuperação em erro. Evitar envio duplicado enquanto pendente; informar falha e preservar o estado coerente.
- O backend lista até 50 notificações e a ação atua na empresa. Não apresentar o contador local como total global nem a operação como preferência pessoal persistente.
- Remover deste recorte os controles “Limpar”, “Não Perturbe” e “Configurar” que hoje apenas escondem conteúdo local ou não possuem ação efetiva. Essa escolha fecha o pacote sem criar endpoints ou um sistema de preferências. Preservar a ação funcional de marcar lidas.

### Contexto de empresa e concorrência

- Inspecionar o mecanismo atual de troca de empresa e cache. No caminho do pacote, impedir que resposta atrasada ou dado anterior da empresa A apareça sob a empresa B.
- Evitar atualizações após desmontagem e resultados de ações antigas aplicados ao contexto novo. Se a troca provoca recarga completa, documentar e validar esse comportamento real, sem presumir atualização em memória.
- Manter sandbox explicitamente identificado, se existente. A correção elimina fallback fictício da experiência real; não altera silenciosamente o modo de demonstração do produto.

## Validação e entrega

Demonstrar: sucesso com dados; vazio válido; falha inicial; nova falha com dados anteriores; recuperação; falta de permissão; troca de empresa com requisição pendente; falha e sucesso ao marcar lidas. Usar fixtures identificadas em testes quando necessário, sem dados inventados no fluxo real.

Executar verificações existentes aplicáveis (`typecheck`, lint e build do frontend conforme ambiente) e testes de fluxo focados nos riscos alterados. Inspecionar desktop, mobile e teclado. Não criar testes que apenas confirmem rótulos. Distinguir falhas anteriores, novos erros e verificações não executadas; não declarar aprovação quando o ambiente impediu validar.

Entregar relatório com arquivos/diff, comportamento antes/depois, comandos e resultados, evidências dos cenários, impactos em consumidores compartilhados e limitações. O coordenador registra aceite no centro. Reversão por diff isolado do pacote, preservando trabalho alheio; não reintroduzir dados fictícios como recuperação.

Ficam fora: redesign completo da Home, IAs, ADS, forecast, reembolsos, workflows/eventos e publicação. Este briefing autoriza implementação local delimitada quando encaminhado ao agente; não declara despacho, conclusão, commit ou deploy ocorrido.
