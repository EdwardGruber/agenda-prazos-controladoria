'use strict';
// Leitura dos arquivos da interface para os testes do redesenho (tests/interface.test.js).
// loadFrontFunctions é cópia intencional da de tests/run-tests.js: o run-tests.js também é
// alterado pelo login próprio, e manter as duas separadas evita conflito ao juntar os branches.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');

function readSrc(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

// Texto completo de "function <nome>(...) { ... }", contando as chaves.
function extractFunctionSource(source, name) {
  const start = source.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('Função ' + name + ' não encontrada');
  let depth = 0;
  for (let i = source.indexOf('{', start); i < source.length; i++) {
    if (source[i] === '{') depth++;
    if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error('Função ' + name + ' sem fechamento');
}

// Extrai funções nomeadas de src/AppScript.html e as roda num contexto isolado, sem navegador.
function loadFrontFunctions(names) {
  const source = readSrc('src/AppScript.html');
  const bodies = names.map((name) => extractFunctionSource(source, name));
  const sandbox = {};
  vm.runInNewContext(bodies.join('\n') + '\nthis.fns = {' + names.join(',') + '};', sandbox);
  return sandbox.fns;
}

module.exports = { readSrc, extractFunctionSource, loadFrontFunctions };
