# Redesenho Hub Mariane S. Volpato — plano de execução

> **Para quem executa:** as tarefas de front-end são do `arquiteto` (`CLAUDE.md`, "Arquiteto (front-end)"), continuado entre as etapas por `SendMessage`. As tarefas marcadas "agente principal" são da sessão principal. Ao fim de cada etapa, **parar e mostrar ao usuário**; a etapa seguinte só começa com o ok dele. Passos com caixa (`- [ ]`) para acompanhar.

**Objetivo:** trocar a cara de planilha da agenda pela "pauta do dia" do Hub Mariane S. Volpato, com paleta marinho e dourado, títulos com serifa, fichas, busca rápida e movimento fluido, sem mudar nada do que se conta ou se sinaliza.

**Arquitetura:** a mesma página única (`src/Index.html`, `src/Styles.html`, `src/AppScript.html`) e a casca do Pages. A lógica nova da tela fica em funções puras do `src/AppScript.html`, que recebem os dados por parâmetro (sem `state`), para os testes as extraírem pelo nome. A marcação e o CSS são conferidos por testes estáticos (texto dos arquivos) e no navegador da demonstração local.

**Tecnologia:** HTML, CSS e JavaScript escritos à mão, sem biblioteca; Node 18+ para os testes (`node:test`, `vm`, `crypto`); Google Fonts (Plus Jakarta Sans e Source Serif 4).

**Desenho:** `docs/superpowers/specs/2026-12-07-redesenho-hub-msv-design.md`. Quem executa lê os dois.

## Restrições globais

- Branch `redesenho-hub`, criado a partir do `main` (`fe9625d`), numa pasta separada (worktree). Nada na pasta do login próprio (`login-proprio`).
- Commit, push, junção de branches e publicação: só quando o usuário pedir. No lugar de "commit", cada etapa termina em "mostrar ao usuário".
- Toda chamada ao arquiteto começa com a linha "Sem conserto aberto." e traz as linhas "decisão do usuário:" da etapa, com as palavras dele, copiadas deste plano.
- Funções de prazo intocadas: `easterSundayUtc`, `nationalHolidaysForYear`, `nationalHolidayName`, `isBusinessDayIso`, `businessDaysBetween`, `nonBusinessDayReason`, `renderFatalCountdownHtml`, `classifyForDate`, `sortRecords`, `isProtocoladoSim`, `isProtocoladoNao`, `isCompleteRecord`, `renderAttentionBadgesHtml`, `updateFieldHints`, `priorityClass`, `rowPriorityClass`, `isValidCnj`, `formatCnj`, `tribunalFromCnj`, `describeCnj`.
- Cores e textos de estado de prazo iguais aos de hoje.
- Sem biblioteca, framework, módulo ES ou empacotador; dado da planilha só por `escapeHtml()` ou `textContent`.
- Só os métodos de servidor que existem: `apiGetAgendaData`, `apiSaveRecord`, `apiEnsureStableIds`, `apiCreateRecord`, `apiChangeOption`.
- `src/Index.html` com exatamente um `<body>`, um `<div class="topbar-actions">`, um `<?!= include('Styles'); ?>` e um `<?!= include('AppScript'); ?>`.
- Cor nova vira token no `:root`, com o comentário de contraste.
- Larguras conferidas: 1241/1240, 981/980, 721/720 e 320 px.
- "Reduzir movimento" ligado: nada anima, os números aparecem prontos.
- Fecho de cada tarefa: `npm test` passa e `npm run build:pages` termina com "Agenda gerada em dist/".
- Navegador só na demonstração local (`npm start`, `http://127.0.0.1:3000`); encerrar o servidor no fim.

## Pontos de atenção

1. **Pauta vazia numa data:** anéis vazios, nenhum grupo, o estado vazio de hoje. Testado na Tarefa 3.1 (`summarizeDay([])`, `ringFraction(0, 0)`, `groupSortedRecords([])`).
2. **Prazo fatal e juntada no mesmo dia:** aparece uma vez, no grupo "Fatal no dia", e conta nos dois contadores. Testado na Tarefa 3.1.
3. **Busca rápida** com número sem pontuação, número parcial, nome com acento e mais de 8 resultados (mostra 8 e o total). Testado na Tarefa 3.2.
4. **Leitor (somente leitura):** a busca rápida não oferece "Novo prazo"; a ficha não oferece a edição rápida. Testado na Tarefa 3.2 (`quickCommands(false)`) e conferido no navegador com o perfil "Somente leitura".
5. **"Reduzir movimento" ligado:** nada pisca nem desliza. Testado na Tarefa 0.1 (bloco global e ausência de `infinite` e de `behavior: 'smooth'`) e conferido no navegador.

---

## Etapa 0 — base e ajustes técnicos

### Tarefa 0.0: pasta, branch e testes de guarda (agente principal)

**Arquivos:**
- Criar: `tests/front-loader.js`, `tests/interface.test.js`, `tests/fixtures/protected-front-functions.json`
- Alterar: `package.json` (script `test`), `CLAUDE.md` (o mesmo texto do item 9 que está no branch `login-proprio`, para a junção não dar conflito)
- Mover para a pasta nova: o desenho e este plano (hoje fora do git, na pasta do login)

**Interfaces:**
- Produz: `loadFrontFunctions(names: string[]) => Record<string, Function>` em `tests/front-loader.js`, igual à de `tests/run-tests.js:485-500` (cópia intencional: não mexer no `run-tests.js`, que o login próprio também altera); `readSrc(relPath: string) => string`.

- [ ] **Passo 1:** Criar a pasta com a skill `superpowers:using-git-worktrees`: branch `redesenho-hub` a partir de `main`. Conferir `git -C <pasta> log --oneline -1` mostrando `fe9625d`.
- [ ] **Passo 2:** Mover o desenho e este plano para `docs/superpowers/` da pasta nova e apagá-los da pasta do login (são só deste trabalho). Trazer o `CLAUDE.md` do commit `4b0abdf` do `login-proprio` (`git checkout 4b0abdf -- CLAUDE.md`, na pasta nova) e conferir que o diff contra `main` é só o item 9, `docs/superpowers/`, e a renumeração da "Raiz" para 10.
- [ ] **Passo 3:** Gravar `tests/fixtures/protected-front-functions.json`: para cada função de prazo da lista global, o SHA-256 do corpo extraído do `src/AppScript.html` de `main`.
- [ ] **Passo 4:** Escrever em `tests/interface.test.js` (com `node:test`) os testes de guarda:
  - `funções de prazo não mudaram`: o SHA-256 de cada corpo é igual ao do arquivo de referência;
  - `marcadores do build presentes uma vez`: `<body>`, `<div class="topbar-actions">` e os dois `include` aparecem exatamente uma vez no `src/Index.html`;
  - `só métodos de servidor existentes`: todo `callServer('<nome>'` do `src/AppScript.html` está na lista das restrições globais.
- [ ] **Passo 5:** Script `test` do `package.json`: `node tests/run-tests.js && node --test tests/pages.test.js tests/interface.test.js`. Rodar `npm test`: tudo passa.
- [ ] **Passo 6:** `local-demo/server.js`: acrescentar `<meta name="viewport" content="width=device-width, initial-scale=1">` ao HTML servido. `npm test` passa e a página abre a 375 px sem zoom.

### Tarefa 0.1: ajustes técnicos que sobrevivem ao layout novo (arquiteto)

Itens 2, 3, 4, 5, 6, 7, 10, 11 e a parte do 8 sobre o anel do protocolo (lista no desenho). Os itens 1 e 9 e o resto do 8 ficam para as etapas 3 e 4.

**Arquivos:** `src/Styles.html`, `src/AppScript.html`, `src/Index.html`, `tests/interface.test.js`.

**Interfaces (produz):**
- `scrollBehaviorFor(reduced: boolean) => 'auto' | 'smooth'`; todo `scrollIntoView` passa a usar `{ behavior: scrollBehaviorFor(prefersReducedMotion()) }`.
- `toastDurationFor(type: string, durationMs?: number) => number`: `0` para `'danger'` (fica até fechar); senão `durationMs`, ou `3600` se não vier.
- `protocoladoButtonLabel(value: string) => string`: `'Protocolado: '` seguido do texto que o botão mostra hoje para esse valor.
- Tokens novos no `:root`, com os valores de hoje: `--signal-navy: #1c3f53`, `--signal-gold: #93784a`, `--signal-gold-deep: #7d6640`, `--signal-gold-soft: #f8f6f2`.

- [ ] **Passo 1: testes que falham**, em `tests/interface.test.js`:
  - `toastDurationFor`: `('danger') === 0`, `('danger', 5000) === 0`, `('info') === 3600`, `('ok', 2000) === 2000`;
  - `protocoladoButtonLabel`: `('Não')` e `('Sim')` começam com `'Protocolado: '` e contêm o texto visível do botão de hoje;
  - `movimento reduzido global`: `src/Styles.html` tem `@media (prefers-reduced-motion: reduce)` com uma regra para `*, *::before, *::after` que zera duração de animação e de transição;
  - `sem animação infinita`: `src/Styles.html` não contém `infinite`;
  - `sem rolagem suave fixa`: `src/AppScript.html` não contém `behavior: 'smooth'`;
  - `sinais com tokens próprios`: as regras de `.badge-juntada`, `.prio-alta`, `.prio-media`, `.is-juntada-today`, `.row-prio-alta` e `.row-prio-media` usam só `var(--signal-…)` para cor, e o `:root` tem os quatro tokens com os valores acima;
  - `anel do protocolo escondido do leitor de tela`: o `<svg` gerado em `renderProtocoloDonut` tem `aria-hidden="true"`;
  - `situação não é rótulo`: o texto "Situação na data consultada" não está dentro de um `<label`.
- [ ] **Passo 2:** `npm test`: os testes novos falham.
- [ ] **Passo 3:** Implementar. Gaveta (item 4): ao abrir, fundo com `inert` e foco no título; Tab circula dentro; Esc fecha; ao fechar, o foco volta ao botão que abriu (inclusive depois de salvar, de conflito e da edição rápida). Botão Protocolado (5): `aria-label` vindo de `protocoladoButtonLabel`. "Escrever próximos passos" (6): contorno visível no foco. Avisos de erro (7): botão "Fechar" e duração de `toastDurationFor`. Ícone da busca (10): `aria-hidden="true"`.
- [ ] **Passo 4:** `npm test` passa; `npm run build:pages` termina com "Agenda gerada em dist/".
- [ ] **Passo 5: navegador:** gaveta só pelo teclado (abrir, Tab, Esc, foco de volta); aviso de erro fica até fechar; nada visível mudou de cor.
- [ ] **Passo 6: mostrar ao usuário** e esperar o ok para a Etapa 1.

---

## Etapa 1 — nome

Linhas para o arquiteto: "decisão do usuário: pode até renomear para Hub Mariane S. Volpato" · "decisão do usuário: Nome curto: Hub Volpato" · "decisão do usuário: Trocar o texto da página sem internet (sw.js)".

### Tarefa 1.1: Hub Mariane S. Volpato (arquiteto)

**Arquivos:** `src/Index.html`, `pages/login.html`, `pages/manifest.webmanifest`, `pages/sw.js` (só o texto), `README.md`, `tests/run-tests.js:410` (só o texto esperado), `tests/interface.test.js`.

- [ ] **Passo 1: testes que falham:**
  - `título novo`: `src/Index.html` tem `<title>Hub Mariane S. Volpato — Agenda de prazos</title>`;
  - `marca na barra lateral`: `src/Index.html` contém `MV`, `Hub Mariane S. Volpato` e `Controladoria jurídica · Direito bancário`;
  - `manifesto`: `name === 'Hub Mariane S. Volpato — Agenda de prazos'` e `short_name === 'Hub Volpato'`;
  - `login e página sem internet`: `pages/login.html` e `pages/sw.js` contêm `Hub Mariane S. Volpato`;
  - `nome antigo sumiu`: nenhum arquivo de `src/Index.html` ou `pages/` contém `Agenda de Prazos — Controladoria`.
- [ ] **Passo 2:** `npm test`: os novos falham.
- [ ] **Passo 3:** Implementar. Em `tests/run-tests.js:410`, trocar só o texto esperado para `Hub Mariane S. Volpato — Agenda de prazos`. No `pages/login.html`, só emblema, nome, subtítulo e rodapé; o botão e o fluxo de login não mudam. No `pages/sw.js`, só o texto da página sem internet. `README.md`: título.
- [ ] **Passo 4:** `npm test` passa; `npm run build:pages` termina com "Agenda gerada em dist/".

### Tarefa 1.2: título da aba no Apps Script (agente principal)

- [ ] **Passo 1:** `src/Code.gs:10`: `.setTitle('Hub Mariane S. Volpato — Agenda de prazos')`. `npm test` passa.
- [ ] **Passo 2: mostrar ao usuário** (demonstração local e a tela de login do `dist/` montado sem credenciais). Avisar que, na versão do Google, o título novo só aparece com nova versão do Apps Script, quando ele pedir. Esperar o ok para a Etapa 2.

---

## Etapa 2 — identidade

Linhas para o arquiteto: "decisão do usuário: Paleta: A — marinho e dourado com barra lateral escura · Fonte: F2 — serifada nos títulos" · "decisão do usuário: quero animações também, nada estático nem quadrado dmais. quero um ar de tecnológico também." · "decisão do usuário: Tirar a linguagem de planilha (16)".

### Tarefa 2.1: paleta, fonte, forma e textos (arquiteto)

**Arquivos:** `src/Index.html`, `src/Styles.html`, `src/AppScript.html`, `pages/login.html`, `tests/interface.test.js`.

**Interfaces (produz):** tokens `--bg-canvas: #eef1f4`, `--sidebar-bg: #15303f`, `--sidebar-text-2: #b9c4cc`, `--sidebar-active: #c9b48a`, `--border: #dde3e8`, `--font-serif: "Source Serif 4", Georgia, serif`; raios `--radius-card: 12px`, `--radius-control: 10px`, `--radius-pill: 999px`. Os da Etapa 3 usam estes nomes.

- [ ] **Passo 1: testes que falham:**
  - `tokens da paleta A e da fonte`: o `:root` tem os valores acima;
  - `fonte dos títulos carregada`: o link do Google Fonts no `src/Index.html` pede `Source+Serif+4` e `Plus+Jakarta+Sans`;
  - `sem linguagem de planilha`: `src/Index.html` e `src/AppScript.html` não contêm `Colunas A a P`, `(Col. `, `Coluna A (`, `Fuso:` nem `Planilha: ` (lista do desenho, "Linguagem de planilha"). A numeração dos cartões ("01 · …", inclusive a exceção "02 · Vencimento") sai na Etapa 3, junto com os cartões;
  - `textos de onde se grava continuam`: `Confirmar gravação na planilha` continua no `src/Index.html`.
- [ ] **Passo 2:** `npm test`: os novos falham.
- [ ] **Passo 3:** Implementar no layout atual: paleta A, Source Serif 4 (500 a 600) nos títulos, escala de 14 a 15 px de base e mínimo de 12 px **fora da tabela antiga**, cantos arredondados com os raios acima, uma sombra só para o que flutua. Letras de coluna e identificador estável vão para um `<details>` "Detalhes técnicos" no fim da gaveta. A tela de login acompanha paleta e fonte.
- [ ] **Passo 4:** `npm test` passa; `npm run build:pages` termina com "Agenda gerada em dist/".
- [ ] **Passo 5: navegador** nas larguras globais: contraste do texto secundário sobre `#eef1f4` (≥ 4,5:1); as cores de prazo iguais às de antes (comparar com captura do `main`).
- [ ] **Passo 6 (agente principal):** atualizar `agenda-interface` (fonte, tokens novos, nota VIS-03 substituída pela decisão do usuário) e `agenda-textos-ptbr` (textos que saíram).
- [ ] **Passo 7: mostrar ao usuário** e esperar o ok para a Etapa 3.

---

## Etapa 3 — pauta do dia

Linhas para o arquiteto: "decisão do usuário: Layout: L1 — pauta do dia · Graficos em painel: Sim" · "decisão do usuário: acho que pode ser o 1. mas com alguns ajustes: contadores em anel e barra de carregamento no topo; busca rápida; barra de vidro fosco;" · "decisão do usuário: o anel mede a parte da pauta do dia" · "decisão do usuário: Faixa e fundo como hoje" · "decisão do usuário: Item "Mais" no rodapé" · "decisão do usuário: Gaveta sem dados repetidos (17)" · "decisão do usuário: Protocolado: Manter um clique".

### Tarefa 3.1: contagens, anéis e grupos (arquiteto)

**Arquivos:** `src/AppScript.html`, `tests/interface.test.js`.

**Interfaces (produz):**
- `summarizeDay(records: Array, refIso: string) => { pending: number, fatal: number, juntada: number, total: number }`: `total` é o número de registros com `inAttentionView`; usa `classifyForDate`.
- `ringFraction(count: number, total: number) => number`: `count / total` limitado a [0, 1]; `0` se `total` for 0.
- `ringDescription(kind: 'pending' | 'fatal' | 'juntada', count: number, total: number) => string`.
- `groupSortedRecords(sorted: Array, refIso: string) => Array<{ key: 'pending' | 'fatal' | 'juntada' | 'others', title: string, records: Array }>`: percorre a lista já ordenada pelo `sortRecords` e abre um grupo novo onde o peso muda (pendente 1, fatal 2, juntada 3, demais 4); títulos `Pendentes de conferência`, `Fatal no dia`, `Juntada no dia`, `Demais prazos`; grupo vazio não aparece.
- `cascadeDelayMs(index: number) => number | null`: `index * 50` para `index < 12`; `null` a partir de 12.

- [ ] **Passo 1: testes que falham** (data fixa `2026-12-07`; registros com `dataFatal.iso`, `dataJuntada.iso`, `protocolado`):
  - `summarizeDay([], d)` é `{ pending: 0, fatal: 0, juntada: 0, total: 0 }`;
  - com um pendente (fatal `2026-12-04`, Protocolado `Não`), um fatal no dia e um fatal **e** juntada no dia: `{ pending: 1, fatal: 2, juntada: 1, total: 3 }`;
  - `ringFraction(0, 0) === 0`, `ringFraction(2, 6)` ≈ `1/3`, `ringFraction(7, 6) === 1`;
  - `ringDescription('pending', 2, 6) === '2 pendentes de conferência, de 6 prazos na pauta'`; `ringDescription('fatal', 1, 1) === '1 fatal no dia, de 1 prazo na pauta'`; `ringDescription('juntada', 0, 0) === '0 juntadas no dia, de 0 prazos na pauta'`;
  - `groupSortedRecords([], d)` é `[]`; na lista pendente, fatal, fatal+juntada, juntada, outro: chaves `['pending', 'fatal', 'juntada', 'others']`, e o fatal+juntada fica só no grupo `fatal`;
  - `cascadeDelayMs(0) === 0`, `cascadeDelayMs(11) === 550`, `cascadeDelayMs(12) === null`.
- [ ] **Passo 2:** `npm test`: os novos falham.
- [ ] **Passo 3:** Implementar as cinco funções. `renderAgenda` passa a usar `summarizeDay` para as contagens (as mesmas de hoje).
- [ ] **Passo 4:** `npm test` passa.

### Tarefa 3.2: busca rápida e indicador da consulta (arquiteto)

**Arquivos:** `src/AppScript.html`, `tests/interface.test.js`.

**Interfaces (produz):**
- `quickSearch(sorted: Array, query: string, limit: number) => { results: Array, total: number }`: filtra com `matchesSearch`, mantendo a ordem recebida (o chamador passa `sortRecords(state.records, refIso)`); consulta em branco devolve `{ results: [], total: 0 }`.
- `quickCommands(canEdit: boolean) => Array<{ id: 'hoje' | 'agenda' | 'painel' | 'novo' | 'atualizar', label: string }>`: rótulos `Ir para Hoje`, `Ir para Agenda`, `Ir para Painel`, `Novo prazo` (só com `canEdit`), `Atualizar`.
- `consultedLabel(status: 'loading' | 'ok' | 'error', hhmm: string) => string`: `Consultando…`, `Consultado às <hhmm>`, `Falha ao consultar`.

- [ ] **Passo 1: testes que falham:**
  - `quickSearch` acha `0802145-12.2025.8.12.0001` por `08021451220258120001`, por `0802145` e pelo próprio número com pontuação; acha `São José` por `sao jose`; com 20 iguais e `limit` 8, devolve 8 e `total` 20; consulta `'  '` devolve `[]` e 0;
  - `quickCommands(false)` não tem `novo`; `quickCommands(true)` tem os cinco, nesta ordem;
  - `consultedLabel('ok', '15:05') === 'Consultado às 15:05'`, e os outros dois textos.
- [ ] **Passo 2:** `npm test`: os novos falham.
- [ ] **Passo 3:** Implementar as três funções.
- [ ] **Passo 4:** `npm test` passa.

### Tarefa 3.3: a tela nova (arquiteto)

**Arquivos:** `src/Index.html`, `src/Styles.html`, `src/AppScript.html`, `README.md`, `tests/interface.test.js`.

**Interfaces:** consome as funções das Tarefas 3.1 e 3.2 e os tokens da 2.1.

- [ ] **Passo 1: testes que falham:**
  - `três destinos`: o `src/Index.html` tem os botões Hoje, Agenda e Painel e não tem mais `role="tab"`, `tablist` nem o botão `btnToggleAnalytics`;
  - `cartões antigos saíram`: não contém `kpi-index`, `01 · `, `02 · `, `03 · `, `04 · ` nem `Exibidos na carteira`;
  - `aviso dos pendentes intacto`: contém, sem mudança, `Data fatal anterior + Protocolado = Não ou em branco — a passagem da data, sozinha, não comprova perda de prazo`;
  - `sem tabela`: não contém `<table class="agenda-table"`;
  - `nada abaixo de 12 px`: nenhum `font-size` em px abaixo de 12 no `src/Styles.html` nem nos `style=""` do `src/Index.html`;
  - `topbar-actions no rodapé da barra lateral`: o `<div class="topbar-actions">` fica dentro do `<aside`.
- [ ] **Passo 2:** `npm test`: os novos falham.
- [ ] **Passo 3:** Implementar conforme o desenho, seções "Estrutura da tela" a "Movimento":
  - barra lateral com os três destinos, `aria-current` no ativo (item 9) e rodapé com acesso, listas, IDs, indicador (`consultedLabel`), Sair e o lugar reservado do botão "Usuários";
  - barra fixa de vidro fosco (`backdrop-filter`, fundo sólido sem suporte) com data em serifa, navegação de data, "Voltar para hoje", contadores em anel (`summarizeDay`, `ringFraction`, `ringDescription`, `aria-pressed`, descrição dos textos dos cartões antigos), "Buscar (Ctrl K)" e "Atualizar";
  - fichas: grupos de `groupSortedRecords`, aviso dos pendentes sob o título do grupo, classes `row-pending` e `row-prio-*` com os valores exatos de `src/Styles.html:1602-1633` do `main`, datas como no desenho, número inteiro (item 1), link principal no nome do cliente, Protocolado e edição rápida por cima, cascata com `cascadeDelayMs`;
  - "Filtrar esta lista" mais painel de filtros com etiquetas removíveis;
  - busca rápida (Ctrl+K, Cmd+K, "/", botão): `quickSearch` com `limit` 8, `quickCommands(state.userAccess.canEdit)`, setas, Enter, Esc com foco de volta;
  - barra de carregamento dentro do `callServer` (contador de chamadas em andamento) e esqueleto na primeira carga, mantendo o texto do `#loadingState` para o leitor de tela;
  - gaveta nova (17), com os `id` usados pelo script;
  - celular: barra do rodapé com Hoje, Agenda, Painel e "Mais" (o rodapé da barra lateral reposicionado);
  - movimento da tabela do desenho, só `transform`, `opacity` e `stroke-dashoffset`; a cascata das fichas e a contagem dos números não se repetem a cada tecla digitada no filtro (só na carga, na troca de data e na troca de página).
- [ ] **Passo 4:** `npm test` passa; `npm run build:pages` termina com "Agenda gerada em dist/".
- [ ] **Passo 5: navegador**, nas larguras globais, como Editor e como Somente leitura:
  - o primeiro prazo aparece sem rolar a 1440×900;
  - número do processo inteiro a 320 px, sem rolagem lateral;
  - cada prazo do `main` no mesmo grupo, ordem, cor e texto de estado (comparar a lista da data fixa da demonstração);
  - "Mais" no celular abre o painel com Sair (no `dist/`) e as ações;
  - busca rápida só pelo teclado;
  - sem `backdrop-filter` (desligado nas ferramentas do navegador), a barra fica legível;
  - com "reduzir movimento" (emulação do navegador): nada anima.
- [ ] **Passo 6:** `README.md`: navegação (Hoje, Agenda, Painel), busca rápida, filtros e o "Mais" do celular.
- [ ] **Passo 7 (agente principal):** atualizar as três skills `agenda-*` (estrutura, funções novas, textos novos, exceção "02 · Vencimento" retirada do glossário).
- [ ] **Passo 8: mostrar ao usuário** e esperar o ok para a Etapa 4.

---

## Etapa 4 — Painel

Linhas para o arquiteto: "decisão do usuário: Gráfico sem curva de tendência e sem neon (19)" · "decisão do usuário: Trocar Líder e Maior carga por Mais prazos (20)" · "decisão do usuário: Graficos em painel: Sim".

### Tarefa 4.1: gráficos na página Painel (arquiteto)

**Arquivos:** `src/Index.html`, `src/Styles.html`, `src/AppScript.html`, `README.md`, `tests/interface.test.js`.

- [ ] **Passo 1: testes que falham:**
  - `sem neon`: `src/Styles.html` e `src/AppScript.html` não contêm `neon` nem `chart-card-dark`;
  - `sem curva de tendência`: `src/AppScript.html` não contém `buildSmoothBezierPath(` nem `Tendência`;
  - `ranking sem competição`: não contém `Líder` nem `Maior carga`, e contém `Mais prazos`;
  - `nome do gráfico de fluxo`: o `aria-label` do gráfico de fluxo não contém `neon` e começa com `Prazos por dia` ou `Entradas`;
  - `nada abaixo de 12 px nos gráficos`: nenhum `font-size` abaixo de 12 (em px ou atributo SVG) no `src/AppScript.html`.
- [ ] **Passo 2:** `npm test`: os novos falham.
- [ ] **Passo 3:** Implementar: os 5 gráficos na página Painel, contando o que contam hoje; cartão claro na linha do tempo; dia da linha do tempo escolhível pelo teclado (resto do item 8); clique que filtra aplica o filtro e vai para Agenda; clique num dia muda a data e vai para Hoje; barras continuam crescendo ao abrir.
- [ ] **Passo 4:** `npm test` passa; `npm run build:pages` termina com "Agenda gerada em dist/".
- [ ] **Passo 5: navegador:** os números de cada gráfico iguais aos do `main` na data fixa da demonstração; navegação pelo teclado na linha do tempo.
- [ ] **Passo 6 (agente principal):** atualizar `agenda-graficos` (neon e tendência retirados, "Mais prazos", página Painel). `README.md` atualizado pelo arquiteto.
- [ ] **Passo 7 (agente principal):** conferência final: `npm test`, `python -B -m unittest discover -s conserto/testes -v`, `npm run build:pages`, `git -C <pasta> status` (nada commitado) e o resumo ao usuário dos arquivos alterados e do que fica com ele (commit, junção com o `login-proprio`, nova versão do Apps Script, publicação).
