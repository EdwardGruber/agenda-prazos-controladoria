'use strict';
// Testes da interface no redesenho Hub Mariane S. Volpato
// (docs/superpowers/plans/2026-12-07-redesenho-hub-msv.md). Não abrem navegador nem gravam arquivo.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const { readSrc, extractFunctionSource, loadFrontFunctions } = require('./front-loader');

const lf = (text) => text.replace(/\r\n/g, '\n');
const count = (text, needle) => text.split(needle).length - 1;

// Blocos "seletor { corpo }" do CSS, sem comentários nem a marca <style>; os de dentro de @media também entram.
function cssRules(css) {
  const clean = lf(css).replace(/\/\*[\s\S]*?\*\//g, '').replace(/<\/?style>/g, '');
  return [...clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim().replace(/\s+/g, ' '), body: m[2] }));
}

// Conteúdo de cada "@media <consulta> { ... }", contando as chaves.
function mediaBlocks(css, query) {
  return mediaBlocksAt(css, '@media ' + query);
}

// Conteúdo de cada bloco que começa pelo texto dado ("@supports not (...)", "@media ..."), contando as chaves.
function mediaBlocksAt(css, prefix) {
  const clean = lf(css).replace(/\/\*[\s\S]*?\*\//g, '');
  const blocks = [];
  let from = 0;
  for (;;) {
    const at = clean.indexOf(prefix, from);
    if (at < 0) return blocks;
    const open = clean.indexOf('{', at);
    let depth = 0;
    for (let i = open; i < clean.length; i++) {
      if (clean[i] === '{') depth++;
      if (clean[i] === '}' && --depth === 0) {
        blocks.push(clean.slice(open + 1, i));
        from = i;
        break;
      }
    }
  }
}

/* -------------------- Guardas: valem do começo ao fim do redesenho -------------------- */

test('funções de prazo não mudaram', () => {
  const reference = JSON.parse(readSrc('tests/fixtures/protected-front-functions.json')).funcoes;
  const source = lf(readSrc('src/AppScript.html'));
  for (const [name, hash] of Object.entries(reference)) {
    const now = crypto.createHash('sha256').update(extractFunctionSource(source, name)).digest('hex');
    assert.strictEqual(now, hash, 'A função de prazo ' + name + ' mudou: só muda com decisão do usuário');
  }
});

test('marcadores do build presentes uma vez', () => {
  const index = readSrc('src/Index.html');
  for (const marker of ['<body>', '<div class="topbar-actions">', "<?!= include('Styles'); ?>", "<?!= include('AppScript'); ?>"]) {
    assert.strictEqual(count(index, marker), 1, marker + ' deve aparecer exatamente uma vez em src/Index.html');
  }
});

test('só métodos de servidor existentes', () => {
  // apiListUsers e apiSetUser: tela de usuários do login próprio (só administrador).
  const allowed = ['apiGetAgendaData', 'apiSaveRecord', 'apiEnsureStableIds', 'apiCreateRecord', 'apiChangeOption', 'apiListUsers', 'apiSetUser'];
  const source = readSrc('src/AppScript.html');
  const called = [...source.matchAll(/callServer\(\s*'(\w+)'/g)].map((m) => m[1]);
  assert.ok(called.length > 0, 'nenhuma chamada callServer encontrada');
  for (const name of called) assert.ok(allowed.includes(name), 'método de servidor desconhecido: ' + name);
  // E cada um existe no servidor (lista do doPost) e na demonstração local (ponte do google.script.run).
  const code = readSrc('src/Code.gs');
  const demo = readSrc('local-demo/server.js');
  for (const name of new Set(called)) {
    assert.ok(new RegExp('\\b' + name + ':\\s*\\{\\s*level:').test(code), name + ' não está na lista de métodos do src/Code.gs');
    assert.ok(/const RPC_METHODS = \[[^\]]*\]/.exec(demo)[0].includes("'" + name + "'"), name + ' não está no RPC_METHODS do demo');
  }
});

/* -------------------- Etapa 0, Tarefa 0.1: ajustes técnicos -------------------- */

test('toastDurationFor: aviso de erro fica até fechar', () => {
  const { toastDurationFor } = loadFrontFunctions(['toastDurationFor']);
  assert.strictEqual(toastDurationFor('danger'), 0);
  assert.strictEqual(toastDurationFor('danger', 5000), 0);
  assert.strictEqual(toastDurationFor('info'), 3600);
  assert.strictEqual(toastDurationFor('ok', 2000), 2000);
});

test('avisos de erro usam o tipo que fica até fechar, com botão Fechar', () => {
  const source = lf(readSrc('src/AppScript.html'));
  const types = [...source.matchAll(/showToast\([^\n]*?,\s*'(\w+)'\s*\);/g)].map((m) => m[1]);
  assert.ok(types.includes('danger'), 'nenhum aviso de erro com o tipo danger');
  for (const type of types) {
    assert.ok(['success', 'info', 'warn', 'danger'].includes(type), 'tipo de aviso desconhecido: ' + type);
  }
  const showToast = extractFunctionSource(source, 'showToast');
  assert.ok(showToast.includes('toastDurationFor('), 'showToast deve usar toastDurationFor');
  assert.ok(showToast.includes("'Fechar'"), 'aviso que fica até fechar precisa do botão Fechar');
  assert.ok(/\.toast\.danger\s*\{/.test(readSrc('src/Styles.html')), 'falta o estilo .toast.danger');
});

test('protocoladoButtonLabel: nome do botão começa por "Protocolado: " e contém o texto visível', () => {
  const { protocoladoButtonLabel } = loadFrontFunctions(['normalizeText', 'isProtocoladoSim', 'protocoladoButtonLabel']);
  // O botão da lista mostra "Sim" só para Sim; Não, em branco ou outro valor mostram "Não".
  assert.strictEqual(protocoladoButtonLabel('Não'), 'Protocolado: Não');
  assert.strictEqual(protocoladoButtonLabel('Sim'), 'Protocolado: Sim');
  assert.strictEqual(protocoladoButtonLabel(''), 'Protocolado: Não');
  assert.strictEqual(protocoladoButtonLabel(' sim '), 'Protocolado: Sim');
  const toggleLine = lf(readSrc('src/AppScript.html')).split('\n').find((l) => l.includes('data-toggle-protocolado="'));
  assert.ok(toggleLine && toggleLine.includes('aria-label="') && toggleLine.includes('protocoladoButtonLabel('),
    'o botão Protocolado deve ter aria-label vindo de protocoladoButtonLabel');
});

test('scrollBehaviorFor: rolagem instantânea com movimento reduzido', () => {
  const { scrollBehaviorFor } = loadFrontFunctions(['scrollBehaviorFor']);
  assert.strictEqual(scrollBehaviorFor(true), 'auto');
  assert.strictEqual(scrollBehaviorFor(false), 'smooth');
});

test('sem rolagem suave fixa', () => {
  const source = readSrc('src/AppScript.html');
  assert.ok(!/behavior:\s*'smooth'/.test(source), "src/AppScript.html não pode conter behavior: 'smooth'");
  const scrolls = [...lf(source).matchAll(/\.(scrollIntoView|scrollTo)\(([^\n]*)/g)];
  assert.ok(scrolls.length > 0, 'nenhuma rolagem programada encontrada');
  for (const call of scrolls) {
    assert.ok(call[2].includes('behavior: scrollBehaviorFor(prefersReducedMotion())'), 'rolagem sem scrollBehaviorFor: ' + call[0]);
  }
});

test('movimento reduzido global', () => {
  const blocks = mediaBlocks(readSrc('src/Styles.html'), '(prefers-reduced-motion: reduce)');
  const rule = blocks.flatMap(cssRules).find((r) => r.selector === '*, *::before, *::after');
  assert.ok(rule, 'falta a regra para *, *::before, *::after no @media (prefers-reduced-motion: reduce)');
  const zero = '(?:0|0s|0ms|0\\.01ms)\\s*!important';
  for (const prop of ['animation-duration', 'animation-delay', 'transition-duration', 'transition-delay']) {
    assert.match(rule.body, new RegExp(prop + ':\\s*' + zero), prop + ' deve ser zerado');
  }
  assert.match(rule.body, /animation-iteration-count:\s*1\s*!important/);
});

test('sem animação infinita', () => {
  assert.ok(!readSrc('src/Styles.html').includes('infinite'), 'src/Styles.html não pode conter infinite');
});

test('entrada em cascata e destaque de processo novo respeitam movimento reduzido', () => {
  const render = extractFunctionSource(lf(readSrc('src/AppScript.html')), 'renderAgenda');
  assert.match(render, /doRowCascade\s*=[^;]*!reduceMotion/, 'a cascata das linhas deve consultar prefersReducedMotion()');
  assert.match(render, /reduceMotion\s*=\s*prefersReducedMotion\(\)/);
  assert.match(render, /!reduceMotion\)\s*rowClasses\.push\('row-just-created'\)/, 'o destaque do processo novo deve consultar prefersReducedMotion()');
});

test('sinais com tokens próprios', () => {
  const rules = cssRules(readSrc('src/Styles.html'));
  const root = rules.find((r) => r.selector === ':root');
  const expected = { '--signal-navy': '#1c3f53', '--signal-gold': '#93784a', '--signal-gold-deep': '#7d6640', '--signal-gold-soft': '#f8f6f2' };
  for (const [token, value] of Object.entries(expected)) {
    assert.match(root.body, new RegExp(token + ':\\s*' + value + ';'), token + ' deve valer ' + value + ' no :root');
  }
  // Juntada no dia, prioridade Alta e Média e a data dos pendentes: cor só dos tokens --signal-*
  // (o texto branco dos selos escuros fica em #ffffff, que não é cor da marca).
  for (const cls of ['badge-juntada', 'prio-alta', 'prio-media', 'is-juntada-today', 'row-prio-alta', 'row-prio-media', 'is-past-pending']) {
    const own = rules.filter((r) => new RegExp('\\.' + cls + '(?![\\w-])').test(r.selector));
    assert.ok(own.length > 0, 'regra .' + cls + ' não encontrada');
    for (const rule of own) {
      const vars = [...rule.body.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]);
      assert.ok(vars.length > 0, rule.selector + ' deve usar var(--signal-…)');
      for (const v of vars) assert.ok(v.startsWith('--signal-'), rule.selector + ' usa ' + v + ' em vez de --signal-…');
      for (const hex of rule.body.match(/#[0-9a-fA-F]{3,8}\b/g) || []) {
        assert.strictEqual(hex.toLowerCase(), '#ffffff', rule.selector + ' tem cor escrita por extenso: ' + hex);
      }
      assert.ok(!/rgba?\(/.test(rule.body), rule.selector + ' tem rgb/rgba escrito por extenso');
    }
  }
});

test('foco visível em "Escrever próximos passos"', () => {
  const rules = cssRules(readSrc('src/Styles.html'));
  const ring = rules.find((r) => r.selector.includes('.steps-edit:focus-visible') && /outline:\s*2px solid var\(--[\w-]+\)/.test(r.body));
  assert.ok(ring, 'o foco pelo teclado em .steps-edit precisa de contorno visível de 2px');
});

test('anel do protocolo escondido do leitor de tela', () => {
  const donut = extractFunctionSource(lf(readSrc('src/AppScript.html')), 'renderProtocoloDonut');
  const svgTags = donut.match(/<svg[^>]*>/g) || [];
  assert.strictEqual(svgTags.length, 1, 'renderProtocoloDonut deve gerar um <svg>');
  assert.ok(svgTags[0].includes('aria-hidden="true"'), 'o <svg> do anel deve ter aria-hidden="true"');
});

test('situação não é rótulo e ícone da busca é decorativo', () => {
  const index = readSrc('src/Index.html');
  assert.ok(index.includes('Situação na data consultada'));
  assert.ok(!/<label[^>]*>\s*Situação na data consultada/.test(index), '"Situação na data consultada" não pode ser <label>');
  assert.match(index, /<div class="search-input-wrap">\s*<svg[^>]*aria-hidden="true"/, 'o ícone da busca deve ter aria-hidden="true"');
});

test('gaveta: título recebe o foco e o fundo fica inerte', () => {
  const index = readSrc('src/Index.html');
  assert.match(index, /<h2 id="modalTitle"[^>]*tabindex="-1"/, 'o título da gaveta precisa de tabindex="-1" para receber o foco');
  const source = lf(readSrc('src/AppScript.html'));
  assert.ok(source.includes("toggleAttribute('inert'"), 'o fundo da gaveta deve ficar inert enquanto ela está aberta');
  const open = extractFunctionSource(source, 'openRecordModal');
  const close = extractFunctionSource(source, 'closeRecordModal');
  assert.ok(open.includes('modalTitle.focus('), 'ao abrir, o foco vai para o título');
  assert.ok(close.includes('restoreDrawerFocus('), 'ao fechar, o foco volta a quem abriu');
});

/* -------------------- Etapa 1, Tarefa 1.1: nome Hub Mariane S. Volpato -------------------- */

const NOME = 'Hub Mariane S. Volpato';
const SUBTITULO = 'Controladoria jurídica · Direito bancário';

test('título novo', () => {
  assert.ok(readSrc('src/Index.html').includes('<title>' + NOME + ' — Agenda de prazos</title>'));
});

test('marca na barra lateral', () => {
  const index = readSrc('src/Index.html');
  assert.match(index, /<div class="brand-emblem" aria-hidden="true">MV<\/div>/, 'emblema MV');
  assert.ok(index.includes('<h2 class="sidebar-title">' + NOME + '</h2>'), 'nome na barra lateral');
  assert.ok(index.includes('<div class="sidebar-sub">' + SUBTITULO + '</div>'), 'subtítulo na barra lateral');
});

test('manifesto', () => {
  const manifest = JSON.parse(readSrc('pages/manifest.webmanifest'));
  assert.strictEqual(manifest.name, NOME + ' — Agenda de prazos');
  assert.strictEqual(manifest.short_name, 'Hub Volpato');
  assert.strictEqual(manifest.theme_color, '#111111', 'theme_color é do build: só muda com decisão do usuário');
});

test('login e página sem internet', () => {
  const login = readSrc('pages/login.html');
  assert.ok(login.includes(NOME), 'pages/login.html deve ter o nome novo');
  assert.match(login, /<div class="login-emblem" aria-hidden="true">MV<\/div>/, 'emblema MV no login');
  assert.ok(login.includes(SUBTITULO), 'subtítulo no login');
  // Login próprio (2026-12-07): o botão passa a ser o desenhado pelo Google, dentro de #googleButton.
  assert.ok(login.includes('<p id="loginMessage" role="status">'), 'a região de mensagem do login continua');
  assert.ok(login.includes('<div id="googleButton"></div>'), 'o lugar do botão do Google');
  assert.ok(!login.includes('loginButton'), 'o botão antigo sai');
  assert.ok(!/Google Drive|acesso à planilha/.test(login), 'o login não cita permissões do Google Drive nem acesso à planilha');
  const sw = readSrc('pages/sw.js');
  assert.ok(sw.includes(NOME), 'a página sem internet deve ter o nome novo');
  // Só o texto da página muda: a navegação continua sem cache.
  assert.ok(sw.includes("event.request.mode !== 'navigate'") && sw.includes('fetch(event.request).catch(') && sw.includes("'Cache-Control': 'no-store'"),
    'o funcionamento do service worker não muda');
});

/* -------------------- Etapa 2, Tarefa 2.1: paleta A, fonte F2, forma e textos -------------------- */

test('tokens da paleta A e da fonte', () => {
  const root = cssRules(readSrc('src/Styles.html')).find((r) => r.selector === ':root');
  const expected = {
    '--bg-canvas': '#eef1f4',
    '--sidebar-bg': '#15303f',
    '--sidebar-text-2': '#b9c4cc',
    '--sidebar-active': '#c9b48a',
    '--border': '#dde3e8',
    '--font-serif': '"Source Serif 4", Georgia, serif',
    '--radius-card': '12px',
    '--radius-control': '10px',
    '--radius-pill': '999px'
  };
  for (const [token, value] of Object.entries(expected)) {
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(root.body, new RegExp(token + ':\\s*' + escaped + ';'), token + ' deve valer ' + value + ' no :root');
  }
});

test('fonte dos títulos carregada', () => {
  const link = readSrc('src/Index.html').match(/<link href="https:\/\/fonts\.googleapis\.com\/css2\?[^"]+" rel="stylesheet">/);
  assert.ok(link, 'link do Google Fonts não encontrado');
  assert.ok(link[0].includes('family=Source+Serif+4') && link[0].includes('family=Plus+Jakarta+Sans'), 'o link deve pedir Source Serif 4 e Plus Jakarta Sans');
});

test('títulos em serifa e texto em Plus Jakarta Sans', () => {
  const rules = cssRules(readSrc('src/Styles.html'));
  const root = rules.find((r) => r.selector === ':root');
  assert.match(root.body, /--font-sans:\s*"Plus Jakarta Sans"/, 'o texto continua em Plus Jakarta Sans');
  for (const selector of ['.pagebar-heading h1', '.sidebar-title', '.modal-header h2', '.login-card h1', '.catalog-header h2']) {
    const rule = rules.find((r) => r.selector.split(', ').includes(selector) && /font-family:\s*var\(--font-serif\)/.test(r.body));
    assert.ok(rule, selector + ' deve usar var(--font-serif)');
  }
});

test('sem linguagem de planilha', () => {
  for (const file of ['src/Index.html', 'src/AppScript.html']) {
    const text = readSrc(file);
    for (const needle of ['Colunas A a P', '(Col. ', 'Coluna A (', 'Fuso:', 'Planilha: ']) {
      assert.ok(!text.includes(needle), file + ' ainda contém "' + needle + '"');
    }
  }
});

test('letras de coluna e identificador estável em "Detalhes técnicos", no fim da gaveta', () => {
  const index = readSrc('src/Index.html');
  const details = index.match(/<details class="tech-details">[\s\S]*?<\/details>/);
  assert.ok(details, 'falta o <details> "Detalhes técnicos"');
  assert.ok(details[0].includes('<summary>Detalhes técnicos</summary>'));
  assert.ok(details[0].includes('id="detMetaIds"'), 'o identificador estável fica nos detalhes técnicos');
  assert.ok(index.indexOf('id="recordHistory"') < index.indexOf('<details class="tech-details">'), 'os detalhes técnicos vêm depois do histórico');
});

test('textos de onde se grava continuam', () => {
  const index = readSrc('src/Index.html');
  assert.ok(index.includes('Confirmar gravação na planilha'));
  assert.ok(index.includes('Recarregar dados atuais da planilha'));
  assert.ok(index.includes('Carregando prazos da planilha...'));
});

test('uma sombra só, para o que flutua', () => {
  const css = readSrc('src/Styles.html');
  const rules = cssRules(css);
  const root = rules.find((r) => r.selector === ':root');
  const shadowTokens = [...root.body.matchAll(/(--shadow-[\w-]+):/g)].map((m) => m[1]);
  assert.deepStrictEqual(shadowTokens, ['--shadow-float'], 'só o token --shadow-float');
  for (const card of ['.kpi-card', '.chart-card', '.control-card', '.table-card', '.date-toolbar']) {
    for (const rule of rules.filter((r) => r.selector.split(', ').some((s) => s.startsWith(card)))) {
      assert.ok(!/box-shadow/.test(rule.body), rule.selector + ' é cartão: sem sombra');
    }
  }
  for (const floating of ['.modal-drawer', '#catalogDialog', '#usersDialog', '.toast', '.login-card']) {
    const own = rules.filter((r) => r.selector === floating);
    assert.ok(own.some((r) => /box-shadow:\s*var\(--shadow-float\)/.test(r.body)), floating + ' flutua: usa --shadow-float');
  }
  for (const rule of rules) {
    for (const m of rule.body.matchAll(/box-shadow:\s*([^;]+);/g)) {
      // Fora a sombra que flutua, só anéis de foco e de seleção (0 0 0 Npx) e faixas internas (inset).
      assert.ok(/var\(--shadow-float\)|^0 0 0 \d|inset|^none$/.test(m[1].trim()), rule.selector + ' tem sombra própria: ' + m[1]);
    }
  }
});

test('nada abaixo de 12 px', () => {
  // Com a tabela antiga fora (Etapa 3), não há mais exceção.
  for (const rule of cssRules(readSrc('src/Styles.html'))) {
    for (const m of rule.body.matchAll(/font-size:\s*([0-9.]+)px/g)) {
      assert.ok(Number(m[1]) >= 12, rule.selector + ' tem font-size ' + m[1] + 'px');
    }
  }
  for (const m of readSrc('src/Index.html').matchAll(/style="[^"]*font-size:\s*([0-9.]+)px/g)) {
    assert.ok(Number(m[1]) >= 12, 'src/Index.html tem style com font-size ' + m[1] + 'px');
  }
  const script = readSrc('src/AppScript.html');
  for (const m of script.matchAll(/font-size(?::|=")\s*([0-9.]+)/g)) {
    assert.ok(Number(m[1]) >= 12, 'src/AppScript.html tem font-size ' + m[1]);
  }
});

test('login sem maiúsculas forçadas e sem regra sem uso', () => {
  const rules = cssRules(readSrc('src/Styles.html'));
  const eyebrow = rules.find((r) => r.selector === '.login-eyebrow');
  assert.ok(eyebrow && !/text-transform:\s*uppercase/.test(eyebrow.body), 'o subtítulo do login não fica em maiúsculas forçadas');
  assert.ok(!rules.some((r) => r.selector.includes('.login-card h1 em')), 'a regra .login-card h1 em ficou sem uso');
});

test('link da política de privacidade no login: sublinhado, cor de token e 44 px de toque', () => {
  const rule = cssRules(readSrc('src/Styles.html')).find((r) => r.selector === '.login-links a');
  assert.ok(rule, 'falta a regra .login-links a');
  assert.match(rule.body, /min-height:\s*44px/, 'área de toque de 44 px');
  assert.match(rule.body, /color:\s*var\(--text-secondary\)/, 'cor do token --text-secondary (5,85:1 sobre branco)');
  assert.match(rule.body, /text-decoration:\s*underline/, 'sublinhado');
});

test('política de privacidade: tokens iguais aos do :root, cor só por token e nada abaixo de 12 px', () => {
  const root = cssRules(readSrc('src/Styles.html')).find((r) => r.selector === ':root');
  const style = readSrc('pages/privacidade.html').match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(style, 'a página tem o CSS em linha');
  const rules = cssRules(style[1]);
  const own = rules.find((r) => r.selector === ':root');
  const tokens = [...own.body.matchAll(/(--[\w-]+):\s*([^;]+);/g)];
  assert.ok(tokens.length > 0, 'a página declara os tokens que usa');
  for (const [, name, value] of tokens) {
    const original = root.body.match(new RegExp('(?:^|\\s)' + name + ':\\s*([^;]+);'));
    assert.ok(original, name + ' não existe no :root de src/Styles.html');
    assert.strictEqual(value.trim(), original[1].trim(), name + ' difere do :root de src/Styles.html');
  }
  for (const rule of rules.filter((r) => r.selector !== ':root')) {
    assert.ok(!/#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(rule.body), rule.selector + ' tem cor escrita por extenso');
    for (const v of rule.body.matchAll(/var\(\s*(--[\w-]+)/g)) {
      assert.ok(tokens.some(([, name]) => name === v[1]), rule.selector + ' usa ' + v[1] + ', que a página não declara');
    }
    for (const m of rule.body.matchAll(/font-size:\s*([0-9.]+)px/g)) {
      assert.ok(Number(m[1]) >= 12, rule.selector + ' tem font-size ' + m[1] + 'px');
    }
  }
});

test('nota VIS-03 substituída pela decisão do usuário sobre movimento', () => {
  const css = readSrc('src/Styles.html');
  assert.ok(!css.includes('VIS-03'), 'a nota VIS-03 sai');
  assert.ok(css.includes('quero animações também, nada estático nem quadrado dmais. quero um ar de tecnológico também.'), 'a decisão do usuário fica registrada');
});

test('nome antigo sumiu', () => {
  const fs = require('fs');
  const path = require('path');
  const textFiles = fs.readdirSync(path.join(__dirname, '..', 'pages'))
    .filter((name) => !/\.png$/i.test(name))
    .map((name) => 'pages/' + name)
    .concat(['src/Index.html']);
  for (const file of textFiles) {
    assert.ok(!readSrc(file).includes('Agenda de Prazos — Controladoria'), file + ' ainda tem o nome antigo');
  }
});

/* -------------------- Etapa 3, Tarefa 3.1: contagens, anéis e grupos -------------------- */

const DIA = '2026-12-07';
const prazo = (fatal, juntada, protocolado, extra) =>
  Object.assign({ dataFatal: { iso: fatal }, dataJuntada: { iso: juntada }, protocolado }, extra || {});
const PENDENTE = prazo('2026-12-04', null, 'Não');
const FATAL = prazo(DIA, null, 'Não');
const FATAL_E_JUNTADA = prazo(DIA, DIA, 'Não');
const JUNTADA = prazo('2026-12-20', DIA, 'Não');
const OUTRO = prazo('2026-12-20', null, 'Não');
const CLASSIFICA = ['normalizeText', 'isProtocoladoNao', 'classifyForDate'];

// sortRecords usa a constante PRIORITY_RANK, que loadFrontFunctions não extrai: ela vem do próprio arquivo.
function loadWithPriorityRank(names) {
  const source = lf(readSrc('src/AppScript.html'));
  const rank = source.match(/var PRIORITY_RANK = \{[\s\S]*?\};/);
  assert.ok(rank, 'PRIORITY_RANK não encontrada');
  const sandbox = {};
  require('vm').runInNewContext(rank[0] + '\n' + names.map((n) => extractFunctionSource(source, n)).join('\n') +
    '\nthis.fns = {' + names.join(',') + '};', sandbox);
  return sandbox.fns;
}

test('summarizeDay: contagens da pauta da data', () => {
  const { summarizeDay } = loadFrontFunctions(CLASSIFICA.concat(['summarizeDay']));
  assert.deepStrictEqual({ ...summarizeDay([], DIA) }, { pending: 0, fatal: 0, juntada: 0, total: 0 });
  // Fatal e juntada no mesmo dia conta nos dois contadores, mas é um prazo só na pauta.
  assert.deepStrictEqual({ ...summarizeDay([PENDENTE, FATAL, FATAL_E_JUNTADA, OUTRO], DIA) }, { pending: 1, fatal: 2, juntada: 1, total: 3 });
});

test('renderAgenda conta pela summarizeDay', () => {
  const render = extractFunctionSource(lf(readSrc('src/AppScript.html')), 'renderAgenda');
  assert.match(render, /summarizeDay\(state\.records, refIso\)/, 'renderAgenda deve usar summarizeDay para as contagens');
});

test('ringFraction: parte da pauta do dia, de 0 a 1', () => {
  const { ringFraction } = loadFrontFunctions(['ringFraction']);
  assert.strictEqual(ringFraction(0, 0), 0);
  assert.ok(Math.abs(ringFraction(2, 6) - 1 / 3) < 1e-9);
  assert.strictEqual(ringFraction(7, 6), 1);
  assert.strictEqual(ringFraction(3, 0), 0);
});

test('ringDescription: nome do contador com a proporção', () => {
  const { ringDescription } = loadFrontFunctions(['ringDescription']);
  assert.strictEqual(ringDescription('pending', 2, 6), '2 pendentes de conferência, de 6 prazos na pauta');
  assert.strictEqual(ringDescription('fatal', 1, 1), '1 fatal no dia, de 1 prazo na pauta');
  assert.strictEqual(ringDescription('juntada', 0, 0), '0 juntadas no dia, de 0 prazos na pauta');
  assert.strictEqual(ringDescription('pending', 1, 2), '1 pendente de conferência, de 2 prazos na pauta');
  assert.strictEqual(ringDescription('fatal', 3, 5), '3 fatais no dia, de 5 prazos na pauta');
  assert.strictEqual(ringDescription('juntada', 1, 4), '1 juntada no dia, de 4 prazos na pauta');
});

test('groupSortedRecords: grupos onde o peso do sortRecords muda', () => {
  const { groupSortedRecords } = loadFrontFunctions(CLASSIFICA.concat(['groupSortedRecords']));
  assert.strictEqual(groupSortedRecords([], DIA).length, 0);
  // [...x]: arrays criados no contexto isolado do vm têm outro protótipo; a cópia permite comparar.
  const groups = [...groupSortedRecords([PENDENTE, FATAL, FATAL_E_JUNTADA, JUNTADA, OUTRO], DIA)];
  assert.deepStrictEqual(groups.map((g) => g.key), ['pending', 'fatal', 'juntada', 'others']);
  assert.deepStrictEqual(groups.map((g) => g.title), ['Pendentes de conferência', 'Fatal no dia', 'Juntada no dia', 'Demais prazos']);
  assert.deepStrictEqual([...groups[1].records], [FATAL, FATAL_E_JUNTADA], 'fatal e juntada no mesmo dia fica só no grupo "Fatal no dia"');
  assert.deepStrictEqual([...groups[2].records], [JUNTADA]);
  // Só o que existe na lista vira grupo.
  assert.deepStrictEqual([...groupSortedRecords([FATAL, OUTRO], DIA)].map((g) => g.key), ['fatal', 'others']);
});

test('groupSortedRecords não muda a ordem nem perde prazo da lista do sortRecords', () => {
  const fns = loadWithPriorityRank(CLASSIFICA.concat(['sortRecords', 'groupSortedRecords']));
  const lista = [
    prazo('2026-12-20', null, 'Não', { numeroProcesso: '9', priorizacao: 'Baixa' }),
    prazo(DIA, DIA, 'Não', { numeroProcesso: '1', priorizacao: 'Média' }),
    prazo('2026-12-01', null, '', { numeroProcesso: '2', priorizacao: 'Urgente' }),
    prazo('2026-12-04', null, 'Sim', { numeroProcesso: '3', priorizacao: 'Alta' }),
    prazo(null, DIA, 'Não', { numeroProcesso: '4', priorizacao: 'Alta' }),
    prazo(DIA, null, 'Sim', { numeroProcesso: '5', priorizacao: 'Urgente' }),
    prazo('2026-12-03', null, 'Não', { numeroProcesso: '6', priorizacao: 'Baixa' }),
    prazo(null, null, '', { numeroProcesso: '7' })
  ];
  const sorted = fns.sortRecords(lista, DIA);
  const groups = [...fns.groupSortedRecords(sorted, DIA)];
  assert.deepStrictEqual(groups.flatMap((g) => [...g.records]), [...sorted], 'as fichas saem na ordem do sortRecords');
  assert.deepStrictEqual(groups.map((g) => g.key), ['pending', 'fatal', 'juntada', 'others'], 'um grupo por peso, na ordem');
});

test('cascadeDelayMs: atraso só nas 12 primeiras fichas', () => {
  const { cascadeDelayMs } = loadFrontFunctions(['cascadeDelayMs']);
  assert.strictEqual(cascadeDelayMs(0), 0);
  assert.strictEqual(cascadeDelayMs(1), 50);
  assert.strictEqual(cascadeDelayMs(11), 550);
  assert.strictEqual(cascadeDelayMs(12), null);
  assert.strictEqual(cascadeDelayMs(200), null);
});

/* -------------------- Etapa 3, Tarefa 3.2: busca rápida e indicador da consulta -------------------- */

const BUSCA = ['normalizeText', 'normalizeDigits', 'normalizeAlphanumeric', 'matchesSearch', 'quickSearch'];

test('quickSearch: número com e sem pontuação, parte do número e nome com acento', () => {
  const { quickSearch } = loadFrontFunctions(BUSCA);
  const vale = { numeroProcesso: '0802145-12.2025.8.12.0001', cliente: 'Distribuidora Vale Verde S.A.' };
  const saoJose = { numeroProcesso: '0004821-67.2025.8.26.0100', cliente: 'Construtora São José Ltda.' };
  const lista = [vale, saoJose];
  for (const query of ['08021451220258120001', '0802145', '0802145-12.2025.8.12.0001']) {
    const found = quickSearch(lista, query, 8);
    assert.strictEqual(found.total, 1, 'consulta ' + query);
    assert.strictEqual(found.results[0], vale, 'consulta ' + query);
  }
  const acento = quickSearch(lista, 'sao jose', 8);
  assert.strictEqual(acento.total, 1);
  assert.strictEqual(acento.results[0], saoJose);
});

test('quickSearch: mostra até o limite, conta o total e mantém a ordem recebida', () => {
  const { quickSearch } = loadFrontFunctions(BUSCA);
  const iguais = Array.from({ length: 20 }, (_, i) => ({ numeroProcesso: 'PROC-' + i, cliente: 'Banco Exemplo' }));
  const found = quickSearch(iguais, 'banco exemplo', 8);
  assert.strictEqual(found.total, 20);
  assert.deepStrictEqual([...found.results], iguais.slice(0, 8));
  const vazia = quickSearch(iguais, '  ', 8);
  assert.strictEqual(vazia.total, 0);
  assert.strictEqual(vazia.results.length, 0);
  assert.strictEqual(quickSearch(iguais, '', 8).total, 0);
});

test('quickCommands: atalhos da busca rápida, sem "Novo prazo" para quem só lê', () => {
  const { quickCommands } = loadFrontFunctions(['quickCommands']);
  const reader = [...quickCommands(false)].map((c) => c.id);
  assert.ok(!reader.includes('novo'), 'quem só lê não vê "Novo prazo"');
  assert.deepStrictEqual(reader, ['hoje', 'agenda', 'painel', 'atualizar']);
  const editor = [...quickCommands(true)];
  assert.deepStrictEqual(editor.map((c) => c.id), ['hoje', 'agenda', 'painel', 'novo', 'atualizar']);
  assert.deepStrictEqual(editor.map((c) => c.label), ['Ir para Hoje', 'Ir para Agenda', 'Ir para Painel', 'Novo prazo', 'Atualizar']);
});

/* -------------------- Etapa 3, Tarefa 3.3: a tela nova -------------------- */

const AVISO_PENDENTES = 'Data fatal anterior + Protocolado = Não ou em branco — a passagem da data, sozinha, não comprova perda de prazo';

test('três destinos', () => {
  const index = readSrc('src/Index.html');
  for (const [view, label] of [['hoje', 'Hoje'], ['agenda', 'Agenda'], ['painel', 'Painel']]) {
    assert.match(index, new RegExp('<button type="button" class="nav-item" data-view="' + view + '"'), 'destino ' + label + ' na barra lateral');
    assert.ok(index.includes('<span class="nav-label">' + label + '</span>'), 'rótulo ' + label);
  }
  for (const gone of ['role="tab"', 'tablist', 'btnToggleAnalytics']) {
    assert.ok(!index.includes(gone), 'src/Index.html ainda tem ' + gone);
  }
  assert.ok(readSrc('src/AppScript.html').includes("'aria-current'"), 'o destino ativo recebe aria-current');
});

test('cartões antigos saíram', () => {
  const index = readSrc('src/Index.html');
  for (const gone of ['kpi-index', '01 · ', '02 · ', '03 · ', '04 · ', 'Exibidos na carteira']) {
    assert.ok(!index.includes(gone), 'src/Index.html ainda tem ' + gone);
  }
});

test('aviso dos pendentes intacto', () => {
  assert.ok(readSrc('src/Index.html').includes(AVISO_PENDENTES), 'o aviso dos pendentes continua, sem mudar uma letra');
  // O grupo "Pendentes de conferência" mostra o mesmo texto, lido da página (uma fonte só).
  assert.ok(readSrc('src/AppScript.html').includes("getElementById('counterPendingDesc')"));
});

test('sem tabela', () => {
  assert.ok(!readSrc('src/Index.html').includes('<table class="agenda-table"'));
  assert.ok(!readSrc('src/Styles.html').includes('agenda-table'), 'o CSS da tabela antiga sai junto');
});

test('topbar-actions no rodapé da barra lateral', () => {
  const index = readSrc('src/Index.html');
  const aside = index.slice(index.indexOf('<aside'), index.indexOf('</aside>'));
  assert.ok(aside.includes('<div class="topbar-actions">'), 'o topbar-actions (onde o build põe o Sair) fica na barra lateral');
  const footer = aside.slice(aside.indexOf('id="sidebarFooter"'));
  assert.ok(footer.includes('<div class="topbar-actions">'), 'e dentro do rodapé dela');
  assert.match(index, /id="btnMore"[^>]*aria-controls="sidebarFooter"|aria-controls="sidebarFooter"[^>]*id="btnMore"/, 'o "Mais" do celular mostra o mesmo rodapé');
});

test('ids usados pelo script existem na página', () => {
  const index = readSrc('src/Index.html');
  const script = readSrc('src/AppScript.html');
  const ids = new Set([...script.matchAll(/getElementById\('([\w-]+)'\)/g)].map((m) => m[1]));
  for (const id of ids) {
    assert.ok(index.includes('id="' + id + '"') || script.includes('id="' + id + '"'), 'id ' + id + ' não existe na página');
  }
});

test('formatLongDatePtBr: data por extenso no título de Hoje', () => {
  const { formatLongDatePtBr } = loadFrontFunctions(['formatLongDatePtBr']);
  assert.strictEqual(formatLongDatePtBr('2026-12-07', '2026-12-07'), 'Segunda-feira, 7 de dezembro');
  assert.strictEqual(formatLongDatePtBr('2026-12-12', '2026-12-07'), 'Sábado, 12 de dezembro');
  assert.strictEqual(formatLongDatePtBr('2027-01-04', '2026-12-07'), 'Segunda-feira, 4 de janeiro de 2027');
  assert.strictEqual(formatLongDatePtBr('', '2026-12-07'), '');
});

test('procNumberHtml: número do processo inteiro, quebrando só nos pontos e no traço', () => {
  const { procNumberHtml } = loadFrontFunctions(['escapeHtml', 'procNumberHtml']);
  assert.strictEqual(procNumberHtml('0802145-12.2025.8.12.0001'), '0802145-<wbr>12.<wbr>2025.<wbr>8.<wbr>12.<wbr>0001');
  assert.strictEqual(procNumberHtml('<b>1</b>'), '&lt;b&gt;1&lt;/b&gt;');
  assert.strictEqual(procNumberHtml(''), '');
});

test('loadedAtHHMM: hora da última carga', () => {
  const { loadedAtHHMM } = loadFrontFunctions(['loadedAtHHMM']);
  assert.strictEqual(loadedAtHHMM('07/12/2026 15:05'), '15:05');
  assert.strictEqual(loadedAtHHMM(''), '');
});

test('barra de vidro fosco com fundo sólido sem suporte', () => {
  const css = lf(readSrc('src/Styles.html'));
  assert.match(css, /\.pagebar \{[^}]*backdrop-filter:/, 'a barra fixa usa backdrop-filter');
  assert.ok(mediaBlocksAt(css, '@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))').length > 0,
    'sem suporte a backdrop-filter, o fundo fica sólido');
});

test('contadores em anel são botões de alternância com o desenho escondido', () => {
  const index = readSrc('src/Index.html');
  for (const kind of ['pending', 'fatal', 'juntada']) {
    const button = index.match(new RegExp('<button[^>]*data-counter="' + kind + '"[^>]*>[\\s\\S]*?</button>'));
    assert.ok(button, 'contador ' + kind);
    assert.ok(button[0].includes('aria-pressed="false"'), 'contador ' + kind + ' com aria-pressed');
    assert.ok(/<svg[^>]*aria-hidden="true"/.test(button[0]), 'anel ' + kind + ' escondido do leitor de tela');
    assert.ok(/aria-describedby="counter\w+Desc"/.test(button[0]), 'contador ' + kind + ' com descrição');
  }
  const script = readSrc('src/AppScript.html');
  assert.ok(script.includes('ringDescription(') && script.includes('ringFraction('), 'os anéis usam ringFraction e ringDescription');
});

test('busca rápida acessível', () => {
  const index = readSrc('src/Index.html');
  assert.match(index, /<dialog id="quickSearchDialog"[^>]*aria-labelledby="quickSearchTitle"/);
  assert.match(index, /id="quickSearchInput"[^>]*role="combobox"|role="combobox"[^>]*id="quickSearchInput"/);
  assert.match(index, /id="quickSearchList"[^>]*role="listbox"|role="listbox"[^>]*id="quickSearchList"/);
  assert.match(index, /id="quickSearchStatus"[^>]*role="status"/, 'região de status presente antes de receber texto');
  assert.match(index, /id="btnQuickSearch"[^>]*aria-keyshortcuts="Control\+K Meta\+K \/"/);
  const script = readSrc('src/AppScript.html');
  assert.ok(script.includes('quickSearch(sortRecords(state.records,') && script.includes('quickCommands(state.userAccess.canEdit)'));
});

test('painel de filtros com nome, foco preso e Esc', () => {
  const index = readSrc('src/Index.html');
  assert.match(index, /<dialog id="filterPanel"[^>]*aria-labelledby="filterPanelTitle"/, 'painel de filtros é uma janela (dialog) com nome');
  for (const id of ['filterResponsavel', 'filterTribunal', 'filterPriorizacao', 'filterTipo', 'filterProtocolado']) {
    const start = index.indexOf('<dialog id="filterPanel"');
    assert.ok(index.indexOf('id="' + id + '"') > start && index.indexOf('id="' + id + '"') < index.indexOf('</dialog>', start), id + ' fica no painel');
  }
  assert.ok(index.includes('<label for="searchInput" class="visually-hidden">Filtrar esta lista</label>'));
});

test('barra de carregamento conta as chamadas ao servidor', () => {
  const callServer = extractFunctionSource(lf(readSrc('src/AppScript.html')), 'callServer');
  assert.ok(callServer.includes('trackServerCall(1)') && callServer.includes('trackServerCall(-1)'));
  assert.match(readSrc('src/Index.html'), /id="loadingBar"[^>]*aria-hidden="true"/);
});

test('esqueleto de carregamento: brilho no máximo 4 vezes', () => {
  const rule = cssRules(readSrc('src/Styles.html')).find((r) => r.selector.includes('.skeleton-line::after'));
  assert.ok(rule, 'regra do brilho do esqueleto');
  const count = rule.body.match(/animation:[^;]*\s(\d+)\s*(?:both|forwards)?;/);
  assert.ok(count && Number(count[1]) <= 4, 'o brilho do esqueleto roda no máximo 4 vezes (menos de 5 s)');
  assert.ok(readSrc('src/Index.html').includes('Carregando prazos da planilha...'), 'o texto continua para o leitor de tela');
});

test('consultedLabel: indicador da consulta', () => {
  const { consultedLabel } = loadFrontFunctions(['consultedLabel']);
  assert.strictEqual(consultedLabel('ok', '15:05'), 'Consultado às 15:05');
  assert.strictEqual(consultedLabel('loading', ''), 'Consultando…');
  assert.strictEqual(consultedLabel('error', '15:05'), 'Falha ao consultar');
});

/* -------------------- Etapa 4, Tarefa 4.1: gráficos no Painel -------------------- */

test('sem neon', () => {
  for (const file of ['src/Styles.html', 'src/AppScript.html', 'src/Index.html']) {
    const text = readSrc(file);
    assert.ok(!/neon/i.test(text), file + ' ainda tem "neon"');
    assert.ok(!text.includes('chart-card-dark'), file + ' ainda tem chart-card-dark');
    assert.ok(!text.includes('feGaussianBlur'), file + ' ainda tem brilho (feGaussianBlur)');
  }
});

test('sem curva de tendência', () => {
  for (const file of ['src/AppScript.html', 'src/Index.html']) {
    const text = readSrc(file);
    assert.ok(!text.includes('buildSmoothBezierPath('), file + ' ainda tem a curva');
    assert.ok(!text.includes('Tendência'), file + ' ainda cita "Tendência"');
  }
  assert.ok(!readSrc('src/AppScript.html').includes('renderHeroSparkline'), 'a linha decorativa do topo sai');
});

test('ranking sem competição', () => {
  const script = readSrc('src/AppScript.html');
  assert.ok(!script.includes('Líder') && !script.includes('Maior carga'), 'sai "Líder" e "Maior carga"');
  assert.ok(script.includes('Mais prazos'), 'entra "Mais prazos"');
});

test('nome do gráfico de fluxo', () => {
  const { timelineChartLabel } = loadFrontFunctions(['timelineChartLabel']);
  const prazos = timelineChartLabel('prazos', '03/12', '12/12');
  const entradas = timelineChartLabel('entradas', '20/11', '26/11');
  assert.ok(prazos.startsWith('Prazos por dia'), prazos);
  assert.ok(entradas.startsWith('Entradas'), entradas);
  assert.ok(prazos.includes('03/12') && prazos.includes('12/12'), 'o nome diz o período');
  for (const label of [prazos, entradas]) assert.ok(!/neon/i.test(label));
  const render = extractFunctionSource(lf(readSrc('src/AppScript.html')), 'renderTimelineChart');
  assert.ok(render.includes('timelineChartLabel('), 'o SVG usa timelineChartLabel no nome');
});

test('dia da linha do tempo alcançável e acionável pelo teclado', () => {
  const script = lf(readSrc('src/AppScript.html'));
  const render = extractFunctionSource(script, 'renderTimelineChart');
  assert.match(render, /class="timeline-bar-group" data-chart-date="[^"]*' \+ [^;]*tabindex="0" role="button"/, 'cada dia é focável e tem papel de botão');
  // Cada dia tem nome próprio (aria-label) e a mesma frase como dica do mouse (<title>)
  assert.match(render, /role="button" aria-label="' \+ escapeHtml\(dayName\) \+ '">' \+\s*'<title>' \+ escapeHtml\(dayName\)/, 'cada dia tem nome e dica com o mesmo texto');
  assert.ok(!/role="img"/.test(render), 'o papel "img" esconderia os dias focáveis do leitor de tela');
  assert.ok(script.includes("e.key === 'Enter' || e.key === ' '"), 'Enter e espaço acionam o dia');
  assert.ok(script.includes("dateBar.scrollIntoView({ behavior: scrollBehaviorFor(prefersReducedMotion()), block: 'nearest', inline: 'nearest' })"), 'o dia focado aparece inteiro quando o gráfico rola de lado');
  const rules = cssRules(readSrc('src/Styles.html'));
  assert.ok(rules.some((r) => r.selector.includes('.timeline-bar-group:focus-visible')), 'foco visível no dia');
});

test('o <small> do ranking não encolhe abaixo de 12 px', () => {
  const script = readSrc('src/AppScript.html');
  if (!script.includes('<small>')) return;
  const rule = cssRules(readSrc('src/Styles.html')).find((r) => r.selector === '.rank-counts small');
  const size = rule && rule.body.match(/font-size:\s*(\d+(?:\.\d+)?)px/);
  assert.ok(size && Number(size[1]) >= 12, 'sem tamanho próprio, o navegador mostra o <small> com 10 px');
});

test('chip do ranking com contraste de texto', () => {
  const rule = cssRules(readSrc('src/Styles.html')).find((r) => r.selector === '.avatar-chip.top-leader');
  assert.ok(!rule || !/background:\s*var\(--brand\)/.test(rule.body), 'branco sobre --brand (#93784a) tem 4,18:1; usar um fundo com pelo menos 4,5:1');
});

/* -------------------- Login próprio, Tarefa 6: tela de usuários e aviso de pedidos -------------------- */

// Objetos criados no contexto isolado do vm têm outro protótipo; a cópia em JSON permite comparar.
const plain = (value) => JSON.parse(JSON.stringify(value));
const ADMIN_FIXO = 'admin@escritorio-exemplo.local';
const pessoa = (email, status, extra) => Object.assign(
  { email, name: '', role: 'VIEWER', status, requestedAt: '', decidedBy: '', decidedAt: '', fixedAdmin: false }, extra || {});
const LINHA_USUARIO = ['escapeHtml', 'userRoleLabel', 'userDateText', 'userRowActions', 'userRowDetail', 'userConfirmText',
  'userActionIcon', 'userAdminConfirmText', 'userRowHtml'];

test('pendingRequestsText: aviso de pedidos no botão Usuários', () => {
  const { pendingRequestsText } = loadFrontFunctions(['pendingRequestsText']);
  assert.strictEqual(pendingRequestsText(1), 'Pedidos de acesso (1)');
  assert.strictEqual(pendingRequestsText(12), 'Pedidos de acesso (12)');
  // Sem pedido aguardando (ou sem a contagem, como quando a aba Usuários tem outro cabeçalho), o aviso some.
  for (const none of [0, null, undefined, -1, NaN, Infinity, 'x']) {
    assert.strictEqual(pendingRequestsText(none), '', 'contagem ' + String(none));
  }
});

test('moreRequestsBadge: aviso de pedidos no "Mais" do celular', () => {
  const { moreRequestsBadge } = loadFrontFunctions(['moreRequestsBadge']);
  assert.deepStrictEqual(plain(moreRequestsBadge(1)), { number: '1', text: '1 pedido de acesso aguardando' });
  assert.deepStrictEqual(plain(moreRequestsBadge(3)), { number: '3', text: '3 pedidos de acesso aguardando' });
  // Mesma regra do aviso do botão Usuários: sem pedido aguardando (ou sem a contagem), o aviso some.
  for (const none of [0, null, undefined, -1, NaN, Infinity, 'x']) {
    assert.deepStrictEqual(plain(moreRequestsBadge(none)), { number: '', text: '' }, 'contagem ' + String(none));
  }
});

test('countPendingUsers: o número do botão sai da lista devolvida', () => {
  const { countPendingUsers } = loadFrontFunctions(['countPendingUsers']);
  assert.strictEqual(countPendingUsers([]), 0);
  assert.strictEqual(countPendingUsers(undefined), 0);
  const lista = [
    pessoa(ADMIN_FIXO, 'ATIVO', { role: 'ADMIN', fixedAdmin: true }),
    pessoa('a@x.com', 'PENDENTE'),
    pessoa('b@x.com', 'PENDENTE'),
    pessoa('c@x.com', 'BLOQUEADO'),
    pessoa('d@x.com', 'ATIVO')
  ];
  assert.strictEqual(countPendingUsers(lista), 2);
  // Depois de aprovar um pedido, a lista devolvida pelo servidor tem um pedido a menos.
  lista[1] = pessoa('a@x.com', 'ATIVO', { role: 'EDITOR' });
  assert.strictEqual(countPendingUsers(lista), 1);
});

test('groupUsers: três seções na ordem, cada pessoa com a posição na lista recebida', () => {
  const { groupUsers } = loadFrontFunctions(['userDateSortKey', 'groupUsers']);
  const lista = [
    pessoa('zeca@x.com', 'ATIVO', { role: 'VIEWER' }),
    pessoa('nova@x.com', 'PENDENTE', { requestedAt: '06/12/2026 10:00' }),
    pessoa(ADMIN_FIXO, 'ATIVO', { role: 'ADMIN', fixedAdmin: true }),
    pessoa('bia@x.com', 'BLOQUEADO'),
    pessoa('velha@x.com', 'PENDENTE', { requestedAt: '05/12/2026 09:30' }),
    pessoa('ana@x.com', 'ATIVO', { role: 'EDITOR' }),
    pessoa('sem-data@x.com', 'PENDENTE'),
    pessoa('alfa@x.com', 'BLOQUEADO'),
    pessoa('estranho@x.com', 'OUTRA'),
    pessoa('carla@x.com', 'ATIVO', { role: 'VIEWER' }),
    pessoa('dez@x.com', 'PENDENTE', { requestedAt: '30/11/2026 18:00' })
  ];
  const groups = plain(groupUsers(lista));
  const emails = (key) => groups[key].map((entry) => entry.user.email);
  assert.deepStrictEqual(Object.keys(groups), ['pending', 'active', 'blocked']);
  assert.deepStrictEqual(emails('pending'), ['dez@x.com', 'velha@x.com', 'nova@x.com', 'sem-data@x.com'], 'pedido mais antigo primeiro; sem data no fim');
  assert.deepStrictEqual(emails('active'), [ADMIN_FIXO, 'ana@x.com', 'carla@x.com', 'zeca@x.com'], 'Administrador, Editor e Leitor; cada papel por e-mail');
  // Situação desconhecida conta como bloqueado (o menor acesso, como no servidor).
  assert.deepStrictEqual(emails('blocked'), ['alfa@x.com', 'bia@x.com', 'estranho@x.com']);
  assert.deepStrictEqual(groups.pending.map((entry) => entry.index), [10, 4, 1, 6], 'cada pessoa guarda a posição na lista recebida');
  assert.deepStrictEqual(plain(groupUsers([])), { pending: [], active: [], blocked: [] });
});

test('userRowActions: o que cada linha oferece', () => {
  const { userRowActions } = loadFrontFunctions(['userRowActions']);
  const acoes = (user, self) => plain(userRowActions(user, self === undefined ? ADMIN_FIXO : self));
  // Botões só com ícone: o label é o nome acessível. Nenhuma ação grava no primeiro clique: Aprovar pede o papel.
  assert.deepStrictEqual(acoes(pessoa('maria@x.com', 'PENDENTE')), [
    { action: 'approve', label: 'Aprovar pedido de acesso', icon: 'approve', step: 'role' },
    { action: 'block', label: 'Recusar pedido de acesso', icon: 'refuse', step: 'confirm' }
  ]);
  assert.deepStrictEqual(acoes(pessoa('joao@x.com', 'ATIVO', { role: 'EDITOR' })), [
    { action: 'setRole', label: 'Alterar papel', icon: 'role', step: 'role' },
    { action: 'block', label: 'Bloquear acesso', icon: 'block', step: 'confirm' }
  ]);
  assert.deepStrictEqual(acoes(pessoa('x@x.com', 'BLOQUEADO')), [{ action: 'reactivate', label: 'Reativar acesso', icon: 'reactivate', step: 'role' }]);
  // Só as cinco ações que o servidor já tem (apiSetUser), sem ação nova.
  const todas = ['PENDENTE', 'ATIVO', 'BLOQUEADO'].flatMap((s) => acoes(pessoa('p@x.com', s)));
  for (const a of todas) assert.ok(['approve', 'setRole', 'block', 'reactivate'].includes(a.action), a.action);
  assert.ok(todas.every((a) => a.step), 'toda ação da linha passa por um passo antes de gravar');
  // Administrador fixo e a própria pessoa: sem Alterar nem Bloquear (o servidor também recusa).
  assert.deepStrictEqual(acoes(pessoa('fixo@x.com', 'ATIVO', { role: 'ADMIN', fixedAdmin: true })), []);
  assert.deepStrictEqual(acoes(pessoa('eu@x.com', 'ATIVO', { role: 'ADMIN' }), ' Eu@X.com '), [], 'a própria linha, mesmo com maiúsculas e espaços');
  assert.deepStrictEqual(acoes(pessoa(ADMIN_FIXO, 'ATIVO', { role: 'ADMIN', fixedAdmin: true }), ADMIN_FIXO), []);
  assert.deepStrictEqual(acoes(pessoa('y@x.com', 'OUTRA')), [], 'situação desconhecida não oferece ação');
  assert.deepStrictEqual(acoes(pessoa('', 'PENDENTE'), ''), [], 'linha sem e-mail não oferece ação');
});

test('userRowDetail e userRoleLabel: o que a linha diz', () => {
  const { userRowDetail, userRoleLabel } = loadFrontFunctions(['userRoleLabel', 'userDateText', 'userRowDetail']);
  assert.deepStrictEqual(['ADMIN', 'EDITOR', 'VIEWER', null, 'toString', ''].map((r) => userRoleLabel(r)),
    ['Administrador', 'Editor', 'Leitor', '', '', '']);
  const detalhe = (user, self) => plain(userRowDetail(user, self || ADMIN_FIXO));
  assert.deepStrictEqual(detalhe(pessoa('maria@x.com', 'PENDENTE', { name: 'Maria Exemplo', requestedAt: '05/12/2026 09:30' })),
    { meta: 'Maria Exemplo · Pedido em 05/12/2026', note: '' });
  assert.deepStrictEqual(detalhe(pessoa('p@x.com', 'PENDENTE')), { meta: 'Pedido de acesso', note: '' });
  assert.deepStrictEqual(detalhe(pessoa('joao@x.com', 'ATIVO', { role: 'EDITOR' })), { meta: 'Editor', note: '' });
  assert.deepStrictEqual(detalhe(pessoa('x@x.com', 'BLOQUEADO', { decidedAt: '01/12/2026 14:00', decidedBy: ADMIN_FIXO })),
    { meta: 'Bloqueado em 01/12/2026 por ' + ADMIN_FIXO, note: '' });
  assert.deepStrictEqual(detalhe(pessoa('y@x.com', 'BLOQUEADO')), { meta: 'Bloqueado', note: '' });
  assert.deepStrictEqual(detalhe(pessoa(ADMIN_FIXO, 'ATIVO', { role: 'ADMIN', fixedAdmin: true })),
    { meta: 'Administrador', note: 'Administrador fixo: não pode ser alterado por esta tela.' });
  assert.deepStrictEqual(detalhe(pessoa('eu@x.com', 'ATIVO', { role: 'ADMIN' }), 'EU@x.com'),
    { meta: 'Administrador', note: 'Seu próprio acesso só pode ser alterado por outro administrador.' });
});

test('userConfirmText e userActionDoneText: confirmação e resultado de cada ação', () => {
  const { userConfirmText, userActionDoneText } = loadFrontFunctions(['userRoleLabel', 'userConfirmText', 'userActionDoneText']);
  const recusa = plain(userConfirmText(pessoa('maria@x.com', 'PENDENTE')));
  assert.strictEqual(recusa.button, 'Confirmar recusa');
  assert.ok(recusa.question.startsWith('Recusar o pedido de maria@x.com?'), recusa.question);
  const bloqueio = plain(userConfirmText(pessoa('joao@x.com', 'ATIVO', { role: 'EDITOR' })));
  assert.strictEqual(bloqueio.button, 'Confirmar bloqueio');
  assert.ok(bloqueio.question.startsWith('Bloquear o acesso de joao@x.com?'), bloqueio.question);
  for (const text of [recusa.question, bloqueio.question]) {
    assert.ok(text.includes('reativ'), 'a confirmação diz que dá para reativar: ' + text);
    assert.ok(!text.includes('!'), 'sem ponto de exclamação');
  }
  assert.strictEqual(userActionDoneText('approve', 'maria@x.com', 'EDITOR', 'PENDENTE'), 'Acesso de maria@x.com liberado como Editor.');
  assert.strictEqual(userActionDoneText('block', 'maria@x.com', undefined, 'PENDENTE'), 'Pedido de maria@x.com recusado.');
  assert.strictEqual(userActionDoneText('block', 'joao@x.com', undefined, 'ATIVO'), 'Acesso de joao@x.com bloqueado.');
  assert.strictEqual(userActionDoneText('setRole', 'joao@x.com', 'ADMIN', 'ATIVO'), 'Papel de joao@x.com alterado para Administrador.');
  assert.strictEqual(userActionDoneText('reactivate', 'x@x.com', 'VIEWER', 'BLOQUEADO'), 'Acesso de x@x.com reativado como Leitor.');
  assert.strictEqual(userActionDoneText('add', 'nova@x.com', 'VIEWER'), 'E-mail nova@x.com incluído na lista como Leitor.');
});

test('userGrantsAdmin e userAdminConfirmText: dar o papel de Administrador pede confirmação', () => {
  const { userGrantsAdmin, userAdminConfirmText } = loadFrontFunctions(['userGrantsAdmin', 'userAdminConfirmText']);
  for (const action of ['add', 'approve', 'setRole', 'reactivate']) {
    assert.strictEqual(userGrantsAdmin(action, 'ADMIN'), true, action + ' com Administrador');
    assert.strictEqual(userGrantsAdmin(action, 'EDITOR'), false, action + ' com Editor');
    assert.strictEqual(userGrantsAdmin(action, 'VIEWER'), false, action + ' com Leitor');
  }
  assert.strictEqual(userGrantsAdmin('block', 'ADMIN'), false, 'bloquear não dá papel');
  assert.strictEqual(userGrantsAdmin('add', undefined), false);
  const textos = {
    add: 'Incluir nova@x.com como Administrador?',
    approve: 'Aprovar o pedido de nova@x.com como Administrador?',
    setRole: 'Dar o papel de Administrador a nova@x.com?',
    reactivate: 'Reativar o acesso de nova@x.com como Administrador?'
  };
  for (const [action, inicio] of Object.entries(textos)) {
    const t = plain(userAdminConfirmText(action, 'nova@x.com'));
    assert.ok(t.question.startsWith(inicio), t.question);
    assert.ok(t.question.includes('administrar os usuários'), 'a pergunta diz o que o papel permite: ' + t.question);
    assert.ok(!t.question.includes('!'), 'sem ponto de exclamação');
    assert.strictEqual(t.button, 'Confirmar papel de Administrador');
  }
});

test('userActionIcon: ícone decorativo, no traço dos ícones da página', () => {
  const { userActionIcon } = loadFrontFunctions(['userActionIcon']);
  const nomes = ['approve', 'refuse', 'role', 'block', 'reactivate'];
  const desenhos = nomes.map((n) => userActionIcon(n));
  for (const svg of desenhos) {
    assert.match(svg, /^<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor"/);
    assert.ok(svg.endsWith('</svg>'));
    assert.ok(!/#[0-9a-f]{3,6}\b/i.test(svg), 'sem cor escrita: o ícone segue a cor do botão');
  }
  assert.strictEqual(new Set(desenhos).size, nomes.length, 'cada ação tem desenho próprio (a cor sozinha não distingue)');
  assert.strictEqual(userActionIcon('outra'), '');
  assert.strictEqual(userActionIcon('toString'), '');
});

test('userRowHtml: texto do servidor escapado e botões só onde cabem', () => {
  const { userRowHtml } = loadFrontFunctions(LINHA_USUARIO);
  const ataque = pessoa('<img src=x onerror=alert(1)>@x.com', 'PENDENTE', { name: '"><script>alert(1)</script>', requestedAt: '05/12/2026 09:30' });
  const html = userRowHtml(ataque, 3, ADMIN_FIXO, null);
  assert.ok(!/<img|<script/.test(html), 'nada do servidor vira marcação: ' + html);
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;@x.com') && html.includes('&quot;&gt;&lt;script&gt;'), 'e-mail e nome escapados');
  assert.ok(html.includes('data-user-index="3"'), 'a linha guarda só a posição na lista, nunca o e-mail');
  assert.strictEqual(count(html, '<button'), 2);
  assert.ok(html.includes('id="usersEmail3"'));
  for (const i of [0, 1]) {
    assert.ok(html.includes('data-user-action="' + i + '" aria-describedby="usersEmail3"'), 'ação ' + i + ' ligada ao e-mail da linha');
  }
  // Botões só com ícone: nome acessível e dica com o mesmo texto; nenhum texto visível dentro do botão.
  const botoes = [...html.matchAll(/<button [^>]*>([\s\S]*?)<\/button>/g)];
  for (const [inteiro, dentro] of botoes) {
    assert.ok(inteiro.includes('class="btn btn-icon users-icon-btn"'), inteiro);
    const nome = inteiro.match(/aria-label="([^"]*)"/);
    const dica = inteiro.match(/title="([^"]*)"/);
    assert.ok(nome && dica && nome[1] === dica[1], 'aria-label e title iguais: ' + inteiro);
    assert.match(dentro, /^<svg aria-hidden="true"[\s\S]*<\/svg>$/, 'só o ícone, escondido do leitor de tela');
  }
  assert.ok(html.includes('aria-label="Aprovar pedido de acesso" title="Aprovar pedido de acesso"'));
  assert.ok(html.includes('aria-label="Recusar pedido de acesso" title="Recusar pedido de acesso"'));
  const ativo = userRowHtml(pessoa('joao@x.com', 'ATIVO', { role: 'EDITOR' }), 4, ADMIN_FIXO, null);
  assert.ok(ativo.includes('aria-label="Alterar papel"') && ativo.includes('aria-label="Bloquear acesso"'));
  assert.ok(userRowHtml(pessoa('x@x.com', 'BLOQUEADO'), 6, ADMIN_FIXO, null).includes('aria-label="Reativar acesso"'));
  // Administrador fixo e a própria pessoa: sem botões.
  assert.strictEqual(count(userRowHtml(pessoa(ADMIN_FIXO, 'ATIVO', { role: 'ADMIN', fixedAdmin: true }), 0, ADMIN_FIXO, null), '<button'), 0);
  assert.strictEqual(count(userRowHtml(pessoa('eu@x.com', 'ATIVO', { role: 'ADMIN' }), 1, 'eu@x.com', null), '<button'), 0);
  // Confirmação de Recusar: pergunta, Voltar e Confirmar recusa, num grupo com nome; as outras ações da linha saem.
  const recusa = userRowHtml(pessoa('maria@x.com', 'PENDENTE'), 2, ADMIN_FIXO, { index: 2, actionIndex: 1, step: 'confirm' });
  assert.match(recusa, /role="group" aria-labelledby="usersStep2"/);
  assert.ok(recusa.includes('id="usersStep2"') && recusa.includes('Recusar o pedido de maria@x.com?'));
  assert.ok(recusa.includes('data-user-back>Voltar</button>') && recusa.includes('data-user-confirm>Confirmar recusa</button>'));
  assert.ok(!recusa.includes('data-user-action='), 'durante a confirmação, as outras ações da linha saem');
  // Aprovar: a escolha do papel, só com Leitor e Editor (como no desenho aprovado), começando em Leitor.
  const aprovar = userRowHtml(pessoa('maria@x.com', 'PENDENTE', { role: 'EDITOR' }), 2, ADMIN_FIXO, { index: 2, actionIndex: 0, step: 'role' });
  assert.ok(aprovar.includes('>Aprovar o pedido de maria@x.com</p>'));
  assert.ok(aprovar.includes('<select id="usersRole2" aria-describedby="usersEmail2"><option value="VIEWER" selected>Leitor</option><option value="EDITOR">Editor</option></select>'));
  assert.ok(aprovar.includes('data-user-confirm>Aprovar</button>') && aprovar.includes('data-user-back>Voltar</button>'));
  // Escolha do papel (Alterar papel): lista com rótulo e o papel atual já escolhido.
  const papel = userRowHtml(pessoa('joao@x.com', 'ATIVO', { role: 'EDITOR' }), 5, ADMIN_FIXO, { index: 5, actionIndex: 0, step: 'role' });
  assert.ok(papel.includes('<label for="usersRole5">Papel</label>'));
  assert.ok(papel.includes('<select id="usersRole5" aria-describedby="usersEmail5">'));
  assert.ok(papel.includes('<option value="EDITOR" selected>Editor</option>'));
  assert.ok(papel.includes('<option value="ADMIN">Administrador</option>') && papel.includes('<option value="VIEWER">Leitor</option>'));
  assert.ok(papel.includes('data-user-confirm>Salvar papel</button>'));
  // Ao voltar da confirmação de Administrador, a escolha do papel mostra o Administrador ainda escolhido.
  const devolta = userRowHtml(pessoa('joao@x.com', 'ATIVO', { role: 'EDITOR' }), 5, ADMIN_FIXO, { index: 5, actionIndex: 0, step: 'role', role: 'ADMIN' });
  assert.ok(devolta.includes('<option value="ADMIN" selected>Administrador</option>') && devolta.includes('<option value="EDITOR">Editor</option>'));
  // Reativar sugere o papel que a pessoa tinha.
  const reativar = userRowHtml(pessoa('x@x.com', 'BLOQUEADO', { role: 'EDITOR' }), 7, ADMIN_FIXO, { index: 7, actionIndex: 0, step: 'role' });
  assert.ok(reativar.includes('<option value="EDITOR" selected>') && reativar.includes('data-user-confirm>Reativar</button>'));
  // Confirmação de Administrador: pergunta por extenso, Voltar e Confirmar papel de Administrador, num grupo com nome.
  const admin = userRowHtml(pessoa('joao@x.com', 'ATIVO', { role: 'EDITOR' }), 5, ADMIN_FIXO, { index: 5, actionIndex: 0, step: 'admin', role: 'ADMIN' });
  assert.match(admin, /role="group" aria-labelledby="usersStep5"/);
  assert.ok(admin.includes('id="usersStep5"') && admin.includes('Dar o papel de Administrador a joao@x.com?'));
  assert.ok(admin.includes('data-user-back>Voltar</button>') && admin.includes('data-user-confirm>Confirmar papel de Administrador</button>'));
  assert.ok(admin.indexOf('data-user-back') < admin.indexOf('data-user-confirm'), 'Voltar vem antes da confirmação');
  assert.ok(!admin.includes('<select') && !admin.includes('data-user-action='));
  const reativarAdmin = userRowHtml(pessoa('x@x.com', 'BLOQUEADO'), 7, ADMIN_FIXO, { index: 7, actionIndex: 0, step: 'admin', role: 'ADMIN' });
  assert.ok(reativarAdmin.includes('Reativar o acesso de x@x.com como Administrador?'));
  const ataqueAdmin = userRowHtml(pessoa('<b>@x.com', 'ATIVO'), 8, ADMIN_FIXO, { index: 8, actionIndex: 0, step: 'admin', role: 'ADMIN' });
  assert.ok(!ataqueAdmin.includes('<b>') && ataqueAdmin.includes('Administrador a &lt;b&gt;@x.com?'), 'e-mail escapado na pergunta');
});

test('demoProfileFor: o seletor do demo segue o papel', () => {
  const { demoProfileFor } = loadFrontFunctions(['demoProfileFor']);
  assert.strictEqual(demoProfileFor({ role: 'ADMIN', canEdit: true, isAdmin: true }), 'ADMIN');
  assert.strictEqual(demoProfileFor({ role: 'EDITOR', canEdit: true }), 'EDITOR');
  assert.strictEqual(demoProfileFor({ role: 'VIEWER', canEdit: false }), 'VIEWER');
  assert.strictEqual(demoProfileFor({ canEdit: true }), 'EDITOR');
  assert.strictEqual(demoProfileFor(null), 'VIEWER');
  const select = readSrc('src/Index.html').match(/<select id="demoProfileSelect"[\s\S]*?<\/select>/);
  assert.ok(select, 'seletor de perfil do demo');
  assert.deepStrictEqual([...select[0].matchAll(/<option value="(\w+)"/g)].map((m) => m[1]), ['ADMIN', 'EDITOR', 'VIEWER']);
  assert.ok(lf(readSrc('src/AppScript.html')).includes('els.demoProfileSelect.value = demoProfileFor(state.userAccess);'));
});

test('botão Usuários e a janela só existem na página de quem é administrador', () => {
  const index = readSrc('src/Index.html');
  const tpl = index.match(/<template id="usersTemplate">([\s\S]*?)<\/template>/);
  assert.ok(tpl, 'falta o modelo #usersTemplate');
  const outside = index.replace(tpl[0], '');
  for (const id of ['btnUsers', 'usersDialog', 'usersStatus', 'moreRequestsCount', 'usersAddConfirm']) {
    assert.ok(tpl[1].includes('id="' + id + '"'), id + ' fica no modelo');
    assert.ok(!outside.includes('id="' + id + '"'), id + ' não pode existir fora do modelo: quem não é administrador não o tem na página');
  }
  assert.ok(!outside.includes('more-requests'), 'o aviso do "Mais" não fica na barra de baixo fora do modelo');
  assert.match(tpl[1], /<dialog id="usersDialog"[^>]*aria-labelledby="usersTitle"/, 'janela com nome');
  assert.match(tpl[1], /<h2 id="usersTitle" tabindex="-1">Usuários<\/h2>/, 'o título recebe o foco ao abrir');
  assert.match(tpl[1], /<p id="usersStatus"[^>]*role="status"><\/p>/, 'região de status presente e vazia antes de receber texto');
  const titles = [['usersPendingTitle', 'Pedidos de acesso'], ['usersActiveTitle', 'Ativos'], ['usersBlockedTitle', 'Bloqueados']];
  for (const [id, text] of titles) assert.ok(tpl[1].includes('id="' + id + '" class="users-section-title">' + text + '</h3>'), 'seção ' + text);
  const positions = titles.map(([id]) => tpl[1].indexOf('id="' + id + '"'));
  assert.deepStrictEqual([...positions].sort((a, b) => a - b), positions, 'seções na ordem: pedidos, ativos, bloqueados');
  assert.match(tpl[1], /<input type="email" id="usersAddEmail"[^>]*>/);
  assert.ok(tpl[1].includes('<label for="usersAddEmail">E-mail</label>') && tpl[1].includes('<label for="usersAddRole">Papel</label>'));

  const script = lf(readSrc('src/AppScript.html'));
  const sync = extractFunctionSource(script, 'syncUsersAdmin');
  assert.ok(sync.includes('state.userAccess.isAdmin') && sync.includes('unmountUsersAdmin()') && sync.includes('mountUsersAdmin()'), 'cria e retira pelo isAdmin');
  assert.ok(extractFunctionSource(script, 'renderHeaderAndDemoBanner').includes('syncUsersAdmin();'));
  assert.ok(extractFunctionSource(script, 'mountUsersAdmin').includes("getElementById('usersTemplate')"));
  assert.ok(extractFunctionSource(script, 'unmountUsersAdmin').includes('.remove()'), 'retira o botão e a janela da página');
});

test('aviso de pedidos no "Mais" do celular: só para administrador, mesma contagem do botão Usuários', () => {
  const index = readSrc('src/Index.html');
  const tpl = index.match(/<template id="usersTemplate">([\s\S]*?)<\/template>/)[1];
  // O número à vista fica escondido do leitor de tela; a frase completa o nome do "Mais".
  assert.match(tpl, /<span id="moreRequestsCount" class="more-requests hidden"><span class="more-requests-number" aria-hidden="true"><\/span><span class="visually-hidden"><\/span><\/span>/);
  const script = lf(readSrc('src/AppScript.html'));
  const mount = extractFunctionSource(script, 'mountUsersAdmin');
  assert.ok(mount.includes("copy.querySelector('#moreRequestsCount')") && mount.includes('els.btnMore.appendChild(more)'), 'o aviso vai para dentro do "Mais"');
  const unmount = extractFunctionSource(script, 'unmountUsersAdmin');
  assert.ok(unmount.includes("getElementById('moreRequestsCount')") && unmount.includes('more.remove()'), 'e sai da página junto com o botão Usuários');
  assert.ok(extractFunctionSource(script, 'syncUsersAdmin').includes("getElementById('moreRequestsCount')"));
  // Uma fonte só para os dois avisos, atualizados na mesma função.
  const render = extractFunctionSource(script, 'renderUsersButton');
  assert.ok(render.includes('var count = state.meta.pendingAccessRequests;'));
  assert.ok(render.includes('pendingRequestsText(count)') && render.includes('moreRequestsBadge(count)'));
  // O nome do botão fica "Mais, 1 pedido de acesso aguardando": a vírgula evita ler "Mais 1 pedido".
  assert.ok(render.includes("textContent = info.text ? ', ' + info.text : '';"));
  // Visível só até 720 px, porque fica na barra de baixo; número com pelo menos 12 px.
  const rule = cssRules(readSrc('src/Styles.html')).find((r) => r.selector === '.more-requests');
  assert.ok(rule && /position:\s*absolute/.test(rule.body), 'aviso no canto do ícone');
  const size = rule.body.match(/font-size:\s*(\d+(?:\.\d+)?)px/);
  assert.ok(size && Number(size[1]) >= 12, 'nenhum texto abaixo de 12 px');
});

test('dar o papel de Administrador pede confirmação antes de chamar apiSetUser', () => {
  const index = readSrc('src/Index.html');
  const tpl = index.match(/<template id="usersTemplate">([\s\S]*?)<\/template>/)[1];
  // Confirmação do Adicionar: grupo com nome, Voltar antes de confirmar, escondida até ser pedida.
  assert.match(tpl, /<div id="usersAddConfirm" class="users-step hidden" role="group" aria-labelledby="usersAddConfirmText">/);
  assert.ok(tpl.includes('<p id="usersAddConfirmText" class="users-step-text"></p>'));
  assert.ok(tpl.indexOf('id="usersAddBack"') < tpl.indexOf('id="usersAddConfirmButton"'), 'Voltar vem antes da confirmação');
  assert.ok(tpl.indexOf('</form>') < tpl.indexOf('id="usersAddConfirm"') && tpl.indexOf('id="usersAddConfirm"') < tpl.indexOf('id="usersSections"'),
    'a confirmação fica logo abaixo do formulário');
  const script = lf(readSrc('src/AppScript.html'));
  const bind = extractFunctionSource(script, 'bindUsersDialog');
  // Adicionar: com Administrador, pergunta e põe o foco em "Voltar", sem chamar o servidor.
  assert.ok(bind.includes("if (email && userGrantsAdmin('add', role)) {\n        openAddConfirm(email, role);\n        return;\n      }"));
  const open = bind.slice(bind.indexOf('function openAddConfirm('), bind.indexOf('function closeAddConfirm('));
  assert.ok(open.includes('addBack.focus();') && !open.includes('run('), 'abre a pergunta com o foco em Voltar e não grava');
  // Aprovar, Alterar papel e Reativar: com Administrador, passam por um passo "admin", com o foco em "Voltar".
  assert.ok(bind.includes("if (userGrantsAdmin(confirmed.action, payload.role)) {"));
  assert.ok(bind.includes("step: 'admin', role: payload.role };") && bind.includes("focusIn(index, '[data-user-back]');"));
  // Esc volta um passo: da confirmação do Adicionar, do passo "admin" (para a escolha do papel) e dos demais.
  assert.ok(bind.includes("if (ui.adding && !ui.busy) leaveAddConfirm();\n      else if (ui.editing && !ui.busy) leaveStep();\n      else closeUsers();"));
  // Esc que o navegador não deixa segurar (dois seguidos, sem clique ou tecla no meio): fecha pelo closeUsers.
  assert.ok(bind.includes("if (!e.cancelable) {\n        closeUsers();\n        return;\n      }\n      e.preventDefault();"));
  assert.ok(bind.includes("if (step && step.step === 'admin') {"));
  // Enquanto grava, as duas perguntas ficam com os botões desativados.
  assert.ok(bind.includes('[addButton, addBack, addConfirmButton].forEach(function (btn) { btn.disabled = ui.busy; });'));
});

test('ações da linha só com ícone: 44 px de toque no celular e foco visível', () => {
  const css = readSrc('src/Styles.html');
  const mobile = mediaBlocks(css, '(max-width: 720px)').join('\n');
  const rule = cssRules(mobile).find((r) => r.selector === '.users-icon-btn');
  assert.ok(rule, 'regra .users-icon-btn no celular');
  for (const prop of ['width', 'height']) {
    const m = rule.body.match(new RegExp('(?:^|[;\\s])' + prop + ':\\s*(\\d+)px'));
    assert.ok(m && Number(m[1]) >= 44, prop + ' de pelo menos 44 px');
  }
  // O foco visível vem da regra geral dos botões (contorno dourado), que nenhuma regra dos ícones desfaz.
  assert.ok(cssRules(css).every((r) => !(r.selector.includes('users-icon-btn') && /outline:\s*(none|0)/.test(r.body))));
});

test('tela de usuários: servidor, número do botão e atalhos', () => {
  const script = lf(readSrc('src/AppScript.html'));
  assert.ok(script.includes("callServer('apiListUsers')") && script.includes("callServer('apiSetUser', payload)"));
  assert.ok(script.includes('state.meta.pendingAccessRequests = countPendingUsers('), 'o número do botão é recalculado pela lista devolvida');
  // Ctrl+K, "/" e o Esc do "Mais" não agem por baixo da janela de usuários aberta.
  assert.ok(script.includes('|| isUsersDialogOpen()'));
  // Status com textContent: mensagem do servidor nunca vira HTML.
  assert.ok(/status\.textContent = /.test(script));
});
