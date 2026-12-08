const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dist');
const WEBAPP_URL_PREFIX = 'https://script.google.com/macros/s/';
const WEBAPP_URL_SUFFIX = '/exec';
// Arquivos de pages/ copiados como estão para dist/. A política de privacidade é uma página
// pública e autônoma: o Google pede o link dela na tela de consentimento.
const PAGES_FILES = ['access.js', 'manifest.webmanifest', 'sw.js', 'icon-192.png', 'icon-512.png', 'privacidade.html'];

/**
 * Configuração pública da versão instalável: o ID do cliente do login do Google e o
 * endereço /exec do App da Web. No GitHub Actions, as duas são obrigatórias e o endereço
 * tem de ser o de um App da Web; no build local podem ficar vazias (só a tela de login).
 */
function buildConfig(env) {
  const source = env || {};
  const config = {
    clientId: String(source.GOOGLE_CLIENT_ID || '').trim(),
    apiUrl: String(source.APPS_SCRIPT_WEBAPP_URL || '').trim()
  };
  if (source.GITHUB_ACTIONS) {
    if (!config.clientId) {
      throw new Error('Configure GOOGLE_CLIENT_ID nas variáveis do repositório.');
    }
    if (!config.apiUrl.startsWith(WEBAPP_URL_PREFIX) || !config.apiUrl.endsWith(WEBAPP_URL_SUFFIX)) {
      throw new Error('Configure APPS_SCRIPT_WEBAPP_URL nas variáveis do repositório com o endereço do App da Web: '
        + 'começa com ' + WEBAPP_URL_PREFIX + ' e termina com ' + WEBAPP_URL_SUFFIX + '.');
    }
  }
  return config;
}

/** Texto do dist/config.js. */
function configScript(config) {
  return 'window.agendaConfig = ' + JSON.stringify({ clientId: config.clientId, apiUrl: config.apiUrl }) + ';\n';
}

function buildPages(env) {
  const config = buildConfig(env);
  const read = name => fs.readFileSync(path.join(root, name), 'utf8');
  const head = `<meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#111111">
  <link rel="manifest" href="./manifest.webmanifest">
  <link rel="apple-touch-icon" href="./icon-192.png">
  <script async src="https://accounts.google.com/gsi/client"></script>
  <script src="./config.js"></script>
  <script src="./access.js"></script>`;
  const html = read('src/Index.html')
    .replace("<?!= include('Styles'); ?>", () => head + read('src/Styles.html'))
    .replace('<body>', () => '<body>' + read('pages/login.html') + '<div id="agendaContent" hidden>')
    .replace('<div class="topbar-actions">', '<div class="topbar-actions"><button type="button" class="btn btn-topbar" id="logout">Sair</button>')
    .replace("<?!= include('AppScript'); ?>", () => '</div>' + read('src/AppScript.html'));
  if (html.includes('<?') || !html.includes('id="logout"')) throw new Error('Template da agenda incompatível.');

  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, 'index.html'), html);
  fs.writeFileSync(path.join(output, 'config.js'), configScript(config));
  for (const name of PAGES_FILES) {
    fs.copyFileSync(path.join(__dirname, name), path.join(output, name));
  }
}

// Os testes só importam buildConfig, configScript e PAGES_FILES: dist/ é gravado apenas por `npm run build:pages`.
if (require.main === module) {
  buildPages(process.env);
  console.log('Agenda gerada em dist/');
}

module.exports = { buildConfig, configScript, PAGES_FILES };
