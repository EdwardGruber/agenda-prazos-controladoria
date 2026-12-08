# Desenho (rascunho) — campos do processo

Data: 2026-12-07. Situação: **decisões do usuário colhidas; desenho completo e aprovação antes de qualquer código.** Construção só depois de juntar o redesenho (`worktree-redesenho-hub`) com o login próprio (`login-proprio`), por decisão do usuário.

## Por quê

Palavras do usuário: "preciso alterar o layout das funções. Preciso que tenha: tribunal, prazo fatal, data limite de juntada ao processo, prazo limite de correção da peça, Número do processo, Nome do cliente, responsável, status do processo, Próximo passo (a pessoa escreve qual é o proximo passo), priorização, tipo. Mas não pode ser algo de planilha de excel, faça estilo sistema jurídico."

## Campos, na ordem do usuário

| Campo na tela | Hoje na planilha | O que muda |
| --- | --- | --- |
| Tribunal | B | nada |
| Prazo fatal | K (Data fatal) | só o nome na tela |
| Data limite de juntada ao processo | D (Prazo limite para juntada) | só o nome na tela |
| Prazo limite de correção da peça | — | **novo**: coluna nova |
| Número do processo | E | nada |
| Nome do cliente | F | só o nome na tela |
| Responsável | O | nada |
| Status do processo | — | **novo**: coluna nova, com etapas |
| Próximo passo | G (Próximos passos) | só o nome na tela; texto livre |
| Priorização | H | nada |
| Tipo | I | nada |

Ficam numa seção recolhida "Mais detalhes" do cadastro: Fim do prazo (C), Data da juntada (L, que decide o "Juntada no dia" e continua editável), Observação da controladoria (M), Observação do advogado (P) e Protocolado (N).

## Decisões do usuário (2026-12-07)

1. **Prazo limite de correção da peça** é informação nova (não é o "Fim do prazo").
2. **Status do processo** é campo novo, com as etapas: Em elaboração → Em correção → Pronto para protocolar → Protocolado. Outras etapas podem entrar depois por "Gerenciar listas".
3. **O status manda na regra do pendente:** status "Protocolado" vale como Protocolado = Sim; qualquer outra etapa vale como Não. O app grava as duas colunas juntas, e o botão da ficha vira "Marcar como protocolado".
4. **A correção da peça entra na pauta:** no dia do prazo de correção, o processo aparece em Hoje num grupo "Correção no dia", e a ficha mostra quantos dias úteis faltam.
5. **Onde:** a lista completa vale no cadastro e na edição (gaveta), na ordem acima, agrupada como num sistema jurídico; a ficha da pauta mostra um resumo (cliente, número, prazo fatal, responsável, status e prioridade).
6. **Outros campos** ficam no "Mais detalhes".
7. **Quando:** depois de juntar o redesenho com o login próprio, porque os dois mexem no servidor.

## O que falta decidir antes do código

Para o usuário (forma de contar ou sinalizar prazos):
- Onde fica o grupo "Correção no dia" na ordem da pauta (hoje: Pendentes de conferência → Fatal no dia → Juntada no dia → Demais) e se ganha um quarto contador em anel.
- O que acontece quando o prazo de correção passa e o status ainda está "Em elaboração" ou "Em correção" (sinal próprio, ou nada).
- Linhas antigas sem status: proposta de partida, status "Protocolado" onde o Protocolado é Sim e vazio no resto, sem gravar nada até alguém editar a linha.
- Se alguém mudar só a coluna Protocolado direto na planilha, qual das duas vale (proposta: o status, quando preenchido; o Protocolado, quando o status está vazio).

Para o agente (técnico, com proposta):
- Colunas novas no fim da planilha, depois da `ID_CONTROLE_APP` (Q): R "Prazo limite de correção da peça" e S "Status do processo", criadas pelo app como a coluna de ID, sem tocar em A a Q.
- Servidor: `Config.gs` (mapa), `SheetRepository.gs` (leitura e gravação seletiva), `Domain.gs` (classificação), `Management.gs` (lista de etapas), `local-demo/gas-runtime.js`, `sample-data/` e testes. Funções de prazo protegidas que mudam: `classifyForDate`, `sortRecords`, `renderAttentionBadgesHtml` e o par `isProtocoladoSim`/`isProtocoladoNao`; a impressão digital em `tests/fixtures/protected-front-functions.json` se regrava com estas decisões.
- Front-end pelo `arquiteto`: gaveta com os campos na ordem do usuário e o "Mais detalhes", ficha com o resumo, grupo "Correção no dia", botão "Marcar como protocolado".
