'use strict';
// Testes da versão instalável (GitHub Pages): login pelo botão do Google, sessão guardada
// no aparelho e chamadas por fetch ao endereço /exec do App da Web. Não abrem navegador
// nem gravam arquivo: pages/access.js roda num contexto isolado, com o DOM, o Google,
// o localStorage e o fetch de mentira.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { buildConfig, configScript } = require('../pages/build.js');

const API_URL = 'https://script.google.com/macros/s/implantacao-teste/exec';
const SESSION_KEY = 'agenda.sessao';
const PENDING_TEXT = 'Pedido enviado. Aguarde a liberação por um administrador.';
const BLOCKED_TEXT = 'Acesso não liberado. Fale com a controladoria.';
const GENERIC_AUTH = { ok: false, code: 'AUTH_REQUIRED', message: 'Entre novamente para continuar.' };

function memoryStorage(initial) {
  const data = new Map(Object.entries(initial || {}));
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); }
  };
}

/**
 * Monta a página de mentira e roda pages/access.js.
 * options.stored: sessão já guardada; options.storageThrows: o navegador recusa o localStorage;
 * options.googleLoaded: false para simular a biblioteca do Google ainda carregando.
 */
function setup(options = {}) {
  const controls = Object.fromEntries(
    ['googleButton', 'loginMessage', 'logout', 'loginPanel', 'agendaContent'].map((id) => [id, { id }])
  );
  controls.loginPanel.hidden = false;
  controls.agendaContent.hidden = true;
  controls.loginMessage.textContent = 'texto inicial';

  const gis = { initialized: [], rendered: [], autoSelectDisabled: 0 };
  const google = { accounts: { id: {
    initialize(opts) { gis.initialized.push(opts); },
    renderButton(element, opts) { gis.rendered.push({ element, opts }); },
    disableAutoSelect() { gis.autoSelectDisabled++; }
  } } };

  const storage = memoryStorage(options.stored ? { [SESSION_KEY]: options.stored } : {});
  const openDialog = { open: true, closed: 0, close() { this.open = false; this.closed++; } };
  const keyListeners = [];
  const requests = [];
  const replies = [];
  let reloads = 0;

  const window = {
    agendaConfig: options.config || { clientId: 'cliente-teste', apiUrl: API_URL }
  };
  if (options.googleLoaded !== false) window.google = google;
  if (options.storageThrows) {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('SecurityError: acesso negado'); } });
  } else {
    window.localStorage = storage;
  }

  const context = {
    window,
    navigator: {},
    location: { reload() { reloads++; } },
    document: {
      getElementById: (id) => controls[id] || null,
      querySelectorAll: (selector) => (selector === 'dialog[open]' && openDialog.open ? [openDialog] : []),
      addEventListener: (type, fn, capture) => keyListeners.push({ type, fn, capture })
    },
    fetch: async (url, init) => {
      requests.push({ url, init });
      const reply = replies.shift();
      if (!reply) throw new Error('resposta não preparada no teste');
      if (reply.networkError) throw new TypeError('Failed to fetch');
      const text = typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body);
      // Como no navegador, json() rejeita quando o corpo não é JSON.
      return { ok: (reply.status || 200) < 400, status: reply.status || 200, json: async () => JSON.parse(text) };
    }
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../pages/access.js'), 'utf8'), context);

  let loads = 0;
  const page = {
    api: window.agendaPages,
    window, google, gis, controls, storage, openDialog, keyListeners, requests,
    get loads() { return loads; },
    get reloads() { return reloads; },
    reply(body, extra) { replies.push(Object.assign({ body }, extra)); },
    start() { window.agendaPages.start(() => { loads++; }); },
    // O Google entrega a credencial ao callback registrado em initialize.
    signIn(credential) { return gis.initialized[gis.initialized.length - 1].callback({ credential }); },
    body(i) { return JSON.parse(requests[i].init.body); }
  };
  return page;
}

test('Pages sem sessão guardada: mostra o botão do Google e não carrega a agenda', () => {
  const page = setup();
  page.start();
  assert.equal(page.gis.initialized.length, 1);
  assert.equal(page.gis.initialized[0].client_id, 'cliente-teste');
  assert.equal(typeof page.gis.initialized[0].callback, 'function');
  assert.equal(page.gis.rendered.length, 1);
  assert.equal(page.gis.rendered[0].element, page.controls.googleButton);
  assert.equal(page.loads, 0);
  assert.equal(page.controls.loginPanel.hidden, false);
  assert.equal(page.controls.agendaContent.hidden, true);
  assert.equal(page.requests.length, 0);
  // O texto inicial é o mesmo da página: a região de status não anuncia nada à toa.
  const html = fs.readFileSync(require.resolve('../pages/login.html'), 'utf8');
  assert.ok(html.includes('<p id="loginMessage" role="status">' + page.controls.loginMessage.textContent + '</p>'));
});

test('Pages: a credencial do Google vira apiLogin e a sessão devolvida é guardada e usada', async () => {
  const page = setup();
  page.start();
  page.reply({ ok: true, session: 'sessao-assinada', userAccess: { email: 'ana@escritorio-exemplo.local', canEdit: true } });
  await page.signIn('token-do-google');

  const login = page.requests[0];
  assert.equal(login.url, API_URL);
  assert.equal(login.init.method, 'POST');
  assert.equal(login.init.headers['Content-Type'], 'text/plain;charset=utf-8');
  assert.equal(login.init.redirect, 'follow');
  assert.equal(login.init.cache, 'no-store');
  assert.deepEqual(page.body(0), { method: 'apiLogin', payload: { idToken: 'token-do-google' } });

  assert.equal(page.storage.getItem(SESSION_KEY), 'sessao-assinada');
  assert.equal(page.controls.loginPanel.hidden, true);
  assert.equal(page.controls.agendaContent.hidden, false);
  assert.equal(page.loads, 1);

  const update = { recordId: '1', expectedVersion: 'v1', changes: { responsavel: 'Ana' } };
  const conflict = { ok: false, code: 'CONFLICT', message: 'Outro colega alterou este registro.' };
  page.reply(conflict);
  assert.deepEqual(await page.api.call('apiSaveRecord', update), conflict);
  assert.deepEqual(page.body(1), { method: 'apiSaveRecord', payload: update, session: 'sessao-assinada' });

  // Papel insuficiente não é perda de sessão: o objeto volta a quem chamou.
  const forbidden = { ok: false, code: 'FORBIDDEN', message: 'Seu papel na agenda não permite esta ação.' };
  page.reply(forbidden);
  assert.deepEqual(await page.api.call('apiChangeOption', { key: 'responsavel' }), forbidden);
  assert.equal(page.storage.getItem(SESSION_KEY), 'sessao-assinada');
  assert.equal(page.controls.loginPanel.hidden, true);

  // A sessão só viaja no corpo: o endereço é sempre o mesmo, sem parâmetros.
  for (const request of page.requests) assert.equal(request.url, API_URL);
  assert.equal(page.loads, 1);
});

test('Pages com sessão guardada: carrega a agenda sem mostrar o login', async () => {
  const page = setup({ stored: 'sessao-antiga' });
  page.start();
  assert.equal(page.loads, 1);
  assert.equal(page.controls.loginPanel.hidden, true);
  assert.equal(page.controls.agendaContent.hidden, false);
  assert.equal(page.gis.rendered.length, 0);
  const data = { ok: true, records: [] };
  page.reply(data);
  assert.deepEqual(await page.api.call('apiGetAgendaData'), data);
  assert.deepEqual(page.body(0), { method: 'apiGetAgendaData', session: 'sessao-antiga' });
});

test('Pages: AUTH_REQUIRED apaga a sessão, volta ao login e permite entrar de novo', async () => {
  const page = setup({ stored: 'sessao-vencida' });
  page.start();
  page.reply(GENERIC_AUTH);
  await assert.rejects(page.api.call('apiGetAgendaData'), /sessão expirou/);
  assert.equal(page.storage.getItem(SESSION_KEY), null);
  assert.equal(page.controls.loginPanel.hidden, false);
  assert.equal(page.controls.agendaContent.hidden, true);
  assert.match(page.controls.loginMessage.textContent, /sessão expirou/);
  assert.equal(page.openDialog.closed, 1, 'janela aberta da agenda é fechada para não prender o login');
  assert.equal(page.gis.rendered.length, 1, 'o botão do Google aparece');

  // Sem sessão, nenhuma chamada sai: volta ao login.
  await assert.rejects(page.api.call('apiGetAgendaData'), /sessão expirou/);
  assert.equal(page.requests.length, 1);

  page.reply({ ok: true, session: 'sessao-nova', userAccess: {} });
  await page.signIn('outro-token');
  assert.equal(page.storage.getItem(SESSION_KEY), 'sessao-nova');
  assert.equal(page.controls.loginPanel.hidden, true);
  assert.equal(page.loads, 2);
});

test('Pages: pedido pendente e acesso bloqueado no login mostram as mensagens fixas', async () => {
  const page = setup();
  page.start();
  page.reply({ ok: false, code: 'ACCESS_PENDING', message: 'texto do servidor' });
  await page.signIn('token-1');
  assert.equal(page.controls.loginMessage.textContent, PENDING_TEXT);
  page.reply({ ok: false, code: 'ACCESS_BLOCKED', message: 'texto do servidor' });
  await page.signIn('token-2');
  assert.equal(page.controls.loginMessage.textContent, BLOCKED_TEXT);
  assert.equal(page.storage.getItem(SESSION_KEY), null);
  assert.equal(page.controls.loginPanel.hidden, false);
  assert.equal(page.loads, 0);
});

test('Pages: bloqueio ou pendência numa chamada derruba a sessão e volta ao login', async () => {
  for (const [code, text] of [['ACCESS_BLOCKED', BLOCKED_TEXT], ['ACCESS_PENDING', PENDING_TEXT]]) {
    const page = setup({ stored: 'sessao' });
    page.start();
    page.reply({ ok: false, code, message: text });
    await assert.rejects(page.api.call('apiGetAgendaData'), (err) => err.message === text);
    assert.equal(page.storage.getItem(SESSION_KEY), null, code);
    assert.equal(page.controls.loginPanel.hidden, false, code);
    assert.equal(page.controls.loginMessage.textContent, text, code);
  }
});

test('Pages: navegador que recusa o localStorage ainda entra, com a sessão em memória', async () => {
  const page = setup({ storageThrows: true });
  page.start();
  page.reply({ ok: true, session: 'sessao-em-memoria', userAccess: {} });
  await page.signIn('token');
  assert.equal(page.loads, 1);
  assert.equal(page.controls.loginPanel.hidden, true);
  page.reply({ ok: true, records: [] });
  await page.api.call('apiGetAgendaData');
  assert.equal(page.body(1).session, 'sessao-em-memoria');
  page.controls.logout.onclick();
  assert.equal(page.reloads, 1);
});

test('Pages: resposta que não é JSON ou falha de rede rejeitam com mensagem legível e mantêm a sessão', async () => {
  const page = setup({ stored: 'sessao' });
  page.start();
  page.reply('<!doctype html><title>Erro</title>', { status: 500 });
  await assert.rejects(page.api.call('apiGetAgendaData'), /resposta inesperada/);
  page.reply('', { networkError: true });
  await assert.rejects(page.api.call('apiGetAgendaData'), /conexão/);
  assert.equal(page.storage.getItem(SESSION_KEY), 'sessao');
  assert.equal(page.controls.loginPanel.hidden, true);

  // No login, a mesma falha deixa a pessoa na tela de login, com o aviso.
  const fresh = setup();
  fresh.start();
  fresh.reply('Service Unavailable', { status: 503 });
  await fresh.signIn('token');
  assert.match(fresh.controls.loginMessage.textContent, /resposta inesperada/);
  assert.equal(fresh.loads, 0);
});

test('Pages: Sair apaga a sessão guardada', () => {
  const page = setup({ stored: 'sessao' });
  page.start();
  page.controls.logout.onclick();
  assert.equal(page.storage.getItem(SESSION_KEY), null);
  assert.equal(page.reloads, 1);
});

test('Pages: o botão aparece quando a biblioteca do Google termina de carregar', () => {
  const page = setup({ googleLoaded: false });
  page.start();
  assert.equal(page.gis.rendered.length, 0);
  page.window.google = page.google;
  page.window.onGoogleLibraryLoad();
  assert.equal(page.gis.initialized.length, 1);
  assert.equal(page.gis.rendered.length, 1);
});

test('Pages sem configuração: avisa e não desenha o botão', () => {
  const page = setup({ config: { clientId: '', apiUrl: '' } });
  page.start();
  assert.equal(page.gis.initialized.length, 0);
  assert.match(page.controls.loginMessage.textContent, /configurar/);
  assert.equal(page.loads, 0);
});

test('build: a configuração tem só clientId e apiUrl; no GitHub Actions o endereço tem de ser do App da Web', () => {
  const local = buildConfig({});
  assert.deepEqual(local, { clientId: '', apiUrl: '' });
  const script = configScript(buildConfig({ GOOGLE_CLIENT_ID: 'c', APPS_SCRIPT_WEBAPP_URL: API_URL, APPS_SCRIPT_DEPLOYMENT_ID: 'antigo' }));
  assert.ok(!script.includes('scopes') && !script.includes('deploymentId') && !script.includes('antigo'), script);
  assert.equal(script, 'window.agendaConfig = ' + JSON.stringify({ clientId: 'c', apiUrl: API_URL }) + ';\n');

  const ci = { GITHUB_ACTIONS: 'true', GOOGLE_CLIENT_ID: 'cliente.apps.googleusercontent.com' };
  assert.deepEqual(buildConfig({ ...ci, APPS_SCRIPT_WEBAPP_URL: API_URL }), { clientId: ci.GOOGLE_CLIENT_ID, apiUrl: API_URL });
  for (const url of [undefined, '', 'https://exemplo.com/macros/s/x/exec', 'https://script.google.com/macros/s/x/dev',
    'http://script.google.com/macros/s/x/exec', 'https://script.google.com/macros/s/x/exec?x=1']) {
    assert.throws(() => buildConfig({ ...ci, APPS_SCRIPT_WEBAPP_URL: url }), /APPS_SCRIPT_WEBAPP_URL/, String(url));
  }
  assert.throws(() => buildConfig({ GITHUB_ACTIONS: 'true', APPS_SCRIPT_WEBAPP_URL: API_URL }), /GOOGLE_CLIENT_ID/);
});
