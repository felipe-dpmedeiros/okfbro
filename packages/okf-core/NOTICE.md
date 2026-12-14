# Avisos de terceiros

## Open Knowledge Format

As regras do pacote de validação `okf` (`src/validate/okf.ts`) e o formato do gerador de índice (`src/indexgen.ts`) foram portados de arquivos do repositório [open-knowledge-format/open-knowledge-format](https://github.com/open-knowledge-format/open-knowledge-format):

- `skills/okf-generate/scripts/validate.py`
- `src/reference_agent/bundle/index.py`

Copyright 2026 Google LLC. Licenciado sob a Apache License, Version 2.0 (<http://www.apache.org/licenses/LICENSE-2.0>).

Mudanças em relação ao original:

- reescrito em TypeScript;
- o corpo do Markdown é lido com um parser CommonMark + GFM (`mdast`), em vez de expressões regulares. Isso corrige os falsos positivos com `]` escapado e com títulos `##` dentro de blocos de código no `log.md`;
- o YAML segue a versão 1.2 com o schema core, como manda a spec §4;
- arquivos que não são UTF-8 viram um achado (`X305`) em vez de interromper a validação;
- as mensagens estão em português;
- o gerador de índice não usa modelo de linguagem: a descrição de uma pasta vem da configuração, do índice que já existe ou do único item da pasta.

Os bundles de exemplo em `test/fixtures/upstream/` vêm do mesmo repositório, sob a mesma licença (veja `test/fixtures/upstream/LICENSE.md`).
