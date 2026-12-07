# Origem: review-animations

- **Repositório:** https://github.com/emilkowalski/skills, pasta `skills/review-animations`
- **Commit:** `0f2e23b32bb1265e84cff8d3e75785fec953fb1b` (2026-11-13)
- **Copiada em:** 2026-12-07, de `raw.githubusercontent.com` nesse commit
- **Arquivos:** `SKILL.md` (8.309 bytes no original), `STANDARDS.md` (10.347)
- **Alteração local (a única):** removida do frontmatter do `SKILL.md` a linha `disable-model-invocation: true`. Skill com essa marca não pode ser pré-carregada num subagente (documentação do Claude Code, "Subagents" e "Skills"), e o agente `arquiteto` precisa dela carregada. Efeito colateral: a sessão principal também pode acioná-la sozinha, o que o usuário aceitou (2026-12-07).

## Conflitos com o projeto (o `CLAUDE.md` prevalece)

- A "Initial Response" (a frase de apresentação) não se aplica quando a skill vem pré-carregada no arquiteto.
- O link para `../choreograph/SKILL.md` aponta para uma skill que não foi copiada.
- O veredito Block/Approve é da skill; a proposta do arquiteto separa, além disso, "ajuste técnico" de "decisão sua".

## Licença

MIT License

Copyright (c) 2026 Emil Kowalski

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
