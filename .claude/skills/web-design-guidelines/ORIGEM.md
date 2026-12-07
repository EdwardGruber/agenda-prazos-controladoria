# Origem: web-design-guidelines

- **Repositório:** https://github.com/vercel-labs/agent-skills, pasta `skills/web-design-guidelines`
- **Commit:** `53b6e3ddf96b3fa83af97b1783ed805b582ad3a7` (2026-11-09), versão 1.1.0 da skill
- **Copiada em:** 2026-12-07, de `raw.githubusercontent.com` nesse commit
- **Arquivos:** `SKILL.md` (2.077 bytes), `references/command.md` (8.055 bytes)
- **Licença:** MIT, declarada na seção "License" do `README.md` do repositório nesse commit. O repositório não tem arquivo `LICENSE`; por isso não há linha de copyright a reproduzir.
- **Alterações locais:** nenhuma.

## Conflitos com o projeto (o `CLAUDE.md` prevalece)

- As regras pensam em React, Next e Tailwind (`onClick`, `useState`, `focus-visible:ring-*`, hidratação, `nuqs`). No app (HTML, CSS e JavaScript sem framework), valem pelo equivalente; o que não tem equivalente não se aplica.
- "Content & Copy" segue convenções do inglês (Title Case, segunda pessoa). Os textos do app seguem a `agenda-textos-ptbr`.
- A regra de usar `Intl.*` é recomendação: o app hoje formata datas sem `Intl`, e mudar isso é decisão do usuário.
- A seção "Updating the Guidelines" (baixar nova versão com `gh`/`curl`) só se executa com pedido do usuário, e a cópia nova ganha novo registro aqui.
