/**
 * Access.gs
 * Login próprio: sessão assinada pelo servidor (HMAC-SHA256) e conferência do
 * token de identidade do Google (tokeninfo).
 *
 * Propriedades do script usadas aqui:
 *    - SESSION_SECRET: segredo da assinatura da sessão (32 caracteres ou mais)
 *    - GOOGLE_CLIENT_ID: ID do cliente OAuth que o Google põe no campo aud do token
 */

var SESSION_DAYS = 30;
var ID_TOKEN_MAX_AGE_SECONDS = 600;
var ID_TOKEN_MAX_LENGTH = 4096;
var SESSION_SECRET_MIN_LENGTH = 32;
var GOOGLE_TOKENINFO_URL = 'https://oauth2.googleapis.com/tokeninfo';
var GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

/** Lê o segredo da sessão; devolve '' se faltar ou for curto demais. */
function readSessionSecret_() {
  var secret = PropertiesService.getScriptProperties().getProperty('SESSION_SECRET');
  return secret && String(secret).length >= SESSION_SECRET_MIN_LENGTH ? String(secret) : '';
}

function signPayload_(payload, secret) {
  var bytes = Utilities.computeHmacSha256Signature(payload, secret);
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

/** Comparação sem atalho por tamanho nem por primeira diferença. */
function safeEqual_(a, b) {
  var x = String(a);
  var y = String(b);
  var diff = x.length ^ y.length;
  var n = Math.max(x.length, y.length);
  for (var i = 0; i < n; i++) {
    diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/**
 * Cria a sessão: base64url(JSON{email,exp}).base64url(hmac).
 */
function signSession_(email, nowMs) {
  var secret = readSessionSecret_();
  if (!secret) {
    throw createAppError('CONFIG_ERROR', 'SESSION_SECRET ausente ou curto demais (mínimo de ' + SESSION_SECRET_MIN_LENGTH + ' caracteres) nas Propriedades do script.');
  }
  var json = JSON.stringify({ email: String(email), exp: nowMs + SESSION_DAYS * 86400000 });
  var data = Utilities.base64EncodeWebSafe(Utilities.newBlob(json).getBytes()).replace(/=+$/, '');
  return data + '.' + signPayload_(data, secret);
}

/**
 * Confere a sessão. Devolve { email } ou null (adulterada, vencida, malformada ou sem segredo).
 */
function readSession_(token, nowMs) {
  try {
    var secret = readSessionSecret_();
    var parts = String(token || '').split('.');
    if (!secret || parts.length !== 2 || !parts[0] || !parts[1]) return null;
    if (!safeEqual_(signPayload_(parts[0], secret), parts[1])) return null;
    var padded = parts[0] + '===='.slice(parts[0].length % 4 || 4);
    var dados = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(padded)).getDataAsString());
    if (!dados || typeof dados.email !== 'string' || !dados.email || typeof dados.exp !== 'number') return null;
    if (nowMs > dados.exp) return null;
    return { email: dados.email };
  } catch (err) {
    return null;
  }
}

/**
 * Confere o token de identidade do Google pelo tokeninfo.
 * Devolve { email, name }; AUTH_REQUIRED se inválido, CONFIG_ERROR se faltar propriedade.
 */
function verifyGoogleIdToken_(idToken, nowMs) {
  var clientId = String(PropertiesService.getScriptProperties().getProperty('GOOGLE_CLIENT_ID') || '').trim();
  if (!clientId) {
    throw createAppError('CONFIG_ERROR', 'GOOGLE_CLIENT_ID ausente nas Propriedades do script.');
  }
  var invalid = function () {
    return createAppError('AUTH_REQUIRED', 'Não foi possível confirmar o login com o Google. Entre de novo.');
  };
  // Lixo não gasta a cota de chamadas externas do escritório: só vai ao Google o que tem a forma
  // de um token (três partes base64url separadas por ponto) e cabe no limite de tamanho.
  if (typeof idToken !== 'string' || idToken.length > ID_TOKEN_MAX_LENGTH ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(idToken)) {
    throw invalid();
  }

  var info = null;
  try {
    var response = UrlFetchApp.fetch(GOOGLE_TOKENINFO_URL, {
      method: 'post',
      payload: { id_token: idToken },
      muteHttpExceptions: true
    });
    if (response.getResponseCode() !== 200) throw invalid();
    info = JSON.parse(response.getContentText());
  } catch (err) {
    throw invalid();
  }

  var nowSeconds = nowMs / 1000;
  var iat = Number(info && info.iat);
  var exp = Number(info && info.exp);
  var email = String((info && info.email) || '').trim().toLowerCase();
  var verified = info && (info.email_verified === 'true' || info.email_verified === true);

  if (!info || info.aud !== clientId) throw invalid();
  if (GOOGLE_ISSUERS.indexOf(info.iss) === -1) throw invalid();
  if (!verified || !email) throw invalid();
  if (!isFinite(iat) || nowSeconds - iat > ID_TOKEN_MAX_AGE_SECONDS) throw invalid();
  if (!isFinite(exp) || exp <= nowSeconds) throw invalid();

  return { email: email, name: String(info.name || '') };
}
