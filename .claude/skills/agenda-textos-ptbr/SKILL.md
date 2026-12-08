---
name: agenda-textos-ptbr
description: "Padrão dos textos da interface da Agenda de Prazos em português do Brasil: glossário fixo, tom, maiúsculas, datas, plural, mensagens de erro, estados vazios e confirmações, e quais textos sinalizam prazo e só mudam com o usuário. Use ao escrever, revisar ou mudar qualquer texto visível ou acessível (rótulos, avisos, aria-label, title) do front-end."
---

# Textos da interface em pt-BR

Quem lê é a equipe da controladoria jurídica de um escritório de direito bancário. O texto é formal e simples, sem gíria, sem ponto de exclamação e sem jargão de informática.

Estas regras valem para texto novo. Texto que já existe só muda se o pedido incluir essa mudança; numa auditoria, aponte a diferença como proposta.

## Glossário fixo

Use sempre estes termos, com esta grafia, e nunca sinônimos:

| Termo | Não usar |
| --- | --- |
| prazo | tarefa, compromisso |
| data fatal | vencimento, deadline, data limite |
| dias úteis | dias corridos (quando a contagem é em úteis) |
| protocolado | enviado, entregue, concluído |
| pendente de conferência | atrasado, vencido, em atraso |
| responsável | dono, encarregado |
| tribunal | foro, vara (quando o dado é o tribunal) |
| número do processo | nº, num., código |

A antiga exceção "02 · Vencimento" saiu da tela junto com os cartões do painel (redesenho "pauta do dia", 2026-12-07); não há exceção ao glossário.

Nomes fixos da navegação e da pauta (redesenho de 2026-12-07): destinos "Hoje", "Agenda", "Painel" e, no celular, "Mais"; títulos de grupo "Pendentes de conferência", "Fatal no dia", "Juntada no dia" e "Demais prazos"; contadores com `ringDescription` ("2 pendentes de conferência, de 6 prazos na pauta"); indicador "Consultado às HH:MM" (nunca "Sincronizado": o app não recarrega sozinho); "Filtrar esta lista" para o filtro e "Buscar" para a busca rápida (Ctrl+K); botão "Novo prazo".

## Forma

- Maiúscula só no início da frase e em nomes próprios. Nada de Title Case em botões e títulos.
- Meses e dias da semana em minúsculas ("7 de dezembro", "segunda-feira").
- Botão começa por verbo e diz o resultado, como o "Revisar e salvar" do app.
- Nome do sistema: "Hub Mariane S. Volpato" (curto: "Hub Volpato"; emblema "MV"); subtítulo "Controladoria jurídica · Direito bancário" (decisão do usuário em 2026-12-07).
- **Sem linguagem de planilha na tela** (decisão do usuário em 2026-12-07): nada de letras de coluna ("Col. E", "(K)"), "Colunas A a P", nomes de aba, fuso ou numeração "01 · …" em texto visível. Quem mantém a planilha encontra as colunas no "Detalhes técnicos" recolhido no fim da gaveta. Continuam os textos que dizem onde o app grava ("Confirmar gravação na planilha", conflito, carga, gravação, somente leitura), porque os colegas também editam a planilha direto.
- Maiúsculas vêm do texto, não do CSS: nada de `text-transform: uppercase` em rótulos e títulos (fica só no selo "Modo demonstração local" e no cabeçalho da tabela antiga).
- Em texto novo de espera, reticências com o caractere `…` (como "Salvando…"). Os textos atuais com `...` ("Carregando planilha...", "Verificando acesso...", "Carregando prazos da planilha...", "Gravando na planilha...", "Aguardando confirmação da planilha...") só mudam se o pedido incluir.

## Datas e números

- Data para leitura: `dd/mm/aaaa`. Data curta em gráficos: `dd/mm`. O app hoje monta essas datas à mão a partir do texto ISO (`formatDateHeaderPtBr`, `formatShortBr`); não troque por `Intl` sem o usuário.
- Cuidado com `new Date('2026-12-07')`: data só com dia é lida como meia-noite em UTC e pode aparecer como o dia anterior no horário de Brasília. O app trabalha com o texto ISO e, quando precisa de `Date`, cria ao meio-dia em UTC (como em `nonBusinessDayReason`).
- Plural: "em 1 dia útil", "em 2 dias úteis", "nenhum dia útil até lá", como em `renderFatalCountdownHtml`.

## Mensagens

Os exemplos entre aspas nesta seção são ilustrativos, salvo o que vem marcado como texto do app.

- **Erro:** diz o que houve e o que fazer agora. Texto do app: "Sua sessão expirou. Entre novamente para continuar."
- **Estado vazio:** diz por que está vazio e, se houver, o próximo passo. Texto do app: "Nenhum prazo em atenção para esta data".
- **Confirmação antes de gravar:** nomeia a ação e a consequência. Texto do app: "Confirmar gravação na planilha".
- **Aviso de demonstração:** sempre deixa claro que os dados são fictícios.
- **Política de privacidade** (`pages/privacidade.html`): texto aprovado pelo usuário em 2026-12-08 e conferido palavra por palavra pelo teste de `tests/pages.test.js`. Só muda com a decisão expressa dele, mesmo para melhorar a redação. O link do login se chama "Política de privacidade".

## Textos acessíveis

`aria-label`, `title` e `<title>` de SVG seguem o mesmo glossário. O nome acessível começa pelo texto visível do controle (WCAG 2.5.3).

## Textos que sinalizam prazo

Estes textos fazem parte da forma de sinalizar prazos. Só mudam, mesmo para "melhorar a redação", quando o pedido traz a decisão expressa do usuário (o agente principal escreve "decisão do usuário:"); sem isso, proponha e não aplique.

- Selos: "Pendente de conferência", "Fatal no dia", "Juntada no dia", "Cadastro incompleto" e "Agenda geral".
- Dicas dos selos (`title`): "Data fatal anterior à data consultada com Protocolado = Não ou em branco" e "Falta o número do processo ou o cliente na planilha".
- Contagem e dia não útil: "em N dias úteis", "em 1 dia útil", "nenhum dia útil até lá", "Sábado", "Domingo", "Feriado nacional: …", o `title` "A data fatal cai em dia não útil. Confira a contagem do prazo." e o aviso do formulário "… A data fatal cai em dia não útil." (`updateFieldHints`).
