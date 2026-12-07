---
name: agenda-graficos
description: "Regras dos gráficos e do painel da Agenda de Prazos (src/AppScript.html: SVG da linha do tempo, do anel e da linha do topo; barras em HTML de responsáveis, prioridades e tribunais): o que cada gráfico conta e não pode mudar sem o usuário, acessibilidade, contraste, uso de cor, movimento e como conferir. Use ao criar, alterar, remover ou auditar gráficos, contadores animados ou o painel."
---

# Gráficos da Agenda de Prazos

## Como os gráficos são feitos

Não há biblioteca de gráficos nem `createElementNS`: tudo é montado como texto e inserido por `innerHTML`, com os rótulos passados por `escapeHtml()`. Mantenha esse padrão. `renderAnalytics(refIso, animate)` desenha o painel só com os registros completos (`state.records.filter(isCompleteRecord)`).

**Em SVG:**

- `renderTimelineChart`: linha do tempo, com os modos `'prazos'` e `'entradas'` (`state.timelineMode`). Tem `role="img"` e `aria-label="Gráfico neon de volume por data"`. As barras são grupos `<g data-chart-date>` clicáveis, que filtram a agenda pela data.
- `renderProtocoloDonut`: anel de Protocolado (`.donut-svg-anim`, `#donutPctValue`). O SVG não tem papel nem nome acessível; a legenda são dois `<button>` (`data-chart-proto="Sim"` e `"Não"`) que filtram a agenda.
- `renderHeroSparkline`: linha pequena do topo, decorativa (`aria-hidden="true"`).

**Em HTML (barras):** cada linha é um `<button>` com o nome, o total e um `div.bar-track`, e filtra a agenda ao clicar.

- `renderResponsaveisChart`: ranking por responsável (`data-chart-resp`).
- `renderPrioridadesChart`: por prioridade (`data-chart-prio`).
- `renderTribunaisChart`: por tribunal (`data-chart-tribunal`).

Há também os contadores animados por `animateNumber()`. O brilho "neon" vem de filtros `feGaussianBlur` (`stdDeviation` entre 2,4 e 3,4) e do pulso `.neon-beacon .neon-halo`. Esse visual foi escolhido pelo usuário.

## O que o usuário decide

Só muda com a decisão expressa do usuário no pedido (o agente principal escreve "decisão do usuário:"); se o pedido só esbarra nisso, devolva como pergunta.

- **O que um gráfico conta:** critério, agrupamento, modos, quais registros entram, ordem, limites (como os 6 primeiros responsáveis e as 5 primeiras prioridades) e totais. É regra de produto.
- **Cores de prioridade, urgência e estado** (`priorityClass`, `rowPriorityClass`, as classes `bar-fill-*` por prioridade, os selos e as famílias de token de estado). Fazem parte de como a agenda sinaliza prazos.
- **Acrescentar uma alternativa visível** (resumo em texto, tabela em `<details>`): muda o que o painel mostra.
- **Paleta, fonte e o visual neon.**

Ajuste técnico, que não muda o que se vê nem o que se conta: nome acessível, `aria-hidden` em decoração, regra de movimento reduzido, foco visível e acesso por teclado ao que já é clicável.

## Acessibilidade

- **SVG com significado** (linha do tempo, anel): `role="img"` e um nome (`aria-label`, ou um `<title>` apontado por `aria-labelledby`) que diz o que o gráfico mostra. **SVG ou camada decorativa** (linha do topo, brilho, trilho): `aria-hidden="true"`; se estiver por cima de algo clicável, também `pointer-events: none`.
- **Barras em HTML:** são `<button>`, e o nome vem do texto de dentro (nome e total). Mantenha o texto visível e o foco visível; não ponha `role="img"` nelas.
- **Clique sem teclado:** os grupos `<g data-chart-date>` da linha do tempo respondem a clique, mas não são focáveis. Dar caminho por teclado é ajuste técnico.
- Os dados de cada gráfico também precisam existir em texto para quem não vê o desenho. A forma (texto só para leitor de tela, resumo visível, tabela) é decisão do usuário; enquanto ele não decide, proponha.
- Contraste: 3:1 para barras, linhas, fatias e marcas contra o fundo (WCAG 1.4.11) e 4,5:1 para texto (1.4.3).
- Nunca só a cor para separar séries ou estados (1.4.1): rótulo direto, legenda com texto ou outro sinal.
- Números alinhados com `font-variant-numeric: tabular-nums`.

## Cor

Cor só de token do `:root` do `src/Styles.html`. Nos atributos de SVG e estilos em linha dos gráficos, o código repete o valor do token por extenso (como `#93784a` e `#1c3f53`); literal novo tem de ser igual ao valor de um token. O `#a8896a` do gradiente da linha do tempo é exceção existente (ver a skill `agenda-interface`). Validador de paleta, como o da skill `dataviz`, só relata: nunca troca a paleta do projeto.

## Movimento

- Regra: gráfico só anima quando `animate` é verdadeiro e `prefersReducedMotion()` é falso, e toda classe CSS que anima (como `.donut-svg-anim`, `.bar-anim-x` e `.neon-surge`) tem regra no `@media (prefers-reduced-motion: reduce)`.
- Hoje o código não cumpre tudo: o bloco de movimento reduzido só cobre `.modal-drawer`, e o pulso `.neon-beacon .neon-halo` é infinito e aparece mesmo com movimento reduzido. Corrigir isso é ajuste técnico.
- O painel é consultado várias vezes por dia: animação curta e discreta, sem atrasar a leitura dos números.

## Antes de entregar

- Conferir na demonstração local (`npm start`, dados fictícios) os gráficos com nenhum registro, um registro e muitos, e com nomes longos de responsável e de tribunal; nas larguras 1240, 980, 720 e 320 px; com o teclado; e com movimento reduzido.
- `npm test` passando.
