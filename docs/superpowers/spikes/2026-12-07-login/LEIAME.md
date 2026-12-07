# Prova das quatro suposições do login próprio

Teste descartável, de uns 20 minutos, feito por você com a conta do escritório. Não usa a planilha nem dado real. Serve para confirmar o que o desenho (`docs/superpowers/specs/2026-12-07-login-proprio-design.md`) supõe sobre o Google antes de qualquer código.

Os nomes dos menus do Google podem estar um pouco diferentes na sua tela; o que importa é a opção escolhida.

## Você vai precisar de

- a conta Google do escritório (dona do script);
- uma conta Gmail pessoal, de alguém da equipe ou sua;
- um iPhone.

## Parte 1 — o script (5 minutos)

1. Abra `script.new` no navegador, logado com a conta do escritório. É um script solto, sem planilha.
2. Apague o conteúdo e cole o `prova.gs` desta pasta.
3. Em **Configurações do projeto**, marque "Mostrar o arquivo de manifesto appsscript.json". Abra o `appsscript.json` no editor e substitua pelo desta pasta.
4. Escolha a função `autorizar`, clique em **Executar** e aceite a autorização.
5. **Implantar → Nova implantação → App da Web**. Executar como: **Eu**. Quem pode acessar: **Qualquer pessoa**. Copie o endereço que termina em `/exec`.

## Parte 2 — a página (5 minutos)

1. No GitHub, crie um repositório **público** descartável (por exemplo, `prova-login`). Ele não tem nada do escritório.
2. Envie para ele o `index.html` e o `manifest.webmanifest` desta pasta.
3. Em **Settings → Pages**, publique a partir da branch `main`, pasta raiz. O endereço fica `https://edwardgruber.github.io/prova-login/`.

## Parte 3 — o Google Cloud (5 minutos)

1. No Google Cloud, no projeto do escritório, abra a parte de autenticação (**Google Auth Platform** ou **APIs e serviços → Tela de permissão OAuth**).
2. Público: **Externo**. Escopos: só os de identidade (`openid`, `email`, `profile`); não adicione nenhum outro.
3. Status de publicação: **Em produção** ("Publicar app"). Anote se o Google pedir verificação nesta hora.
4. Em **Clientes** (ou **Credenciais**), crie um **ID do cliente OAuth** do tipo **Aplicativo da Web**. Em "Origens JavaScript autorizadas", ponha `https://edwardgruber.github.io`. Copie o ID do cliente (termina em `apps.googleusercontent.com`).

Este ID do cliente poderá ser reaproveitado na agenda de verdade.

## Parte 4 — as quatro conferências

Abra `https://edwardgruber.github.io/prova-login/`, cole o ID do cliente e o endereço `/exec` e toque em "Guardar e mostrar o botão do Google".

| # | O que fazer | Passou se |
|---|---|---|
| 1 | No computador, entrar pelo botão do Google com qualquer conta | O quadro "Resultado" mostra um JSON com `"ok": true` |
| 2 | Numa janela anônima, entrar com o **Gmail pessoal**, que não está em nenhuma lista de teste | Entra sem aviso de "app não verificado" e sem erro de acesso bloqueado, e o Google pede só nome e e-mail |
| 3 | Olhar o JSON da conferência 1 | `"status": 200`, `"email_verified": "true"`, o `email` é o da conta usada e o `aud` é igual ao ID do cliente |
| 4 | No iPhone, abrir a página no Safari, **Compartilhar → Adicionar à Tela de Início**, abrir pelo ícone, preencher os dois campos e entrar pelo botão do Google. Depois fechar o app por completo e abrir de novo pelo ícone | O login termina dentro do app instalado, "Modo instalado" mostra `sim`, e depois de reabrir o quadro "O que ficou guardado" ainda mostra o `ultimoLogin` |

## O que me dizer

Para cada conferência: passou ou não passou. Se não passou, o texto que apareceu no quadro "Resultado" ou na tela do Google (sem senha e sem token).

## Depois

Apague o repositório `prova-login`, arquive a implantação do script e apague o script. O ID do cliente pode ficar.
