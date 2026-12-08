'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const {
  DEMO_USERS,
  SAMPLE_HEADERS,
  SAMPLE_DROPDOWN_VALIDATIONS,
  buildSampleSheetRows
} = require('../sample-data/mock-records');

const SRC_DIR = path.resolve(__dirname, '..', 'src');

/**
 * Simulador fiel em memória do runtime Google Apps Script (V8) para:
 * - Executar os arquivos reais src/Config.gs, src/Domain.gs, src/SheetRepository.gs e src/Code.gs
 * - Simular planilha com células contendo valor, displayValue, fórmula, formatação e DataValidation
 * - Simular a execução como o dono do script (executeAs: USER_DEPLOYING), com o papel de cada
 *   pessoa vindo da aba "Usuários" e a entrada única doPost (env.request)
 * - Simular reordenação de linhas e edições concorrentes de colegas
 */

function formatDateWithPattern(dateObj, timeZone, pattern) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timeZone || 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(dateObj);
  const map = {};
  for (const p of parts) map[p.type] = p.value;

  if (pattern === 'yyyy-MM-dd') {
    return `${map.year}-${map.month}-${map.day}`;
  }
  if (pattern === 'dd/MM/yyyy HH:mm') {
    return `${map.day}/${map.month}/${map.year} ${map.hour}:${map.minute}`;
  }
  if (pattern === 'dd/MM/yyyy') {
    return `${map.day}/${map.month}/${map.year}`;
  }
  return `${map.day}/${map.month}/${map.year} ${map.hour}:${map.minute}:${map.second}`;
}

function makeCell(value, meta = {}) {
  const cell = {
    value: value === undefined ? '' : value,
    formula: meta.formula || null,
    format: meta.format ? { ...meta.format } : {},
    validation: meta.validation || null
  };
  return cell;
}

function cellDisplayValue(cell, timeZone) {
  if (!cell || cell.value === null || cell.value === undefined) return '';
  if (cell.value instanceof Date && !isNaN(cell.value.getTime())) {
    return formatDateWithPattern(cell.value, timeZone, 'dd/MM/yyyy');
  }
  return String(cell.value);
}

function createValidationRule(listValues) {
  return {
    getCriteriaType() {
      return 'VALUE_IN_LIST';
    },
    getCriteriaValues() {
      return [listValues.slice(), true];
    }
  };
}

class MockRange {
  constructor(sheet, startRow, startCol, numRows, numCols) {
    this.sheet = sheet;
    this.startRow = startRow;
    this.startCol = startCol;
    this.numRows = numRows;
    this.numCols = numCols;
  }

  getValues() {
    const out = [];
    for (let r = 0; r < this.numRows; r++) {
      const rowArr = [];
      for (let c = 0; c < this.numCols; c++) {
        const cell = this.sheet._getCell(this.startRow + r, this.startCol + c);
        rowArr.push(cell.value);
      }
      out.push(rowArr);
    }
    return out;
  }

  getDisplayValues() {
    const out = [];
    for (let r = 0; r < this.numRows; r++) {
      const rowArr = [];
      for (let c = 0; c < this.numCols; c++) {
        const cell = this.sheet._getCell(this.startRow + r, this.startCol + c);
        rowArr.push(cellDisplayValue(cell, 'America/Sao_Paulo'));
      }
      out.push(rowArr);
    }
    return out;
  }

  setValue(newValue) {
    this.sheet._assertWritable();
    const cell = this.sheet._ensureCell(this.startRow, this.startCol);
    cell.value = newValue;
    // Gravação seletiva preserva cell.format e cell.validation; sobrescreve formula apenas da célula editada
    cell.formula = null;
    this.sheet._writeLog.push({
      row: this.startRow,
      col: this.startCol,
      value: newValue,
      at: new Date().toISOString()
    });
    return this;
  }

  // Grava uma matriz de valores na faixa; erra se o tamanho não bate, como o Apps Script.
  setValues(matrix) {
    if (matrix.length !== this.numRows || matrix.some((row) => row.length !== this.numCols)) {
      throw new Error('The number of rows or columns in the data does not match the number in the range.');
    }
    matrix.forEach((row, r) => row.forEach((value, c) => {
      new MockRange(this.sheet, this.startRow + r, this.startCol + c, 1, 1).setValue(value);
    }));
    return this;
  }

  // Marca as células como texto ('@'): o valor gravado depois não vira fórmula nem número.
  setNumberFormat(format) {
    this.sheet._assertWritable();
    for (let r = 0; r < this.numRows; r++) {
      for (let c = 0; c < this.numCols; c++) {
        this.sheet._ensureCell(this.startRow + r, this.startCol + c).format.numberFormat = format;
      }
    }
    return this;
  }

  getDataValidation() {
    const cell = this.sheet._getCell(this.startRow, this.startCol);
    return cell.validation || null;
  }
}

class MockSheet {
  constructor(spreadsheet, name) {
    this.spreadsheet = spreadsheet;
    this.name = name;
    this.rows = []; // Array de arrays de cell objects
    this.protections = [];
    this._writeLog = [];
  }

  getSheetId() { return this.id || 0; }
  getMaxRows() { return Math.max(1000, this.rows.length); }
  // maxColumns simula uma aba com colunas apagadas (menos colunas na grade).
  getMaxColumns() { return this.maxColumns || Math.max(26, this.getLastColumn()); }

  getName() {
    return this.name;
  }

  getLastRow() {
    return this.rows.length;
  }

  getLastColumn() {
    let maxCol = 0;
    for (const row of this.rows) {
      if (row.length > maxCol) maxCol = row.length;
    }
    return maxCol;
  }

  _getCell(row1, col1) {
    const row = this.rows[row1 - 1];
    if (!row || !row[col1 - 1]) return makeCell('');
    return row[col1 - 1];
  }

  _ensureCell(row1, col1) {
    while (this.rows.length < row1) {
      this.rows.push([]);
    }
    const row = this.rows[row1 - 1];
    while (row.length < col1) {
      row.push(makeCell(''));
    }
    return row[col1 - 1];
  }

  // O script roda como o dono: quem grava na planilha é sempre a conta dele.
  _assertWritable() {
    const perm = this.spreadsheet.permissions[this.spreadsheet.runtime.scriptOwner] || 'NONE';
    if (perm !== 'OWNER' && perm !== 'EDIT') {
      throw new Error('Exception: You do not have permission to edit this spreadsheet.');
    }
    for (const prot of this.protections) {
      if (!prot.canEdit()) {
        throw new Error('Exception: Sheet is protected against edits by this user.');
      }
    }
  }

  getRange(startRow, startCol, numRows = 1, numCols = 1) {
    // Como o Apps Script: faixa além da última coluna da grade erra (só conferido com maxColumns definido).
    if (this.maxColumns && startCol + numCols - 1 > this.maxColumns) {
      throw new Error('Exception: Those columns are out of bounds.');
    }
    return new MockRange(this, startRow, startCol, numRows, numCols);
  }

  getProtections() {
    return this.protections;
  }
}

// Texto ou array de bytes (com ou sem sinal) para bytes.
function toBytes(value) {
  return typeof value === 'string' ? Buffer.from(value, 'utf8') : Uint8Array.from(value, (b) => b & 255);
}

function createGasRuntime(options = {}) {
  const spreadsheetId = options.spreadsheetId || 'DEMO_SPREADSHEET_CONTROLADORIA';
  const spreadsheetName = options.spreadsheetName || 'Agenda Controladoria Bancária (Demonstração)';
  const sheetName = options.sheetName || 'Prazos';
  const includeIds = options.includeIds !== false;

  const runtime = {
    // Pessoa simulada nas chamadas diretas a env.api (testes antigos e demo); ver setActiveUser.
    currentUser: {
      email: options.userEmail || 'controladoria@escritorio-exemplo.local',
      role: options.userRole || 'EDITOR'
    },
    scriptOwner: 'dono@escritorio-exemplo.local',
    properties: {
      SPREADSHEET_ID: spreadsheetId,
      SHEET_NAME: sheetName,
      TIMEZONE: 'America/Sao_Paulo',
      ID_COLUMN_HEADER: 'ID_CONTROLE_APP',
      SESSION_SECRET: 'segredo-de-teste-com-mais-de-trinta-e-dois-caracteres',
      GOOGLE_CLIENT_ID: 'cliente-teste',
      ADMIN_EMAILS: 'admin@escritorio-exemplo.local'
    },
    tokenInfo: null,
    htmlServiceCalls: 0,
    events: [], // ordem de flush e releaseLock, para os testes conferirem
    consoleErrors: [], // o que o script mandou para console.error (não é impresso)
    fetchCount: 0, // chamadas ao UrlFetchApp (cota de chamadas externas)
    spreadsheets: {}
  };

  const spreadsheet = {
    id: spreadsheetId,
    name: spreadsheetName,
    runtime,
    // Compartilhamento no Drive: só o dono do script, que é quem executa.
    permissions: {
      'dono@escritorio-exemplo.local': 'OWNER'
    },
    sheets: [],
    getId() { return this.id; },
    getName() { return this.name; },
    getSheetByName(name) {
      return this.sheets.find((s) => s.getName() === name) || null;
    },
    getSheets() {
      return this.sheets.slice();
    },
    insertSheet(name) {
      if (this.getSheetByName(name)) throw new Error('A sheet with the name "' + name + '" already exists.');
      sheet._assertWritable();
      const novo = new MockSheet(this, name);
      novo.id = this.sheets.reduce((max, s) => Math.max(max, s.getSheetId()), 0) + 1;
      this.sheets.push(novo);
      return novo;
    },
  };

  const sheet = new MockSheet(spreadsheet, sheetName);
  spreadsheet.sheets.push(sheet);
  runtime.spreadsheets[spreadsheetId] = spreadsheet;

  function loadInitialData(referenceDateIso) {
    spreadsheet.sheets = [sheet];
    delete runtime.properties['LISTAS_' + spreadsheetId + '_0'];
    sheet.rows = [];
    sheet._writeLog = [];

    const headers = includeIds ? SAMPLE_HEADERS.slice() : SAMPLE_HEADERS.slice(0, 16);
    sheet.rows.push(headers.map((h) => makeCell(h)));

    const sampleRows = buildSampleSheetRows(referenceDateIso);
    for (const item of sampleRows) {
      const vals = includeIds ? item.values.slice() : item.values.slice(0, 16);
      const rowCells = vals.map((v, idx) => {
        const col1 = idx + 1;
        const meta = (item.cellMeta && item.cellMeta[col1]) ? { ...item.cellMeta[col1] } : {};
        if (SAMPLE_DROPDOWN_VALIDATIONS[col1]) {
          meta.validation = createValidationRule(SAMPLE_DROPDOWN_VALIDATIONS[col1]);
        }
        return makeCell(v, meta);
      });
      sheet.rows.push(rowCells);
    }
  }

  loadInitialData(options.referenceDateIso);

  const sandbox = {
    // O console do script não imprime (a saída dos testes fica limpa): os erros ficam guardados.
    console: {
      log() {},
      info() {},
      warn() {},
      error(...args) { runtime.consoleErrors.push(args); }
    },
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Intl,
    parseInt,
    parseFloat,
    isNaN,
    SpreadsheetApp: {
      DataValidationCriteria: {
        VALUE_IN_LIST: 'VALUE_IN_LIST',
        VALUE_IN_RANGE: 'VALUE_IN_RANGE'
      },
      ProtectionType: {
        SHEET: 'SHEET',
        RANGE: 'RANGE'
      },
      openById(id) {
        const ss = runtime.spreadsheets[id];
        if (!ss) throw new Error('Spreadsheet not found: ' + id);
        const perm = ss.permissions[runtime.scriptOwner] || 'NONE';
        if (perm === 'NONE') {
          throw new Error('You do not have permission to access the requested document.');
        }
        return ss;
      },
      getActiveSpreadsheet() {
        return runtime.spreadsheets[spreadsheetId];
      },
      flush() { runtime.events.push('flush'); }
    },
    Sheets: { Spreadsheets: {
      batchUpdate(batch, id) {
        if (id !== spreadsheetId) throw new Error('Planilha inválida.');
        sheet._assertWritable();
        for (const req of batch.requests) {
          if (req.addSheet) {
            const props = req.addSheet.properties;
            const log = new MockSheet(spreadsheet, props.title);
            log.id = props.sheetId;
            spreadsheet.sheets.push(log);
            continue;
          }
          if (req.appendDimension) continue;
          const write = req.updateCells || req.appendCells;
          const start = write.start || write;
          const target = spreadsheet.sheets.find(s => s.getSheetId() === start.sheetId);
          const first = req.appendCells ? target.rows.length : start.rowIndex;
          write.rows.forEach((row, ri) => row.values.forEach((spec, ci) => {
            const range = target.getRange(first + ri + 1, (start.columnIndex || 0) + ci + 1);
            const entered = spec.userEnteredValue || {};
            const value = entered.numberValue === undefined ? entered.stringValue || '' :
              new Date((entered.numberValue - 25569) * 86400000 + 12 * 3600000);
            range.setValue(value);
            if (write.fields.includes('dataValidation')) {
              const cell = target._getCell(range.startRow, range.startCol);
              cell.validation = spec.dataValidation ? createValidationRule(spec.dataValidation.condition.values.map(v => v.userEnteredValue)) : null;
            }
          }));
        }
      }
    } },
    PropertiesService: {
      getScriptProperties() {
        return {
          getProperty(key) {
            return Object.prototype.hasOwnProperty.call(runtime.properties, key) ? runtime.properties[key] : null;
          },
          setProperty(key, value) {
            runtime.properties[key] = value;
          },
          setProperties(map) {
            Object.assign(runtime.properties, map);
          }
        };
      }
    },
    LockService: {
      getDocumentLock() {
        return {
          tryLock() { return true; },
          waitLock() {},
          releaseLock() { runtime.events.push('releaseLock'); }
        };
      },
      getScriptLock() {
        return {
          tryLock() { return true; },
          waitLock() {},
          releaseLock() { runtime.events.push('releaseLock'); }
        };
      }
    },
    Utilities: {
      formatDate(dateObj, timeZone, pattern) {
        return formatDateWithPattern(dateObj, timeZone, pattern);
      },
      getUuid() {
        return crypto.randomUUID();
      },
      // Como no Apps Script, a assinatura volta como array de bytes com sinal.
      computeHmacSha256Signature(value, key) {
        const digest = crypto.createHmac('sha256', Buffer.from(toBytes(key))).update(Buffer.from(toBytes(value))).digest();
        return Array.from(digest, (b) => (b > 127 ? b - 256 : b));
      },
      base64EncodeWebSafe(value) {
        return Buffer.from(toBytes(value)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
      },
      base64DecodeWebSafe(text) {
        return Array.from(Buffer.from(String(text).replace(/-/g, '+').replace(/_/g, '/'), 'base64'), (b) => (b > 127 ? b - 256 : b));
      },
      newBlob(value) {
        const bytes = Buffer.from(toBytes(value));
        return {
          getBytes: () => Array.from(bytes, (b) => (b > 127 ? b - 256 : b)),
          getDataAsString: () => bytes.toString('utf8')
        };
      }
    },
    UrlFetchApp: {
      // Só o tokeninfo do Google existe; sem resposta definida, responde HTTP 400.
      fetch(url) {
        runtime.fetchCount++;
        if (url !== 'https://oauth2.googleapis.com/tokeninfo') throw new Error('URL não prevista no demo: ' + url);
        const info = runtime.tokenInfo;
        return {
          getResponseCode: () => (info ? 200 : 400),
          getContentText: () => JSON.stringify(info || { error: 'invalid_token' })
        };
      }
    },
    ContentService: {
      MimeType: { JSON: 'JSON', TEXT: 'TEXT' },
      createTextOutput(text) {
        let mimeType = 'TEXT';
        return {
          setMimeType(type) { mimeType = type; return this; },
          getMimeType: () => mimeType,
          getContent: () => String(text)
        };
      }
    },
    // O servidor não serve mais páginas: qualquer uso fica registrado para os testes recusarem.
    HtmlService: {
      createHtmlOutput(html) {
        runtime.htmlServiceCalls++;
        return { getContent: () => String(html), setTitle() { return this; }, addMetaTag() { return this; } };
      },
      createHtmlOutputFromFile(filename) {
        runtime.htmlServiceCalls++;
        const htmlPath = path.join(SRC_DIR, filename.endsWith('.html') ? filename : `${filename}.html`);
        return { getContent: () => fs.readFileSync(htmlPath, 'utf8') };
      }
    }
  };

  vm.createContext(sandbox);

  const gsFiles = ['Config.gs', 'Domain.gs', 'SheetRepository.gs', 'Management.gs', 'Access.gs', 'Users.gs', 'Code.gs'];
  for (const file of gsFiles) {
    const code = fs.readFileSync(path.join(SRC_DIR, file), 'utf8');
    vm.runInContext(code, sandbox, { filename: file });
  }

  const ROLE_LABELS = { ADMIN: 'Administrador', EDIT: 'Editor', VIEW: 'Leitor' };

  /**
   * Define quem faz as chamadas diretas a env.api (testes antigos e demo): grava ou atualiza a
   * linha da pessoa na aba "Usuários" (ativa, com o papel pedido) e põe o acesso dela como o da
   * chamada em curso, como handleRequest_ faria depois de conferir a sessão.
   * Escreve direto nas células: não conta como gravação no _writeLog da aba.
   */
  function setActiveUser(email, perm) {
    const key = String(email).trim().toLowerCase();
    if (perm) {
      if (!ROLE_LABELS[perm]) throw new Error('Papel simulado desconhecido: ' + perm);
      const aba = spreadsheet.getSheetByName('Usuários');
      const linhas = aba ? aba.rows.slice(1).filter((r) => String(r[0].value).trim().toLowerCase() === key) : [];
      if (linhas.length) {
        linhas.forEach((r) => { r[2].value = ROLE_LABELS[perm]; r[3].value = 'Ativo'; });
      } else {
        putUserRow([key, '', ROLE_LABELS[perm], 'Ativo', '', '', '']);
      }
    }
    const access = sandbox.resolveAccessForEmail_(spreadsheet, key);
    runtime.currentUser.email = key;
    runtime.currentUser.role = access.role;
    sandbox.CURRENT_ACCESS_ = access.role ? sandbox.publicAccess_(access) : null;
  }

  // Chamada como a interface faz: corpo JSON por doPost, resposta JSON.
  function request(method, payload, session) {
    const output = sandbox.doPost({ postData: { contents: JSON.stringify({ method, payload, session }) } });
    return JSON.parse(output.getContent());
  }

  function reorderDataRowsReverse() {
    if (sheet.rows.length <= 2) return;
    const header = sheet.rows[0];
    const data = sheet.rows.slice(1).reverse();
    sheet.rows = [header, ...data];
  }

  function simulateDirectSheetEditByColleague(recordId, colIndex1Based, newValue) {
    const headerRow = sheet.rows[0];
    let idCol = -1;
    for (let c = 16; c < headerRow.length; c++) {
      if (String(headerRow[c].value).trim().toUpperCase() === 'ID_CONTROLE_APP') {
        idCol = c;
        break;
      }
    }
    if (idCol === -1) return null;

    for (let r = 1; r < sheet.rows.length; r++) {
      if (String(sheet.rows[r][idCol].value).trim() === recordId) {
        sheet.rows[r][colIndex1Based - 1].value = newValue;
        sheet.rows[r][9].value = formatDateWithPattern(new Date(), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm');
        return r + 1;
      }
    }
    return null;
  }

  const USERS_HEADER = ['E-mail', 'Nome', 'Papel', 'Situação', 'Pedido em', 'Decidido por', 'Decidido em'];

  // Linhas de dados da aba "Usuários" (sem o cabeçalho), como textos; [] se a aba não existe.
  function usersRows() {
    const aba = spreadsheet.getSheetByName('Usuários');
    if (!aba || aba.getLastRow() < 2) return [];
    return aba.getRange(2, 1, aba.getLastRow() - 1, 7).getDisplayValues();
  }

  // Simula uma pessoa digitando na planilha: grava a linha crua, sem normalizar nada.
  function putUserRow(cells) {
    let aba = spreadsheet.getSheetByName('Usuários');
    if (!aba) {
      aba = new MockSheet(spreadsheet, 'Usuários');
      aba.id = spreadsheet.sheets.reduce((max, s) => Math.max(max, s.getSheetId()), 0) + 1;
      aba.rows.push(USERS_HEADER.map((h) => makeCell(h)));
      spreadsheet.sheets.push(aba);
    }
    aba.rows.push(cells.map((c) => makeCell(c)));
  }

  const PERM_BY_ROLE = { ADMIN: 'ADMIN', EDITOR: 'EDIT', VIEWER: 'VIEW' };

  // Começa com uma pessoa ativa (por padrão, editora), como antes do login próprio.
  // Com seedActiveUser: false, começa como a produção no primeiro dia: sem a aba "Usuários"
  // e sem acesso da chamada.
  const seedActiveUser = options.seedActiveUser !== false;
  // Com seedDemoUsers: true (só o servidor do demo), a aba "Usuários" abre com as pessoas fictícias
  // de DEMO_USERS, entre elas um pedido de acesso pendente.
  const seedDemoUsers = options.seedDemoUsers === true;
  function seedDemoUsersRows() {
    if (seedDemoUsers) DEMO_USERS.forEach((linha) => putUserRow(linha.slice()));
  }
  seedDemoUsersRows();
  if (seedActiveUser) setActiveUser(runtime.currentUser.email, PERM_BY_ROLE[runtime.currentUser.role] || 'EDIT');

  // Recarregar os dados apaga as outras abas; as pessoas do demo e a atual voltam a ter a linha delas.
  function resetData(referenceDateIso) {
    loadInitialData(referenceDateIso);
    seedDemoUsersRows();
    if (seedActiveUser) setActiveUser(runtime.currentUser.email, PERM_BY_ROLE[runtime.currentUser.role] || 'EDIT');
  }

  return {
    api: sandbox,
    usersRows,
    events: runtime.events,
    consoleErrors: runtime.consoleErrors,
    putUserRow,
    request,
    // Como no começo de uma execução do Apps Script: nenhum acesso da chamada.
    clearAccess() { sandbox.CURRENT_ACCESS_ = null; },
    sheet,
    spreadsheet,
    runtime,
    setActiveUser,
    setTokenInfo(info) { runtime.tokenInfo = info; },
    setProperty(name, value) { runtime.properties[name] = value; },
    loadInitialData: resetData,
    reorderDataRowsReverse,
    simulateDirectSheetEditByColleague
  };
}

module.exports = {
  createGasRuntime,
  SRC_DIR
};
