# Desenho — login próprio e lista de usuários na planilha

Data: 2026-12-07. Situação: aguardando aprovação do usuário. Nada foi construído.

## Por quê

A agenda precisa servir a mais pessoas do escritório, e parte delas usa Gmail pessoal. Hoje cada pessoa autoriza o app a mexer nas planilhas dela (`executeAs: USER_ACCESSING`, escopos `spreadsheets` e `drive.readonly`). Esses escopos são sensíveis para o Google, o que prende o app no modo de teste: cada e-mail é cadastrado à mão no Google Cloud, a autorização vence e, além disso, a planilha tem de ser compartilhada com cada um. O token fica só na memória da página, então a pessoa entra de novo a cada abertura.

O usuário também quer poder abrir o repositório. Isso não depende deste desenho (ver "Abrir o repositório").

## O que o usuário decidiu

- Quem usa: só o escritório; alguns com conta do domínio, alguns com Gmail pessoal.
- Caminho A: os dados continuam na planilha; o login e os papéis passam a ser do app.

## Caminhos considerados

| Caminho | O que é | Por que sim ou não |
|---|---|---|
| **A — planilha + login próprio (escolhido)** | O script roda com a conta do escritório; a pessoa só prova quem é; o papel vem de uma aba "Usuários" | Acaba com o cadastro no Google Cloud e com o login repetido, sem tirar dado real do Drive. Custo: a barreira entre leitor e editor passa a ser o nosso código |
| B — banco de dados (Neon) com API própria | Postgres e uma API pequena; a planilha vira importação e exportação | Mais rápido, mas tira dados reais do Drive (muda a regra inviolável 1), exige hospedagem, backup e dependências novas. Obra grande para o tamanho do problema |
| C — todos com conta do domínio | Tela de consentimento interna e grupo no Drive | Sem código, mas custa uma licença por pessoa e o login repetido continua |

## Objetivos

1. Pessoa nova entra sem ninguém abrir o Google Cloud nem compartilhar a planilha.
2. Quem já entrou continua dentro por 30 dias no mesmo aparelho.
3. Conta do domínio e Gmail pessoal funcionam do mesmo jeito.
4. O histórico continua registrando o e-mail verdadeiro de quem alterou.

## Fora do escopo

Banco de dados; login por senha ou link por e-mail; aviso por e-mail ao administrador; uso sem internet; mais de um escritório; qualquer mudança visual além das telas de login e de usuários.

## O que seria fracasso, mesmo funcionando

- Leitor, pendente ou bloqueado conseguir gravar, ou alguém fora da lista ler qualquer registro.
- Dado real sair do Google Drive.
- Qualquer mudança na contagem ou sinalização de prazos.

## Como funciona

### Papéis

| Papel | Lê | Grava prazos e listas | Gerencia usuários |
|---|---|---|---|
| Leitor | sim | não | não |
| Editor | sim | sim | não |
| Administrador | sim | sim | sim |

### Entrada de uma pessoa nova

1. Ela abre a agenda e toca em "Entrar com Google". O Google pede só nome e e-mail.
2. Se o e-mail não está na lista, o app grava um pedido de acesso e mostra: "Pedido enviado. Aguarde a liberação por um administrador."
3. O administrador vê no topo "Pedidos de acesso (1)", abre a tela de usuários e escolhe Leitor, Editor ou Recusar.
4. Na próxima abertura, a pessoa entra direto.

O administrador também pode cadastrar o e-mail antes, e trocar o papel ou bloquear alguém a qualquer hora. O bloqueio vale na chamada seguinte.

"Recusar" um pedido deixa a linha como Bloqueado, e não a apaga: assim o mesmo e-mail não consegue pedir de novo. Quem foi recusado ou bloqueado vê "Acesso não liberado. Fale com a controladoria." O administrador vê os bloqueados numa terceira seção e pode reativá-los escolhendo um papel. O app não apaga usuário; apagar a linha é feito pelo dono, direto na planilha.

```
Usuários                                        [+ Adicionar]
Pedidos de acesso (1)
  maria@gmail.com     pediu em 07/12/2026   [Leitor] [Editor] [Recusar]
Ativos
  ana@escritorio…     Administrador         [Alterar] [Bloquear]
  joao@gmail.com      Editor                [Alterar] [Bloquear]
Bloqueados
  x@gmail.com         recusado em 01/12/2026               [Reativar]
```

### Aba "Usuários" (na mesma planilha)

Colunas: E-mail, Nome, Papel (Leitor, Editor, Administrador), Situação (Ativo, Pendente, Bloqueado), Pedido em, Decidido por, Decidido em. A aba é criada pelo app na primeira vez, como já acontece com a de histórico.

O primeiro administrador vem da propriedade do script `ADMIN_EMAILS` (lista separada por vírgula). Quem está nela é sempre administrador, mesmo que a aba seja apagada.

### Servidor (Apps Script)

- **Manifesto:** `executeAs: USER_DEPLOYING`, `access: ANYONE_ANONYMOUS`. Escopos: `spreadsheets` e `script.external_request`. Saem `drive.readonly` e `userinfo.email`. Só o dono do script autoriza, uma vez.
- **Entrada única `doPost`:** corpo JSON enviado como `text/plain` (evita a consulta prévia de CORS), no formato `{ method, payload, session }`. Resposta em JSON pelo `ContentService`. Só os métodos de uma lista fixa são aceitos.
- **`apiLogin({ idToken })`:** confere o token do Google em `https://oauth2.googleapis.com/tokeninfo` (por POST): `aud` igual à propriedade `GOOGLE_CLIENT_ID`, emissor do Google, não vencido, emitido há no máximo 10 minutos, `email_verified` verdadeiro. Depois consulta a lista e devolve a sessão, o pedido pendente ou a recusa.
- **Sessão:** texto `base64(dados).assinatura`, com `{ email, exp }` e HMAC-SHA256 feito com a propriedade `SESSION_SECRET`. Vale 30 dias. Trocar o segredo desconecta todo mundo.
- **Toda chamada:** valida a assinatura e o vencimento e relê a aba "Usuários" (sem cache), para o papel e o bloqueio valerem na hora. O resultado tem o mesmo formato de hoje (`email`, `canEdit`, `role`, `permissionLabel`) mais `isAdmin`.
- **`resolveUserAccess` sai.** As funções de leitura e gravação recebem o acesso já resolvido pelo `doPost`; nenhuma consulta `Session` nem `DriveApp`. O e-mail do histórico é o da sessão.
- **Métodos novos, só para administrador:** `apiListUsers` e `apiSetUser` (adicionar, aprovar, trocar papel, bloquear). Um administrador não rebaixa nem bloqueia a si mesmo nem quem está em `ADMIN_EMAILS`.
- **Abuso:** o endereço é público. Sem sessão válida, a resposta é sempre o mesmo erro genérico. No máximo 50 pedidos pendentes e um por e-mail.
- **`doGet`:** deixa de servir a agenda e mostra só um aviso com o endereço da versão instalável.

### Interface (GitHub Pages)

- `pages/access.js`: o botão "Entrar com Google" passa a pedir só a identidade (`google.accounts.id`), chama `apiLogin` e guarda a sessão no `localStorage`. As chamadas vão por `fetch` para o endereço `/exec` do Web App. "Sair" apaga a sessão. Sessão recusada pelo servidor volta à tela de login.
- `pages/build.js`: a configuração passa a ser `clientId` e `apiUrl` (variável `APPS_SCRIPT_WEBAPP_URL` no lugar de `APPS_SCRIPT_DEPLOYMENT_ID`); a lista de escopos sai.
- `pages/login.html`: textos novos (entrar, pedido enviado, acesso bloqueado).
- `src/Index.html`, `src/Styles.html`, `src/AppScript.html`: tela de usuários e o aviso de pedidos, visíveis só para administrador, com os tokens de cor e fonte que já existem. `pages/sw.js` não muda.

### Demonstração local e testes

- `local-demo/gas-runtime.js` ganha a aba "Usuários" com pessoas fictícias, o `doPost`, o `ContentService` e um `tokeninfo` de mentira. O seletor de perfil do demo passa a ter Administrador, Editor e Leitor.
- Testes novos em `tests/run-tests.js`: cada método da API contra cada papel e situação (leitor não grava; pendente e bloqueado não leem; só administrador gerencia), sessão vencida, sessão adulterada, token com `aud` errado, token velho, limite de pedidos, proteção contra o administrador se bloquear.
- `tests/pages.test.js` acompanha a configuração nova.

### Google Cloud (feito pelo usuário, uma vez)

Tela de consentimento "externa", publicada "em produção", só com os escopos de identidade (`openid`, `email`, `profile`), e a origem `https://edwardgruber.github.io` autorizada no ID do cliente. A implantação "Executável da API" e a ligação do projeto do Cloud ao script deixam de ser necessárias.

## O que precisa ser provado antes de construir

São quatro suposições sobre o Google que este desenho usa e que só se confirmam com a conta do escritório. Nenhuma foi testada ainda. É o primeiro passo do plano e trava todos os outros: o agente prepara um script e uma página descartáveis, sem dado real, e o usuário roda o teste (cerca de 20 minutos) com a conta do escritório, um Gmail pessoal e um iPhone:

1. `fetch` de uma página do GitHub Pages para um Web App `/exec` anônimo, com corpo `text/plain`, devolve o JSON (redirecionamento e CORS).
2. Uma conta Gmail pessoal entra pelo botão do Google com o app "em produção" e só escopos de identidade, sem lista de teste e sem tela de app não verificado.
3. O `tokeninfo` responde a uma chamada feita de dentro do Apps Script.
4. O botão do Google funciona na agenda instalada na tela de início do iPhone (o `README.md` ensina a instalar pelo Safari, e o app instalado tem armazenamento separado do navegador), e a sessão continua lá depois de fechar e abrir.

O login só de identidade exige o botão desenhado pelo próprio Google, e não o botão "Entrar com Google" atual do app; a tela de login passa a mostrar esse botão.

Se qualquer uma das quatro falhar, o desenho volta para discussão antes de qualquer código.

## Virada sem parada

O servidor novo entra como uma implantação nova do Web App, com endereço `/exec` próprio. As implantações antigas continuam na versão antiga do script, então quem usa a agenda hoje não é interrompido. A ordem, toda feita pelo usuário quando ele pedir a publicação:

1. Criar as propriedades `ADMIN_EMAILS`, `GOOGLE_CLIENT_ID` e `SESSION_SECRET`.
2. Publicar a implantação nova e gravar o endereço dela na variável `APPS_SCRIPT_WEBAPP_URL` do GitHub.
3. Entrar como administrador e cadastrar quem já usa a agenda (pela tela de usuários ou digitando as linhas na aba). Não há importação automática da lista de compartilhamento, que exigiria o escopo do Drive que este desenho retira.
4. Publicar a interface nova no GitHub Pages e avisar a equipe do endereço.
5. Arquivar as implantações antigas e tirar o compartilhamento individual da planilha.

## Riscos aceitos

- **A barreira de permissão passa a ser do app.** Hoje o Google impede o leitor de gravar; depois, é o `doPost`. Por isso os testes de papel são parte obrigatória da entrega.
- **Quem ainda tiver a planilha compartilhada entra por fora do app,** como hoje. Recomendação: tirar o compartilhamento individual e proteger as abas "Usuários" e de histórico para o dono.
- **A sessão fica no `localStorage`.** Um script malicioso na página poderia lê-la; a proteção é o cuidado com o DOM que o projeto já tem, e o bloqueio pelo administrador. Achado da revisão da Tarefa 5, em 2026-12-08, **aceito pelo usuário em 2026-12-08** ("aceitar risco"), com a regra de não publicar outro site do Pages com scripts de fora na mesma conta: o `localStorage` é por origem, e todo site do GitHub Pages da mesma conta (`edwardgruber.github.io/<outro-repositório>/`) tem a mesma origem, então outro site da conta com código de terceiros também leria a sessão. O `README.md` manda não publicar outro site assim nessa conta; a alternativa é um domínio próprio para a agenda.
- **Cota de chamadas externas no login.** Achado da revisão final, em 2026-12-08, **aceito pelo usuário em 2026-12-08** ("aceitar risco"): cada tentativa de login faz uma chamada ao `tokeninfo` do Google pelo `UrlFetchApp`, que gasta a cota diária de chamadas externas da conta dona do script. Uma enxurrada de tentativas falsas poderia esgotar essa cota e bloquear os logins novos naquele dia (quem já tem sessão continua usando a agenda). Token malformado (que não seja três partes base64url separadas por ponto, ou com mais de 4.096 caracteres) é recusado antes da chamada.
- **Todas as chamadas usam a cota da conta dona do script** (30 execuções ao mesmo tempo). Folgado para um escritório.
- **A lentidão do Apps Script continua,** com uma leitura de aba a mais por chamada.

## Regras e documentos que mudam junto

- `CLAUDE.md`: o parágrafo "Domínio" (a permissão deixa de vir do compartilhamento da planilha) e a lista de propriedades do script.
- `README.md`: publicação (variáveis, manifesto, Google Cloud), entrada de pessoas, papéis e a tela de usuários.

## Abrir o repositório

Independe deste desenho e é ação do usuário (regra 3). Antes: conferir que `sample-data/agenda-controladoria-exemplo.csv` e `sample-data/mock-records.js` são mesmo fictícios. O histórico do git (9 commits) não tem outro arquivo de dados, ID de planilha nem ID de cliente Google. Depois de aberto, o GitHub Pages pode ser ligado no plano gratuito.

## Escolhas do agente (o usuário pode trocar)

1. Três papéis, com Administrador separado de Editor.
2. Pedido de acesso pela própria pessoa, com aprovação do administrador, em vez de só cadastro prévio.
3. Sessão de 30 dias.
4. A lista de usuários fica numa aba da planilha, e não nas propriedades do script.
5. A versão hospedada pelo Google (`doGet`) deixa de servir a agenda; a interface passa a ser só a do GitHub Pages.
6. Sem aviso por e-mail ao administrador nesta versão.
7. Recusar um pedido bloqueia o e-mail em vez de apagar a linha; bloqueado pode ser reativado; o app não apaga usuário.
8. Quem já usa a agenda é cadastrado à mão pelo administrador antes da virada, sem importação automática.
9. O servidor novo entra em implantação paralela, sem derrubar a atual.

## O que fica para quem construir

Nomes internos das funções, a divisão em arquivos `.gs` (um arquivo novo para acesso e sessão é o esperado), o formato exato dos erros e a ordem dos passos do plano.
