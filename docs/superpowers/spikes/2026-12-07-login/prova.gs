/**
 * PROVA DESCARTÁVEL — não faz parte do app e não toca em nenhuma planilha.
 * Recebe o token de identidade do Google, pergunta ao Google se ele é válido
 * e devolve o que o Google respondeu. Serve só para conferir as suposições 1 e 3.
 */
function doPost(e) {
  var saida;
  try {
    var corpo = JSON.parse(e.postData.contents);
    var resposta = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo', {
      method: 'post',
      payload: { id_token: String(corpo.idToken || '') },
      muteHttpExceptions: true
    });
    var info = JSON.parse(resposta.getContentText());
    saida = {
      ok: resposta.getResponseCode() === 200,
      status: resposta.getResponseCode(),
      aud: info.aud || '',
      iss: info.iss || '',
      email: info.email || '',
      email_verified: info.email_verified || ''
    };
  } catch (erro) {
    saida = { ok: false, erro: String(erro && erro.message || erro) };
  }
  return ContentService.createTextOutput(JSON.stringify(saida)).setMimeType(ContentService.MimeType.JSON);
}

/** Rode uma vez no editor para autorizar a chamada externa. */
function autorizar() {
  UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo', { muteHttpExceptions: true });
}
