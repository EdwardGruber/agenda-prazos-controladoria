# Desenho — redesenho do front-end: Hub Mariane S. Volpato

Data: 2026-12-07. Situação: aprovado pelo usuário em 2026-12-07; construído em 2026-12-08 (etapas 0 a 4) no branch `worktree-redesenho-hub`, sem commit.

## Por quê

Palavras do usuário: "tá muito feio esse sistema. precisa ser algo com mais cara de sistema de advogado, pode até renomear para Hub Mariane S. Volpato. mas preciso que seja funcional, intuitivo, visual, bonito. sem cara de planilha de excel." Depois de ver as opções: "quero animações também, nada estático nem quadrado demais. quero um ar de tecnológico também."

O arquiteto auditou a interface na demonstração local (1440×900 e 1024×768) e achou o que dá a "cara de planilha":

- a lista de prazos é uma tabela de 10 colunas, com cabeçalho cinza em maiúsculas e rolagem lateral até em 1440 px;
- o número do processo aparece cortado em todas as linhas (152 px para 161 a 166 px de texto);
- a tela fala a língua da planilha ("Colunas A a P", "Col. E", "Coluna A ("3")", "Planilha / Aba / Fuso");
- a lista começa cerca de 2.600 px abaixo do topo (4 cartões, 5 gráficos e 6 filtros antes dela);
- há três controles para a mesma coisa (menu lateral, abas "Atenção do dia / Toda a agenda" e o botão "Ocultar gráficos");
- 69 textos visíveis com menos de 11 px, e todos os cartões brancos com a mesma sombra;
- a gaveta de detalhe mostra os mesmos dados duas vezes (leitura e formulário).

## O que o usuário decidiu

| Assunto | Decisão |
| --- | --- |
| Nome | "Hub Mariane S. Volpato". Nome curto sob o ícone: "Hub Volpato". |
| Paleta | **A — marinho e dourado, com barra lateral escura.** |
| Fonte | **F2 — Plus Jakarta Sans no texto e Source Serif 4 só nos títulos.** |
| Layout | **L1 — "Pauta do dia"**, com os gráficos numa página "Painel" à parte. |
| Movimento | **Direção 1, "fluido e discreto"**, com quatro acréscimos da direção 2: contadores em anel, barra de carregamento no topo, busca rápida (Ctrl+K) e barra de vidro fosco. Ficaram de fora a grade de pontos no fundo e o brilho que segue o mouse. |
| Aprovados | Ajustes técnicos 1 a 11; tirar a linguagem de planilha (16); gaveta sem dados repetidos (17); gráfico sem curva de tendência e sem neon (19); trocar "Líder" e "Maior carga" por "Mais prazos" (20); trocar o texto da página sem internet no `pages/sw.js`. |
| Não aprovado | Tirar a contagem animada dos números (18): **os números continuam contando**. |
| Protocolado | O botão da lista **continua gravando com um clique** (21). |
| Ritmo | **Etapa por etapa**, com conferência do usuário entre elas. |
| Anel dos contadores | Mede **a parte da pauta do dia**: quantos prazos daquele grupo sobre o total de prazos na pauta da data consultada. |
| Cor da ficha | **Faixa lateral e fundo tingido como hoje** (mesmas classes, mesmas cores, mesma precedência). |
| Celular | As ações da barra lateral vão para um item **"Mais"** na barra do rodapé. |
| Ordem com o login próprio | **Em paralelo, em pasta própria**: branch novo a partir do `main`, numa pasta separada (worktree). As telas do login próprio (tarefas 5 e 6 do plano dele) são feitas depois de juntar os dois, já no visual novo. |

## Objetivos

1. A primeira tela responde "o que exige atenção hoje" sem rolar: data, contadores e a lista em fichas.
2. Nenhum texto expõe a estrutura da planilha (letras de coluna, nomes de aba, fuso, numeração "01 · …"); o número do processo aparece sempre inteiro. Textos que dizem onde o app grava ("Confirmar gravação na planilha") continuam, porque os colegas também editam a planilha direto.
3. Identidade de escritório (marinho, dourado, títulos com serifa) com ar tecnológico (movimento fluido, vidro fosco, busca rápida, anéis, carregamento no topo).
4. Nada quadrado demais: cantos arredondados e etiquetas em pílula.
5. Funciona igual no Apps Script, no GitHub Pages e na demonstração local, do celular (320 px) à tela grande.
6. Acessível: teclado, leitor de tela, foco visível, "reduzir movimento" respeitado.

## Fora do escopo

- Qualquer mudança no que se conta ou se sinaliza: funções de prazo, ordem, cores e textos de estado (lista na skill `agenda-interface`, seção "Decisões do usuário").
- Servidor (`src/*.gs`), exceto o título da aba no `src/Code.gs` (feito pelo agente principal, não pelo arquiteto).
- Login, escopos e chamada à API do Pages (`pages/access.js`); o login próprio tem desenho separado (`2026-12-07-login-proprio-design.md`).
- Cache e funcionamento sem rede do `pages/sw.js` (só o texto muda).
- Ícones do app (`pages/icon-192.png`, `pages/icon-512.png`): imagem nova é trabalho à parte.
- Visão "Semana" (L2) e "Quadro" (L3).
- Biblioteca, framework ou dependência nova.
- Renomear o repositório ou o endereço do site (mexeria no login do Google e nas configurações do GitHub).

## O que seria fracasso, mesmo bonito

- Um prazo mudar de grupo, de ordem, de cor de estado ou de texto de estado.
- Uma animação atrasar o trabalho (esperar a animação para clicar) ou mostrar número errado depois de terminar.
- Algo que só funciona num dos três ambientes, ou o build do Pages quebrar.
- Perder acesso por teclado ou leitor de tela que existe hoje.

## Caminhos considerados

| Assunto | Opções | Escolha e motivo |
| --- | --- | --- |
| Paleta | A marinho/dourado com barra escura; B a de hoje; C grafite/dourado | **A**: autoridade e continuidade com a paleta atual (herdada do LB Hub), sem mexer em cor de prazo. B muda pouco; C perde a continuidade e isola o marinho de "Juntada" e "Alta". |
| Fonte | F1 só Plus Jakarta; F2 + Source Serif 4 nos títulos; F3 serifada do sistema | **F2**: ar de escritório; vem do mesmo Google Fonts já em uso. |
| Layout | L1 pauta do dia; L2 semana; L3 quadro por situação | **L1**: os pendentes de conferência (no passado) não cabem numa semana; o quadro sugere arrastar para protocolar. |
| Movimento | 1 fluido e discreto; 2 tecnológico marcante; mínimo (descartado: contraria "nada estático") | **1 com quatro acréscimos de 2**, escolha do usuário. |

## Como fica

### Estrutura da tela

```
┌──────────────┬───────────────────────────────────────────────────────┐
│ MV           │ [barra de vidro fosco, fixa no topo ao rolar]          │
│ Hub Mariane  │ Segunda-feira, 7 de dezembro      ‹ Hoje ›  [📅]       │
│ S. Volpato   │ (◔ 2 pendentes) (◔ 3 fatais) (◔ 2 juntadas)  [Buscar ⌘K]│
│              ├───────────────────────────────────────────────────────┤
│ ▌Hoje     6  │ [Filtrar esta lista…] [Filtros (2)] [Novo prazo]       │
│  Agenda  10  │ Pendentes de conferência (2)                           │
│  Painel      │ ┃04/12│ Distribuidora Vale Verde S.A.      [Pendente]    │
│              │ ┃ qui │ 0802145-12.2025.8.12.0001 · TJMS · Renunciar     │
│ ──────────   │ ┃     │ Próximos passos: …                               │
│ Acesso:      │ ┃     │ (RN) Rafael Nogueira · Alta · Protocolado: Não   │
│ Editor       │ Fatal no dia (3)                                       │
│ Consultado   │ …                                                      │
│ às 15:05 ●   │                                                        │
│ Sair         │                                                        │
└──────────────┴───────────────────────────────────────────────────────┘
```

- **Barra lateral** marinho escuro (`#15303f`): emblema "MV" com contorno dourado, "Hub Mariane S. Volpato" em serifa, subtítulo "Controladoria jurídica · Direito bancário". Três destinos: **Hoje**, **Agenda**, **Painel**, com contagem. Item ativo com filete dourado claro (`#c9b48a`).
- **Rodapé da barra lateral** (é nele que fica o `<div class="topbar-actions">`, onde o build do Pages põe o Sair): o selo de acesso de hoje (`userAccessBadge`, "Editor" ou "Somente leitura" e o e-mail), "Gerenciar listas" e "Inicializar IDs estáveis" (quando aparecem hoje), a hora da consulta com o indicador e o Sair. Fica reservado um lugar para o botão "Usuários" do login próprio, que só administradores verão.
- **Indicador da consulta:** "Consultado às 15:05", com um ponto dourado que pisca de leve depois de cada carga. Não afirma "Sincronizado": o app não recarrega sozinho e os colegas mexem na planilha direto. Enquanto carrega: "Consultando…"; se a carga falhar: "Falha ao consultar" na cor de perigo, com o aviso de erro que já existe.
- **"Atualizar"** continua visível, como botão na barra fixa (além de aparecer na busca rápida).
- **No celular** (até 720 px), a barra lateral some e os três destinos viram uma barra no rodapé, também de vidro fosco, com um quarto item, **"Mais"**, que abre um painel com o conteúdo do rodapé da barra lateral (acesso, Gerenciar listas, Inicializar IDs, hora da consulta, Atualizar e Sair). O painel é o mesmo elemento do rodapé, reposicionado pelo CSS, para o `topbar-actions` continuar único.
- **Hoje** é a pauta da data consultada (o escopo `attention` de hoje). O cabeçalho mostra a data por extenso em serifa; quando a data consultada não é hoje, aparece "Voltar para hoje".
- **Agenda** é a carteira inteira (escopo `all`), com a mesma ficha e os mesmos filtros.
- **Painel** reúne os 5 gráficos, contando exatamente o que contam hoje. Clicar num gráfico que filtra (responsável, prioridade) aplica o filtro e leva à Agenda; clicar num dia da linha do tempo muda a data consultada e leva a Hoje.
- Some o quarto cartão ("Exibidos na carteira"): o total vira o número no cabeçalho da lista. Somem as abas e o botão "Ocultar gráficos".

### Barra de vidro fosco

O cabeçalho da área principal (data, navegação de data, contadores e busca) fica **fixo no topo** e vira vidro fosco quando a lista rola por baixo: fundo marinho ou claro translúcido com `backdrop-filter: blur()`. Sem suporte a `backdrop-filter`, o fundo fica sólido. A barra do rodapé no celular usa o mesmo efeito. A barra lateral continua sólida.

### Contadores em anel

Os três contadores (pendentes de conferência, fatais no dia, juntadas no dia) ganham um anel pequeno à esquerda do número. Ao carregar, o anel se preenche junto com a contagem do número (que já existe, `animateNumber`). Cores do anel: as mesmas da família de estado de cada contador (âmbar, vermelho, marinho), vindas dos tokens.

- **O que o anel mede (decisão do usuário):** a parte da pauta do dia. Preenchimento = contagem do grupo ÷ total de prazos na pauta da data consultada (o tamanho da lista de atenção, sem filtros). Um prazo pode estar em dois grupos (fatal e juntada no mesmo dia), então os anéis podem somar mais de 100%. Com pauta vazia, os anéis ficam vazios. As contagens vêm do mesmo laço de `classifyForDate` que já existe em `renderAgenda`.
- **Nome acessível:** o contador diz o número e a proporção ("2 pendentes de conferência, de 6 prazos na pauta"); o desenho do anel fica escondido do leitor de tela.
- **Filtro:** cada contador também é um filtro. Clicar mostra só aquele grupo; clicar de novo desfaz. Funciona como botão de alternância (`aria-pressed`).
- **Os textos explicativos dos cartões de hoje** não se perdem. O aviso do cartão de pendentes ("Data fatal anterior + Protocolado = Não ou em branco — a passagem da data, sozinha, não comprova perda de prazo") vai, sem mudar uma letra, para baixo do título do grupo "Pendentes de conferência". Os dos outros dois cartões viram a descrição do contador (dica ao passar o mouse e `aria-describedby`).

### Fichas de prazo

- Um bloco único, com filetes finos entre as fichas e cantos de 12 px.
- **Cor (decisão do usuário):** cada ficha mantém a faixa lateral colorida e o fundo tingido de hoje, com as mesmas classes (`rowPriorityClass`, `row-pending`), as mesmas cores e a mesma precedência (a cor da prioridade cobre a do pendente, como hoje). Muda só a forma (ficha arredondada em vez de linha de tabela).
- **Datas:** tudo o que as duas colunas de data mostram hoje aparece na ficha, com o mesmo texto, a mesma cor e o mesmo estilo; nada é retirado. O bloco à esquerda mostra a data fatal (dia/mês e dia da semana, em algarismos alinhados), com a cor de estado de hoje, a contagem "em N dias úteis" e o aviso de dia não útil logo abaixo. A data da juntada aparece numa linha própria da ficha ("Juntada: 07/12"), com o estilo de hoje (sublinhado dourado quando é no dia). Sem data fatal, o bloco mostra o mesmo que a coluna mostra hoje.
- Ao centro: cliente em destaque, número do processo **inteiro** (quebrando nos pontos se faltar espaço), tribunal, tipo, próximos passos (até 2 linhas), responsável com iniciais em círculo, prioridade, Protocolado. À direita, os selos de situação (`renderAttentionBadgesHtml`, inclusive "Cadastro incompleto").
- A contagem "em N dias úteis" e os selos continuam vindo das funções de prazo, sem mudança.
- **Grupos** com título: "Pendentes de conferência", "Fatal no dia", "Juntada no dia" e, na Agenda, "Demais prazos". Os grupos seguem exatamente os pesos 1 a 4 do `sortRecords`, que não muda: o título é inserido onde o peso muda.
- A ficha abre a gaveta por um link principal (o nome do cliente) que, pelo CSS, cobre a ficha inteira para o clique; Enter no link também abre. Dois controles ficam por cima, com foco e nome próprios: o botão Protocolado (grava com um clique, como hoje) e a edição rápida de "Próximos passos" para quem edita (clicar no texto edita ali mesmo e "Revisar" abre a confirmação, como hoje).
- No celular, as fichas empilham os campos.

### Filtros

Campo "Filtrar esta lista" (o mesmo `searchInput` de hoje) e um botão "Filtros" que abre um painel com os cinco seletores. Os filtros ativos aparecem como etiquetas removíveis; o botão mostra quantos estão ativos.

### Busca rápida (Ctrl+K)

- Abre por Ctrl+K (Cmd+K no Mac), por "/" fora de campos de texto e pelo botão "Buscar" da barra fixa (no celular, um ícone).
- Janela central com campo e lista de resultados. Procura em **toda a carteira já carregada**, com o mesmo `matchesSearch` de hoje (cliente e número do processo, com ou sem pontuação). Cada resultado mostra cliente, número, data fatal e o selo de situação na data consultada.
- Também lista atalhos: ir para Hoje, Agenda, Painel; "Novo prazo" (só para quem edita); "Atualizar".
- Setas escolhem, Enter abre (o processo abre na gaveta), Esc fecha e devolve o foco a quem abriu.
- Não chama o servidor. Até 8 resultados; se houver mais, uma linha diz quantos e oferece abrir a Agenda já filtrada.

### Barra de carregamento no topo

Uma linha dourada fina no alto da janela enquanto qualquer chamada ao servidor está em andamento (carregar, atualizar, salvar, protocolar). Ela avança sozinha e some ao terminar. Na primeira carga, a lista mostra fichas-esqueleto com brilho em vez do texto "Carregando prazos da planilha...". O texto continua disponível para o leitor de tela.

### Gaveta de detalhe (item 17)

Sem dados repetidos. Seções: **Processo** (número, cliente, tribunal, tipo), **Datas** (fim do prazo, limite para juntada, data fatal, data da juntada), **Andamento** (próximos passos, responsável, priorização, Protocolado, situação na data consultada), **Observações** (da controladoria e do advogado), **Histórico**. Quem edita vê os campos editáveis; quem só lê vê os mesmos campos como texto. As letras de coluna e o identificador estável ficam num "Detalhes técnicos" recolhido no fim. O fluxo "Revisar e salvar", a confirmação e o painel de conflito continuam iguais. Os `id` usados pelo script são mantidos (ou trocados junto no script).

### Painel (gráficos)

- Os 5 gráficos continuam contando o que contam hoje.
- Linha do tempo (19): sai a curva de "Tendência" e o brilho neon; ficam as barras, os números e o marcador da data consultada. O cartão escuro vira cartão claro como os outros. A legenda deixa de citar "Tendência".
- Ranking (20): "Líder" e "Maior carga" viram "Mais prazos".
- As barras continuam crescendo ao abrir o Painel.

### Movimento

| Onde | O que acontece | Duração |
| --- | --- | --- |
| Fichas | entram em sequência (sobem 8 a 10 px e aparecem), atraso de 40 a 70 ms entre elas, só nas primeiras 12 | 300 a 450 ms |
| Ficha ao passar o mouse | sobe 2 px e o contorno fica dourado | 150 a 200 ms |
| Botões | afundam de leve ao clicar | 100 ms |
| Contadores | o número conta (já existe) e o anel se preenche junto | cerca de 700 ms |
| Troca de página (Hoje, Agenda, Painel) | o conteúdo sai e entra com deslize curto e transparência | 200 a 250 ms |
| Gaveta | desliza da direita (já existe) | 280 ms |
| Painel de filtros e busca rápida | abrem com leve aumento e transparência | 150 a 200 ms |
| Indicador da consulta | o ponto pisca de leve no máximo 2 vezes depois de cada carga | — |
| Barra de carregamento | avança enquanto houver chamada | — |
| Esqueleto | brilho passando enquanto carrega | — |
| Gráficos | barras crescem, anel do protocolo gira (já existem, sem neon) | até 700 ms |

Regras: só `transform` e `opacity` (e `stroke-dashoffset` nos anéis); nada bloqueia clique; animação de lista não se repete a cada tecla digitada no filtro; com "reduzir movimento" ligado, tudo aparece pronto e parado (CSS e `prefersReducedMotion()`). Esta decisão substitui a nota "VIS-03: animação só onde comunica estado" do `src/Styles.html` (decisão do usuário: "quero animações também, nada estático").

### Cor, forma e fonte

- Paleta A: fundo `#eef1f4`; cartões e fichas `#ffffff`; barra lateral `#15303f` com texto branco e secundário `#b9c4cc`; filete ativo `#c9b48a`; divisórias `#dde3e8`; botão principal marinho `#1c3f53`; dourado `#93784a` / `#7d6640` só como destaque.
- Antes da troca de paleta (item 11), as cores de sinalização (juntada, prioridade Alta e Média, data dos pendentes) ganham tokens próprios com os valores de hoje, para não mudarem junto com a marca.
- Cantos: 12 px em cartões, fichas e gaveta; 8 a 10 px em botões e campos; pílula (999 px) em etiquetas, contadores e selos.
- Sombras: uma só, suave, nos elementos que flutuam (gaveta, busca rápida, painel de filtros, barra fixa); o resto sem sombra.
- Fonte: Source Serif 4 (peso 500 a 600) na data da pauta, nos títulos de página e no título da gaveta; Plus Jakarta Sans no resto. Texto base de 14 a 15 px, nenhum texto abaixo de 12 px, menos maiúsculas. Números de processo e datas com algarismos alinhados (`font-variant-numeric: tabular-nums`).
- Todo valor de cor novo vira token no `:root`, com o comentário de contraste.

### Nome (item 15)

- `<title>` da página: "Hub Mariane S. Volpato — Agenda de prazos". O teste `tests/run-tests.js` que confere o título passa a esperar o nome novo.
- Barra lateral: emblema "MV", "Hub Mariane S. Volpato", "Controladoria jurídica · Direito bancário". Título da página Hoje: a data; da Agenda: "Agenda de prazos"; do Painel: "Painel".
- `pages/login.html`: emblema, nome e subtítulo novos, no visual novo (só a apresentação; o botão e o fluxo de login não mudam).
- `pages/manifest.webmanifest`: `name` "Hub Mariane S. Volpato — Agenda de prazos", `short_name` "Hub Volpato".
- `pages/sw.js`: só o texto da página sem internet (autorizado pelo usuário).
- `README.md`: título e descrição da navegação.
- `src/Code.gs`: `.setTitle(...)` com o nome novo, feito pelo agente principal. Na versão do Google, só aparece depois de nova versão do Apps Script, quando o usuário pedir.

### Linguagem de planilha (item 16)

Saem da tela: "Dados do Registro (Colunas A a P)", as letras de coluna nos rótulos ("(Col. E)", "(C)", "(K)" etc.), "Coluna A ("3") / Identificador Estável", "Planilha: … • Aba: …", "Fuso: America/Sao_Paulo", a numeração "01 · Prioridade / 02 · Vencimento / 03 · Peças / 04 · Visão ativa" e "Exibidos na carteira". As letras de coluna e o identificador estável vão para o "Detalhes técnicos" recolhido da gaveta, para quem mantém a planilha. Ficam como estão: os textos que dizem onde o app grava ("Confirmar gravação na planilha", painel de conflito, mensagens de carga e de gravação, aviso de somente leitura) e todos os textos protegidos de prazo, inclusive a dica de "Cadastro incompleto". O nome do botão "Inicializar IDs estáveis" não muda.

## Ajustes técnicos aprovados (itens 1 a 11)

1. Número do processo inteiro e sem rolagem lateral.
2. O pulso do marcador dourado roda no máximo 2 vezes e respeita "reduzir movimento" (WCAG 2.2.2).
3. Entrada em cascata, destaque de processo novo, rolagens suaves e animações dos gráficos respeitam "reduzir movimento".
4. A gaveta prende o foco enquanto aberta (fundo `inert`) e devolve o foco a quem a abriu (WCAG 2.4.3).
5. O botão Protocolado ganha nome estável ("Protocolado: Não"), contendo o texto visível (WCAG 4.1.2 e 2.5.3).
6. Foco visível em "Escrever próximos passos" (WCAG 2.4.7 e 1.4.11).
7. Avisos de erro ficam até a pessoa fechar, com botão "Fechar" (WCAG 2.2.1).
8. Nome do gráfico de fluxo diz o que mostra; desenho do anel do protocolo escondido do leitor de tela; dia do gráfico escolhível pelo teclado.
9. As abas viram botões de alternância e o menu ganha `aria-current` (com o layout novo, vale para os três destinos).
10. "Situação na data consultada" vira texto comum; ícone da busca com `aria-hidden`.
11. Tokens próprios para as cores de sinalização, com os valores de hoje.

Todos os componentes novos (busca rápida, painel de filtros, contadores-filtro, barra do celular) seguem o mesmo padrão: nome acessível, foco visível, Esc fecha, foco devolvido, região `aria-live` já presente na página antes de receber texto.

## Restrições

- Uma página só, HTML, CSS e JavaScript à mão, sem biblioteca. Tudo de dado por `escapeHtml()` ou `textContent`.
- O build do Pages troca literalmente `<body>`, `<div class="topbar-actions">`, `<?!= include('Styles'); ?>` e `<?!= include('AppScript'); ?>`. O layout novo mantém um `<div class="topbar-actions">` exatamente assim (no rodapé da barra lateral, onde entra o Sair), ou o build não muda e a etapa para.
- Funções de prazo intocadas; os testes extraem algumas pelo nome e conferem textos e a classe `is-near`.
- Nenhuma chamada nova ao servidor; só `apiGetAgendaData`, `apiSaveRecord`, `apiEnsureStableIds`, `apiCreateRecord`, `apiChangeOption`.
- HtmlService: IFRAME do Google, recursos só por HTTPS (Google Fonts já em uso).
- Larguras: 1240, 980, 720 e 320 px, conferindo os dois lados de cada quebra.
- Centenas de fichas montadas de uma vez em "Agenda" devem continuar rápidas; a cascata só anima as primeiras 12.

## Etapas (cada uma conferida pelo usuário antes da seguinte)

Cada etapa termina com `npm test`, `npm run build:pages` e conferência na demonstração local, em tela grande e no celular.

Para não caprichar em peças que a etapa 3 vai substituir (a tabela, as abas, a linha do tempo neon), alguns ajustes técnicos são entregues junto com a peça nova que os recebe:

0. **Ajustes técnicos que sobrevivem ao layout novo:** 2, 3, 4, 5, 6, 7, 10, 11 e a parte do 8 sobre o anel do protocolo. Quase nada muda na aparência. Junto, o agente principal acrescenta a linha `<meta name="viewport">` à demonstração local (`local-demo/server.js`), para dar para conferir o celular.
1. **Nome** (item 15), inclusive `pages/login.html`, `manifest`, `sw.js` (texto), `README.md` e, pelo agente principal, `src/Code.gs`.
2. **Identidade**: paleta A, fonte F2, escala de tamanhos, cantos arredondados e textos sem planilha (16), ainda no layout atual. A tabela antiga recebe a paleta e a fonte, mas não a escala nova (mínimo de 12 px), que pioraria a rolagem lateral numa peça que sai na etapa 3.
3. **Pauta do dia**: barra lateral com três destinos, barra fixa de vidro fosco, contadores em anel, fichas agrupadas (aqui entram os itens 1 e 9), filtros em painel, busca rápida, barra de carregamento, esqueleto, movimento, gaveta nova (17), barra do rodapé com "Mais" no celular. Atualiza o `README.md`.
4. **Painel**: gráficos na página própria, sem curva e sem neon (19), "Mais prazos" (20), e o resto do item 8 (nome do gráfico de fluxo, dia escolhível pelo teclado).

Quem aplica: o `arquiteto` (front-end, testes da mudança e `README.md`), continuado entre as etapas. O agente principal faz o que fica fora do arquiteto (`src/Code.gs`, `local-demo/server.js`) e atualiza, no fim de cada etapa, as três skills próprias (`agenda-interface`, `agenda-graficos`, `agenda-textos-ptbr`) com tokens, fonte, estrutura e textos novos.

## Regras e documentos que mudam junto

- `README.md`: nome, navegação (Hoje, Agenda, Painel), busca rápida, filtros.
- Skills próprias `agenda-*`: fonte (Source Serif 4 nos títulos), tokens novos, nota VIS-03 substituída, estrutura de navegação e textos novos.
- `CLAUDE.md`: não muda regra. O título "Agenda de Prazos da Controladoria" pode ficar.

## Relação com o login próprio

O login próprio (`2026-12-07-login-proprio-design.md` e `docs/superpowers/plans/2026-12-07-login-proprio.md`) já está em construção no branch `login-proprio`. Ele mexe no servidor, na demonstração local, nos testes, no `README.md` e, nas tarefas 5 e 6, em `pages/login.html`, `pages/access.js`, `pages/build.js` e numa tela de usuários do front-end.

Decisão do usuário: os dois andam **em paralelo**. O redesenho vai num branch novo a partir do `main`, numa pasta separada (worktree), para não mexer na pasta do login. O plano do redesenho só toca `pages/login.html` na apresentação (etapa 1), sem mexer no botão nem no fluxo. As tarefas 5 e 6 do login são feitas depois de juntar os dois branches, já no visual novo, usando o lugar reservado no rodapé da barra lateral para o botão "Usuários". Juntar os branches, commit e push são só quando o usuário pedir. Conflitos esperados na junção: `README.md` e `tests/run-tests.js` (pequenos).

## Escolhas do agente (o usuário pode trocar)

1. Títulos de página: Hoje mostra a data; Agenda, "Agenda de prazos"; Painel, "Painel". `<title>`: "Hub Mariane S. Volpato — Agenda de prazos".
2. Emblema "MV" (o usuário não escolheu entre "MV" e "MSV").
3. Subtítulo "Controladoria jurídica · Direito bancário".
4. A barra fixa de vidro é o cabeçalho da área principal; a barra lateral continua sólida.
5. A busca rápida procura em toda a carteira carregada e também oferece atalhos de navegação; abre também por "/".
6. O campo de filtro da lista continua, com o nome "Filtrar esta lista", separado da busca rápida.
7. Clicar num gráfico do Painel aplica o filtro e leva à Agenda (ou, na linha do tempo, muda a data e leva a Hoje).
8. Grupo "Demais prazos" na Agenda, para o peso 4 do `sortRecords`.
9. Cascata só nas primeiras 12 fichas.
10. "Gerenciar listas", "Inicializar IDs estáveis", o selo de acesso e o Sair no rodapé da barra lateral; "Atualizar" visível na barra fixa.
11. O indicador diz "Consultado às 15:05", e não "Sincronizado", porque o app não recarrega sozinho.
12. A edição rápida de "Próximos passos" na ficha continua.
13. O aviso dos pendentes ("a passagem da data, sozinha, não comprova perda de prazo") vai, sem mudança, para baixo do título do grupo; os outros textos dos cartões viram descrição dos contadores.
14. Data fatal no bloco da esquerda; data da juntada numa linha própria da ficha, com o estilo de hoje.
15. Item 16 limitado à lista da seção "Linguagem de planilha"; textos que dizem onde o app grava continuam.
16. Itens 1, 9 e parte do 8 entregues nas etapas 3 e 4, junto com as peças novas; a tabela antiga não recebe a escala mínima de 12 px.

## O que fica para quem construir

Nomes de classes e funções novas, a divisão interna do CSS, os valores exatos de atraso e curva dentro das faixas acima, o desenho do esqueleto, e se a gaveta mantém os `id` atuais ou os troca junto no script.
