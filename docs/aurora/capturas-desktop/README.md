# Capturas do Aurora desktop · 14 de dezembro de 2026

Estas imagens mostram **componentes React reais do produto** (página de Metas/Luneta e página Aurora · Inteligência) montados dentro da **moldura desktop do próprio produto** (`MainLayoutWrapper` + `Sidebar` + `Header` + `WindowControls` + folha `features/desktop/workspace.css`), com dados **sintéticos**.

Não são capturas do EXE. O binário Tauri mais recente disponível nesta máquina é de 09/12 e o `frontend/out` exportado é de 09/12; o código-fonte do visual Aurora é de 14/12. Como não havia build nativo novo nem sessão autenticada, foi usado o caminho alternativo autorizado: componentes reais executados localmente no Edge headless, sem servidor e com rede bloqueada.

## Arquivos

| Arquivo | Conteúdo |
| --- | --- |
| `metas-claro.png` / `metas-escuro.png` | Janela 1366×820 (PNG 2×): moldura escura, sidebar, abas, janela, banner de Metas, KPIs, mostrador de meta e ritmo de vendas |
| `metas-mostrador-claro.png` / `metas-mostrador-escuro.png` | Recorte do bloco “Meta do mês” (mostrador de 64 marcas) e “Ritmo de vendas” |
| `inteligencia-claro.png` / `inteligencia-escuro.png` | Segunda página real: Aurora · Inteligência, no estado “Sem conexão · exemplo” que o próprio produto exibe sem API |
| `manifest.json` | Viewport, método, hosts bloqueados, arquivos servidos, avisos de console e caminhos gerados |

## Método

1. Build Vite em memória (`build.write:false`) com entrada temporária em `tmp/aurora-capturas/`, sem tocar em fontes, `npm run build:desktop` ou no export.
   - O CSS parte do `frontend/src/app/globals.css` real; apenas o diretório de varredura do Tailwind é fixado em `frontend/src` para evitar varredura do monorepo inteiro.
   - O CSS do shell vem de `frontend/src/features/desktop/workspace.css` e de `frontend/public/desktop-tabs/pane-tabs.css`.
   - Fontes Geist são os mesmos `.woff2` já gerados pelo build Next em `frontend/.next/static/media`.
2. Playwright com Microsoft Edge headless (`channel: "msedge"`), 1366×820, `deviceScaleFactor: 2`, locale `pt-BR`, fuso `America/Recife`.
3. Nenhum servidor HTTP: a página, o JS, o CSS, as fontes e os SVGs de `frontend/public` são entregues por `page.route` em `http://pareto.local`. Todas as requisições para outros hosts são abortadas (API `api.invalid` e cotação do dólar). Os avisos resultantes ficam registrados no `manifest.json`.
4. Cache do React Query pré-preenchido com fixtures inventadas para as consultas que a tela de Metas consome (`goal-periods`, `goal`, `goal-performance`, `goal-cycles`, `inventory`, `app-configs`, `product-profile-catalog`). Nenhum registro real é lido.

## Limitações e transparência

- **Não é o EXE nem uma sessão autenticada.** Clerk e o contexto de usuário foram substituídos por um duplo local com identidade fictícia (“Operação Demo”). Nenhum login foi contornado: não há sessão, token ou dado privado; apenas montagem de componentes com contexto sintético.
- **A moldura é real, mas o motor de abas não.** `DesktopWorkspace` não exporta `TabStrip`; a faixa de abas foi reproduzida com as classes `pareto-pane-tab*` do produto e rótulos fictícios (“Metas”, “Vendas”, “Inteligência”). `MainLayoutWrapper`, `Sidebar`, `Header`, `WindowControls` e o CSS do desktop são os do produto.
- **A flag de runtime Tauri é sintética** (`window.__TAURI_INTERNALS__` com `invoke` inerte), usada só para a marca escolher “Pareto Aurora” e para os botões de janela aparecerem. Nada é minimizado/maximizado/fechado.
- **Dados e números são inventados** e servem apenas para preencher o visual: 3 produtos, meta de 1.580 un., 615 un. realizadas (39%), R$ 186.418,00 de R$ 402.940,00.
- A página de Metas foi renderizada pelo componente de página real, mas com o cache de consultas preparado à mão; portanto o carregamento, a sincronização e o salvamento reais não foram exercitados.
- Os avisos “Sem conexão · exemplo” na página de Inteligência são o comportamento do próprio produto quando a API está indisponível, não uma simulação da captura.
