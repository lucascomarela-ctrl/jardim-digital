# Jardim Digital — instruções para o Claude

Este repositório é evoluído por conversa: o Lucas pede ajustes no chat e o Claude implementa aqui.

## Como trabalhar neste repo
- Idioma de tudo (UI, comentários, commits, docs): **português do Brasil**.
- O app (`app/`) é **HTML + JS puro, sem build e sem módulos ES** (scripts clássicos que penduram
  funções em `window.JD`). Motivo: precisa abrir direto do disco (`file://`) e não há Node na máquina.
  Não introduzir bundler, framework ou `npm` no front sem combinar antes.
- Bibliotecas externas só via CDN com versão fixa (ex.: Three.js r149 UMD).
- Dados do usuário ficam no IndexedDB (`js/db.js`). Ao mudar o formato, subir `DB_VERSAO` e migrar.
- Chaves de API **nunca** no front. Tudo que precisa de chave passa pelo Worker (`worker/`).
- Toda chamada de IA tem que funcionar em **modo demo** (sem Worker) devolvendo dado plausível,
  para o app nunca quebrar.
- Mobile first: testar a 375 px de largura. Alvos de toque ≥ 44 px.
- Ao terminar um ajuste: atualizar a tabela do `README.md` e o `docs/ROADMAP.md`, e anotar no
  `docs/CHANGELOG.md` (data, o que mudou).

## Restrições da máquina do Lucas
- **Nunca PowerShell nem Python.** Usar Git Bash (Perl incluso), o navegador, ou GitHub Actions.
- Para testar o app: `perl tools/servir.pl 8765 app` em segundo plano (ou `preview_start` com o nome `jardim-digital` do `.claude/launch.json`) e abrir http://localhost:8765 no navegador do painel. Use `localhost`, não 127.0.0.1 (o proxy da empresa bloqueia). Não deixar dados de teste no IndexedDB.

## IA — regra de custo
- Espécie: Pl@ntNet primeiro (grátis). Claude Haiku 5.5 só para ficha, diagnóstico, adubo e ambiente.
- Reduzir fotos no aparelho para ≤ 1024 px antes de enviar (`JD.ia.reduzirImagem`).
- Guardar a ficha técnica da espécie em cache (IndexedDB) e não pedir de novo.
- Ver `docs/IA-E-CUSTOS.md` antes de trocar de modelo.
