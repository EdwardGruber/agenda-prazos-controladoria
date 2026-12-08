// Versão instalável (GitHub Pages): a pessoa prova quem é pelo botão do Google (só identidade),
// o servidor devolve uma sessão assinada, que fica guardada neste aparelho (até 30 dias), e
// toda chamada vai por fetch ao endereço /exec do App da Web. A sessão só viaja no corpo da
// chamada, nunca no endereço. Texto vindo do servidor nunca entra como HTML.
window.agendaPages = (() => {
  const config = window.agendaConfig || {};
  const SESSION_KEY = 'agenda.sessao';
  const GOOGLE_WAIT_MS = 10000;
  const TEXT = {
    welcome: 'Entre com a sua conta Google. No primeiro acesso, um administrador precisa liberar a sua entrada.',
    checking: 'Conferindo o seu acesso…',
    expired: 'Sua sessão expirou. Entre novamente para continuar.',
    pending: 'Pedido enviado. Aguarde a liberação por um administrador.',
    blocked: 'Acesso não liberado. Fale com a controladoria.',
    requestLimit: 'Há muitos pedidos de acesso aguardando. Tente mais tarde ou fale com a controladoria.',
    notConfirmed: 'Não foi possível confirmar a sua conta Google. Tente novamente.',
    serverNotReady: 'A agenda ainda não está pronta para receber acessos. Fale com a controladoria.',
    loginFailed: 'Não foi possível entrar agora. Tente novamente em instantes.',
    interrupted: 'A entrada pelo Google foi interrompida. Tente novamente.',
    notConfigured: 'O administrador precisa configurar a conexão com o Google antes do primeiro acesso.',
    googleNotLoaded: 'O botão do Google não carregou. Verifique a conexão e recarregue a página.',
    offline: 'Não foi possível falar com o servidor da agenda. Verifique a conexão e tente novamente.',
    unexpected: 'O servidor da agenda devolveu uma resposta inesperada. Tente novamente em instantes.'
  };
  // Resposta do login que não abre a agenda: texto fixo por código (nunca o texto do servidor).
  const LOGIN_TEXT = {
    ACCESS_PENDING: TEXT.pending,
    ACCESS_BLOCKED: TEXT.blocked,
    REQUEST_LIMIT: TEXT.requestLimit,
    AUTH_REQUIRED: TEXT.notConfirmed,
    CONFIG_ERROR: TEXT.serverNotReady
  };
  // Resposta de uma chamada que derruba a sessão e volta ao login. FORBIDDEN não está aqui:
  // papel insuficiente volta a quem chamou, como o CONFLICT.
  const SESSION_LOST_TEXT = {
    AUTH_REQUIRED: TEXT.expired,
    ACCESS_BLOCKED: TEXT.blocked,
    ACCESS_PENDING: TEXT.pending
  };

  let session = '';
  let loadAgenda = () => {};
  let loginText = TEXT.welcome;
  let buttonReady = false;
  let waitingForGoogle = false;
  let signingIn = false;

  const el = id => document.getElementById(id);
  const configured = () => Boolean(config.clientId && config.apiUrl);
  const googleId = () => (window.google && window.google.accounts && window.google.accounts.id) || null;

  // O localStorage pode faltar ou recusar (navegação privada, armazenamento bloqueado):
  // nesse caso a sessão vale só enquanto a página estiver aberta.
  function readStoredSession() {
    try {
      const value = window.localStorage.getItem(SESSION_KEY);
      return typeof value === 'string' ? value : '';
    } catch (err) {
      return '';
    }
  }

  function storeSession(value) {
    session = value;
    try {
      window.localStorage.setItem(SESSION_KEY, value);
    } catch (err) {
      // Fica só em memória.
    }
  }

  function clearSession() {
    session = '';
    try {
      window.localStorage.removeItem(SESSION_KEY);
    } catch (err) {
      // Nada guardado para apagar.
    }
  }

  function setMessage(text) {
    el('loginMessage').textContent = text;
  }

  function showAgenda() {
    el('loginPanel').hidden = true;
    el('agendaContent').hidden = false;
  }

  function showLogin(text) {
    // Uma janela da agenda aberta com showModal deixaria a tela de login inerte por baixo dela.
    document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
    el('agendaContent').hidden = true;
    el('loginPanel').hidden = false;
    if (!configured()) {
      setMessage(TEXT.notConfigured);
      return;
    }
    loginText = text;
    setMessage(text);
    renderGoogleButton();
  }

  // O script do Google carrega sem bloquear a página: se ainda não chegou, o botão é
  // desenhado quando ele avisar (window.onGoogleLibraryLoad).
  function renderGoogleButton() {
    if (buttonReady) return;
    const gis = googleId();
    if (!gis) {
      waitForGoogle();
      return;
    }
    const target = el('googleButton');
    gis.initialize({ client_id: config.clientId, callback: handleCredential });
    gis.renderButton(target, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'signin_with',
      shape: 'rectangular',
      locale: 'pt-BR',
      // O Google aceita de 200 a 400 px: o botão ocupa a largura do cartão, como o anterior.
      width: Math.min(400, Math.max(200, Math.round(target.clientWidth || 0) || 320))
    });
    buttonReady = true;
    if (el('loginMessage').textContent === TEXT.googleNotLoaded) setMessage(loginText);
  }

  function waitForGoogle() {
    if (waitingForGoogle) return;
    waitingForGoogle = true;
    const previous = window.onGoogleLibraryLoad;
    window.onGoogleLibraryLoad = () => {
      if (typeof previous === 'function') previous();
      renderGoogleButton();
    };
    if (typeof setTimeout === 'function') {
      setTimeout(() => {
        if (!buttonReady && !el('loginPanel').hidden) setMessage(TEXT.googleNotLoaded);
      }, GOOGLE_WAIT_MS);
    }
  }

  async function post(body) {
    let response;
    try {
      response = await fetch(config.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body),
        redirect: 'follow',
        cache: 'no-store'
      });
    } catch (err) {
      throw new Error(TEXT.offline);
    }
    let data;
    try {
      data = await response.json();
    } catch (err) {
      // Página de erro do Google, cota ou corpo cortado: a sessão continua guardada.
      throw new Error(TEXT.unexpected);
    }
    if (!data || typeof data !== 'object' || Array.isArray(data) || typeof data.ok !== 'boolean') {
      throw new Error(TEXT.unexpected);
    }
    return data;
  }

  // Callback do botão do Google: a credencial é o token de identidade, trocado pela sessão.
  async function handleCredential(response) {
    const idToken = response && response.credential;
    if (!idToken) {
      setMessage(TEXT.interrupted);
      return;
    }
    if (signingIn) return;
    signingIn = true;
    setMessage(TEXT.checking);
    let data;
    try {
      data = await post({ method: 'apiLogin', payload: { idToken } });
    } catch (err) {
      setMessage(err.message);
      return;
    } finally {
      signingIn = false;
    }
    if (data.ok && typeof data.session === 'string' && data.session) {
      storeSession(data.session);
      showAgenda();
      loadAgenda();
      return;
    }
    setMessage(LOGIN_TEXT[data.code] || TEXT.loginFailed);
  }

  async function call(method, payload) {
    if (!session) {
      showLogin(TEXT.expired);
      throw new Error(TEXT.expired);
    }
    const sent = session;
    const data = await post({ method, payload, session: sent });
    const lost = data.ok === false && Object.prototype.hasOwnProperty.call(SESSION_LOST_TEXT, data.code)
      ? SESSION_LOST_TEXT[data.code]
      : '';
    if (lost) {
      // Se a pessoa já entrou de novo enquanto esta chamada corria, a sessão nova fica.
      if (session === sent) {
        clearSession();
        showLogin(lost);
      }
      throw new Error(lost);
    }
    return data;
  }

  function start(loadAgendaFn) {
    loadAgenda = loadAgendaFn;
    el('logout').onclick = () => {
      clearSession();
      const gis = googleId();
      if (gis && typeof gis.disableAutoSelect === 'function') gis.disableAutoSelect();
      location.reload();
    };
    // Com a tela de login à mostra, os atalhos de teclado da agenda escondida (busca rápida,
    // Tab preso na gaveta) não podem agir: o teclado fica só com o login.
    document.addEventListener('keydown', event => {
      if (!el('loginPanel').hidden) event.stopPropagation();
    }, true);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(console.error);
    }
    session = readStoredSession();
    if (session && configured()) {
      showAgenda();
      loadAgenda();
      return;
    }
    showLogin(TEXT.welcome);
  }

  return { start, call };
})();
