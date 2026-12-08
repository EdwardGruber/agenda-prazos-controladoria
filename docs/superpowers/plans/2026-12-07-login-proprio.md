# Login próprio e lista de usuários — plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A agenda passa a identificar a pessoa pelo botão do Google, guardar a sessão por 30 dias e decidir o papel (Leitor, Editor, Administrador) por uma aba "Usuários" da planilha, sem cadastro no Google Cloud nem compartilhamento da planilha.

**Architecture:** O Apps Script vira uma API de entrada única (`doPost`) que roda com a conta dona do script. Cada chamada traz uma sessão assinada pelo servidor (HMAC); o servidor confere a assinatura, relê a aba "Usuários" e só então executa o método. A interface do GitHub Pages troca a chamada `scripts.run` por `fetch` ao endereço `/exec`.

**Tech Stack:** Google Apps Script (V8), JavaScript sem framework, Google Identity Services (`google.accounts.id`), Node só para o demo e os testes. Nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-07-login-proprio-design.md`

## Global Constraints

- **Sem commit, sem push, sem `clasp push`, sem `npm install`.** Onde um plano comum teria "commit", aqui a tarefa termina em `npm test` passando (CLAUDE.md, regras 3, 4 e 6).
- **Front-end só pelo `arquiteto`.** `src/Index.html`, `src/Styles.html`, `src/AppScript.html` e `pages/` são editados pelo subagente `arquiteto`. Todo pedido a ele traz a linha "Sem conserto aberto." e, por tocar em login, escopos, `pages/access.js` e `pages/build.js`, a linha: `decisão do usuário: "A: planilha + login próprio" e "Aprovo" (desenho docs/superpowers/specs/2026-12-07-login-proprio-design.md)`.
- **Nada muda na contagem ou sinalização de prazos** (`src/Domain.gs` não é tocado).
- **Dados reais e credenciais não entram no projeto.** Segredos (`SESSION_SECRET`) existem só nas propriedades do script; nos testes, valores de mentira.
- **Valores fixos do desenho:** sessão de 30 dias; token do Google emitido há no máximo 10 minutos; no máximo 50 pedidos pendentes e um por e-mail; escopos `spreadsheets` e `script.external_request`; `executeAs: USER_DEPLOYING`; `access: ANYONE_ANONYMOUS`.
- **Erro genérico único** para qualquer chamada sem sessão válida: `{ ok: false, code: 'AUTH_REQUIRED', message: 'Entre novamente para continuar.' }`.
- **Papéis no código:** `'ADMIN'`, `'EDITOR'`, `'VIEWER'`. Na aba: `Administrador`, `Editor`, `Leitor`. Situações na aba: `Ativo`, `Pendente`, `Bloqueado`.
- **Falha fechada:** qualquer dúvida sobre papel ou situação resolve para o menor acesso.
- As ferramentas do conserto (`conserto/`, `revisor*.md`, `consertador.md`) não são tocadas.

## Review Focus

1. **E-mail com maiúsculas ou espaços** (`Maria@Gmail.com ` na aba, `maria@gmail.com` no token): é a mesma pessoa. Teste na Tarefa 2.
2. **Aba "Usuários" editada à mão** (papel ou situação com texto desconhecido, e-mail repetido, linha em branco): ninguém ganha acesso por isso; vale a linha mais restritiva. Teste na Tarefa 2.
3. **Nome ou e-mail que começa com `=`, `+`, `-` ou `@`:** entra na aba como texto, nunca como fórmula. Teste na Tarefa 2.
4. **`SESSION_SECRET` ou `GOOGLE_CLIENT_ID` ausente ou curto:** o login recusa com `CONFIG_ERROR`; nunca assina com chave vazia. Teste na Tarefa 1.
5. **Navegador sem `localStorage` ou resposta do Google que não é JSON** (página de erro, cota): a agenda funciona com a sessão em memória, mostra erro legível e não apaga a sessão. Teste na Tarefa 5.

---

### Task 0: Prova das quatro suposições (trava todas as outras)

**Files:**
- Create: `docs/superpowers/spikes/2026-12-07-login/prova.gs`, `index.html`, `manifest.webmanifest`, `LEIAME.md`

Descartável: sem testes, sem dado real, sem credencial gravada (o ID do cliente e o endereço `/exec` são digitados em campos da página).

- [ ] **Passo 1:** Escrever `prova.gs`: um `doPost(e)` que lê `{ idToken }` do corpo `text/plain`, chama `https://oauth2.googleapis.com/tokeninfo` por POST com `UrlFetchApp` e devolve, em JSON pelo `ContentService`, `{ ok, aud, email, email_verified }`. Manifesto do teste: `USER_DEPLOYING`, `ANYONE_ANONYMOUS`, escopo `script.external_request`.
- [ ] **Passo 2:** Escrever `index.html`: campos para o ID do cliente e o endereço `/exec`, botão do Google desenhado por `google.accounts.id.renderButton`, envio do token por `fetch` (`Content-Type: text/plain;charset=utf-8`, `redirect: 'follow'`), gravação de um valor no `localStorage` e exibição do resultado e do valor guardado. `manifest.webmanifest` mínimo para instalar no iPhone.
- [ ] **Passo 3:** Escrever `LEIAME.md` com o roteiro do usuário: criar um script solto e um repositório público descartável com Pages; tela de consentimento externa, em produção, só com `openid`, `email` e `profile`; origem do Pages autorizada no ID do cliente; e as quatro conferências (ver "O que precisa ser provado" no desenho), cada uma com o que conta como passou.
- [ ] **Passo 4:** Entregar ao usuário e esperar o resultado. **Passou nas quatro:** seguir para a Tarefa 1. **Falhou em alguma:** parar e voltar ao desenho.

---

### Task 1: Sessão assinada e conferência do token do Google

**Files:**
- Create: `src/Access.gs`
- Modify: `local-demo/gas-runtime.js` (carregar `Access.gs`; `Utilities.computeHmacSha256Signature`, `base64EncodeWebSafe`, `base64DecodeWebSafe`, `newBlob`; `UrlFetchApp.fetch` de mentira; propriedades padrão)
- Test: `tests/run-tests.js`

**Interfaces:**
- Produces:
  - `signSession_(email: string, nowMs: number) -> string` (formato `base64url(JSON{email,exp}).base64url(hmac)`)
  - `readSession_(token: string, nowMs: number) -> { email: string } | null`
  - `verifyGoogleIdToken_(idToken: string, nowMs: number) -> { email: string, name: string }`; lança `createAppError('AUTH_REQUIRED', …)` se inválido e `createAppError('CONFIG_ERROR', …)` se faltar propriedade
  - Constantes `SESSION_DAYS = 30`, `ID_TOKEN_MAX_AGE_SECONDS = 600`
  - No runtime de teste: `env.setTokenInfo(objeto | null)` define a resposta do `tokeninfo`; `env.setProperty(nome, valor)`; padrões `SESSION_SECRET` (48 caracteres), `GOOGLE_CLIENT_ID = 'cliente-teste'`, `ADMIN_EMAILS = 'admin@escritorio-exemplo.local'`

- [ ] **Passo 1: Escrever os testes que falham**

```js
test('A1. Sessão vale 30 dias, recusa adulteração, vencimento e segredo ausente', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const t0 = Date.UTC(2026, 10, 26);
  const s = env.api.signSession_('ana@escritorio-exemplo.local', t0);
  assert.deepStrictEqual(env.api.readSession_(s, t0 + 29 * 86400000), { email: 'ana@escritorio-exemplo.local' });
  assert.strictEqual(env.api.readSession_(s, t0 + 30 * 86400000 + 1), null);
  const [dados, assinatura] = s.split('.');
  const outro = Buffer.from(JSON.stringify({ email: 'x@y.z', exp: t0 + 9e9 })).toString('base64url');
  assert.strictEqual(env.api.readSession_(outro + '.' + assinatura, t0), null);
  assert.strictEqual(env.api.readSession_(dados, t0), null);
  assert.strictEqual(env.api.readSession_('', t0), null);
  env.setProperty('SESSION_SECRET', 'curto');
  assert.throws(() => env.api.signSession_('a@b.c', t0), (e) => e.appCode === 'CONFIG_ERROR');
  assert.strictEqual(env.api.readSession_(s, t0), null);
});

test('A2. Token do Google: exige aud, emissor, e-mail verificado e no máximo 10 minutos', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const now = Date.UTC(2026, 10, 26, 12);
  const ok = { aud: 'cliente-teste', iss: 'https://accounts.google.com', email: 'Ana@Gmail.com', email_verified: 'true',
    name: 'Ana', iat: String(now / 1000 - 60), exp: String(now / 1000 + 3000) };
  env.setTokenInfo(ok);
  assert.deepStrictEqual(env.api.verifyGoogleIdToken_('t', now), { email: 'ana@gmail.com', name: 'Ana' });
  for (const ruim of [{ aud: 'outro' }, { iss: 'https://evil.example' }, { email_verified: 'false' },
    { iat: String(now / 1000 - 601) }, { exp: String(now / 1000 - 1) }, { email: '' }]) {
    env.setTokenInfo(Object.assign({}, ok, ruim));
    assert.throws(() => env.api.verifyGoogleIdToken_('t', now), (e) => e.appCode === 'AUTH_REQUIRED');
  }
  env.setTokenInfo(null); // tokeninfo responde erro HTTP
  assert.throws(() => env.api.verifyGoogleIdToken_('t', now), (e) => e.appCode === 'AUTH_REQUIRED');
  env.setTokenInfo(ok); env.setProperty('GOOGLE_CLIENT_ID', '');
  assert.throws(() => env.api.verifyGoogleIdToken_('t', now), (e) => e.appCode === 'CONFIG_ERROR');
});
```

- [ ] **Passo 2:** Rodar `npm test`. Esperado: A1 e A2 falham com "signSession_ is not a function".
- [ ] **Passo 3:** Implementar `src/Access.gs` e os acréscimos do runtime. Segredo aceito só com 32 caracteres ou mais. Emissores aceitos: `accounts.google.com` e `https://accounts.google.com`. `tokeninfo` por POST com `muteHttpExceptions`. Comparação de assinatura sem atalho por tamanho.
- [ ] **Passo 4:** Rodar `npm test`. Esperado: tudo passa, inclusive os testes antigos.

---

### Task 2: Aba "Usuários" e papéis

**Files:**
- Create: `src/Users.gs`
- Modify: `local-demo/gas-runtime.js` (carregar `Users.gs`; o que faltar de `insertSheet`, `appendRow`, `setValues`, `setNumberFormat` na planilha de mentira; `env.usersRows()` devolve as linhas da aba; `env.putUserRow([...7 células])` grava uma linha crua)
- Test: `tests/run-tests.js`

**Interfaces:**
- Consumes: `createAppError`, `acquireAgendaLock`, `formatTimestampBr`, `getAgendaConfig`
- Produces:
  - `USERS_NAME_ = 'Usuários'`; `USERS_HEADER_ = ['E-mail','Nome','Papel','Situação','Pedido em','Decidido por','Decidido em']`
  - `resolveAccessForEmail_(ss, email) -> { email, status: 'ATIVO'|'PENDENTE'|'BLOQUEADO'|'DESCONHECIDO', role: 'ADMIN'|'EDITOR'|'VIEWER'|null, canEdit: boolean, isAdmin: boolean, permissionLabel: 'Administração'|'Edição'|'Somente leitura'|'' }`
  - `requestAccess_(ss, email, name) -> 'PENDENTE' | 'LIMITE' | 'BLOQUEADO'` (`'BLOQUEADO'` quando o e-mail já está bloqueado; a linha não muda)
  - `listUsers_(ss) -> Array<{ email, name, role, status, requestedAt, decidedBy, decidedAt, fixedAdmin: boolean }>`
  - `setUser_(ss, actorEmail, { email, action: 'add'|'approve'|'setRole'|'block'|'reactivate', role? }) -> lista atualizada`; lança `createAppError('USER_INVALID', mensagem)`
  - `countPendingRequests_(ss) -> number`

- [ ] **Passo 1: Escrever os testes que falham**

```js
test('U1. Papel vem da aba; ADMIN_EMAILS é sempre administrador; desconhecido não tem acesso', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const ss = env.spreadsheet;
  assert.strictEqual(env.api.resolveAccessForEmail_(ss, 'ninguem@gmail.com').status, 'DESCONHECIDO');
  const adm = env.api.resolveAccessForEmail_(ss, 'ADMIN@escritorio-exemplo.local ');
  assert.deepStrictEqual([adm.status, adm.role, adm.canEdit, adm.isAdmin], ['ATIVO', 'ADMIN', true, true]);
  env.putUserRow([' Maria@Gmail.com ', 'Maria', 'Leitor', 'Ativo', '', '', '']);
  const m = env.api.resolveAccessForEmail_(ss, 'maria@gmail.com');
  assert.deepStrictEqual([m.status, m.role, m.canEdit, m.isAdmin, m.permissionLabel], ['ATIVO', 'VIEWER', false, false, 'Somente leitura']);
});

test('U2. Aba editada à mão falha fechada', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const ss = env.spreadsheet;
  env.putUserRow(['a@x.com', '', 'Chefe', 'Ativo', '', '', '']);       // papel desconhecido
  env.putUserRow(['b@x.com', '', 'Editor', 'Liberado', '', '', '']);   // situação desconhecida
  env.putUserRow(['c@x.com', '', 'Editor', 'Ativo', '', '', '']);
  env.putUserRow(['c@x.com', '', 'Editor', 'Bloqueado', '', '', '']);  // repetido: vale o mais restritivo
  env.putUserRow(['', '', 'Administrador', 'Ativo', '', '', '']);      // sem e-mail
  assert.strictEqual(env.api.resolveAccessForEmail_(ss, 'a@x.com').role, 'VIEWER');
  assert.strictEqual(env.api.resolveAccessForEmail_(ss, 'b@x.com').status, 'BLOQUEADO');
  assert.strictEqual(env.api.resolveAccessForEmail_(ss, 'c@x.com').status, 'BLOQUEADO');
  assert.strictEqual(env.api.resolveAccessForEmail_(ss, '').status, 'DESCONHECIDO');
});

test('U3. Pedido de acesso: um por e-mail, limite de 50, texto nunca vira fórmula', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const ss = env.spreadsheet;
  assert.strictEqual(env.api.requestAccess_(ss, 'novo@gmail.com', '=HYPERLINK("x")'), 'PENDENTE');
  assert.strictEqual(env.api.requestAccess_(ss, 'NOVO@gmail.com', 'Novo'), 'PENDENTE');
  assert.strictEqual(env.usersRows().filter((r) => r[0] === 'novo@gmail.com').length, 1);
  assert.ok(!/^[=+\-@]/.test(env.usersRows()[0][1]));
  for (let i = 0; i < 49; i++) env.api.requestAccess_(ss, 'p' + i + '@gmail.com', '');
  assert.strictEqual(env.api.requestAccess_(ss, 'a-mais@gmail.com', ''), 'LIMITE');
  assert.strictEqual(env.api.countPendingRequests_(ss), 50);
});

test('U4. Administrador aprova, troca papel, recusa (bloqueia) e reativa; não mexe em si nem no fixo', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const ss = env.spreadsheet; const adm = 'admin@escritorio-exemplo.local';
  env.api.requestAccess_(ss, 'novo@gmail.com', 'Novo');
  env.api.setUser_(ss, adm, { email: 'novo@gmail.com', action: 'approve', role: 'EDITOR' });
  assert.strictEqual(env.api.resolveAccessForEmail_(ss, 'novo@gmail.com').canEdit, true);
  env.api.setUser_(ss, adm, { email: 'novo@gmail.com', action: 'block' });
  assert.strictEqual(env.api.resolveAccessForEmail_(ss, 'novo@gmail.com').status, 'BLOQUEADO');
  assert.strictEqual(env.api.requestAccess_(ss, 'novo@gmail.com', ''), 'BLOQUEADO'); // recusado não pede de novo
  env.api.setUser_(ss, adm, { email: 'novo@gmail.com', action: 'reactivate', role: 'VIEWER' });
  assert.strictEqual(env.api.resolveAccessForEmail_(ss, 'novo@gmail.com').role, 'VIEWER');
  env.api.setUser_(ss, adm, { email: 'outra@gmail.com', action: 'add', role: 'ADMIN' });
  for (const p of [{ email: adm, action: 'block' }, { email: adm, action: 'setRole', role: 'VIEWER' },
    { email: 'nao-existe@x.com', action: 'approve', role: 'EDITOR' }, { email: 'sem-arroba', action: 'add', role: 'EDITOR' },
    { email: 'z@x.com', action: 'add', role: 'DONO' }]) {
    assert.throws(() => env.api.setUser_(ss, adm, p), (e) => e.appCode === 'USER_INVALID');
  }
  assert.throws(() => env.api.setUser_(ss, 'outra@gmail.com', { email: 'outra@gmail.com', action: 'block' }), (e) => e.appCode === 'USER_INVALID');
  const linha = env.usersRows().find((r) => r[0] === 'novo@gmail.com');
  assert.strictEqual(linha[5], adm); assert.ok(linha[6]);
});
```

- [ ] **Passo 2:** Rodar `npm test`. Esperado: U1 a U4 falham.
- [ ] **Passo 3:** Implementar `src/Users.gs`. A aba é criada na primeira gravação, com o cabeçalho; se existir com outro cabeçalho, erro como o de `existingHistory_`. Toda gravação sob `acquireAgendaLock()`. Células gravadas como texto; nome cortado em 120 caracteres e, se começar com `=`, `+`, `-` ou `@`, precedido de apóstrofo. E-mail válido: `^[^\s@]+@[^\s@]+\.[^\s@]+$`, até 254 caracteres, sempre em minúsculas e sem espaços nas pontas.
- [ ] **Passo 4:** Rodar `npm test`. Esperado: tudo passa.

---

### Task 3: Entrada única `doPost` e barreira de papel

**Files:**
- Modify: `src/Code.gs`, `src/SheetRepository.gs:72-169` (`resolveUserAccess`), `src/SheetRepository.gs` (`fetchAgendaSnapshot`), `src/appsscript.json`, `local-demo/gas-runtime.js`, `README.md`, `CLAUDE.md`
- Test: `tests/run-tests.js`

**Interfaces:**
- Consumes: Tarefas 1 e 2
- Produces:
  - `handleRequest_(bodyText: string) -> object` e `doPost(e)` (só embrulha `handleRequest_(e.postData.contents)` em `ContentService` JSON)
  - Tabela `API_METHODS_`: `apiLogin` público; `apiGetAgendaData` leitura; `apiSaveRecord`, `apiCreateRecord`, `apiChangeOption`, `apiEnsureStableIds` edição; `apiListUsers`, `apiSetUser` administrador
  - `apiLogin({ idToken }) -> { ok: true, session, userAccess } | { ok: false, code: 'ACCESS_PENDING'|'ACCESS_BLOCKED'|'REQUEST_LIMIT'|'CONFIG_ERROR', message }`
  - `apiListUsers() -> { ok: true, users }`; `apiSetUser(payload) -> { ok: true, users } | { ok: false, code: 'USER_INVALID', message }`
  - `resolveUserAccess(spreadsheet, sheet)` mantém a assinatura e passa a devolver o acesso da chamada em curso; sem ele, lança `AUTH_REQUIRED`. Some todo uso de `Session` e `DriveApp`.
  - `apiGetAgendaData()` acrescenta `userAccess.isAdmin` e, para administrador, `meta.pendingAccessRequests`
  - Códigos depois de sessão válida: `ACCESS_PENDING`, `ACCESS_BLOCKED`, `FORBIDDEN` (papel insuficiente)
  - No runtime: `env.request(method, payload, session) -> object`; `env.setActiveUser(email, 'ADMIN'|'EDIT'|'VIEW')` continua existindo (grava a linha na aba e define o acesso da chamada), para os testes antigos e o demo

- [ ] **Passo 1: Escrever os testes que falham**

```js
function loginAs(env, email) {
  const now = Date.now();
  env.setTokenInfo({ aud: 'cliente-teste', iss: 'accounts.google.com', email, email_verified: 'true', name: '',
    iat: String(Math.floor(now / 1000) - 5), exp: String(Math.floor(now / 1000) + 3000) });
  return env.request('apiLogin', { idToken: 't' });
}

test('D1. Sem sessão válida, toda chamada recebe o mesmo erro e nada é lido ou gravado', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const generico = { ok: false, code: 'AUTH_REQUIRED', message: 'Entre novamente para continuar.' };
  for (const m of ['apiGetAgendaData', 'apiSaveRecord', 'apiCreateRecord', 'apiChangeOption', 'apiEnsureStableIds',
    'apiListUsers', 'apiSetUser', 'garantirIdsNaPlanilha', 'resolveAccessForEmail_', 'constructor', '']) {
    assert.deepStrictEqual(env.request(m, {}, undefined), generico);
    assert.deepStrictEqual(env.request(m, {}, 'lixo.lixo'), generico);
  }
  assert.deepStrictEqual(env.api.handleRequest_('não é json'), generico);
  assert.deepStrictEqual(env.api.handleRequest_(''), generico);
  assert.strictEqual(env.sheet._writeLog.length, 0);
});

test('D2. Matriz de papéis: leitor não grava, editor não gerencia, administrador faz tudo', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  env.putUserRow(['leitor@gmail.com', '', 'Leitor', 'Ativo', '', '', '']);
  env.putUserRow(['editor@gmail.com', '', 'Editor', 'Ativo', '', '', '']);
  const s = (e) => loginAs(env, e).session;
  const leitor = s('leitor@gmail.com'), editor = s('editor@gmail.com'), adm = s('admin@escritorio-exemplo.local');
  const snap = env.request('apiGetAgendaData', undefined, leitor);
  assert.strictEqual(snap.ok, true);
  assert.deepStrictEqual([snap.userAccess.canEdit, snap.userAccess.isAdmin, snap.meta.pendingAccessRequests], [false, false, undefined]);
  const rec = snap.records[0];
  const mudanca = { recordId: rec.id, expectedVersion: rec.version, changes: { proximosPassos: 'x' } };
  for (const m of ['apiSaveRecord', 'apiCreateRecord', 'apiChangeOption', 'apiEnsureStableIds', 'apiListUsers', 'apiSetUser']) {
    assert.strictEqual(env.request(m, mudanca, leitor).code, 'FORBIDDEN');
  }
  assert.strictEqual(env.sheet._writeLog.length, 0);
  assert.strictEqual(env.request('apiSaveRecord', mudanca, editor).ok, true);
  assert.strictEqual(env.request('apiListUsers', undefined, editor).code, 'FORBIDDEN');
  assert.strictEqual(env.request('apiSetUser', { email: 'editor@gmail.com', action: 'setRole', role: 'ADMIN' }, editor).code, 'FORBIDDEN');
  assert.strictEqual(env.request('apiListUsers', undefined, adm).ok, true);
  assert.strictEqual(env.request('apiGetAgendaData', undefined, adm).meta.pendingAccessRequests, 0);
});

test('D3. Pedido, pendência, aprovação e bloqueio valem na chamada seguinte; histórico leva o e-mail da sessão', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  assert.strictEqual(loginAs(env, 'nova@gmail.com').code, 'ACCESS_PENDING');
  assert.strictEqual(loginAs(env, 'nova@gmail.com').session, undefined);
  const adm = loginAs(env, 'admin@escritorio-exemplo.local').session;
  assert.strictEqual(env.request('apiGetAgendaData', undefined, adm).meta.pendingAccessRequests, 1);
  env.request('apiSetUser', { email: 'nova@gmail.com', action: 'approve', role: 'EDITOR' }, adm);
  const nova = loginAs(env, 'nova@gmail.com').session;
  const snap = env.request('apiGetAgendaData', undefined, nova);
  const rec = snap.records[0];
  const salvo = env.request('apiSaveRecord', { recordId: rec.id, expectedVersion: rec.version, changes: { proximosPassos: 'y' } }, nova);
  assert.strictEqual(salvo.record.history.slice(-1)[0].email, 'nova@gmail.com');
  env.request('apiSetUser', { email: 'nova@gmail.com', action: 'block' }, adm);
  assert.strictEqual(env.request('apiGetAgendaData', undefined, nova).code, 'ACCESS_BLOCKED');
  assert.strictEqual(loginAs(env, 'nova@gmail.com').code, 'ACCESS_BLOCKED');
});

test('D4. Manifesto roda como dono, aceita anônimo e não pede Drive', () => {
  const m = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../src/appsscript.json'), 'utf8'));
  assert.deepStrictEqual(m.webapp, { executeAs: 'USER_DEPLOYING', access: 'ANYONE_ANONYMOUS' });
  assert.deepStrictEqual(m.oauthScopes.slice().sort(), ['https://www.googleapis.com/auth/script.external_request', 'https://www.googleapis.com/auth/spreadsheets']);
  const fontes = ['Code.gs', 'SheetRepository.gs', 'Management.gs', 'Access.gs', 'Users.gs']
    .map((f) => require('fs').readFileSync(require('path').join(__dirname, '../src', f), 'utf8')).join('\n');
  assert.ok(!/\bSession\.|\bDriveApp\b/.test(fontes));
});
```

- [ ] **Passo 2:** Rodar `npm test`. Esperado: D1 a D4 falham.
- [ ] **Passo 3:** Implementar. `handleRequest_` aceita só nomes que são chave própria de `API_METHODS_`; define o acesso da chamada numa variável do script antes de despachar e a limpa no `finally`; captura erros e devolve `{ ok: false, code, message }`. `doGet` passa a devolver uma página curta: "A Agenda de Prazos mudou de endereço." e, se a propriedade `PAGES_URL` existir, o link. Atualizar `src/appsscript.json`.
- [ ] **Passo 4:** Adaptar `setActiveUser` do runtime e conferir que os testes antigos passam sem mudar o que eles afirmam.
- [ ] **Passo 5:** Atualizar o `README.md` (propriedades `ADMIN_EMAILS`, `GOOGLE_CLIENT_ID`, `SESSION_SECRET`, `PAGES_URL`; papéis; pedido de acesso; manifesto; fim do "Executável da API" e do Passo D como interface) e o `CLAUDE.md` (parágrafo "Domínio"; `Access.gs` e `Users.gs` na lista de `src/`).
- [ ] **Passo 6:** Rodar `npm test`. Esperado: tudo passa.

---

### Task 4: Demonstração local com os três perfis

**Files:**
- Modify: `local-demo/server.js:117` (lista de métodos), `local-demo/server.js:132-141` (`/api/demo/set-role`), `sample-data/mock-records.js` (pessoas fictícias da aba "Usuários", domínio `escritorio-exemplo.local`)
- Test: `tests/run-tests.js` (o teste do servidor do demo que já existe)

**Interfaces:**
- Produces: `/api/demo/set-role` aceita `{ role: 'ADMIN'|'EDITOR'|'VIEWER' }`; `/api/rpc` aceita também `apiListUsers` e `apiSetUser`; o demo abre com um pedido pendente fictício.

- [ ] **Passo 1:** Teste que falha: com `role: 'ADMIN'`, `/api/rpc` `apiListUsers` devolve `ok: true` com pelo menos um usuário `Pendente`; com `role: 'EDITOR'`, devolve `ok: false`.
- [ ] **Passo 2:** `npm test` falha no teste novo.
- [ ] **Passo 3:** Implementar.
- [ ] **Passo 4:** `npm test` passa.

---

### Task 5: Login e chamadas no GitHub Pages (pelo `arquiteto`)

**Files:**
- Modify: `pages/access.js`, `pages/build.js`, `pages/login.html`, `tests/pages.test.js`, `README.md` (pelo `arquiteto`); `.github/workflows/pages.yml:30-31` (pelo agente principal: troca `APPS_SCRIPT_DEPLOYMENT_ID` por `APPS_SCRIPT_WEBAPP_URL`)

**Interfaces:**
- Consumes: `apiLogin` e os códigos de erro da Tarefa 3
- Produces:
  - `window.agendaConfig = { clientId, apiUrl }`
  - `window.agendaPages = { start(loadAgenda), call(method, payload) }` (mesma forma de hoje)
  - Sessão guardada em `localStorage['agenda.sessao']`
  - `pages/login.html`: sai `#loginButton`, entra `<div id="googleButton">`; `#loginMessage` continua

- [ ] **Passo 1: Reescrever `tests/pages.test.js`** com estas afirmações: sem sessão guardada, `start` chama `google.accounts.id.initialize` com `client_id` da configuração e `renderButton` em `#googleButton`, e `loadAgenda` não roda; a credencial do Google vira um `fetch` a `apiUrl` com `method: 'POST'`, `Content-Type: 'text/plain;charset=utf-8'` e corpo `{ method: 'apiLogin', payload: { idToken } }`; resposta `ok` grava a sessão em `agenda.sessao`, esconde o login e roda `loadAgenda` uma vez; `call('apiSaveRecord', p)` envia `{ method, payload: p, session }` e devolve o objeto recebido; com sessão já guardada, `start` roda `loadAgenda` sem mostrar o login; resposta `AUTH_REQUIRED` apaga a sessão, mostra o login e rejeita com /sessão expirou/; `ACCESS_PENDING` mostra "Pedido enviado. Aguarde a liberação por um administrador."; `ACCESS_BLOCKED` mostra "Acesso não liberado. Fale com a controladoria."; `localStorage` que lança erro não impede o login (sessão em memória); resposta que não é JSON rejeita com mensagem legível e mantém a sessão; "Sair" apaga `agenda.sessao`; `build.js` com `GITHUB_ACTIONS` definido lança erro se `APPS_SCRIPT_WEBAPP_URL` não começar com `https://script.google.com/macros/s/` e terminar com `/exec`, e `dist/config.js` não traz `scopes` nem `deploymentId`.
- [ ] **Passo 2:** `npm test`: o teste de Pages falha.
- [ ] **Passo 3:** Implementar `pages/access.js`, `pages/build.js` e `pages/login.html` (textos pelo padrão da skill `agenda-textos-ptbr`; o rodapé do login deixa de citar permissões do Google Drive).
- [ ] **Passo 4:** Agente principal: trocar a variável no `pages.yml`.
- [ ] **Passo 5:** Atualizar no `README.md` a publicação (variáveis do GitHub, Google Cloud só com identidade, a "Virada sem parada" do desenho como lista de passos do usuário).
- [ ] **Passo 6:** `npm test` passa.

---

### Task 6: Tela de usuários e aviso de pedidos (pelo `arquiteto`)

**Files:**
- Modify: `src/Index.html`, `src/Styles.html`, `src/AppScript.html`, `README.md`

**Interfaces:**
- Consumes: `userAccess.isAdmin`, `meta.pendingAccessRequests`, `apiListUsers`, `apiSetUser` (ações e papéis da Tarefa 2), `/api/demo/set-role` com `ADMIN`

- [ ] **Passo 1:** Pedido fechado ao `arquiteto`: botão "Usuários" no topo, visível só com `isAdmin`, com o número de pedidos quando houver ("Pedidos de acesso (1)"); painel com as seções Pedidos de acesso, Ativos e Bloqueados e o formulário "Adicionar" (e-mail e papel), conforme o esboço do desenho; cada ação chama `apiSetUser` e redesenha com a lista devolvida; erro do servidor aparece no painel; administrador fixo e a própria pessoa aparecem sem os botões de alterar e bloquear; o seletor de perfil do demo ganha "Administrador"; o selo de acesso mostra `permissionLabel`. Todo texto vindo do servidor passa por `escapeHtml`. Tokens de cor e fonte existentes, foco visível e nomes acessíveis.
- [ ] **Passo 2:** Conferir no demo (`npm start`, navegador do `arquiteto`): como Administrador, aprovar o pedido fictício e vê-lo passar para Ativos; bloquear e reativar; como Editor e como Leitor, o botão "Usuários" não existe no DOM.
- [ ] **Passo 3:** `npm test` passa.

---

### Task 7: Conferência final

- [ ] **Passo 1:** `npm test` e `python -B -m unittest discover -s conserto/testes -v`: os dois passam.
- [ ] **Passo 2:** `node pages/build.js` sem variáveis e conferir que `dist/index.html` não tem `<?` e que `dist/config.js` tem só `clientId` e `apiUrl` vazios. Apagar `dist/` não é necessário (está no `.gitignore`).
- [ ] **Passo 3:** Ler o `README.md` e o `CLAUDE.md` de ponta a ponta contra o desenho: nenhuma menção restante a `USER_ACCESSING`, "Executável da API", `drive.readonly` ou à permissão vinda do compartilhamento da planilha.
- [ ] **Passo 4:** `git status`: nada commitado, nenhum arquivo de credencial criado. Informar ao usuário os arquivos alterados e a lista de passos de publicação que ficam com ele.

---

## Pendências menores depois da revisão final (2026-12-08)

O plano foi executado até o commit `ddc1c93`. A revisão final e a re-revisão não deixaram ponto crítico nem importante de código. Ficaram os pontos menores abaixo, que a revisão final classificou como "pode esperar", na forma em que os revisores os anotaram.

- Tarefa 1: readSession_ aceita sessão se nowMs for undefined/NaN (src/Access.gs ~249) — usar !(nowMs <= exp)
- Tarefa 1: iat no futuro é aceito (sem limite de folga de relógio)
- Tarefa 1: UrlFetchApp de mentira não registra method/payload/muteHttpExceptions; A2 não afirma POST
- Tarefa 1: lacunas de teste (segredo de 31/32, emissor sem https, email_verified booleano, assinatura de outro segredo, iat exatamente 600 s)
- Tarefa 1: SESSION_SECRET padrão do runtime tem 53 caracteres (brief dizia 48)
- Tarefa 2: validação de papel aceita chaves herdadas ('toString', 'constructor') em setUser_ (Users.gs ~407/416/439) — usar hasOwnProperty/lista fixa
- Tarefa 2: requestAccess_ devolve 'PENDENTE' para admin fixo e para usuário já ATIVO — levado ao despacho da Tarefa 3 (chamar só para DESCONHECIDO)
- Tarefa 2: apóstrofo + formato '@' fazem o mesmo trabalho; conferir no Sheets real se o apóstrofo fica visível; nome pode chegar a 121 caracteres
- Tarefa 2: teste da fórmula (U3) só passa por causa do mock
- Tarefa 2: lacunas de teste (ator não-admin em setUser_, alvo admin fixo, cabeçalho errado, admin fixo Bloqueado na aba, nome >120, e-mail >254)
- Tarefa 2: insertSheet do runtime chama _assertWritable na aba errada
- Tarefa 2: faixa de marcas combinantes escrita como caracteres literais (Users.gs ~199) — usar escapes \u0300-\u036f
- Tarefa 2: "Pedido em" é regravado como texto
- Tarefa 2: releaseUsersLock_ — se flush() lançar, releaseLock() é pulado (Users.gs ~197); usar try/finally
- Tarefa 2: ator não-admin com cabeçalho quebrado recebe CONFIG_ERROR em vez de USER_INVALID (nega do mesmo jeito)
- Tarefa 3: err.message cru de erro que não é do app pode trazer o ID da planilha (handleRequest_, apiLogin, wrappers) — devolver mensagem fixa e console.error
- Tarefa 3: D1 só testa 'constructor'/''; faltam __proto__, toString, hasOwnProperty, método não-string, corpo array, doPost sem postData
- Tarefa 3: regex do D5 não pega `var x = function` nem declaração indentada
- Tarefa 3: sem limite de tamanho do corpo em dispatchRequest_
- Tarefa 4: teste do reset passaria mesmo se o reset não fizesse nada — decidir o pedido da Maria via apiSetUser antes do reset (também exercita apiSetUser pelo /api/rpc)
- Tarefa 4: lista redundante ['apiListUsers','apiSetUser',...RPC_METHODS] sem comentário
- Tarefa 4: nenhum teste manda método desconhecido ao /api/rpc (BAD_METHOD)
- Tarefa 5: call() sem sessão sempre mostra "sessão expirou" e pode sobrescrever "Acesso não liberado" (access.js ~512)
- Tarefa 5: sem teste para o guarda de corrida session===sent, o guarda de keydown e o aviso de 10 s do botão do Google
- Tarefa 5: foco não vai para o login quando a sessão cai (WCAG 2.4.3)
- Tarefa 5: gaveta e filtros da pessoa anterior ficam depois de novo login em computador compartilhado
- Tarefa 5: rodapé do login diz "só o seu nome e o seu e-mail" — o token também traz foto e ID da conta
- Tarefa 5: README passo 4 da virada não manda trocar a tela de consentimento para externa se estiver interna
- Tarefa 6: lista de usuários fica desatualizada depois de recusa do servidor (outro admin já decidiu) — recarregar com load() mantendo a mensagem
- Tarefa 6: falha da carga inicial da janela de usuários sem "Tentar de novo"; formulário Adicionar fica ativo sem contexto
- Tarefa 6: aria-invalid no e-mail em qualquer falha do add (rede, papel inválido)
- Tarefa 6 (decisão do usuário): promoção a Administrador sem confirmação (Adicionar / Alterar papel)
- Tarefa 6: sem e-mail da sessão, a própria linha ganha botões (servidor recusa; interface deveria tender ao menor acesso)
- Tarefa 6: testes de montagem/desmontagem, busy, Esc e foco são só de texto do fonte
- Tarefa 6 (decisão do usuário): no celular o aviso "Pedidos de acesso (N)" só aparece depois de abrir "Mais"
- Final: `SHEET_NOT_FOUND` e outros erros com código ainda devolvem no login o nome da aba e da planilha a uma conta Google conferida; tratar com a mensagem fixa em `apiLogin`.
- Final: o `console` silencioso do runtime de mentira também cala os erros na demonstração local (`npm start`); dar ao `server.js` uma opção que os imprima.
- Final: `apiCreateRecord` e `apiChangeOption` não registram erro inesperado com `logUnexpectedError_`.
- Final: com a agenda aberta, mudança de papel só aparece depois de "Atualizar"; `FORBIDDEN` numa gravação não recarrega o acesso.
- Final: título do teste D2 promete mais do que testa; falta teste da sessão válida de quem teve a linha apagada.
