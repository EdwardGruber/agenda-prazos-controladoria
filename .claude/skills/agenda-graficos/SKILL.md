---
name: agenda-graficos
description: "Regras dos gráficos e do painel da Agenda de Prazos (src/AppScript.html: SVG da linha do tempo, do anel e da linha do topo; barras em HTML de responsáveis, prioridades e tribunais): o que cada gráfico conta e não pode mudar sem o usuário, acessibilidade, contraste, uso de cor, movimento e como conferir. Use ao criar, alterar, remover ou auditar gráficos, contadores animados ou o painel."
---

# Gráficos da Agenda de Prazos

## Como os gráficos são feitos

Não há biblioteca de gráficos nem `createElementNS`: tudo é montado como texto e inserido por `innerHTML`, com os rótulos passados por `escapeHtml()`. Mantenha esse padrão. `renderAnalytics(refIso, animate)` desenha o painel só com os registros completos (`state.records.filter(isCompleteRecord)`).

**Onde ficam (redesenho de 2026-12-07, decisão do usuário "Graficos em painel: Sim"):** os 5 gráficos ficam na página **Painel** (`#viewPainel`, `#analyticsSection`) e só são desenhados quando ela está aberta. Um clique que filtra (responsável, prioridade, tribunal, protocolo) aplica o filtro e leva à página **Agenda**; um clique num dia da linha do tempo muda a data consultada e leva à página **Hoje**. Os contadores da pauta (pendentes, fatais, juntadas) ficam na barra fixa, com anel que mede a parte da pauta do dia (`summarizeDay`, `ringFraction`, `ringDescription`); o que o anel mede é decisão do usuário.

**Em SVG:**

- `renderTimelineChart`: linha do tempo, com os modos `'prazos'` e `'entradas'` (`state.timelineMode`), barras sólidas num cartão claro (sem curva de tendência, sem brilho e sem pulso desde 2026-12-08, decisão do usuário "Gráfico sem curva de tendência e sem neon"). O SVG é `role="group"` com `aria-label` de `timelineChartLabel(mode, primeiro, último)` ("Prazos por dia, de 04/12 a 13/12, com a data consultada destacada"). Cada dia é um `<g class="timeline-bar-group" data-chart-date tabindex="0" role="button" aria-label="dd/mm: N processo(s), M não protocolado(s)">`, com `<title>` igual e a moldura `.timeline-focus` no `:focus-visible`; clique, Enter e espaço (`openChartDay`) mudam a data consultada e abrem Hoje, e o dia focado pelo teclado rola até ficar inteiro.
- `renderProtocoloDonut`: anel de Protocolado (`.donut-svg-anim`, `#donutPctValue`). O desenho do anel tem `aria-hidden="true"`; a legenda são dois `<button>` (`data-chart-proto="Sim"` e `"Não"`) que filtram a agenda.

**Em HTML (barras):** cada linha é um `<button>` com o nome, o total e um `div.bar-track`, e filtra a agenda ao clicar.

- `renderResponsaveisChart`: ranking por responsável (`data-chart-resp`). O primeiro leva o selo "Mais prazos" (no lugar de "Líder" e "Maior carga", decisão do usuário de 2026-12-07); em empate, vai para o primeiro em ordem alfabética, como antes (mudar isso muda o que o gráfico conta). O círculo com iniciais fica sobre `--brand-deep` (5,46:1) e o `<small>` das contagens tem 12 px.
- `renderPrioridadesChart`: por prioridade (`data-chart-prio`).
- `renderTribunaisChart`: por tribunal (`data-chart-tribunal`).

Há também os contadores animados por `animateNumber()`. O visual neon (filtros `feGaussianBlur`, halo pulsante, cartão escuro `chart-card-dark`) e a linha decorativa do topo (`renderHeroSparkline`) saíram em 2026-12-08, por decisão do usuário; não voltam sem pedido dele.

## O que o usuário decide

Só muda com a decisão expressa do usuário no pedido (o agente principal escreve "decisão do usuário:"); se o pedido só esbarra nisso, devolva como pergunta.

- **O que um gráfico conta:** critério, agrupamento, modos, quais registros entram, ordem, limites (como os 6 primeiros responsáveis e as 5 primeiras prioridades) e totais. É regra de produto.
- **Cores de prioridade, urgência e estado** (`priorityClass`, `rowPriorityClass`, as classes `bar-fill-*` por prioridade, os selos e as famílias de token de estado). Fazem parte de como a agenda sinaliza prazos.
- **Acrescentar uma alternativa visível** (resumo em texto, tabela em `<details>`): muda o que o painel mostra.
- **Paleta e fonte.**

Ajuste técnico, que não muda o que se vê nem o que se conta: nome acessível, `aria-hidden` em decoração, regra de movimento reduzido, foco visível e acesso por teclado ao que já é clicável.

## Acessibilidade

- **SVG com significado:** `role="img"` e um nome (`aria-label`, ou um `<title>` apontado por `aria-labelledby`) que diz o que o gráfico mostra. Exceção: SVG com partes focáveis (a linha do tempo) usa `role="group"` com o nome, porque `img` esconderia as partes do leitor de tela. **SVG ou camada decorativa** (o desenho do anel, trilho): `aria-hidden="true"`; se estiver por cima de algo clicável, também `pointer-events: none`.
- **Barras em HTML:** são `<button>`, e o nome vem do texto de dentro (nome e total). Mantenha o texto visível e o foco visível; não ponha `role="img"` nelas.
- **Teclado:** todo elemento clicável de gráfico também se alcança com Tab e se aciona com Enter ou espaço, com foco visível (como os dias da linha do tempo desde 2026-12-08).
- Os dados de cada gráfico também precisam existir em texto para quem não vê o desenho. A forma (texto só para leitor de tela, resumo visível, tabela) é decisão do usuário; enquanto ele não decide, proponha.
- Contraste: 3:1 para barras, linhas, fatias e marcas contra o fundo (WCAG 1.4.11) e 4,5:1 para texto (1.4.3).
- Nunca só a cor para separar séries ou estados (1.4.1): rótulo direto, legenda com texto ou outro sinal.
- Números alinhados com `font-variant-numeric: tabular-nums`.

## Cor

Cor só de token do `:root` do `src/Styles.html`. Nos atributos de SVG e estilos em linha dos gráficos, o código repete o valor do token por extenso (como `#93784a` e `#1c3f53`); literal novo tem de ser igual ao valor de um token. Desde 2026-12-08 as barras da linha do tempo são sólidas: `#93784a` (`--brand`) na data consultada, `#1c3f53` (`--navy`) nos dias com prazo e `#eceef0` (`--bg-muted`) nos vazios; o vermelho dos pendentes é `#b42318`. Os gradientes saíram com o neon, e não há mais exceção de cor fora dos tokens. Validador de paleta, como o da skill `dataviz`, só relata: nunca troca a paleta do projeto.

## Movimento

- Regra: gráfico só anima quando `animate` é verdadeiro e `prefersReducedMotion()` é falso, e toda classe CSS que anima (como `.donut-svg-anim`, `.bar-anim-x` e `.neon-surge`) tem regra no `@media (prefers-reduced-motion: reduce)`.
- Desde 2026-12-07 o bloco de movimento reduzido cobre `*, *::before, *::after` (ver a skill `agenda-interface`), e nenhuma animação é infinita: o pulso do marcador roda 2 vezes.
- O painel é consultado várias vezes por dia: animação curta e discreta, sem atrasar a leitura dos números.

## Antes de entregar

- Conferir na demonstração local (`npm start`, dados fictícios) os gráficos com nenhum registro, um registro e muitos, e com nomes longos de responsável e de tribunal; nas larguras 1240, 980, 720 e 320 px; com o teclado; e com movimento reduzido.
- `npm test` passando.
