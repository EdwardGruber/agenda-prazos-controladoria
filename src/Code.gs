/**
 * Code.gs
 * Entrada do Web App: toda chamada da interface chega por doPost, com uma sessão
 * assinada pelo servidor; o papel vem da aba "Usuários" (Users.gs), relida a cada chamada.
 *
 * O script roda com a conta do dono (executeAs: USER_DEPLOYING) e aceita chamadas anônimas:
 * a barreira entre quem lê, quem grava e quem gerencia usuários é este arquivo.
 *
 * Propriedade do script usada aqui:
 *    - PAGES_URL: endereço da versão instalável (GitHub Pages), mostrado por doGet
 */

// Acesso da chamada em curso, definido só por handleRequest_ depois de conferir sessão e papel.
// Em cada execução do Apps Script ele começa vazio; sem ele, resolveUserAccess recusa.
var CURRENT_ACCESS_ = null;

var AUTH_REQUIRED_MESSAGE_ = 'Entre novamente para continuar.';
var ACCESS_PENDING_MESSAGE_ = 'Pedido enviado. Aguarde a liberação por um administrador.';
var ACCESS_BLOCKED_MESSAGE_ = 'Acesso não liberado. Fale com a controladoria.';
var REQUEST_LIMIT_MESSAGE_ = 'Há muitos pedidos de acesso aguardando. Tente mais tarde ou fale com a controladoria.';
var FORBIDDEN_MESSAGE_ = 'Seu papel na agenda não permite esta ação.';

/**
 * Métodos aceitos por doPost e o papel mínimo de cada um.
 * PUBLICO: sem sessão | LEITURA: qualquer ativo | EDICAO: editor ou administrador | ADMIN: administrador.
 * As funções são chamadas dentro de closures para serem resolvidas na hora da chamada.
 */
var API_METHODS_ = {
  apiLogin: { level: 'PUBLICO', run: function (p) { return apiLogin(p); } },
  apiGetAgendaData: { level: 'LEITURA', run: function () { return apiGetAgendaData(); } },
  apiSaveRecord: { level: 'EDICAO', run: function (p) { return apiSaveRecord(p); } },
  apiCreateRecord: { level: 'EDICAO', run: function (p) { return apiCreateRecord(p); } },
  apiChangeOption: { level: 'EDICAO', run: function (p) { return apiChangeOption(p); } },
  apiEnsureStableIds: { level: 'EDICAO', run: function () { return apiEnsureStableIds(); } },
  apiListUsers: { level: 'ADMIN', run: function () { return apiListUsers(); } },
  apiSetUser: { level: 'ADMIN', run: function (p) { return apiSetUser(p); } }
};

function authRequired_() {
  return { ok: false, code: 'AUTH_REQUIRED', message: AUTH_REQUIRED_MESSAGE_ };
}

/** Só o que a interface precisa saber do acesso (sem a situação interna da aba). */
function publicAccess_(access) {
  return {
    email: access.email,
    role: access.role,
    canEdit: Boolean(access.canEdit),
    isAdmin: Boolean(access.isAdmin),
    permissionLabel: access.permissionLabel
  };
}

function levelAllows_(level, access) {
  if (level === 'LEITURA') return Boolean(access.role);
  if (level === 'EDICAO') return Boolean(access.canEdit);
  if (level === 'ADMIN') return Boolean(access.isAdmin);
  return false;
}

/** Cópia em JSON puro: o que sai é exatamente o que doPost envia. */
function toPlainJson_(value) {
  return JSON.parse(JSON.stringify(value === undefined ? null : value));
}

/**
 * Atende uma chamada: corpo JSON { method, payload, session }. Nunca lança erro.
 * Sem sessão válida (ou com método fora da lista, ou corpo malformado), a resposta é
 * sempre o mesmo erro genérico, e nada da planilha é lido.
 */
function handleRequest_(bodyText) {
  var previous = CURRENT_ACCESS_;
  try {
    CURRENT_ACCESS_ = null;
    return toPlainJson_(dispatchRequest_(bodyText));
  } catch (err) {
    // Só o código e a mensagem; nunca a pilha.
    return toPlainJson_({
      ok: false,
      code: String((err && err.appCode) || 'SERVER_ERROR'),
      message: String((err && err.message) || 'Erro inesperado no servidor.')
    });
  } finally {
    CURRENT_ACCESS_ = previous;
  }
}

/** Confere corpo, método, sessão e papel, e só então chama o método. */
function dispatchRequest_(bodyText) {
  var body = null;
  try {
    body = typeof bodyText === 'string' ? JSON.parse(bodyText) : null;
  } catch (parseErr) {
    body = null;
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return authRequired_();
  var method = body.method;
  if (typeof method !== 'string' || !Object.prototype.hasOwnProperty.call(API_METHODS_, method)) {
    return authRequired_();
  }
  var entry = API_METHODS_[method];
  if (entry.level === 'PUBLICO') return entry.run(body.payload);

  var session = readSession_(body.session, Date.now());
  if (!session) return authRequired_();

  var target = openTargetSheet(getAgendaConfig());
  var access = resolveAccessForEmail_(target.spreadsheet, session.email);
  if (access.status === 'PENDENTE') return { ok: false, code: 'ACCESS_PENDING', message: ACCESS_PENDING_MESSAGE_ };
  if (access.status === 'BLOQUEADO') return { ok: false, code: 'ACCESS_BLOCKED', message: ACCESS_BLOCKED_MESSAGE_ };
  // Sessão válida de quem saiu da lista (linha apagada pelo dono): entra de novo e vira pedido.
  if (access.status !== 'ATIVO' || !access.role) return authRequired_();
  if (!levelAllows_(entry.level, access)) return { ok: false, code: 'FORBIDDEN', message: FORBIDDEN_MESSAGE_ };

  CURRENT_ACCESS_ = publicAccess_(access);
  return entry.run(body.payload);
}

function doPost(e) {
  var bodyText = e && e.postData ? e.postData.contents : '';
  return ContentService
    .createTextOutput(JSON.stringify(handleRequest_(bodyText)))
    .setMimeType(ContentService.MimeType.JSON);
}

function escapeHtmlText_(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** A agenda não é mais servida aqui: só um aviso com o endereço da versão instalável. */
function doGet() {
  var url = String(PropertiesService.getScriptProperties().getProperty('PAGES_URL') || '').trim();
  var html = '<p>A Agenda de Prazos mudou de endereço.</p>';
  if (/^https:\/\/[^\s"'<>]+$/.test(url)) {
    html += '<p><a href="' + escapeHtmlText_(url) + '" target="_top">' + escapeHtmlText_(url) + '</a></p>';
  }
  return HtmlService.createHtmlOutput(html)
    .setTitle('Agenda de Prazos — Controladoria')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Login: confere o token do Google e consulta a aba "Usuários".
 * Devolve a sessão só para quem está ativo; quem não está na lista vira pedido de acesso.
 */
function apiLogin(payload) {
  try {
    var now = Date.now();
    var who = verifyGoogleIdToken_(payload && payload.idToken, now);
    var target = openTargetSheet(getAgendaConfig());
    var ss = target.spreadsheet;
    var access = resolveAccessForEmail_(ss, who.email);
    var status = access.status;
    if (status === 'DESCONHECIDO') {
      var pedido = requestAccess_(ss, who.email, who.name);
      if (pedido === 'LIMITE') return { ok: false, code: 'REQUEST_LIMIT', message: REQUEST_LIMIT_MESSAGE_ };
      status = pedido === 'BLOQUEADO' ? 'BLOQUEADO' : 'PENDENTE';
    }
    if (status === 'PENDENTE') return { ok: false, code: 'ACCESS_PENDING', message: ACCESS_PENDING_MESSAGE_ };
    if (status !== 'ATIVO' || !access.role) return { ok: false, code: 'ACCESS_BLOCKED', message: ACCESS_BLOCKED_MESSAGE_ };
    return { ok: true, session: signSession_(who.email, now), userAccess: publicAccess_(access) };
  } catch (err) {
    if (err && err.appCode === 'AUTH_REQUIRED') return { ok: false, code: 'AUTH_REQUIRED', message: err.message };
    if (err && err.appCode === 'USER_INVALID') return authRequired_();
    return {
      ok: false,
      code: (err && err.appCode) || 'LOGIN_ERROR',
      message: (err && err.message) || 'Erro inesperado ao entrar.'
    };
  }
}

/**
 * Carrega os dados da agenda, opções de filtros e permissões do usuário atual.
 * Operação 100% somente leitura.
 */
function apiGetAgendaData() {
  try {
    return fetchAgendaSnapshot();
  } catch (err) {
    return {
      ok: false,
      code: err.appCode || 'LOAD_ERROR',
      message: err.message || 'Erro inesperado ao carregar a agenda.'
    };
  }
}

/**
 * Grava alterações em um registro específico (validando permissão, ID estável e conflito).
 */
function apiSaveRecord(payload) {
  try {
    return saveRecordUpdate(payload);
  } catch (err) {
    return {
      ok: false,
      code: err.appCode || 'SAVE_ERROR',
      message: err.message || 'Erro inesperado ao salvar as alterações na planilha.'
    };
  }
}

/**
 * Inicializa a coluna técnica ID_CONTROLE_APP para linhas que ainda não tenham ID estável.
 * Disponível apenas para editores.
 */
function apiEnsureStableIds() {
  try {
    return ensureStableIdsInSheet();
  } catch (err) {
    return {
      ok: false,
      code: err.appCode || 'INIT_IDS_ERROR',
      message: err.message || 'Erro ao inicializar identificadores estáveis.'
    };
  }
}

/** Lista de usuários. Só administrador. */
function apiListUsers() {
  try {
    var target = openTargetSheet(getAgendaConfig());
    var access = resolveUserAccess(target.spreadsheet, target.sheet);
    if (!access.isAdmin) return { ok: false, code: 'FORBIDDEN', message: FORBIDDEN_MESSAGE_ };
    return { ok: true, users: listUsers_(target.spreadsheet) };
  } catch (err) {
    return { ok: false, code: err.appCode || 'USERS_ERROR', message: err.message || 'Erro ao ler a lista de usuários.' };
  }
}

/** Ação do administrador sobre um usuário (ver setUser_). Devolve a lista atualizada. */
function apiSetUser(payload) {
  try {
    var target = openTargetSheet(getAgendaConfig());
    var access = resolveUserAccess(target.spreadsheet, target.sheet);
    if (!access.isAdmin) return { ok: false, code: 'FORBIDDEN', message: FORBIDDEN_MESSAGE_ };
    return { ok: true, users: setUser_(target.spreadsheet, access.email, payload) };
  } catch (err) {
    return { ok: false, code: err.appCode || 'USERS_ERROR', message: err.message || 'Erro ao alterar a lista de usuários.' };
  }
}
