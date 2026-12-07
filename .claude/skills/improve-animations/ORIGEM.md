# Origem: improve-animations

- **Repositório:** https://github.com/emilkowalski/skills, pasta `skills/improve-animations`
- **Commit:** `0f2e23b32bb1265e84cff8d3e75785fec953fb1b` (2026-11-13)
- **Copiada em:** 2026-12-07, de `raw.githubusercontent.com` nesse commit
- **Arquivos:** `SKILL.md` (8.666 bytes), `AUDIT.md` (8.062), `PLAN-TEMPLATE.md` (2.915)
- **Alterações locais:** nenhuma.

## Conflitos com o projeto (o `CLAUDE.md` prevalece)

- A skill grava planos numa pasta `plans/` (ou `animation-plans/`) do repositório. No projeto, pasta nova exige registro no `CLAUDE.md`: o arquiteto entrega os planos na própria resposta, e nada se grava em `plans/`.
- A variante `execute <plan>` delega a um subagente numa worktree isolada. Não se usa: quem aplica é o próprio arquiteto, no modo execução, com `npm test`.
- A "Initial Response" (a frase de apresentação) não se aplica quando a skill vem pré-carregada no arquiteto.
- A "Hard Rule 1" (nunca editar código e recusar "just fix it") vale para o uso da skill, que é auditar e planejar. Ela não impede o modo execução do arquiteto, em que quem edita é o próprio arquiteto.
- A fase de auditoria manda distribuir as categorias entre subagentes. O arquiteto não tem a ferramenta de subagentes: ele audita as categorias sozinho.
- O link para `../choreograph/SKILL.md` (no `AUDIT.md`) aponta para uma skill que não foi copiada.
- A escala HIGH/MEDIUM/LOW é da skill; a proposta do arquiteto separa, além disso, "ajuste técnico" de "decisão sua".

## Licença

MIT License

Copyright (c) 2026 Emil Kowalski

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
