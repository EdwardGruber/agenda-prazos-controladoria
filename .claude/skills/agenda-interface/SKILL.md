---
name: agenda-interface
description: "Regras do front-end da Agenda de Prazos (src/Index.html, src/Styles.html, src/AppScript.html e pages/): tokens de cor e fonte, os três transportes do callServer, limites das chamadas ao servidor, o build do GitHub Pages, segurança do DOM, as funções de prazo que não se tocam, movimento reduzido e como fechar uma mudança. Use ao criar, alterar, remover ou auditar qualquer parte da interface deste projeto."
---

# Interface da Agenda de Prazos

A interface é uma página só, escrita à mão em HTML, CSS e JavaScript, sem framework, biblioteca ou empacotador. A mesma página roda no GitHub Pages (versão instalável, a única em produção) e na demonstração local com dados fictícios; o `callServer` ainda tem o ramo do Apps Script (ver "Os três transportes"). Toda mudança tem de funcionar nos dois.

## Arquivos

| Arquivo | Papel |
| --- | --- |
| `src/Index.html` | Marcação. Puxa os outros dois com `<?!= include('Styles'); ?>` e `<?!= include('AppScript'); ?>` (marcadores de texto: quem os troca é o `pages/build.js` e o `local-demo/server.js`. Desde o login próprio, de 2026-12-07, o `doGet` do `src/Code.gs` responde só um aviso em texto e não serve mais esta página, e a função `include()` não existe mais). |
| `src/Styles.html` | Todo o CSS, num `<style>`. Os tokens ficam no `:root`. |
| `src/AppScript.html` | Todo o JavaScript, num `<script>`, sem módulos. |
| `pages/` | A casca do GitHub Pages: `build.js`, `access.js` (login do Google só de identidade, sessão guardada no navegador e chamada ao Web App do Apps Script), `login.html`, `sw.js`, `manifest.webmanifest` e os ícones. |

Fora do front-end: `src/*.gs`, `src/appsscript.json`, `local-demo/`, `sample-data/` e `conserto/`. Se a mudança pedir algo nesses arquivos, pare e diga o que falta.

## Decisões do usuário

Estas partes só mudam quando o pedido traz a decisão expressa do usuário (o agente principal escreve "decisão do usuário:" com as palavras dele). Se o pedido só esbarra nelas, devolva como pergunta, mesmo num pedido fechado.

- **Funções de prazo** do `src/AppScript.html`, que implementam a forma de contar ou sinalizar prazos: `easterSundayUtc`, `nationalHolidaysForYear`, `nationalHolidayName`, `isBusinessDayIso`, `businessDaysBetween`, `nonBusinessDayReason`, `renderFatalCountdownHtml`, `classifyForDate`, `sortRecords`, `isProtocoladoSim`, `isProtocoladoNao`, `isCompleteRecord`, `renderAttentionBadgesHtml`, `updateFieldHints` (o aviso de dia não útil no formulário), `priorityClass`, `rowPriorityClass` e as do número CNJ (`isValidCnj`, `formatCnj`, `tribunalFromCnj`, `describeCnj`). Mudar o visual em volta é ajuste técnico; mudar o que elas calculam, a ordem, a cor de estado ou o texto que produzem é decisão do usuário. Os textos estão listados na skill `agenda-textos-ptbr`. O teste "funções de prazo não mudaram" (`tests/interface.test.js`) compara o texto de cada uma com a impressão digital guardada em `tests/fixtures/protected-front-functions.json` e falha se qualquer uma mudar; a impressão só se regrava com a decisão do usuário.
- **Paleta, fonte e layout.**
- **Login, escopos e chamada à API do Pages** (`pages/access.js`, `pages/login.html`), **o build** (`pages/build.js`) e **o service worker** (`pages/sw.js`, inclusive cache e funcionamento sem rede).
- **Dependência nova** e **endereço externo novo**.

## Estrutura da tela ("pauta do dia", redesenho de 2026-12-07)

Layout escolhido pelo usuário (L1): mudar a estrutura é decisão dele. O desenho está em `docs/superpowers/specs/2026-12-07-redesenho-hub-msv-design.md`.

- **Barra lateral** com os três destinos `[data-view]` (Hoje, Agenda, Painel; `aria-current` no ativo) e o rodapé `#sidebarFooter`: acesso, indicador `consultedLabel` ("Consultado às HH:MM", nunca "Sincronizado"), Gerenciar listas, Inicializar IDs, o lugar reservado do botão "Usuários" do login próprio e o **único** `<div class="topbar-actions">` (onde o build do Pages põe o Sair).
- **Barra fixa de vidro fosco** `#pageBar`: `#pageTitle`, navegação de data com "Voltar para hoje", os três contadores em anel `[data-counter]` (filtros com `aria-pressed`, descrição em `#counter*Desc`), `#btnQuickSearch` e `#btnRefresh`. Sem `backdrop-filter`, fundo sólido (`@supports`).
- **Hoje e Agenda** (`#viewList`): `#searchInput` ("Filtrar esta lista"), `#btnFilters` (abre `#filterPanel`), `#newRecord`, `#filterChips`, `#agendaList` com `#loadingState` (esqueleto), `#agendaGroups` (fichas agrupadas por `groupSortedRecords`) e `#emptyState`. A ficha mantém as classes `row-pending` e `row-prio-*` (faixa em `::before` e fundo, com as cores de antes) e abre a gaveta por um `<button>` principal; Protocolado e a edição rápida de próximos passos ficam por cima.
- **Painel** (`#viewPainel`): os gráficos (skill `agenda-graficos`).
- **Celular (até 720 px):** `.bottom-nav` com Hoje, Agenda, Painel e `#btnMore`, que mostra o mesmo `#sidebarFooter` reposicionado pelo CSS (nunca duplicar o `topbar-actions`). Para administrador, o `#btnMore` leva o selo `#moreRequestsCount` com o número de pedidos de acesso.
- **Janelas:** `#filterPanel` e `#quickSearchDialog` (`<dialog>`), `#catalogDialog` e a gaveta (`#editRecordForm` para quem edita, `#recordReadonly` para quem só lê). Todas com nome, foco preso, Esc e foco de volta a quem abriu.
- **Usuários (só administrador):** o botão `#btnUsers` (com o aviso `#usersRequestsCount` de pedidos de acesso), o selo `#moreRequestsCount` (o mesmo número, dentro do `#btnMore` da barra de baixo do celular) e a janela `#usersDialog` vêm do modelo `#usersTemplate` e só existem na página enquanto `isAdmin` for verdadeiro; para os outros papéis, nem escondidos ficam. Os dois avisos saem de `state.meta.pendingAccessRequests` e se atualizam juntos em `renderUsersButton`. Listas `#usersPendingList`, `#usersActiveList` e `#usersBlockedList`, formulário `#usersAddForm` (com a confirmação `#usersAddConfirm`) e aviso `#usersStatus`. As ações de cada linha são botões só com ícone (SVG em linha de `userActionIcon`; nome no `aria-label` e no `title`; 44 px no celular) e nenhuma grava no primeiro clique: Recusar e Bloquear pedem confirmação; Aprovar (Leitor ou Editor), Alterar papel e Reativar pedem o papel. Dar o papel de Administrador (Adicionar, Alterar papel, Reativar) pede confirmação antes do `apiSetUser`, com o foco em "Voltar" (decisão do usuário de 2026-12-08). As chamadas são `apiListUsers` e `apiSetUser` (`add`, `approve`, `setRole`, `block`, `reactivate`); quem decide a permissão é sempre o servidor. Funções puras (testadas): `pendingRequestsText`, `moreRequestsBadge`, `countPendingUsers`, `groupUsers`, `userRoleLabel`, `userDateText`, `userDateSortKey`, `userRowActions`, `userActionIcon`, `userGrantsAdmin`, `userAdminConfirmText`, `userRowDetail`, `userConfirmText`, `userActionDoneText`, `userRowHtml`.
- **Barra de carregamento** `#loadingBar`: acesa pelo `callServer` enquanto houver chamada em andamento (`trackServerCall`).
- **Funções puras da tela** (testadas em `tests/interface.test.js`): `summarizeDay`, `ringFraction`, `ringDescription`, `groupSortedRecords`, `cascadeDelayMs`, `quickSearch`, `quickCommands`, `consultedLabel`, `formatLongDatePtBr`, `weekdayPtBr`, `procNumberHtml`, `loadedAtHHMM`, `scrollBehaviorFor`, `toastDurationFor`, `protocoladoButtonLabel`. Recebem tudo por parâmetro, sem `state`.

## Cor e fonte

- Cor nova não se inventa: todo valor de cor vem de um token do `:root` do `src/Styles.html`. Leia o `:root` antes de qualquer mudança visual. Exemplos: `--ink-black` (`#1c3f53`, o navy), `--brand` (`#93784a`, o dourado), `--brand-deep` (dourado para texto sobre fundo claro), `--text-muted`, e as famílias de estado `--danger-*`, `--warn-*`, `--info-*`, `--ok-*`, `--neutral-*`.
- Paleta A do Hub Mariane S. Volpato (decisão do usuário em 2026-12-07): fundo `--bg-canvas` `#eef1f4`, divisórias `--border` `#dde3e8`, barra lateral `--sidebar-bg` `#15303f` com `--sidebar-text` (branco), `--sidebar-text-2` (`#b9c4cc`), `--sidebar-active` (`#c9b48a`, o filete do item ativo), `--sidebar-hover` e `--sidebar-line`.
- **Cores de sinalização separadas da marca:** juntada no dia, prioridade Alta e Média, data dos pendentes e as faixas das linhas usam só `--signal-navy` (`#1c3f53`), `--signal-gold` (`#93784a`), `--signal-gold-deep` (`#7d6640`) e `--signal-gold-soft` (`#f8f6f2`). Mudar a cor da marca não pode mexer nelas; mudar um `--signal-*` é mudar a sinalização de prazo (decisão do usuário).
- Forma: `--radius-card` (12 px: cartões, gaveta, janela, login), `--radius-control` (10 px: botões e campos), `--radius-sm` (8 px: caixas pequenas), `--radius-pill` (999 px: etiquetas e selos). Uma sombra só, `--shadow-float`, para o que flutua (gaveta, janela, avisos, login); cartões sem sombra, com contorno `--border`.
- O código já tem cores escritas por extenso fora do `:root`: no `src/Styles.html` e nos gráficos do `src/AppScript.html`, em atributos de SVG (`fill`, `stroke`, `stop-color`) e estilos em linha, onde `var()` nem sempre funciona. Um literal novo só é aceito se for igual ao valor de um token. A antiga exceção `#a8896a` (gradiente neon da linha do tempo) saiu com o neon em 2026-12-08; não há cor fora dos tokens.
- Os comentários de contraste ao lado dos tokens (como "5,46:1 sobre branco") mudam junto com o valor.
- Fontes (decisão do usuário em 2026-12-07, opção F2), carregadas do Google Fonts no `src/Index.html`: Plus Jakarta Sans (`--font-sans`) no texto e Source Serif 4 (`--font-serif`, pesos 500 e 600) só em títulos (título da página, nome na barra lateral, título da gaveta, da janela "Gerenciar listas", do login e da lista). Títulos de gráfico ficam na Plus Jakarta Sans. Texto base de 14 px; nenhum texto abaixo de 12 px, salvo a tabela antiga até ser substituída pelas fichas.
- O `theme_color` do `pages/manifest.webmanifest` e a meta `theme-color` do `pages/build.js` são `#111111`, fora dos tokens.

## Os três transportes

`callServer(methodName, payload)` no `src/AppScript.html` escolhe:

1. **GitHub Pages:** `window.agendaPages.call`, definido em `pages/access.js`, que manda `{ method, payload, session }` por `fetch` ao endereço `/exec` do Web App (a sessão vem do `apiLogin`, depois do botão do Google). É o único transporte em produção.
2. **Apps Script:** `google.script.run.withSuccessHandler(...).withFailureHandler(...)`. Em produção não existe mais (o `doGet` não serve página); o ramo continua no `callServer` porque a demonstração local o imita.
3. **Demonstração local:** `local-demo/server.js` imita o `google.script.run` e só aceita os métodos da lista `RPC_METHODS`: `apiGetAgendaData`, `apiSaveRecord`, `apiEnsureStableIds`, `apiCreateRecord`, `apiChangeOption`, `apiListUsers`, `apiSetUser`. O perfil do demo (`/api/demo/set-role`) é `ADMIN`, `EDITOR` ou `VIEWER`.

Chame só funções que já existem nos três. Função nova de servidor é mudança fora do front-end (servidor e a lista `API_METHODS_` do `src/Code.gs`, a lista `RPC_METHODS` do `local-demo/server.js`, a lista `allowed` do teste "só métodos de servidor existentes" em `tests/interface.test.js`, `gas-runtime.js` e testes): pare e devolva ao agente principal.

A demonstração local (`/api/rpc`) chama as funções do servidor direto, com o perfil escolhido em `/api/demo/set-role`: ela não passa pela sessão nem pela triagem do `doPost` (método, sessão e papel). Quem cobre esse caminho são os testes D de `tests/run-tests.js`, que chamam o servidor como a versão instalável.

## Limites das chamadas ao servidor

- A versão publicada não usa mais o HtmlService nem o `google.script.run`: a página é servida pelo GitHub Pages, fora de IFRAME do Google, e conversa com o Web App por `fetch` (`pages/access.js`). Só a demonstração local imita o `google.script.run`, por uma ponte que repassa cada chamada ao `/api/rpc`.
- Recurso externo só por HTTPS. Hoje há só o Google Fonts e, no Pages, o script do Google Identity Services.
- Parâmetros e respostas viajam em JSON: tipos simples, objetos e arrays. Nunca `Date`, função ou elemento do DOM. Datas viajam como texto ISO (`aaaa-mm-dd`), como o app já faz.
- Cada chamada é uma execução do Apps Script na cota da conta dona do script. Não dispare chamadas em laço.
- Toda chamada trata a falha: o padrão do app é rejeitar com `Error` e avisar com `showToast` ou `showGlobalAlert`.

## Build do GitHub Pages

O `pages/build.js` troca literalmente quatro marcadores do `src/Index.html`: `<?!= include('Styles'); ?>`, `<body>`, `<div class="topbar-actions">` (onde entra o botão Sair, `id="logout"`) e `<?!= include('AppScript'); ?>`. Ele falha se sobrar `<?` ou faltar `id="logout"`. O `npm test` cobre só partes disso: `buildConfig` e `configScript` (em `tests/pages.test.js`) e a presença de cada marcador uma única vez no `src/Index.html` (teste "marcadores do build presentes uma vez", em `tests/interface.test.js`); a troca dos marcadores e as duas conferências finais só rodam no build, e uma falha nelas só apareceria no fluxo do GitHub, depois do push. Por isso, mudar um desses marcadores é mudar o build (decisão do usuário), e qualquer mudança no `src/Index.html` ou em `pages/` se confere também com `npm run build:pages` (seção "Fechar uma mudança"). Nunca edite `dist/`: é gerado pelo build.

O `pages/sw.js` só trata navegação e não guarda nada em cache. Sem rede, mostra uma página em pt-BR que pede conexão. Uma agenda aberta com dados velhos poderia mostrar um prazo que já mudou.
- Os arquivos de `pages/` copiados como estão para `dist/` ficam na lista `PAGES_FILES` do `build.js`, testada em `tests/pages.test.js`. A `privacidade.html` (política de privacidade pública, autônoma: sem script e sem recurso de fora; link no rodapé do cartão de login) é um deles e não passa pela troca de marcadores. Ela repete no próprio `<style>` os tokens que usa, com os mesmos nomes e valores do `:root` (há teste): mudar um desses tokens no `:root` obriga a mudar lá também.

## DOM e segurança

- Todo dado que vem da planilha entra no HTML por `escapeHtml()` ou por `textContent`. Nunca concatene valor cru em `innerHTML`, nem em atributo.
- Nada de framework, biblioteca, empacotador ou módulo ES. O JavaScript é um script único incluído na página.
- Regiões que anunciam mudanças a leitores de tela, já presentes na página: `#demoBanner` (`role="status"`), `#globalAlert` (`role="alert"`), `#catalogStatus` (`role="status"`), `#cnjHint`, `#dataFatalHint`, `#referenceDateDisplay` e `#toastContainer` (`aria-live="polite"`), `#quickSearchStatus` (`role="status"`) e, no Pages, `#loginMessage` (`role="status"`, em `pages/login.html`). Atualização assíncrona nova reaproveita esse padrão, com a região presente na página antes de receber texto.

## Movimento

- O JavaScript tem `prefersReducedMotion()`, e `animateNumber()` já o respeita. Toda animação nova em JavaScript consulta essa função.
- O CSS tem um `@media (prefers-reduced-motion: reduce)` com uma regra para `*, *::before, *::after` que zera duração e atraso de animação e de transição, deixa uma volta só e tira a rolagem suave. Ela cobre toda animação nova em CSS; mesmo assim, nada de `infinite` (WCAG 2.2.2) e só `transform`, `opacity` e `stroke-dashoffset` animados.
- Rolagem programada usa `{ behavior: scrollBehaviorFor(prefersReducedMotion()) }`, nunca `'smooth'` fixo.
- A antiga nota VIS-03 ("animação só onde comunica estado") foi substituída pela decisão do usuário de 2026-12-07: "quero animações também, nada estático nem quadrado dmais. quero um ar de tecnológico também." O movimento aprovado (fichas em sequência, contadores em anel, barra de carregamento, troca de página, busca rápida) está no desenho `docs/superpowers/specs/2026-12-07-redesenho-hub-msv-design.md`, seção "Movimento".

## Larguras

As quebras de layout são 1240, 980 e 720 px (`@media (max-width: ...)`). Confira os dois lados de cada uma (1241 e 1240, 981 e 980, 721 e 720) e também 320 px.

## Navegador

- **Demonstração local**, com dados fictícios: `npm start`, em `http://127.0.0.1:3000`. É onde se confere a agenda e os gráficos.
- **`dist/` local** montado sem credenciais: `npm run build:pages` e depois `python -m http.server 8080 --bind 127.0.0.1 --directory dist`, em `http://localhost:8080`. Sem credenciais ele mostra só a tela de login, com o aviso de configuração no lugar do botão do Google: serve para conferir o build, o login, o manifesto e o service worker, não a agenda.
- Encerre ao terminar qualquer servidor que você iniciou. Nunca abra a implantação real, nem entre com a conta do escritório.

## Fechar uma mudança

1. `npm test` passando (regra 6 do `CLAUDE.md`). Ele cobre funções do `AppScript.html`, partes do CSS e da marcação (`tests/interface.test.js`), o `pages/access.js` e a configuração do build (`tests/pages.test.js`), mas não a página montada pelo build.
2. Se mexeu no `src/Index.html` ou em `pages/`: `npm run build:pages` termina com "Agenda gerada em dist/".
3. Se mudou o comportamento para quem usa a agenda, atualizar o `README.md` na mesma passagem.
4. Entregar o resumo do diff: arquivo, o que mudou e por quê.
