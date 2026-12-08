# Hub Mariane S. Volpato — Agenda de prazos

Aplicação web em **Google Apps Script + HTML/CSS/JavaScript** conectada ao **Google Planilhas**, organizada para desenvolvimento local com **clasp** e **Git**.

- **Código e exemplos fictícios** ficam neste repositório (sem dados reais e sem credenciais).
- **Dados reais** ficam exclusivamente no Google Drive do escritório.
- **Execução hospedada no Google** com a conta do escritório (`USER_DEPLOYING`), funcionando com o computador desligado. A planilha não é compartilhada com cada integrante: o papel de cada pessoa (Leitor, Editor ou Administrador) vem da aba **Usuários** da própria planilha e é conferido pelo servidor a cada chamada.

---

## Uso pelo escritório

A versão instalável usa o GitHub Pages para a interface e o App da Web do Apps Script como servidor. A conta Google de cada integrante serve só para provar quem é a pessoa: quem consulta e grava a planilha é o script, com a conta do escritório, e o papel de cada um vem da aba **Usuários**.

### Publicar a versão instalável

1. Prepare a planilha conforme a seção 2. Envie o código de `src/` ao Apps Script e configure as propriedades da seção 3, passos A a C.
2. No Google Cloud, use um projeto padrão do escritório. Configure a tela de consentimento OAuth como **externa**, só com os escopos de identidade (`openid`, `email`, `profile`), e publique-a **em produção**: assim qualquer conta Google, do domínio ou Gmail pessoal, consegue entrar sem cadastro de usuários de teste. Em **Branding**, a página inicial do app é o site, `https://edwardgruber.github.io/agenda-prazos-controladoria/`, e o link da política de privacidade é `https://edwardgruber.github.io/agenda-prazos-controladoria/privacidade.html` (a página pública de `pages/privacidade.html`, sem login, com link no rodapé da tela de login). Os escopos de `src/appsscript.json` são autorizados uma única vez pelo dono do script, e não por cada integrante. A implantação **Executável da API** e a ligação do projeto do Cloud ao Apps Script deixaram de ser necessárias.
3. Crie um **ID do cliente OAuth** do tipo **Aplicativo da Web**. Em origens JavaScript autorizadas, inclua `https://edwardgruber.github.io`. Para testar localmente, inclua também `http://localhost:8080`. O mesmo ID vai na propriedade `GOOGLE_CLIENT_ID` do script (passo C da seção 3) e na variável do GitHub (passo 5).
4. No Apps Script, publique o servidor como uma **nova implantação** do **App da Web**, conforme o passo D da seção 3, e copie o endereço `.../exec`.
5. No repositório GitHub, em **Settings → Secrets and variables → Actions → Variables**, crie `GOOGLE_CLIENT_ID` (o ID do cliente do passo 3) e `APPS_SCRIPT_WEBAPP_URL` (o endereço do passo 4, que começa com `https://script.google.com/macros/s/` e termina com `/exec`; o build no GitHub falha se faltar uma delas ou se o endereço não tiver esse formato; se o Apps Script mostrar o endereço com `/a/macros/<domínio>/`, grave a forma sem o domínio, `https://script.google.com/macros/s/<ID>/exec`). A antiga variável `APPS_SCRIPT_DEPLOYMENT_ID` deixou de ser usada e pode ser apagada depois da virada, não antes. Esses dois valores fazem parte da interface pública. O ID da planilha e o `SESSION_SECRET` ficam só nas propriedades do Apps Script.
6. Em **Settings → Pages → Source**, selecione **GitHub Actions**. Envie as mudanças para `main` ou execute **Publicar agenda no GitHub Pages** na aba Actions. O fluxo testa o projeto e publica apenas o conteúdo gerado em `dist/`. Para atualizar o servidor depois, veja "Atualizar o servidor depois da virada".
7. Abra `https://edwardgruber.github.io/agenda-prazos-controladoria/`, entre pelo botão do Google e confira a agenda com um editor e um leitor. No Android ou computador, use o comando de instalação do navegador. No iPhone, abra no Safari e escolha **Compartilhar → Adicionar à Tela de Início**.

A consulta e a gravação precisam de internet. A sessão dura 30 dias e fica guardada no navegador do aparelho; os registros ficam só na memória da página. No iPhone, a agenda instalada na Tela de Início guarda a sessão separada do Safari, então se entra uma vez em cada um. O botão **Sair** apaga a sessão do aparelho; use-o ao terminar num computador compartilhado. Se o servidor recusar a sessão (vencida, pessoa bloqueada ou de novo pendente), a agenda volta à tela de login com o aviso correspondente. Se o navegador não deixar guardar dados, a sessão vale só enquanto a página estiver aberta.

**Cuidado com outros sites na mesma conta do GitHub.** O navegador guarda a sessão por endereço de origem, e todos os sites do GitHub Pages desta conta (`https://edwardgruber.github.io/<outro-repositório>/`) têm a mesma origem. Um site desses com código de terceiros conseguiria ler a sessão da agenda. Enquanto a agenda estiver nesse endereço, não publique outro site do Pages nesta conta com scripts de fora, e apague os de teste. A saída definitiva, se for preciso, é dar à agenda um domínio próprio. O escritório aceitou esse risco em 2026-12-08, com essa regra.

**Cota de chamadas ao Google no login.** Cada tentativa de entrar faz uma chamada do servidor ao Google para conferir o token, e essas chamadas gastam a cota diária de chamadas externas da conta dona do script. Uma enxurrada de tentativas falsas poderia esgotar a cota e impedir novas entradas naquele dia; quem já está com a sessão aberta continua usando a agenda normalmente. Token sem a forma de um token do Google (três partes separadas por ponto, até 4.096 caracteres) é recusado antes da chamada e não gasta cota. O escritório aceitou esse risco em 2026-12-08.

Para conferir a versão estática local, execute `npm run build:pages` e `python -m http.server 8080 --bind 127.0.0.1 --directory dist`. Acesse `http://localhost:8080`. Sem as variáveis, a tela de login mostra só o aviso de configuração, sem o botão do Google. Para entrar de verdade, defina `GOOGLE_CLIENT_ID` e `APPS_SCRIPT_WEBAPP_URL` no ambiente antes do build. Para explorar com dados fictícios, use `npm start` conforme a seção 1.

### Virada para o login próprio, sem parada

Vale para quem já usa a agenda no modelo antigo (cada pessoa com a planilha compartilhada e a interface chamando a implantação **Executável da API**). O servidor novo entra como uma **implantação nova** do App da Web, com endereço `/exec` próprio, e **não** como nova versão de uma implantação antiga: as implantações antigas continuam presas à versão antiga do script, então quem usa a agenda não é interrompido. Faça na ordem:

1. Envie o código novo de `src/` ao Apps Script (`npm run clasp:push`) e crie as propriedades `ADMIN_EMAILS`, `GOOGLE_CLIENT_ID` e `SESSION_SECRET` (passo C da seção 3). Não mexa nas implantações existentes.
2. Publique a implantação nova em **Implantar → Nova implantação → App da Web** (passo D da seção 3); nunca por **Gerenciar implantações → Editar** numa implantação antiga. Grave o endereço `.../exec` dela na variável `APPS_SCRIPT_WEBAPP_URL` do GitHub e confira que a variável `GOOGLE_CLIENT_ID` tem o mesmo ID do cliente da propriedade do script.
3. Cadastre quem já usa a agenda, antes de trocar a interface. Enquanto a tela de consentimento estiver em teste, só entra quem está na lista de usuários de teste do Google Cloud, como hoje. Entre como administrador numa cópia local da versão instalável (as duas variáveis no ambiente, `npm run build:pages` e `http://localhost:8080`, com essa origem autorizada no ID do cliente) e use a tela de usuários, ou digite as linhas direto na planilha, numa aba **Usuários** com o cabeçalho exato `E-mail | Nome | Papel | Situação | Pedido em | Decidido por | Decidido em` (Papel `Leitor` ou `Editor`, Situação `Ativo`). Não há importação automática da lista de compartilhamento da planilha. Use essa cópia local como ensaio com a planilha real e confira, antes de seguir:
   - o primeiro pedido de acesso (uma conta de teste fora da lista) cria a aba **Usuários** com o cabeçalho certo e uma linha Pendente;
   - uma conta do Google cujo nome comece com `=` fica gravada como texto na coluna Nome, e não vira fórmula;
   - aprovar o pedido libera a entrada na chamada seguinte, e bloquear a pessoa a tira da agenda na chamada seguinte;
   - uma gravação feita pelo app aparece na aba **Histórico da Agenda** com o e-mail de quem gravou.
4. Publique a interface nova no GitHub Pages (passo 6 acima). Na mesma hora, deixe a tela de consentimento do Google Cloud só com os escopos de identidade e publique-a em produção (passo 2 acima); até aqui, a interface antiga ainda pedia os escopos da planilha. Avise a equipe do endereço.
5. Arquive as implantações antigas em **Implantar → Gerenciar implantações**, inclusive a **Executável da API**, e tire o compartilhamento individual da planilha (ver seção 2).

### Atualizar o servidor depois da virada

O manifesto declara o serviço avançado Sheets v4, que roda com a conta do dono do script. Atualize o projeto Apps Script com os arquivos de `src/` e confira as propriedades do passo C da seção 3. Depois, em **Implantar → Gerenciar implantações**, edite a implantação do **App da Web criada na virada** (a que está em `APPS_SCRIPT_WEBAPP_URL`) e selecione **Nova versão → Implantar**: o endereço `.../exec` continua o mesmo, e a variável do GitHub não muda. Se preferir uma implantação nova, troque `APPS_SCRIPT_WEBAPP_URL` pelo endereço novo e publique a interface de novo. Publique a interface pelo fluxo GitHub Pages quando ela mudar. A planilha atual e os IDs existentes podem ser usados diretamente.

### Como usar a agenda

- **Hoje** mostra a pauta da data consultada, em fichas agrupadas: pendentes de conferência, fatais no dia e juntadas no dia, nessa ordem. As setas e o calendário da barra do topo trocam a data; quando a data não é hoje, aparece **Voltar para hoje**.
- **Agenda** mostra a carteira inteira, com as mesmas fichas e o grupo **Demais prazos**.
- **Painel** reúne os gráficos, em barras simples, com o dia da data consultada em dourado. Clicar num responsável, numa prioridade, num tribunal ou no Protocolado aplica o filtro e abre a Agenda; clicar num dia da linha do tempo (ou chegar a ele com Tab e apertar Enter) muda a data consultada e abre Hoje. O ranking da equipe marca quem tem **Mais prazos**.
- Os **contadores em anel** (pendentes, fatais e juntadas) mostram quanto cada grupo representa da pauta do dia. Clicar num contador mostra só aquele grupo; clicar de novo desfaz.
- **Filtrar esta lista** procura pelo número do processo (com ou sem pontuação) ou pelo cliente. O botão **Filtros** abre os filtros por responsável, tribunal, priorização, tipo e Protocolado; os filtros ativos aparecem como etiquetas que se removem com um clique. Os filtros só valem na sua tela.
- A **busca rápida** abre com Ctrl+K (Cmd+K no Mac), com a tecla "/" ou pelo botão **Buscar**. Ela procura em toda a carteira já carregada, sem consultar a planilha de novo, e mostra até 8 prazos (se houver mais, oferece abrir a Agenda já filtrada). As setas escolhem, Enter abre o prazo e Esc fecha. Também tem atalhos para Hoje, Agenda, Painel, Novo prazo (para quem edita) e Atualizar.
- O nome do cliente abre o detalhe do prazo. Na ficha, o botão Protocolado grava com um clique e "Próximos passos" pode ser escrito ali mesmo, com revisão antes de gravar (para quem edita).
- O rodapé da barra lateral mostra o acesso (Somente leitura, Edição ou Administração), a hora da última consulta ("Consultado às 15:05"), Gerenciar listas, Inicializar IDs estáveis, **Usuários** (só para administradores) e Sair. No celular, a barra do rodapé traz Hoje, Agenda, Painel e **Mais**, que abre essas opções.
- **Usuários** só existe para quem é administrador: para leitores e editores, o botão e a tela nem aparecem na página. Quando há pedidos aguardando, o botão mostra **Pedidos de acesso (N)**; o número é o da última consulta e se refaz a cada ação na tela. No celular, o mesmo número aparece num selo dourado no **Mais**, sem precisar abri-lo (o leitor de tela ouve "Mais, 1 pedido de acesso aguardando"); o selo também só existe para administradores. A tela tem três seções, e as ações de cada pessoa são botões discretos só com ícone (o nome aparece ao passar o mouse e é lido pelo leitor de tela). Nenhum ícone grava no primeiro clique: cada um abre um passo por extenso na própria linha.
  - **Pedidos de acesso**: **Aprovar pedido de acesso** (pessoa com sinal de certo) pede o papel, Leitor ou Editor (começa em Leitor), e libera a entrada na hora; **Recusar pedido de acesso** (pessoa com um x) pede confirmação e deixa o e-mail como bloqueado, e a pessoa vê "Acesso não liberado. Fale com a controladoria." e não consegue pedir de novo.
  - **Ativos**: **Alterar papel** (lápis) troca entre Leitor, Editor e Administrador; **Bloquear acesso** (cadeado fechado) pede confirmação, e a pessoa perde o acesso na próxima consulta ou gravação.
  - **Bloqueados**: **Reativar acesso** (cadeado aberto) devolve o acesso com o papel escolhido (a tela sugere o que a pessoa tinha).
  - No alto, **Adicionar** cadastra um e-mail já ativo, com o papel escolhido (começa em Leitor), para a pessoa entrar sem pedir. Se o servidor recusar (e-mail inválido ou já na lista), a mensagem aparece no rodapé da tela.
  - Dar o papel de **Administrador** a alguém (no Adicionar, no Alterar papel ou no Reativar) pede confirmação antes de gravar, porque o administrador administra os usuários. A pergunta abre com o foco em **Voltar**, para que um Enter repetido nunca confirme.
  - A sua própria linha e a dos administradores fixos (`ADMIN_EMAILS`) aparecem sem botões, com o motivo escrito. Esc fecha a tela ou, numa confirmação ou na escolha do papel, só volta um passo (da confirmação de Administrador, volta à escolha do papel). O navegador não deixa a página segurar dois Esc seguidos sem um clique ou tecla no meio: o segundo fecha a tela, sem gravar nada. O app não apaga ninguém (ver "Papéis e pedido de acesso").
- O app não recarrega sozinho: **Atualizar** consulta a planilha de novo. A linha dourada no alto da tela aparece enquanto o app conversa com a planilha.

## Estrutura do projeto

```text
agenda-prazos-controladoria/
├── src/                                   # Código enviado ao Google Apps Script (rootDir do clasp)
│   ├── appsscript.json                    # Manifesto (America/Sao_Paulo, executeAs: USER_DEPLOYING, acesso anônimo)
│   ├── Config.gs                          # Leitura de ScriptProperties (SPREADSHEET_ID, SHEET_NAME) e mapa A..P
│   ├── Domain.gs                          # Regras de datas BR, processo, visão diária e controle de conflito
│   ├── SheetRepository.gs                 # Acesso ao Google Planilhas, acesso da chamada, ID estável (Q) e gravação seletiva
│   ├── Management.gs                      # Histórico da Agenda, listas gerenciadas e cadastro de processos
│   ├── Access.gs                          # Sessão assinada (SESSION_SECRET) e conferência do login do Google
│   ├── Users.gs                           # Aba Usuários: papéis, pedidos de acesso e ações do administrador
│   ├── Code.gs                            # Entrada única doPost (sessão e papel por método) e aviso do doGet
│   ├── Index.html                         # Interface desktop de consulta, filtros e edição
│   ├── Styles.html                        # Estilos das fichas, selos, gaveta, busca rápida e banner de demonstração
│   └── AppScript.html                     # Lógica de interface, filtros locais e confirmação antes de gravar
├── pages/                                 # Versão instalável (GitHub Pages): build.js (monta dist/), login, service worker, manifesto, ícones e a política de privacidade pública (privacidade.html)
├── local-demo/
│   ├── gas-runtime.js                     # Simulador fiel do runtime Apps Script para testes e demo local
│   └── server.js                          # Servidor HTTP local com dados fictícios e banner visível
├── sample-data/
│   ├── agenda-controladoria-exemplo.csv   # Planilha fictícia (colunas A a P) pronta para importar no Google Planilhas
│   └── mock-records.js                    # Massa fictícia de direito bancário usada no demo e nos testes
├── tests/
│   ├── run-tests.js                       # Testes automatizados ponta a ponta
│   ├── pages.test.js                      # Teste da versão instalável (GitHub Pages)
│   ├── interface.test.js                  # Testes da interface: funções da tela, CSS e marcação
│   ├── front-loader.js                    # Lê src/ e extrai funções do AppScript.html para os testes
│   └── fixtures/protected-front-functions.json  # Impressão digital das funções de prazo, que não podem mudar sem o usuário
├── conserto/                              # Pontes da revisão por três modelos (Gemini via agy, GPT via Codex CLI)
├── .claude/agents/                        # Agentes do conserto (revisor, revisor-gemini, revisor-gpt, consertador) e o arquiteto do front-end
├── .claude/skills/                        # Skills de front-end do arquiteto (três do projeto e cinco de fora, com ORIGEM.md)
├── CLAUDE.md                              # Regras para os agentes e as operações (conserto e arquiteto)
├── .clasp.json.example                    # Modelo de configuração do clasp (nunca versionar .clasp.json real)
├── .claspignore                           # Restringe o push do clasp à pasta src/
└── .gitignore                             # Bloqueia credenciais, .clasp.json e arquivos .xlsx
```

---

## 1. Rodar Localmente (Modo Demonstração + Testes)

Requisito: **Node.js 18+** (sem necessidade de instalar dependências para rodar o demo ou os testes).

```bash
# 1. Executar todos os testes automatizados
npm test

# 2. Subir o modo de demonstração local
npm start
```

Abra **`http://127.0.0.1:3000`** no navegador.

A barra superior laranja (**MODO DEMONSTRAÇÃO LOCAL**) deixa explícito que a tela usa dados fictícios em memória e oferece controles rápidos para testar antes de conectar a conta do escritório:
- Alternar perfil simulado entre **Administrador (Gestão de usuários)**, **Editor (Controladoria)** e **Somente leitura (Consulta)**. O demo abre com um pedido de acesso fictício (Maria Exemplo), para testar a tela **Usuários** como administrador;
- **Reordenar planilha** (simula ordenação feita por um colega enquanto você está com um registro aberto);
- **Simular edição de colega** (força conflito de edição simultânea para testar o aviso e o recarregamento);
- **Resetar demo** para restaurar os dados fictícios iniciais.

---

## 2. Preparar a Planilha de Trabalho no Google Drive

1. Converta a planilha `.xlsx` atual para o formato nativo **Google Planilhas**:
   - Abra o arquivo no Google Planilhas e clique em **Arquivo → Salvar como Planilhas Google** (recomendado começar primeiro com uma **cópia de trabalho** ou importar `sample-data/agenda-controladoria-exemplo.csv` para homologação).
2. Confira se a aba de origem tem os cabeçalhos na linha 1 nas colunas **A a P**:
   `3 | Tribunal | Fim do Prazo | Prazo limite para juntada | Número do Processo | Cliente | Próximos passos | Priorização | Tipo | Última atualização | Data fatal | Data da juntada | Observação | Protocolado | Responsavel | Observação`
3. Mantenha a coluna **E (`Número do Processo`)** formatada como **Texto simples** para preservar zeros à esquerda.
4. Não é preciso compartilhar a planilha com a equipe: o app grava com a conta do escritório e o papel de cada pessoa fica na aba **Usuários** (ver "Papéis e pedido de acesso", na seção 3). Recomenda-se tirar o compartilhamento individual e proteger as abas **Usuários** e **Histórico da Agenda** para o dono, porque quem tem a planilha compartilhada entra por fora do app.
5. Anote o **ID da planilha** (trecho entre `/d/` e `/edit` na URL do Google Planilhas) e o **nome exato da aba** (ex.: `Prazos`).

---

## 3. Publicar na Infraestrutura do Google (clasp + Web App)

> Execute esta etapa na conta Google do escritório (o arquivo `.clasp.json` e o login do clasp ficam fora do Git).

### Passo A — Instalar dependências de deploy e autenticar no clasp

```bash
npm install
npm run clasp:login
```

Ative a **API do Google Apps Script** na conta Google em: `https://script.google.com/home/usersettings`.

### Passo B — Criar/vincular o projeto Apps Script e enviar o código

Opção 1 (criar novo projeto standalone via clasp):
```bash
npx @google/clasp create --type webapp --title "Agenda Prazos Controladoria" --rootDir src
npm run clasp:push
```

Opção 2 (vincular a um projeto já criado):
1. Copie `.clasp.json.example` para `.clasp.json` e preencha o `scriptId` real.
2. Execute `npm run clasp:push`.

### Passo C — Configurar a planilha e inicializar IDs estáveis (uma única vez)

1. Abra o editor do Apps Script (`npm run clasp:open`).
2. Vá em **Configurações do projeto (ícone de engrenagem) → Propriedades do script** e adicione:
   - `SPREADSHEET_ID` = `<ID da cópia de trabalho no Google Planilhas>`
   - `SHEET_NAME` = `<Nome exato da aba de origem>`
   - `TIMEZONE` = `America/Sao_Paulo`
   - `ADMIN_EMAILS` = `<e-mails dos administradores fixos, separados por vírgula>` (são sempre administradores, mesmo que a aba **Usuários** seja apagada)
   - `GOOGLE_CLIENT_ID` = `<ID do cliente OAuth do login>` (o servidor só aceita o login do Google emitido para esse cliente)
   - `SESSION_SECRET` = `<texto aleatório de 32 caracteres ou mais>` (assina as sessões de 30 dias; trocá-lo desconecta todo mundo; nunca vai para o Git)
   - `PAGES_URL` = `<endereço da versão instalável>` (opcional; aparece no aviso de quem abrir o endereço do Apps Script no navegador)
3. Depois da publicação, entre na agenda como administrador e use o botão **Inicializar IDs estáveis** para criar a coluna técnica **`ID_CONTROLE_APP`** ao final da planilha (coluna Q) para todas as linhas preenchidas, sem tocar nas colunas A a P nem na `Última atualização`.

### Passo D — Publicar o servidor (App da Web)

1. No editor do Apps Script, clique em **Implantar → Nova implantação**.
2. Em **Selecionar tipo**, escolha **App da Web**.
3. Configure exatamente (é o que `src/appsscript.json` declara):
   - **Executar como:** `Eu` (`USER_DEPLOYING`), a conta do escritório, que autoriza os escopos uma única vez;
   - **Quem pode acessar:** `Qualquer pessoa` (`ANYONE_ANONYMOUS`).
4. Clique em **Implantar** e copie a **URL do App da Web (`.../exec`)**.
5. Esse endereço é o servidor da versão instalável, e não uma interface: toda chamada entra por `doPost`, com a sessão assinada, e só os métodos de uma lista fixa são aceitos. Sem sessão válida, a resposta é sempre o mesmo erro genérico. Aberto no navegador, o endereço mostra apenas um texto simples, sem página da agenda: "A Agenda de Prazos mudou de endereço." e, se `PAGES_URL` estiver definida, o endereço da versão instalável na linha seguinte.

### Papéis e pedido de acesso

| Papel | Lê | Grava prazos e listas | Gerencia usuários |
|---|---|---|---|
| Leitor | sim | não | não |
| Editor | sim | sim | não |
| Administrador | sim | sim | sim |

- A aba **Usuários** (E-mail, Nome, Papel, Situação, Pedido em, Decidido por, Decidido em) é criada pelo app no primeiro pedido de acesso. Quem está em `ADMIN_EMAILS` é sempre administrador.
- Quem entra com o Google e não está na lista vira um pedido de acesso e vê "Pedido enviado. Aguarde a liberação por um administrador." Há no máximo 50 pedidos pendentes e um por e-mail.
- Com a fila de 50 pedidos pendentes cheia, quem entra pela primeira vez vê "Há muitos pedidos de acesso aguardando. Tente mais tarde ou fale com a controladoria." até um administrador aprovar ou recusar pedidos; o **Adicionar** da tela Usuários continua funcionando.
- O administrador aprova como Leitor ou Editor, recusa, troca o papel, bloqueia ou reativa, pela tela **Usuários** (ver "Como usar a agenda"); dar o papel de Administrador pede confirmação. Recusar deixa a linha como Bloqueado (o e-mail não pede de novo), e quem está bloqueado vê "Acesso não liberado. Fale com a controladoria." O administrador não altera o próprio acesso nem o dos administradores fixos. O app não apaga usuário: apagar a linha é feito pelo dono, direto na planilha.
- O papel e o bloqueio valem na chamada seguinte: a aba é relida a cada chamada. O histórico grava o e-mail da sessão.

---

## Regras de Segurança e Integridade Implementadas

- **Pendentes de conferência:** registros com `Data fatal` anterior à data consultada e `Protocolado = Não` ou em branco são sinalizados como *Pendente de conferência* — a passagem da data, sozinha, não é tratada como perda de prazo.
- **Cadastro incompleto:** linhas sem número do processo ou sem cliente continuam na agenda com o aviso *Cadastro incompleto*, para que nenhum prazo suma da tela; elas ficam fora dos gráficos.
- Editores podem cadastrar processos, editar os campos de identificação e as quatro datas e escrever na coluna Próximos passos. O botão Gerenciar listas permite adicionar ou excluir responsáveis e prioridades. A exclusão preserva os valores dos registros anteriores.
- A partir desta versão, cada criação e edição feita pelo app grava data, e-mail da sessão, ação e campos modificados na aba **Histórico da Agenda**, criada automaticamente na primeira gravação. O histórico também aparece no detalhe do processo. Os dados e o evento são gravados juntos usando uma atualização em lote do Google Sheets.
- **Identificador estável (`ID_CONTROLE_APP`):** suporta múltiplos prazos do mesmo processo e reordenações da planilha sem gravar na linha errada.
- **Controle de concorrência:** utiliza `LockService` e verificação de versão do registro antes de gravar; se outro colega alterou a linha, o salvamento é interrompido com alerta de conflito e botão para recarregar os dados atuais.
- **Barreira de papel no servidor:** como o script grava com a conta do escritório, quem impede o leitor de gravar e quem está fora da lista de ler é o próprio servidor (`src/Code.gs`): cada método tem o papel mínimo exigido, conferido antes de qualquer leitura da agenda. Os testes cobrem cada método sem sessão válida e contra leitor, editor e administrador; a recusa a quem está bloqueado é testada no login e na leitura da agenda, e a de quem está pendente, no login (no servidor, essa conferência é uma só, antes de qualquer método).
- **Segurança de credenciais:** `.clasp.json`, `.clasprc.json`, `.env*` e arquivos `.xlsx` estão bloqueados no `.gitignore`.
- **Dias úteis até a data fatal:** abaixo da data fatal, a ficha mostra quantos dias úteis faltam a partir da data consultada (só para prazos ainda não protocolados) e avisa quando a data fatal cai em sábado, domingo ou feriado nacional. Entram os feriados nacionais fixos, o Carnaval (segunda e terça), a Sexta-feira Santa e o Corpus Christi, calculados pela data da Páscoa. **Feriados estaduais e municipais e o recesso forense não entram**: a contagem é uma referência e não substitui a conferência do prazo.
- **Conferência do número CNJ:** quando o número do processo tem 20 dígitos, o app confere o dígito verificador (Resolução CNJ 65/2008). Se não conferir, a ficha mostra "Confira o nº CNJ". No formulário, um número válido mostra o tribunal identificado pelos segmentos J.TR, com botões para formatar o número e preencher o tribunal. Esses avisos nunca impedem o salvamento, e números em formato atípico não são conferidos.
- **Avisos de erro, teclado e movimento:** os avisos de erro ficam na tela até a pessoa clicar em **Fechar** (os de confirmação somem sozinhos). O detalhe do processo abre com o foco no título; Tab e Shift+Tab circulam só dentro dele, Esc fecha e o foco volta ao botão que o abriu (ou à lista, se o prazo saiu dela depois de salvar). A busca rápida, os filtros, a tela Usuários e o "Mais" do celular também fecham com Esc e devolvem o foco. Quem só lê vê no detalhe os mesmos campos, como texto. Com "reduzir movimento" ligado no sistema, nada anima e a tela não rola suavemente.
