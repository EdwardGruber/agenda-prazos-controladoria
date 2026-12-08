'use strict';

const assert = require('assert');
const http = require('http');
const { createGasRuntime } = require('../local-demo/gas-runtime');
const { addDaysIso } = require('../sample-data/mock-records');

const FIXED_TODAY = '2026-11-26';

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

function findById(records, id) {
  return records.find((r) => r.id === id);
}

/* =========================================================================
 * 1. Visão inicial (Atenção do dia), navegação de data e juntada com Protocolado = Não
 * ========================================================================= */
test('1. Visão inicial mostra fatais de hoje, juntadas de hoje (inclusive Protocolado=Não) e pendentes de conferência', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const snap = env.api.apiGetAgendaData();

  assert.strictEqual(snap.ok, true);
  assert.strictEqual(env.sheet._writeLog.length, 0, 'Abrir a agenda não pode escrever nenhuma célula na planilha');

  // Garante que o retorno do servidor é 100% serializável para google.script.run (sem objetos Date crus)
  const serializedRoundTrip = JSON.parse(JSON.stringify(snap));
  assert.strictEqual(serializedRoundTrip.records.length, snap.records.length);

  const classified = snap.records.map((rec) => ({
    rec,
    cls: env.api.classifyRecordForDate(rec, FIXED_TODAY)
  }));

  const attentionIds = Array.from(classified.filter((x) => x.cls.inAttentionView).map((x) => x.rec.id)).sort();
  // Esperados em FIXED_TODAY:
  // - PRZ-DEMO-0001: fatal hoje (Protocolado=Não)
  // - PRZ-DEMO-0002: juntada hoje com Protocolado=Não (mesmo processo do 0001)
  // - PRZ-DEMO-0003: fatal ontem com Protocolado=Não (Pendente de conferência)
  // - PRZ-DEMO-0004: fatal -3d com Protocolado=Não (Pendente de conferência)
  // - PRZ-DEMO-0005: fatal hoje com datas vazias nas outras colunas
  // - PRZ-DEMO-0006: fatal hoje já Protocolado=Sim
  // Excluídos de hoje:
  // - PRZ-DEMO-0007: fatal -2d mas Protocolado=Sim
  // - PRZ-DEMO-0008: amanhã
  // - PRZ-DEMO-0009: sem datas
  // - PRZ-DEMO-0010: futuro (+3/+7)
  assert.deepStrictEqual(attentionIds, [
    'PRZ-DEMO-0001',
    'PRZ-DEMO-0002',
    'PRZ-DEMO-0003',
    'PRZ-DEMO-0004',
    'PRZ-DEMO-0005',
    'PRZ-DEMO-0006'
  ]);

  const juntadaNao = classified.find((x) => x.rec.id === 'PRZ-DEMO-0002');
  assert.strictEqual(juntadaNao.rec.protocolado, 'Não');
  assert.strictEqual(juntadaNao.cls.isJuntadaOnDate, true);
  assert.strictEqual(juntadaNao.cls.isPendingReview, false);

  const pendente = classified.find((x) => x.rec.id === 'PRZ-DEMO-0003');
  assert.strictEqual(pendente.cls.isPendingReview, true);
  assert.ok(pendente.cls.tags.includes('Pendente de conferência'));

  // Navegação para amanhã: inclui PRZ-DEMO-0008 e promove fatais de hoje ainda Não protocolados a pendentes
  const tomorrow = addDaysIso(FIXED_TODAY, 1);
  const clsTomorrow0008 = env.api.classifyRecordForDate(findById(snap.records, 'PRZ-DEMO-0008'), tomorrow);
  assert.strictEqual(clsTomorrow0008.isFatalOnDate, true);
  assert.strictEqual(clsTomorrow0008.isJuntadaOnDate, true);

  const clsTomorrow0006 = env.api.classifyRecordForDate(findById(snap.records, 'PRZ-DEMO-0006'), tomorrow);
  assert.strictEqual(clsTomorrow0006.inAttentionView, false, 'Fatal anterior já Protocolado=Sim não entra em pendentes');
});

/* =========================================================================
 * 2. Dois prazos do mesmo processo (edição isolada sem afetar o outro prazo)
 * ========================================================================= */
test('2. Dois prazos do mesmo processo são independentes na listagem e na edição', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const snap = env.api.apiGetAgendaData();

  const sameProcess = snap.records.filter((r) => r.numeroProcesso === '0004821-67.2025.8.26.0100');
  assert.strictEqual(sameProcess.length, 2);
  assert.notStrictEqual(sameProcess[0].id, sameProcess[1].id);

  const prazo1Before = findById(snap.records, 'PRZ-DEMO-0001');
  const prazo2Before = findById(snap.records, 'PRZ-DEMO-0002');

  const saveRes = env.api.apiSaveRecord({
    recordId: prazo2Before.id,
    expectedVersion: prazo2Before.version,
    changes: {
      proximosPassos: 'Procuração e guia DARE conferidas, pronto para juntada',
      protocolado: 'Sim',
      observacaoP: 'Juntada realizada via e-SAJ'
    }
  });

  assert.strictEqual(saveRes.ok, true);
  assert.strictEqual(saveRes.record.id, 'PRZ-DEMO-0002');
  assert.strictEqual(saveRes.record.protocolado, 'Sim');
  assert.strictEqual(saveRes.record.observacaoP, 'Juntada realizada via e-SAJ');
  assert.strictEqual(saveRes.record.observacaoM, prazo2Before.observacaoM, 'Observação (M) deve permanecer independente');

  // Verifica que o PRAZO 1 do mesmo processo não sofreu nenhuma alteração
  const snapAfter = env.api.apiGetAgendaData();
  const prazo1After = findById(snapAfter.records, 'PRZ-DEMO-0001');
  assert.strictEqual(prazo1After.proximosPassos, prazo1Before.proximosPassos);
  assert.strictEqual(prazo1After.protocolado, 'Não');
  assert.strictEqual(prazo1After.ultimaAtualizacao, prazo1Before.ultimaAtualizacao);
});

/* =========================================================================
 * 3. Linha reordenada na planilha (rastreamento via ID_CONTROLE_APP)
 * ========================================================================= */
test('3. Linha reordenada na planilha após abertura ainda grava na linha correta pelo ID estável', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const snapBefore = env.api.apiGetAgendaData();

  const targetBefore = findById(snapBefore.records, 'PRZ-DEMO-0001');
  assert.strictEqual(targetBefore.rowNumber, 2, 'Inicialmente PRZ-DEMO-0001 está na linha 2');

  // Reordena fisicamente todas as linhas da planilha (inverte a ordem)
  env.reorderDataRowsReverse();

  // Salva usando o ID estável carregado ANTES da reordenação
  const saveRes = env.api.apiSaveRecord({
    recordId: targetBefore.id,
    expectedVersion: targetBefore.version,
    changes: {
      priorizacao: 'Alta',
      observacaoM: 'Atualizado após reordenação da planilha'
    }
  });

  assert.strictEqual(saveRes.ok, true);
  assert.strictEqual(saveRes.record.id, 'PRZ-DEMO-0001');
  assert.strictEqual(saveRes.record.rowNumber, 11, 'Após inversão, PRZ-DEMO-0001 deve estar na linha 11');
  assert.strictEqual(saveRes.record.priorizacao, 'Alta');
  assert.strictEqual(saveRes.record.observacaoM, 'Atualizado após reordenação da planilha');

  // Garante que a nova linha 2 (PRZ-DEMO-0010) não foi tocada!
  const snapAfter = env.api.apiGetAgendaData();
  const row2Record = snapAfter.records.find((r) => r.rowNumber === 2);
  assert.strictEqual(row2Record.id, 'PRZ-DEMO-0010');
  assert.strictEqual(row2Record.priorizacao, 'Baixa');
});

/* =========================================================================
 * 4. Datas vazias, parsing de datas BR/Date, preservação das 4 colunas de data
 * ========================================================================= */
test('4. Datas vazias permanecem vazias sem dedução e formatos BR (com/sem zero) são aceitos', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const snap = env.api.apiGetAgendaData();

  const rec0005 = findById(snap.records, 'PRZ-DEMO-0005');
  assert.strictEqual(rec0005.fimDoPrazo.display, '');
  assert.strictEqual(rec0005.fimDoPrazo.iso, null);
  assert.strictEqual(rec0005.prazoLimiteJuntada.display, '');
  assert.strictEqual(rec0005.dataFatal.iso, FIXED_TODAY);
  assert.strictEqual(rec0005.dataJuntada.display, '');
  assert.strictEqual(rec0005.dataJuntada.iso, null);

  const rec0009 = findById(snap.records, 'PRZ-DEMO-0009');
  assert.strictEqual(rec0009.fimDoPrazo.isEmpty, true);
  assert.strictEqual(rec0009.prazoLimiteJuntada.isEmpty, true);
  assert.strictEqual(rec0009.dataFatal.isEmpty, true);
  assert.strictEqual(rec0009.dataJuntada.isEmpty, true);

  // Testes diretos de parseSheetDate
  const dSingle = env.api.parseSheetDate('5/3/2026', '5/3/2026', 'America/Sao_Paulo');
  assert.strictEqual(dSingle.iso, '2026-03-05');
  assert.strictEqual(dSingle.display, '05/03/2026');
  assert.strictEqual(dSingle.valid, true);

  const dShortYear = env.api.parseSheetDate('9/11/26', '9/11/26', 'America/Sao_Paulo');
  assert.strictEqual(dShortYear.iso, '2026-11-09');
  assert.strictEqual(dShortYear.display, '09/11/2026');

  const dInvalid = env.api.parseSheetDate('31/02/2026', '31/02/2026', 'America/Sao_Paulo');
  assert.strictEqual(dInvalid.valid, false);
  assert.strictEqual(dInvalid.iso, null);
  assert.strictEqual(dInvalid.display, '31/02/2026');
});

/* =========================================================================
 * 5. Preservação de zeros à esquerda, busca tolerante a pontuação e formato atípico
 * ========================================================================= */
test('5. Número do processo preserva zeros à esquerda e busca funciona com/sem pontuação e formatos atípicos', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const snap = env.api.apiGetAgendaData();

  const recZeros = findById(snap.records, 'PRZ-DEMO-0005');
  assert.strictEqual(recZeros.numeroProcesso, '0000718-20.2025.8.26.0002');
  assert.strictEqual(env.api.matchesSearchQuery(recZeros, '00007182020258260002'), true);
  assert.strictEqual(env.api.matchesSearchQuery(recZeros, '0000718-20'), true);
  assert.strictEqual(env.api.matchesSearchQuery(recZeros, 'ana paula'), true);

  const recAtypical = findById(snap.records, 'PRZ-DEMO-0009');
  assert.strictEqual(recAtypical.numeroProcesso, 'PROC-ADM-2025/0088-B');
  assert.strictEqual(env.api.matchesSearchQuery(recAtypical, 'procadm20250088b'), true);
  assert.strictEqual(env.api.matchesSearchQuery(recAtypical, 'joao ricardo'), true);
});

/* =========================================================================
 * 6. Gravação seletiva preserva Coluna A ("3"/"-"), fórmulas, formatação, listas e Obs M/P
 * ========================================================================= */
test('6. Gravação seletiva preserva coluna A, fórmulas, formatação, validações e atualiza Última atualização somente ao salvar', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const snap = env.api.apiGetAgendaData();
  const rec = findById(snap.records, 'PRZ-DEMO-0001');

  assert.strictEqual(rec.colA, '-');
  assert.strictEqual(env.sheet._getCell(2, 2).formula, '=UPPER("tjsp")');
  assert.strictEqual(env.sheet._getCell(2, 8).format.background, '#fee2e2');
  assert.ok(env.sheet._getCell(2, 8).validation, 'Validação de lista suspensa em Priorização');

  env.sheet._writeLog = [];
  const res = env.api.apiSaveRecord({
    recordId: rec.id,
    expectedVersion: rec.version,
    changes: {
      priorizacao: 'Alta',
      observacaoM: 'Nova observação M'
    }
  });

  assert.strictEqual(res.ok, true);

  // Apenas 3 células devem ter sido gravadas: H (8), M (13) e J (10 - Última atualização)
  const writtenCols = env.sheet._writeLog.map((w) => w.col).sort((a, b) => a - b);
  assert.deepStrictEqual(writtenCols, [8, 10, 13]);

  // Verifica preservação
  assert.strictEqual(env.sheet._getCell(2, 1).value, '-', 'Coluna A preservada');
  assert.strictEqual(env.sheet._getCell(2, 2).formula, '=UPPER("tjsp")', 'Fórmula na coluna B preservada');
  assert.strictEqual(env.sheet._getCell(2, 8).format.background, '#fee2e2', 'Formatação preservada na célula editada');
  assert.ok(env.sheet._getCell(2, 8).validation, 'Lista suspensa preservada na célula editada');
  assert.strictEqual(res.record.observacaoP, rec.observacaoP, 'Observação (P) inalterada');
  assert.strictEqual(res.record.protocolado, 'Não', 'Protocolado não muda sem ação explícita');
  assert.notStrictEqual(res.record.ultimaAtualizacao, rec.ultimaAtualizacao, 'Última atualização renovada');
});

/* =========================================================================
 * 7. Conflito de edição simultânea (duas pessoas editando o mesmo registro)
 * ========================================================================= */
test('7. Duas pessoas editando o mesmo registro gera conflito na segunda gravação e permite recarregar', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });

  // Pessoa A carrega
  env.setActiveUser('controladoria@escritorio-exemplo.local', 'EDIT');
  const snapA = env.api.apiGetAgendaData();
  const recA = findById(snapA.records, 'PRZ-DEMO-0003');

  // Pessoa B carrega ao mesmo tempo (mesma versão)
  env.setActiveUser('colega@escritorio-exemplo.local', 'EDIT');
  const snapB = env.api.apiGetAgendaData();
  const recB = findById(snapB.records, 'PRZ-DEMO-0003');
  assert.strictEqual(recA.version, recB.version);

  // Pessoa A salva primeiro
  env.setActiveUser('controladoria@escritorio-exemplo.local', 'EDIT');
  const resA = env.api.apiSaveRecord({
    recordId: recA.id,
    expectedVersion: recA.version,
    changes: {
      proximosPassos: 'Recibo localizado e conferido pela Pessoa A',
      protocolado: 'Sim'
    }
  });
  assert.strictEqual(resA.ok, true);

  // Pessoa B tenta salvar com a versão antiga -> DEVE DAR CONFLITO
  env.setActiveUser('colega@escritorio-exemplo.local', 'EDIT');
  const resB = env.api.apiSaveRecord({
    recordId: recB.id,
    expectedVersion: recB.version,
    changes: {
      proximosPassos: 'Alteração desatualizada da Pessoa B'
    }
  });

  assert.strictEqual(resB.ok, false);
  assert.strictEqual(resB.code, 'CONFLICT');
  assert.ok(resB.currentRecord, 'Servidor devolve o registro atual para exibição do conflito');
  assert.strictEqual(resB.currentRecord.protocolado, 'Sim');
  assert.strictEqual(resB.currentRecord.proximosPassos, 'Recibo localizado e conferido pela Pessoa A');

  // Pessoa B recarrega os dados e salva com a nova versão
  const snapBReloaded = env.api.apiGetAgendaData();
  const recBReloaded = findById(snapBReloaded.records, 'PRZ-DEMO-0003');
  const resBAfterReload = env.api.apiSaveRecord({
    recordId: recBReloaded.id,
    expectedVersion: recBReloaded.version,
    changes: {
      observacaoP: 'Complemento adicionado pela Pessoa B após recarregar'
    }
  });
  assert.strictEqual(resBAfterReload.ok, true);
  assert.strictEqual(resBAfterReload.record.protocolado, 'Sim');
  assert.strictEqual(resBAfterReload.record.observacaoP, 'Complemento adicionado pela Pessoa B após recarregar');
});

/* =========================================================================
 * 8. Usuário somente leitura consegue consultar e servidor bloqueia gravação
 * ========================================================================= */
test('8. Usuário com acesso de leitura consulta normalmente e servidor impede qualquer gravação', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  env.setActiveUser('consulta@escritorio-exemplo.local', 'VIEW');

  const snap = env.api.apiGetAgendaData();
  assert.strictEqual(snap.ok, true);
  assert.strictEqual(snap.records.length, 10);
  assert.strictEqual(snap.userAccess.canEdit, false);
  assert.strictEqual(snap.userAccess.role, 'VIEWER');

  const rec = findById(snap.records, 'PRZ-DEMO-0001');
  env.sheet._writeLog = [];

  const saveAttempt = env.api.apiSaveRecord({
    recordId: rec.id,
    expectedVersion: rec.version,
    changes: {
      protocolado: 'Sim',
      proximosPassos: 'Tentativa indevida de usuário somente leitura'
    }
  });

  assert.strictEqual(saveAttempt.ok, false);
  assert.strictEqual(saveAttempt.code, 'FORBIDDEN');
  assert.strictEqual(env.sheet._writeLog.length, 0, 'Nenhuma célula pode ser gravada por usuário VIEWER');

  const initIdsAttempt = env.api.apiEnsureStableIds();
  assert.strictEqual(initIdsAttempt.ok, false);
  assert.strictEqual(initIdsAttempt.code, 'FORBIDDEN');
});

/* =========================================================================
 * 9. Planilha sem coluna ID_CONTROLE_APP ainda funciona para leitura e inicialização segura
 * ========================================================================= */
test('9. Planilha nova sem coluna ID_CONTROLE_APP permite leitura por VIEWER e inicialização por EDITOR sem alterar A..P', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY, includeIds: false });

  // Leitor abre planilha sem IDs sem erro de permissão
  env.setActiveUser('consulta@escritorio-exemplo.local', 'VIEW');
  const viewerSnap = env.api.apiGetAgendaData();
  assert.strictEqual(viewerSnap.ok, true);
  assert.strictEqual(viewerSnap.meta.missingIdCount, 10);
  assert.strictEqual(env.sheet._writeLog.length, 0);

  // Editor inicializa IDs
  env.setActiveUser('controladoria@escritorio-exemplo.local', 'EDIT');
  const initRes = env.api.apiEnsureStableIds();
  assert.strictEqual(initRes.ok, true);
  assert.strictEqual(initRes.createdCount, 10);
  assert.strictEqual(initRes.idColIndex, 17);

  // Verifica que nenhuma coluna de A..P (1..16) foi tocada
  const touchedAtoP = env.sheet._writeLog.filter((w) => w.col <= 16);
  assert.strictEqual(touchedAtoP.length, 0, 'Inicializar IDs não pode tocar nas colunas A..P nem em Última atualização');

  const afterSnap = env.api.apiGetAgendaData();
  assert.strictEqual(afterSnap.meta.missingIdCount, 0);
  const uniqueIds = new Set(afterSnap.records.map((r) => r.id));
  assert.strictEqual(uniqueIds.size, 10);
});

/* =========================================================================
 * 10. Teste HTTP ponta a ponta do servidor de demonstração local
 * ========================================================================= */
test('10. Servidor demo local responde HTML com banner visível e endpoints RPC funcionais', async () => {
  const { server, RPC_METHODS } = require('../local-demo/server');

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  function httpReq(method, urlPath, body) {
    return new Promise((resolve, reject) => {
      const payload = body ? JSON.stringify(body) : null;
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path: urlPath,
          method,
          headers: payload
            ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
            : {}
        },
        (res) => {
          let data = '';
          res.on('data', (chunk) => { data += chunk; });
          res.on('end', () => resolve({ status: res.statusCode, body: data }));
        }
      );
      req.on('error', reject);
      if (payload) req.write(payload);
      req.end();
    });
  }

  try {
    const htmlRes = await httpReq('GET', '/');
    assert.strictEqual(htmlRes.status, 200);
    assert.ok(htmlRes.body.includes('Modo Demonstração Local'));
    assert.ok(htmlRes.body.includes('Hub Mariane S. Volpato — Agenda de prazos'));
    // A ponte google.script.run serve todos os métodos do /api/rpc (inclusive os de usuários)
    for (const m of ['apiListUsers', 'apiSetUser', ...RPC_METHODS]) {
      assert.ok(htmlRes.body.includes("invoke('" + m + "'"), 'ponte sem ' + m);
    }

    const loadRes = await httpReq('POST', '/api/rpc', { method: 'apiGetAgendaData' });
    const loadJson = JSON.parse(loadRes.body);
    assert.strictEqual(loadJson.ok, true);
    assert.strictEqual(loadJson.meta.isDemo, true);
    assert.strictEqual(loadJson.records.length, 10);

    // Alterna para VIEWER e garante bloqueio no servidor HTTP
    await httpReq('POST', '/api/demo/set-role', { role: 'VIEWER' });
    const viewerSave = await httpReq('POST', '/api/rpc', {
      method: 'apiSaveRecord',
      payload: {
        recordId: loadJson.records[0].id,
        expectedVersion: loadJson.records[0].version,
        changes: { protocolado: 'Sim' }
      }
    });
    const viewerSaveJson = JSON.parse(viewerSave.body);
    assert.strictEqual(viewerSaveJson.ok, false);
    assert.strictEqual(viewerSaveJson.code, 'FORBIDDEN');

    // Os três perfis: o administrador vê a lista de usuários (com o pedido pendente fictício)
    const listarUsuarios = async () => JSON.parse((await httpReq('POST', '/api/rpc', { method: 'apiListUsers' })).body);
    const adminRes = await httpReq('POST', '/api/demo/set-role', { role: 'ADMIN' });
    assert.strictEqual(adminRes.status, 200);
    const adminLista = await listarUsuarios();
    assert.strictEqual(adminLista.ok, true);
    const pendentes = adminLista.users.filter((u) => u.status === 'PENDENTE');
    assert.ok(pendentes.length >= 1, 'o demo abre com ao menos um pedido pendente');
    assert.ok(pendentes.every((u) => /@escritorio-exemplo\.local$/.test(u.email)));

    // Editor e leitor não listam usuários
    for (const role of ['EDITOR', 'VIEWER']) {
      await httpReq('POST', '/api/demo/set-role', { role });
      const negado = await listarUsuarios();
      assert.strictEqual(negado.ok, false, role + ' não pode listar usuários');
    }

    // Perfil inválido: 400 BAD_ROLE e o perfil atual (leitor) não muda
    const ruim = await httpReq('POST', '/api/demo/set-role', { role: 'DONO' });
    assert.strictEqual(ruim.status, 400);
    assert.strictEqual(JSON.parse(ruim.body).code, 'BAD_ROLE');
    assert.strictEqual((await listarUsuarios()).ok, false);
    const aindaLeitor = await httpReq('POST', '/api/rpc', {
      method: 'apiSaveRecord',
      payload: { recordId: loadJson.records[0].id, expectedVersion: loadJson.records[0].version, changes: { protocolado: 'Sim' } }
    });
    assert.strictEqual(JSON.parse(aindaLeitor.body).code, 'FORBIDDEN');

    // Depois do reset o pedido pendente volta (mesmo se o administrador o tivesse decidido)
    await httpReq('POST', '/api/demo/set-role', { role: 'ADMIN' });
    await httpReq('POST', '/api/demo/reset', {});
    const aposReset = await listarUsuarios();
    assert.strictEqual(aposReset.ok, true);
    assert.strictEqual(aposReset.users.filter((u) => u.email === 'maria.exemplo@escritorio-exemplo.local').length, 1);

    // Restaura perfil EDITOR e reseta demo
    await httpReq('POST', '/api/demo/set-role', { role: 'EDITOR' });
    await httpReq('POST', '/api/demo/reset', {});
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

/* =========================================================================
 * Runner
 * ========================================================================= */
test('Cadastro, repetição do pedido e histórico por usuário', () => {
  const env = createGasRuntime();
  const id = 'PRZ-' + require('node:crypto').randomUUID();
  const request = { recordId: id, changes: { numeroProcesso: '000015', tribunal: 'TJ', tipo: 'Petição', dataFatal: '2027-01-19', proximosPassos: 'Conferir\nProtocolar' } };
  const first = env.api.apiCreateRecord(request).record;
  assert.equal(first.numeroProcesso, '000015');
  assert.equal(first.dataFatal.iso, '2027-01-19');
  assert.equal(first.history.length, 1);
  assert.equal(first.history[0].email, env.runtime.currentUser.email);
  env.api.apiCreateRecord(request);
  env.setActiveUser('colega@escritorio-exemplo.local', 'EDIT');
  const saved = env.api.apiSaveRecord({ recordId: id, expectedVersion: first.version, changes: { cliente: 'Cliente B', dataFatal: '', proxINVALID: 'x' } });
  assert.equal(saved.ok, false);
  const updated = env.api.apiSaveRecord({ recordId: id, expectedVersion: first.version, changes: { cliente: 'Cliente B', dataFatal: '', proximosPassos: 'Redigir peça' } });
  assert.equal(updated.ok, true);
  const records = env.api.apiGetAgendaData().records.filter(r => r.id === id);
  assert.equal(records.length, 1);
  assert.equal(records[0].dataFatal.iso, null);
  assert.equal(records[0].proximosPassos, 'Redigir peça');
  assert.equal(records[0].history.length, 2);
  assert.equal(records[0].history[1].email, 'colega@escritorio-exemplo.local');
  assert.equal(records[0].history[1].action, 'Alteração');
});

test('Opções excluídas permanecem nos registros antigos e leitores não alteram listas ou cadastram', () => {
  const env = createGasRuntime();
  const snap = env.api.apiGetAgendaData();
  for (const key of ['responsavel', 'priorizacao']) {
    const original = snap.records.find(r => r[key])[key];
    env.api.apiChangeOption({ key, name: original, action: 'remove' });
    env.api.apiChangeOption({ key, name: 'Nova opção', action: 'add' });
    const after = env.api.apiGetAgendaData();
    assert.ok(after.managedOptions[key].includes('Nova opção'));
    assert.ok(!after.managedOptions[key].includes(original));
    assert.ok(after.records.some(r => r[key] === original));
  }
  env.setActiveUser('consulta@escritorio-exemplo.local', 'VIEW');
  assert.throws(() => env.api.apiChangeOption({ key: 'responsavel', name: 'Teste', action: 'add' }), /editores/);
  assert.throws(() => env.api.apiCreateRecord({}), /editores/);
});

// Extrai funções nomeadas de src/AppScript.html para testar a lógica da tela sem navegador.
function loadFrontFunctions(names) {
  const source = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'AppScript.html'), 'utf8');
  const bodies = names.map((name) => {
    const start = source.indexOf('function ' + name + '(');
    assert.ok(start >= 0, 'Função ' + name + ' não encontrada em AppScript.html');
    let depth = 0;
    for (let i = source.indexOf('{', start); i < source.length; i++) {
      if (source[i] === '{') depth++;
      if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
    }
    throw new Error('Função ' + name + ' sem fechamento');
  });
  const sandbox = {};
  require('vm').runInNewContext(bodies.join('\n') + '\nthis.fns = {' + names.join(',') + '};', sandbox);
  return sandbox.fns;
}

test('Prazo vencido com Protocolado em branco fica pendente na tela e no servidor', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const front = loadFrontFunctions(['normalizeText', 'isProtocoladoNao', 'classifyForDate']);
  const yesterday = addDaysIso(FIXED_TODAY, -1);
  const expected = { 'Não': true, '': true, '  ': true, 'Sim': false, 'N/A': false };
  for (const [protocolado, pending] of Object.entries(expected)) {
    const rec = { dataFatal: { iso: yesterday }, dataJuntada: { iso: null }, protocolado };
    assert.strictEqual(env.api.classifyRecordForDate(rec, FIXED_TODAY).isPendingReview, pending, 'servidor: "' + protocolado + '"');
    assert.strictEqual(front.classifyForDate(rec, FIXED_TODAY).isPendingReview, pending, 'tela: "' + protocolado + '"');
  }
});

test('Linha sem cliente ou processo continua na agenda com aviso e fica fora dos gráficos', () => {
  const source = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'AppScript.html'), 'utf8');
  assert.ok(!/state\.records\s*=\s*\(res\.records[^;]*\.filter/.test(source), 'A carga não pode descartar registros');
  const front = loadFrontFunctions(['isCompleteRecord', 'renderAttentionBadgesHtml']);
  const fatalToday = { isPendingReview: false, isFatalOnDate: true, isJuntadaOnDate: false };
  const semCliente = front.renderAttentionBadgesHtml(fatalToday, { numeroProcesso: '0001', cliente: '' });
  assert.ok(semCliente.includes('Cadastro incompleto') && semCliente.includes('Fatal no dia'));
  const completo = front.renderAttentionBadgesHtml(fatalToday, { numeroProcesso: '0001', cliente: 'Banco X' });
  assert.ok(!completo.includes('Cadastro incompleto'));
  assert.strictEqual(front.isCompleteRecord({ numeroProcesso: '0001', cliente: ' ' }), false);
});

/* =========================================================================
 * Dias úteis e número CNJ (trazidos do LB Hub)
 * ========================================================================= */
const BUSINESS_DAY_FNS = ['normalizeText', 'isProtocoladoSim', 'escapeHtml', 'easterSundayUtc', 'nationalHolidaysForYear',
  'nationalHolidayName', 'isBusinessDayIso', 'businessDaysBetween', 'nonBusinessDayReason', 'renderFatalCountdownHtml'];
const CNJ_FNS = ['isValidCnj', 'formatCnj', 'tribunalFromCnj', 'describeCnj'];

test('Feriados nacionais calculados pela Páscoa batem com a lista do LB Hub (2025 a 2030)', () => {
  const front = loadFrontFunctions(BUSINESS_DAY_FNS);
  // Lista do LB Hub (apps/hub/src/services/acordos/prazo.ts): Carnaval (seg e ter), Sexta-feira Santa e Corpus Christi.
  const moveisLbHub = {
    2025: ['2025-03-03', '2025-03-04', '2025-04-18', '2025-06-19'],
    2026: ['2026-02-16', '2026-02-17', '2026-04-03', '2026-06-04'],
    2027: ['2027-02-08', '2027-02-09', '2027-03-26', '2027-05-27'],
    2028: ['2028-02-28', '2028-02-29', '2028-04-14', '2028-06-15'],
    2029: ['2029-02-12', '2029-02-13', '2029-03-30', '2029-05-31'],
    2030: ['2030-03-04', '2030-03-05', '2030-04-19', '2030-06-20']
  };
  const fixos = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];
  for (const [ano, moveis] of Object.entries(moveisLbHub)) {
    const esperado = fixos.map((md) => ano + '-' + md).concat(moveis).sort();
    assert.deepStrictEqual(Object.keys(front.nationalHolidaysForYear(Number(ano))).sort(), esperado, 'feriados de ' + ano);
  }
  // A lista não acaba: anos depois de 2030 também têm os 13 feriados.
  assert.strictEqual(Object.keys(front.nationalHolidaysForYear(2035)).length, 13);
});

test('Contagem de dias úteis pula fins de semana e feriados nacionais', () => {
  const front = loadFrontFunctions(BUSINESS_DAY_FNS);
  assert.strictEqual(front.businessDaysBetween('2026-11-27', '2026-11-27'), 0);
  assert.strictEqual(front.businessDaysBetween('2026-11-27', '2026-11-30'), 1, 'sexta para segunda');
  assert.strictEqual(front.businessDaysBetween('2026-12-24', '2026-12-28'), 1, 'Natal na sexta');
  assert.strictEqual(front.businessDaysBetween('2026-11-19', '2026-11-23'), 1, 'Consciência Negra na sexta');
  assert.strictEqual(front.businessDaysBetween('2026-11-30', '2026-11-27'), -1);
  assert.strictEqual(front.businessDaysBetween('', '2026-11-27'), null);
  assert.strictEqual(front.isBusinessDayIso('2026-02-17'), false, 'terça de Carnaval');
  assert.strictEqual(front.nonBusinessDayReason('2026-12-25'), 'Feriado nacional: Natal');
  assert.strictEqual(front.nonBusinessDayReason('2026-11-28'), 'Sábado');
  assert.strictEqual(front.nonBusinessDayReason('2026-11-30'), '');
});

test('Data fatal mostra dias úteis que faltam e avisa quando cai em dia não útil', () => {
  const front = loadFrontFunctions(BUSINESS_DAY_FNS);
  const rec = (iso, protocolado) => ({ dataFatal: { iso }, protocolado });
  assert.match(front.renderFatalCountdownHtml(rec('2026-12-04', 'Não'), FIXED_TODAY), /em 6 dias úteis/);
  assert.match(front.renderFatalCountdownHtml(rec('2026-11-30', ''), FIXED_TODAY), /is-near.*em 2 dias úteis/);
  assert.strictEqual(front.renderFatalCountdownHtml(rec('2026-12-04', 'Sim'), FIXED_TODAY), '', 'já protocolado não conta');
  assert.strictEqual(front.renderFatalCountdownHtml(rec('2026-11-24', 'Não'), FIXED_TODAY), '', 'data passada não conta');
  assert.match(front.renderFatalCountdownHtml(rec('2026-12-25', 'Sim'), FIXED_TODAY), /Feriado nacional: Natal/);
  assert.strictEqual(front.renderFatalCountdownHtml({ dataFatal: { iso: null } }, FIXED_TODAY), '');
});

test('Número CNJ: confere o dígito verificador, formata e sugere o tribunal', () => {
  const front = loadFrontFunctions(CNJ_FNS);
  // Números gerados pela fórmula do DV da Resolução CNJ 65/2008 (98 - resto), independente da conferência testada.
  const casos = {
    '0001234-03.2026.8.26.0100': 'TJSP',
    '5004321-30.2025.4.03.6100': 'TRF3',
    '0010001-54.2026.5.02.0001': 'TRT2',
    '0700001-61.2026.8.07.0001': 'TJDFT'
  };
  for (const [numero, tribunal] of Object.entries(casos)) {
    const semPontos = numero.replace(/\D/g, '');
    assert.strictEqual(front.isValidCnj(semPontos), true, numero);
    assert.strictEqual(front.formatCnj(semPontos), numero);
    assert.deepStrictEqual({ ...front.describeCnj(semPontos) }, { status: 'valid', formatted: numero, tribunal });
  }
  assert.strictEqual(front.describeCnj('0001234-04.2026.8.26.0100').status, 'invalid', 'DV trocado');
  assert.strictEqual(front.describeCnj('000015').status, 'none', 'formato atípico não é conferido');
  assert.strictEqual(front.describeCnj('').status, 'none');
});

test('A1. Sessão vale 30 dias, recusa adulteração, vencimento e segredo ausente', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const t0 = Date.UTC(2026, 10, 26);
  const s = env.api.signSession_('ana@escritorio-exemplo.local', t0);
  assert.deepStrictEqual({ ...env.api.readSession_(s, t0 + 29 * 86400000) }, { email: 'ana@escritorio-exemplo.local' });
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

// Token fictício com a forma de um token do Google (três partes base64url separadas por ponto).
const TOKEN_FORMA = 'cabecalho.corpo.assinatura';

test('A2. Token do Google: exige aud, emissor, e-mail verificado e no máximo 10 minutos', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const now = Date.UTC(2026, 10, 26, 12);
  const ok = { aud: 'cliente-teste', iss: 'https://accounts.google.com', email: 'Ana@Gmail.com', email_verified: 'true',
    name: 'Ana', iat: String(now / 1000 - 60), exp: String(now / 1000 + 3000) };
  env.setTokenInfo(ok);
  assert.deepStrictEqual({ ...env.api.verifyGoogleIdToken_(TOKEN_FORMA, now) }, { email: 'ana@gmail.com', name: 'Ana' });
  for (const ruim of [{ aud: 'outro' }, { iss: 'https://evil.example' }, { email_verified: 'false' },
    { iat: String(now / 1000 - 601) }, { exp: String(now / 1000 - 1) }, { email: '' }]) {
    env.setTokenInfo(Object.assign({}, ok, ruim));
    assert.throws(() => env.api.verifyGoogleIdToken_(TOKEN_FORMA, now), (e) => e.appCode === 'AUTH_REQUIRED');
  }
  env.setTokenInfo(null); // tokeninfo responde erro HTTP
  assert.throws(() => env.api.verifyGoogleIdToken_(TOKEN_FORMA, now), (e) => e.appCode === 'AUTH_REQUIRED');
  env.setTokenInfo(ok); env.setProperty('GOOGLE_CLIENT_ID', '');
  assert.throws(() => env.api.verifyGoogleIdToken_(TOKEN_FORMA, now), (e) => e.appCode === 'CONFIG_ERROR');
});

test('A3. GOOGLE_CLIENT_ID com espaço ou quebra de linha nas pontas ainda confere o aud; só espaços é CONFIG_ERROR', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const now = Date.UTC(2026, 10, 26, 12);
  env.setTokenInfo({ aud: 'cliente-teste', iss: 'accounts.google.com', email: 'ana@gmail.com', email_verified: 'true',
    name: 'Ana', iat: String(now / 1000 - 60), exp: String(now / 1000 + 3000) });
  env.setProperty('GOOGLE_CLIENT_ID', ' cliente-teste\n');
  assert.strictEqual(env.api.verifyGoogleIdToken_(TOKEN_FORMA, now).email, 'ana@gmail.com');
  env.setProperty('GOOGLE_CLIENT_ID', ' \n\t ');
  assert.throws(() => env.api.verifyGoogleIdToken_(TOKEN_FORMA, now), (e) => e.appCode === 'CONFIG_ERROR');
});

test('A4. Token fora da forma de um token do Google é recusado sem gastar chamada ao Google', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const now = Date.UTC(2026, 10, 26, 12);
  env.setTokenInfo({ aud: 'cliente-teste', iss: 'accounts.google.com', email: 'ana@gmail.com', email_verified: 'true',
    name: 'Ana', iat: String(now / 1000 - 60), exp: String(now / 1000 + 3000) });
  const lixos = [undefined, null, '', 't', 123, {}, ['a', 'b', 'c'], 'a.b', 'a..c', '.b.c', 'a.b.', 'a.b.c.d',
    'a.b.c d', 'a.b.c=', 'a+b.c.d', 'a/b.c.d', 'x'.repeat(4093) + '.b.c'];
  for (const lixo of lixos) {
    assert.throws(() => env.api.verifyGoogleIdToken_(lixo, now), (e) => e.appCode === 'AUTH_REQUIRED', String(lixo).slice(0, 20));
  }
  assert.strictEqual(env.runtime.fetchCount, 0, 'nenhuma chamada ao tokeninfo');
  // No limite de 4096 caracteres a forma é aceita e o Google é consultado.
  assert.strictEqual(env.api.verifyGoogleIdToken_('x'.repeat(4092) + '.b.c', now).email, 'ana@gmail.com');
  assert.strictEqual(env.runtime.fetchCount, 1);
  assert.deepStrictEqual(env.request('apiLogin', { idToken: 'lixo' }), { ok: false, code: 'AUTH_REQUIRED', message: 'Entre novamente para continuar.' });
  assert.strictEqual(env.runtime.fetchCount, 1);
});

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
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY, seedActiveUser: false });
  assert.strictEqual(env.spreadsheet.getSheetByName('Usuários'), null);
  const ss = env.spreadsheet;
  assert.strictEqual(env.api.requestAccess_(ss, 'novo@gmail.com', '=HYPERLINK("x")'), 'PENDENTE');
  assert.strictEqual(env.api.requestAccess_(ss, 'NOVO@gmail.com', 'Novo'), 'PENDENTE');
  assert.strictEqual(env.usersRows().filter((r) => r[0] === 'novo@gmail.com').length, 1);
  assert.ok(!/^[=+\-@]/.test(env.usersRows().find((r) => r[0] === 'novo@gmail.com')[1]));
  // E-mail que a planilha leria como fórmula: nenhuma linha gravada, nem pelo pedido nem pelo login.
  const linhasAntes = JSON.stringify(env.usersRows());
  for (const ruim of ['=x@gmail.com', '+x@gmail.com', '-x@gmail.com', '@x@gmail.com', "'x@gmail.com"]) {
    assert.throws(() => env.api.requestAccess_(ss, ruim, 'X'), (e) => e.appCode === 'USER_INVALID', ruim);
    assert.throws(() => env.api.setUser_(ss, 'admin@escritorio-exemplo.local', { email: ruim, action: 'add', role: 'EDITOR' }),
      (e) => e.appCode === 'USER_INVALID', ruim);
  }
  for (const ruim of ['=x@gmail.com', '+x@gmail.com']) {
    assert.deepStrictEqual(loginAs(env, ruim), { ok: false, code: 'AUTH_REQUIRED', message: 'Entre novamente para continuar.' });
  }
  assert.strictEqual(JSON.stringify(env.usersRows()), linhasAntes);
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

test('U5. Toda gravação de usuários faz flush antes de soltar a trava', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY, seedActiveUser: false });
  assert.strictEqual(env.spreadsheet.getSheetByName('Usuários'), null);
  const ss = env.spreadsheet; const adm = 'admin@escritorio-exemplo.local';
  const confere = (fn) => {
    env.events.length = 0;
    fn();
    assert.deepStrictEqual([...env.events], ['flush', 'releaseLock']);
  };
  confere(() => env.api.requestAccess_(ss, 'novo@gmail.com', 'Novo'));
  confere(() => env.api.setUser_(ss, adm, { email: 'novo@gmail.com', action: 'approve', role: 'EDITOR' }));
  confere(() => env.api.setUser_(ss, adm, { email: 'outro@gmail.com', action: 'add', role: 'VIEWER' }));
});

test('U6. Cabeçalho estragado não tira o administrador fixo; os demais ficam sem acesso', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const ss = env.spreadsheet;
  env.putUserRow(['ed@x.com', '', 'Editor', 'Ativo', '', '', '']);
  ss.getSheetByName('Usuários').rows[0][0].value = 'E-mail ';
  const adm = env.api.resolveAccessForEmail_(ss, 'admin@escritorio-exemplo.local');
  assert.deepStrictEqual([adm.status, adm.role, adm.isAdmin], ['ATIVO', 'ADMIN', true]);
  assert.throws(() => env.api.resolveAccessForEmail_(ss, 'ed@x.com'), (e) => e.appCode === 'CONFIG_ERROR');
});

test('U7. Aba Usuários com menos de 7 colunas: o administrador fixo vê a agenda sem a contagem; os demais ficam sem acesso', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY, seedActiveUser: false });
  env.putUserRow(['ed@x.com', '', 'Editor', 'Ativo', '', '', '']);
  const aba = env.spreadsheet.getSheetByName('Usuários');
  aba.maxColumns = 5; // colunas F e G apagadas na planilha
  aba.rows = aba.rows.map((r) => r.slice(0, 5));
  const adm = loginAs(env, 'admin@escritorio-exemplo.local');
  assert.strictEqual(adm.ok, true);
  const snap = env.request('apiGetAgendaData', undefined, adm.session);
  assert.strictEqual(snap.ok, true);
  assert.strictEqual(snap.meta.pendingAccessRequests, null);
  // Falha fechada para quem não é fixo: nem login, nem chamada com sessão antiga.
  const ed = loginAs(env, 'ed@x.com');
  assert.deepStrictEqual([ed.ok, ed.code, ed.session], [false, 'SERVER_ERROR', undefined]);
  const sessaoAntiga = env.api.signSession_('ed@x.com', Date.now());
  const chamada = env.request('apiGetAgendaData', undefined, sessaoAntiga);
  assert.deepStrictEqual([chamada.ok, chamada.code, chamada.records], [false, 'SERVER_ERROR', undefined]);
  assert.strictEqual(aba.rows.length, 2, 'nada gravado na aba');
  assert.ok(env.consoleErrors.length >= 2, 'os erros sem código vão para o registro do Apps Script');
});

/* =========================================================================
 * Entrada única doPost e barreira de papel
 * ========================================================================= */
function loginAs(env, email) {
  const now = Date.now();
  env.setTokenInfo({ aud: 'cliente-teste', iss: 'accounts.google.com', email, email_verified: 'true', name: '',
    iat: String(Math.floor(now / 1000) - 5), exp: String(Math.floor(now / 1000) + 3000) });
  return env.request('apiLogin', { idToken: TOKEN_FORMA });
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

// Funções públicas (sem _ no fim) de src/*.gs, por categoria. Função pública nova tem de entrar numa delas.
const PUBLIC_ENTRY = ['doGet', 'doPost', 'apiLogin'];
const PUBLIC_GUARDED = ['apiGetAgendaData', 'apiSaveRecord', 'apiEnsureStableIds', 'apiListUsers', 'apiSetUser',
  'apiChangeOption', 'apiCreateRecord', 'resolveUserAccess', 'fetchAgendaSnapshot', 'ensureStableIdsInSheet', 'saveRecordUpdate'];
const PUBLIC_PURE = ['createAppError', 'findIdColumnIndex', 'isRowEmptyAtoP', 'mapSheetRowToRecord',
  'normalizeText', 'normalizeDigits', 'normalizeAlphanumeric', 'pad2', 'isValidCalendarDate', 'formatDateToIsoInTimeZone',
  'formatTimestampBr', 'getTodayIso', 'isoToBrDisplay', 'parseSheetDate', 'parseLastUpdated', 'preserveTextCell',
  'isProtocoladoNao', 'isProtocoladoSim', 'isAwaitingProtocol', 'classifyRecordForDate', 'matchesSearchQuery',
  'computeStringFingerprint', 'computeRecordVersion', 'computeEditableDiff', 'validateUpdatePayload',
  'generateStableRecordId', 'mergeUniqueOptions', 'buildOptionsCatalog'];

test('D5. Sem acesso da chamada, nenhuma função pública lê, grava ou devolve configuração', () => {
  const fs = require('fs'); const path = require('path');
  const srcDir = path.join(__dirname, '../src');
  const publicas = fs.readdirSync(srcDir).filter((f) => f.endsWith('.gs'))
    .flatMap((f) => [...fs.readFileSync(path.join(srcDir, f), 'utf8').matchAll(/^function\s+([A-Za-z0-9_$]+)\s*\(/gm)].map((m) => m[1]))
    .filter((n) => !n.endsWith('_')).sort();
  assert.deepStrictEqual(publicas, [...PUBLIC_ENTRY, ...PUBLIC_GUARDED, ...PUBLIC_PURE].sort());

  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  env.putUserRow(['pedido@gmail.com', '', 'Leitor', 'Pendente', '', '', '']);
  const linhasAntes = JSON.stringify(env.usersRows());
  const propsAntes = JSON.stringify(env.runtime.properties);
  env.setTokenInfo(null); // tokeninfo recusa: apiLogin não confirma ninguém
  const lixo = { email: 'pedido@gmail.com', action: 'approve', role: 'ADMIN', key: 'responsavel', name: 'X',
    recordId: 'PRZ-DEMO-0001', expectedVersion: 'v', changes: { proximosPassos: 'x', numeroProcesso: '1' }, idToken: TOKEN_FORMA };
  for (const nome of ['apiLogin', ...PUBLIC_GUARDED]) {
    env.clearAccess();
    let res; let erro = null;
    try { res = env.api[nome](lixo, lixo); } catch (e) { erro = e; }
    if (erro) assert.strictEqual(erro.appCode, 'AUTH_REQUIRED', nome + ': ' + erro.message);
    else assert.deepStrictEqual([res.ok, res.code], [false, 'AUTH_REQUIRED'], nome);
  }
  assert.strictEqual(env.sheet._writeLog.length, 0);
  assert.strictEqual(JSON.stringify(env.usersRows()), linhasAntes);
  assert.strictEqual(JSON.stringify(env.runtime.properties), propsAntes);
  for (const nome of ['getAgendaConfig', 'openTargetSheet', 'acquireAgendaLock', 'readValidationDropdownOptions', 'garantirIdsNaPlanilha', 'include']) {
    assert.strictEqual(typeof env.api[nome], 'undefined', nome + ' não pode ser pública');
  }
});

test('D6. doGet responde texto pelo ContentService, sem página do HtmlService', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY });
  const semUrl = env.api.doGet();
  assert.strictEqual(semUrl.getMimeType(), 'TEXT');
  assert.strictEqual(semUrl.getContent(), 'A Agenda de Prazos mudou de endereço.');
  env.setProperty('PAGES_URL', 'https://exemplo.github.io/agenda/');
  assert.strictEqual(env.api.doGet().getContent(), 'A Agenda de Prazos mudou de endereço.\nhttps://exemplo.github.io/agenda/');
  assert.strictEqual(env.runtime.htmlServiceCalls, 0);
});

test('D7. Primeiro dia: o primeiro login desconhecido cria a aba Usuários e vira pedido', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY, seedActiveUser: false });
  assert.strictEqual(env.spreadsheet.getSheetByName('Usuários'), null);
  assert.throws(() => env.api.resolveUserAccess(), (e) => e.appCode === 'AUTH_REQUIRED');
  assert.strictEqual(loginAs(env, 'primeira@gmail.com').code, 'ACCESS_PENDING');
  const aba = env.spreadsheet.getSheetByName('Usuários');
  assert.ok(aba);
  assert.deepStrictEqual(aba.getRange(1, 1, 1, aba.getLastColumn()).getDisplayValues()[0],
    ['E-mail', 'Nome', 'Papel', 'Situação', 'Pedido em', 'Decidido por', 'Decidido em']);
  assert.deepStrictEqual(env.usersRows().map((r) => [r[0], r[2], r[3]]), [['primeira@gmail.com', 'Leitor', 'Pendente']]);
  assert.strictEqual(env.sheet._writeLog.length, 0);
  const adm = loginAs(env, 'admin@escritorio-exemplo.local');
  assert.strictEqual(adm.ok, true);
  assert.strictEqual(env.usersRows().length, 1, 'o administrador fixo não ganha linha');
  assert.strictEqual(env.request('apiGetAgendaData', undefined, adm.session).meta.pendingAccessRequests, 1);
});

test('D8. Login com token do Google inválido recebe o erro genérico', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY, seedActiveUser: false });
  const generico = { ok: false, code: 'AUTH_REQUIRED', message: 'Entre novamente para continuar.' };
  env.setTokenInfo(null);
  assert.deepStrictEqual(env.request('apiLogin', { idToken: 'x' }), generico);
  assert.deepStrictEqual(env.request('apiLogin', undefined), generico);
  const now = Date.now();
  env.setTokenInfo({ aud: 'outro-cliente', iss: 'accounts.google.com', email: 'a@gmail.com', email_verified: 'true',
    iat: String(Math.floor(now / 1000) - 5), exp: String(Math.floor(now / 1000) + 3000) });
  assert.deepStrictEqual(env.request('apiLogin', { idToken: TOKEN_FORMA }), generico);
  assert.strictEqual(env.spreadsheet.getSheetByName('Usuários'), null);
});

test('D9. Erro inesperado no login devolve texto fixo, sem o texto do Google (que pode trazer o ID da planilha)', () => {
  const env = createGasRuntime({ referenceDateIso: FIXED_TODAY, seedActiveUser: false });
  const idFalso = '1IdFalsoDaPlanilhaAbc123XYZ';
  env.spreadsheet.getSheetByName = () => {
    throw new Error('Service Spreadsheets failed while accessing document with id ' + idFalso + '.');
  };
  const res = loginAs(env, 'alguem@gmail.com');
  assert.deepStrictEqual(res, { ok: false, code: 'SERVER_ERROR', message: 'Não foi possível concluir a entrada. Tente novamente em instantes.' });
  assert.ok(!JSON.stringify(res).includes(idFalso));
  assert.strictEqual(env.consoleErrors.length, 1, 'o erro original vai para o registro do Apps Script');
});

test('D4. Manifesto roda como dono, aceita anônimo e não pede Drive', () => {
  const m = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../src/appsscript.json'), 'utf8'));
  assert.deepStrictEqual(m.webapp, { executeAs: 'USER_DEPLOYING', access: 'ANYONE_ANONYMOUS' });
  assert.deepStrictEqual(m.oauthScopes.slice().sort(), ['https://www.googleapis.com/auth/script.external_request', 'https://www.googleapis.com/auth/spreadsheets']);
  const fontes = ['Code.gs', 'SheetRepository.gs', 'Management.gs', 'Access.gs', 'Users.gs']
    .map((f) => require('fs').readFileSync(require('path').join(__dirname, '../src', f), 'utf8')).join('\n');
  assert.ok(!/\bSession\.|\bDriveApp\b/.test(fontes));
});

(async function main() {
  let passed = 0;
  let failed = 0;
  console.log('\nExecutando suíte de testes — Agenda de Prazos (Controladoria)\n');

  for (const t of tests) {
    try {
      await t.fn();
      console.log(`  [PASS] ${t.name}`);
      passed++;
    } catch (err) {
      console.error(`  [FAIL] ${t.name}`);
      console.error(`         ${err.stack || err.message}`);
      failed++;
    }
  }

  console.log(`\nResultado: ${passed} passaram, ${failed} falharam (total: ${tests.length}).\n`);
  process.exit(failed > 0 ? 1 : 0);
})();
