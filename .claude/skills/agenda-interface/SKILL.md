---
name: agenda-interface
description: "Regras do front-end da Agenda de Prazos (src/Index.html, src/Styles.html, src/AppScript.html e pages/): tokens de cor e fonte, os três transportes do callServer, limites do HtmlService do Apps Script, o build do GitHub Pages, segurança do DOM, as funções de prazo que não se tocam, movimento reduzido e como fechar uma mudança. Use ao criar, alterar, remover ou auditar qualquer parte da interface deste projeto."
---

# Interface da Agenda de Prazos

A interface é uma página só, escrita à mão em HTML, CSS e JavaScript, sem framework, biblioteca ou empacotador. A mesma página roda de três jeitos: dentro do Apps Script, no GitHub Pages (versão instalável) e na demonstração local com dados fictícios. Toda mudança tem de funcionar nos três.

## Arquivos

| Arquivo | Papel |
| --- | --- |
| `src/Index.html` | Marcação. Puxa os outros dois com `<?!= include('Styles'); ?>` e `<?!= include('AppScript'); ?>` (o `doGet` do `src/Code.gs` usa `createTemplateFromFile('Index')`, e `include()` devolve o conteúdo do arquivo). |
| `src/Styles.html` | Todo o CSS, num `<style>`. Os tokens ficam no `:root`. |
| `src/AppScript.html` | Todo o JavaScript, num `<script>`, sem módulos. |
| `pages/` | A casca do GitHub Pages: `build.js`, `access.js` (login do Google e chamada à API do Apps Script), `login.html`, `sw.js`, `manifest.webmanifest` e os ícones. |

Fora do front-end: `src/*.gs`, `src/appsscript.json`, `local-demo/`, `sample-data/` e `conserto/`. Se a mudança pedir algo nesses arquivos, pare e diga o que falta.

## Decisões do usuário

Estas partes só mudam quando o pedido traz a decisão expressa do usuário (o agente principal escreve "decisão do usuário:" com as palavras dele). Se o pedido só esbarra nelas, devolva como pergunta, mesmo num pedido fechado.

- **Funções de prazo** do `src/AppScript.html`, que implementam a forma de contar ou sinalizar prazos: `easterSundayUtc`, `nationalHolidaysForYear`, `nationalHolidayName`, `isBusinessDayIso`, `businessDaysBetween`, `nonBusinessDayReason`, `renderFatalCountdownHtml`, `classifyForDate`, `sortRecords`, `isProtocoladoSim`, `isProtocoladoNao`, `isCompleteRecord`, `renderAttentionBadgesHtml`, `updateFieldHints` (o aviso de dia não útil no formulário), `priorityClass`, `rowPriorityClass` e as do número CNJ (`isValidCnj`, `formatCnj`, `tribunalFromCnj`, `describeCnj`). Mudar o visual em volta é ajuste técnico; mudar o que elas calculam, a ordem, a cor de estado ou o texto que produzem é decisão do usuário. Os textos estão listados na skill `agenda-textos-ptbr`.
- **Paleta, fonte e layout.**
- **Login, escopos e chamada à API do Pages** (`pages/access.js`, `pages/login.html`), **o build** (`pages/build.js`) e **o service worker** (`pages/sw.js`, inclusive cache e funcionamento sem rede).
- **Dependência nova** e **endereço externo novo**.

## Cor e fonte

- Cor nova não se inventa: todo valor de cor vem de um token do `:root` do `src/Styles.html`. Leia o `:root` antes de qualquer mudança visual. Exemplos: `--ink-black` (`#1c3f53`, o navy), `--brand` (`#93784a`, o dourado), `--brand-deep` (dourado para texto sobre fundo claro), `--text-muted`, e as famílias de estado `--danger-*`, `--warn-*`, `--info-*`, `--ok-*`, `--neutral-*`.
- O código já tem cores escritas por extenso fora do `:root`: no `src/Styles.html` e nos gráficos do `src/AppScript.html`, em atributos de SVG (`fill`, `stroke`, `stop-color`) e estilos em linha, onde `var()` nem sempre funciona. Um literal novo só é aceito se for igual ao valor de um token. O `#a8896a` do gradiente da linha do tempo não é token: é uma exceção que já existe, e mexer nele é decisão do usuário.
- Os comentários de contraste ao lado dos tokens (como "5,46:1 sobre branco") mudam junto com o valor.
- A fonte é Plus Jakarta Sans, carregada do Google Fonts no `src/Index.html` e usada por `--font-sans`.
- O `theme_color` do `pages/manifest.webmanifest` e a meta `theme-color` do `pages/build.js` são `#111111`, fora dos tokens.

## Os três transportes

`callServer(methodName, payload)` no `src/AppScript.html` escolhe:

1. **GitHub Pages:** `window.agendaPages.call`, definido em `pages/access.js`, que chama a API do Apps Script com o token do Google Identity Services.
2. **Apps Script:** `google.script.run.withSuccessHandler(...).withFailureHandler(...)`.
3. **Demonstração local:** `local-demo/server.js` imita o `google.script.run` e só aceita os métodos da lista `allowed`: `apiGetAgendaData`, `apiSaveRecord`, `apiEnsureStableIds`, `apiCreateRecord`, `apiChangeOption`.

Chame só funções que já existem nos três. Função nova de servidor é mudança fora do front-end (servidor, lista `allowed`, `gas-runtime.js` e testes): pare e devolva ao agente principal.

## Limites do HtmlService

- A página roda dentro de um IFRAME do Google. Link que sai do app usa `target="_top"` ou `target="_blank"`.
- Recurso externo só por HTTPS. Hoje há só o Google Fonts e, no Pages, o script do Google Identity Services.
- Parâmetros do `google.script.run`: tipos simples, objetos e arrays. Nunca `Date`, função ou elemento do DOM (só um `<form>`). Datas viajam como texto ISO (`aaaa-mm-dd`), como o app já faz.
- No máximo 10 chamadas simultâneas ao `google.script.run`. Não dispare chamadas em laço.
- Toda chamada trata a falha: o padrão do app é rejeitar com `Error` e avisar com `showToast` ou `showGlobalAlert`.

## Build do GitHub Pages

O `pages/build.js` troca literalmente quatro marcadores do `src/Index.html`: `<?!= include('Styles'); ?>`, `<body>`, `<div class="topbar-actions">` (onde entra o botão Sair, `id="logout"`) e `<?!= include('AppScript'); ?>`. Ele falha se sobrar `<?` ou faltar `id="logout"`. Nenhum teste do `npm test` cobre o build nem a marcação: um marcador quebrado só apareceria no fluxo do GitHub, depois do push. Por isso, mudar um desses marcadores é mudar o build (decisão do usuário), e qualquer mudança no `src/Index.html` ou em `pages/` se confere também com `npm run build:pages` (seção "Fechar uma mudança"). Nunca edite `dist/`: é gerado pelo build.

O `pages/sw.js` só trata navegação e não guarda nada em cache. Sem rede, mostra uma página em pt-BR que pede conexão. Uma agenda aberta com dados velhos poderia mostrar um prazo que já mudou.

## DOM e segurança

- Todo dado que vem da planilha entra no HTML por `escapeHtml()` ou por `textContent`. Nunca concatene valor cru em `innerHTML`, nem em atributo.
- Nada de framework, biblioteca, empacotador ou módulo ES. O JavaScript é um script único incluído na página.
- Regiões que anunciam mudanças a leitores de tela, já presentes na página: `#demoBanner` (`role="status"`), `#globalAlert` (`role="alert"`), `#catalogStatus` (`role="status"`), `#cnjHint`, `#dataFatalHint` e `#toastContainer` (`aria-live="polite"`) e, no Pages, `#loginMessage` (`role="status"`, em `pages/login.html`). Atualização assíncrona nova reaproveita esse padrão, com a região presente na página antes de receber texto.

## Movimento

- O JavaScript tem `prefersReducedMotion()`, e `animateNumber()` já o respeita. Toda animação nova em JavaScript consulta essa função.
- O CSS tem um `@media (prefers-reduced-motion: reduce)` que hoje cobre só `.modal-drawer`. Animação nova em CSS ganha regra nesse bloco, ou é escrita dentro de `@media (prefers-reduced-motion: no-preference)`.
- O próprio CSS registra a decisão "animação só onde comunica estado" (VIS-03).

## Larguras

As quebras de layout são 1240, 980 e 720 px (`@media (max-width: ...)`). Confira os dois lados de cada uma (1241 e 1240, 981 e 980, 721 e 720) e também 320 px.

## Navegador

- **Demonstração local**, com dados fictícios: `npm start`, em `http://127.0.0.1:3000`. É onde se confere a agenda e os gráficos.
- **`dist/` local** montado sem credenciais: `npm run build:pages` e depois `python -m http.server 8080 --bind 127.0.0.1 --directory dist`, em `http://localhost:8080`. Sem credenciais ele mostra só a tela de login, com o botão desativado: serve para conferir o build, o login, o manifesto e o service worker, não a agenda.
- Encerre ao terminar qualquer servidor que você iniciou. Nunca abra a implantação real, nem entre com a conta do escritório.

## Fechar uma mudança

1. `npm test` passando (regra 6 do `CLAUDE.md`). Ele cobre funções do `AppScript.html` e o `pages/access.js`, mas não a marcação, o CSS nem o build.
2. Se mexeu no `src/Index.html` ou em `pages/`: `npm run build:pages` termina com "Agenda gerada em dist/".
3. Se mudou o comportamento para quem usa a agenda, atualizar o `README.md` na mesma passagem.
4. Entregar o resumo do diff: arquivo, o que mudou e por quê.
