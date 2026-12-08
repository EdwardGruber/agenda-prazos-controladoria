/**
 * Users.gs
 * Aba "Usuários": quem pode usar o app e com qual papel.
 * Regra geral: na dúvida, o menor acesso (falha fechada). Papel desconhecido vira
 * leitor; situação desconhecida vira bloqueado; e-mail repetido vale o mais restritivo.
 *
 * Propriedade do script usada aqui:
 *    - ADMIN_EMAILS: administradores fixos (separados por vírgula, ponto e vírgula ou espaço),
 *      sempre ATIVO/ADMIN, mesmo que a aba diga outra coisa.
 */

var USERS_NAME_ = 'Usuários';
var USERS_HEADER_ = ['E-mail', 'Nome', 'Papel', 'Situação', 'Pedido em', 'Decidido por', 'Decidido em'];
var USERS_MAX_PENDING_ = 50;
var USERS_NAME_MAX_ = 120;
var USERS_EMAIL_MAX_ = 254;

var USER_ROLE_LABELS_ = { ADMIN: 'Administrador', EDITOR: 'Editor', VIEWER: 'Leitor' };
var USER_STATUS_LABELS_ = { ATIVO: 'Ativo', PENDENTE: 'Pendente', BLOQUEADO: 'Bloqueado' };
var USER_PERMISSION_LABELS_ = { ADMIN: 'Administração', EDITOR: 'Edição', VIEWER: 'Somente leitura' };
// Quanto maior, mais restritivo (situação) ou mais poderoso (papel).
var USER_STATUS_RANK_ = { ATIVO: 0, PENDENTE: 1, BLOQUEADO: 2 };
var USER_ROLE_RANK_ = { VIEWER: 0, EDITOR: 1, ADMIN: 2 };

function normalizeUserEmail_(email) {
  return String(email === null || email === undefined ? '' : email).trim().toLowerCase();
}

/** E-mail aceito na aba: formato simples e nunca começando como fórmula (=, +, -, @ ou apóstrofo). */
function isValidUserEmail_(email) {
  return email.length <= USERS_EMAIL_MAX_ && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !/^[=+\-@']/.test(email);
}

/** Texto sem acento, minúsculo e sem espaços nas pontas, para comparar o que a pessoa digitou. */
function foldUserText_(text) {
  return String(text === null || text === undefined ? '' : text).trim().toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Papel escrito na aba. Qualquer texto que não seja reconhecido vira leitor. */
function parseUserRole_(text) {
  var t = foldUserText_(text);
  if (t === 'administrador') return 'ADMIN';
  if (t === 'editor') return 'EDITOR';
  return 'VIEWER';
}

/** Situação escrita na aba. Qualquer texto que não seja reconhecido vira bloqueado. */
function parseUserStatus_(text) {
  var t = foldUserText_(text);
  if (t === 'ativo') return 'ATIVO';
  if (t === 'pendente') return 'PENDENTE';
  return 'BLOQUEADO';
}

function fixedAdminEmails_() {
  var raw = String(PropertiesService.getScriptProperties().getProperty('ADMIN_EMAILS') || '');
  return raw.split(/[\s,;]+/).map(normalizeUserEmail_).filter(function (e) { return e; });
}

function isFixedAdmin_(email) {
  return email !== '' && fixedAdminEmails_().indexOf(email) !== -1;
}

/** Devolve a aba, ou null se não existir; erra se existir com outro cabeçalho. */
function existingUsers_(ss) {
  var aba = ss.getSheetByName(USERS_NAME_);
  if (aba && aba.getLastRow() > 0 &&
      aba.getRange(1, 1, 1, USERS_HEADER_.length).getDisplayValues()[0].join('|') !== USERS_HEADER_.join('|')) {
    throw createAppError('CONFIG_ERROR', 'A aba ' + USERS_NAME_ + ' já existe com outro formato.');
  }
  return aba;
}

/** Cria a aba com o cabeçalho na primeira gravação. Chamar com a trava já obtida. */
function ensureUsersSheet_(ss) {
  var aba = existingUsers_(ss);
  if (!aba) aba = ss.insertSheet(USERS_NAME_);
  if (aba.getLastRow() === 0) {
    aba.getRange(1, 1, 1, USERS_HEADER_.length).setNumberFormat('@').setValues([USERS_HEADER_]);
  }
  return aba;
}

/** Linhas de dados já interpretadas, com o número da linha na planilha. */
function readUserRows_(ss) {
  var aba = existingUsers_(ss);
  var rows = [];
  if (!aba || aba.getLastRow() < 2) return rows;
  var values = aba.getRange(2, 1, aba.getLastRow() - 1, USERS_HEADER_.length).getDisplayValues();
  values.forEach(function (cells, i) {
    var email = normalizeUserEmail_(cells[0]);
    if (!email) return;
    rows.push({
      rowNumber: i + 2,
      email: email,
      name: String(cells[1]),
      role: parseUserRole_(cells[2]),
      status: parseUserStatus_(cells[3]),
      requestedAt: String(cells[4]),
      decidedBy: String(cells[5]),
      decidedAt: String(cells[6])
    });
  });
  return rows;
}

/** Uma entrada por e-mail: se houver linhas repetidas, vale a mais restritiva. */
function collapseUserRows_(rows) {
  var byEmail = Object.create(null);
  var order = [];
  rows.forEach(function (row) {
    var atual = byEmail[row.email];
    if (!atual) {
      byEmail[row.email] = row;
      order.push(row.email);
      return;
    }
    var pior = USER_STATUS_RANK_[row.status] - USER_STATUS_RANK_[atual.status];
    if (pior > 0 || (pior === 0 && USER_ROLE_RANK_[row.role] < USER_ROLE_RANK_[atual.role])) {
      byEmail[row.email] = row;
    }
  });
  return order.map(function (email) { return byEmail[email]; });
}

function accessFromEntry_(email, entry) {
  var fixo = isFixedAdmin_(email);
  var status = fixo ? 'ATIVO' : (entry ? entry.status : 'DESCONHECIDO');
  var role = status === 'ATIVO' ? (fixo ? 'ADMIN' : entry.role) : null;
  return {
    email: email,
    status: status,
    role: role,
    canEdit: role === 'ADMIN' || role === 'EDITOR',
    isAdmin: role === 'ADMIN',
    permissionLabel: role ? USER_PERMISSION_LABELS_[role] : ''
  };
}

function resolveAccessForEmail_(ss, email) {
  var key = normalizeUserEmail_(email);
  if (!key) return accessFromEntry_('', null);
  // Administrador fixo vale mesmo com a aba apagada ou com o cabeçalho estragado.
  if (isFixedAdmin_(key)) return accessFromEntry_(key, null);
  var entry = collapseUserRows_(readUserRows_(ss)).filter(function (e) { return e.email === key; })[0] || null;
  return accessFromEntry_(key, entry);
}

function listUsers_(ss) {
  var entries = collapseUserRows_(readUserRows_(ss));
  var byEmail = Object.create(null);
  entries.forEach(function (e) { byEmail[e.email] = e; });
  var out = [];
  fixedAdminEmails_().forEach(function (email) {
    if (out.some(function (u) { return u.email === email; })) return;
    var e = byEmail[email];
    out.push({
      email: email, name: e ? e.name : '', role: 'ADMIN', status: 'ATIVO',
      requestedAt: e ? e.requestedAt : '', decidedBy: e ? e.decidedBy : '', decidedAt: e ? e.decidedAt : '',
      fixedAdmin: true
    });
  });
  entries.forEach(function (e) {
    if (isFixedAdmin_(e.email)) return;
    out.push({
      email: e.email, name: e.name, role: e.role, status: e.status,
      requestedAt: e.requestedAt, decidedBy: e.decidedBy, decidedAt: e.decidedAt,
      fixedAdmin: false
    });
  });
  return out;
}

function countPendingRequests_(ss) {
  return collapseUserRows_(readUserRows_(ss)).filter(function (e) {
    return e.status === 'PENDENTE' && !isFixedAdmin_(e.email);
  }).length;
}

/** Nome gravado: sem quebras de linha, até 120 caracteres e nunca começando como fórmula. */
function sanitizeUserName_(name) {
  var limpo = String(name === null || name === undefined ? '' : name).replace(/\s+/g, ' ').trim().slice(0, USERS_NAME_MAX_);
  return /^[=+\-@]/.test(limpo) ? "'" + limpo : limpo;
}

function userNowText_() {
  return formatTimestampBr(new Date(), getAgendaConfig_().timezone);
}

function appendUserRow_(aba, cells) {
  var linha = aba.getLastRow() + 1;
  aba.getRange(linha, 1, 1, USERS_HEADER_.length).setNumberFormat('@').setValues([cells]);
}

function releaseUsersLock_(lock) {
  // Grava de verdade antes de soltar a trava: quem pegar a trava depois tem de ler a aba já atualizada.
  SpreadsheetApp.flush();
  if (lock && typeof lock.releaseLock === 'function') lock.releaseLock();
}

/**
 * Registra o pedido de acesso de quem entrou com o Google e não está na lista.
 * Devolve 'PENDENTE' (pedido gravado ou já existente, sem mudar a linha), 'LIMITE'
 * (50 pedidos pendentes) ou 'BLOQUEADO' (e-mail recusado; a linha não muda).
 */
function requestAccess_(ss, email, name) {
  var key = normalizeUserEmail_(email);
  if (!isValidUserEmail_(key)) {
    throw createAppError('USER_INVALID', 'E-mail inválido.');
  }
  var lock = acquireAgendaLock_();
  try {
    // Administrador fixo nunca precisa pedir; quem já está na lista não ganha linha nova.
    if (isFixedAdmin_(key)) return 'PENDENTE';
    var atual = collapseUserRows_(readUserRows_(ss)).filter(function (e) { return e.email === key; })[0];
    if (atual) return atual.status === 'BLOQUEADO' ? 'BLOQUEADO' : 'PENDENTE';
    if (countPendingRequests_(ss) >= USERS_MAX_PENDING_) return 'LIMITE';
    var aba = ensureUsersSheet_(ss);
    appendUserRow_(aba, [key, sanitizeUserName_(name), USER_ROLE_LABELS_.VIEWER, USER_STATUS_LABELS_.PENDENTE, userNowText_(), '', '']);
    return 'PENDENTE';
  } finally {
    releaseUsersLock_(lock);
  }
}

function userError_(message) {
  return createAppError('USER_INVALID', message);
}

/**
 * Ação do administrador sobre um e-mail da lista. Devolve a lista atualizada.
 * add: inclui já ativo | approve: pendente vira ativo | setRole: troca o papel de um ativo |
 * block: bloqueia (ou recusa um pedido) | reactivate: bloqueado volta a ficar ativo.
 */
function setUser_(ss, actorEmail, params) {
  var actor = normalizeUserEmail_(actorEmail);
  var target = normalizeUserEmail_(params && params.email);
  var action = String(params && params.action || '');
  var role = params && params.role !== undefined && params.role !== null ? String(params.role) : '';
  var lock = acquireAgendaLock_();
  try {
    if (!resolveAccessForEmail_(ss, actor).isAdmin) throw userError_('Só administradores podem alterar a lista de usuários.');
    if (!isValidUserEmail_(target)) throw userError_('E-mail inválido.');
    if (target === actor) throw userError_('Você não pode alterar o próprio acesso.');
    if (isFixedAdmin_(target)) throw userError_('Este administrador é fixo e só muda nas Propriedades do script.');
    if (['add', 'approve', 'setRole', 'block', 'reactivate'].indexOf(action) === -1) throw userError_('Ação desconhecida.');
    var needsRole = action !== 'block';
    if (needsRole && !USER_ROLE_LABELS_[role]) throw userError_('Papel inválido.');

    var rows = readUserRows_(ss).filter(function (r) { return r.email === target; });
    var atual = collapseUserRows_(rows)[0] || null;
    var agora = userNowText_();

    if (action === 'add') {
      if (atual) throw userError_('Este e-mail já está na lista.');
      var aba = ensureUsersSheet_(ss);
      appendUserRow_(aba, [target, '', USER_ROLE_LABELS_[role], USER_STATUS_LABELS_.ATIVO, '', actor, agora]);
      return listUsers_(ss);
    }

    if (!atual) throw userError_('Este e-mail não está na lista.');
    var novoStatus;
    if (action === 'approve') {
      if (atual.status !== 'PENDENTE') throw userError_('Este e-mail não tem pedido pendente.');
      novoStatus = 'ATIVO';
    } else if (action === 'setRole') {
      if (atual.status !== 'ATIVO') throw userError_('Só dá para trocar o papel de quem está ativo.');
      novoStatus = 'ATIVO';
    } else if (action === 'reactivate') {
      if (atual.status !== 'BLOQUEADO') throw userError_('Este e-mail não está bloqueado.');
      novoStatus = 'ATIVO';
    } else {
      if (atual.status === 'BLOQUEADO') throw userError_('Este e-mail já está bloqueado.');
      novoStatus = 'BLOQUEADO';
    }

    // Todas as linhas do e-mail recebem o mesmo resultado, para não sobrar uma repetida divergente.
    var aba2 = ensureUsersSheet_(ss);
    rows.forEach(function (r) {
      var novoPapel = needsRole ? USER_ROLE_LABELS_[role] : USER_ROLE_LABELS_[r.role];
      aba2.getRange(r.rowNumber, 3, 1, 5).setNumberFormat('@')
        .setValues([[novoPapel, USER_STATUS_LABELS_[novoStatus], r.requestedAt, actor, agora]]);
    });
    return listUsers_(ss);
  } finally {
    releaseUsersLock_(lock);
  }
}
