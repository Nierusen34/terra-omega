# Ficha JLU — fluidez e usabilidade (RC1)
- Abrir biblioteca pública antes das ferramentas de gestão local; feedback de carregamento e uma requisição de lista por vez.
- CSS e módulo principal carregam em paralelo; PDF original, runtime PDF.js, pdf-lib, mapa de campos e catálogo começam em paralelo. Mantida validação SHA-256 e tamanho do original. Montagem concorrente deduplicada.
- PDF já montado reutilizado nas páginas internas ao alternar fichas; capa continua reconstruída quando necessária (página 1 ou exportação). O PDF oficial, campos, regras, persistência e revisões públicas permanecem os mesmos.
- Edição por formulário também no desktop, antes de terminar o PDF; grupos com seletor de navegação, campos 16px, alvos 44px, áreas multiline e sem blur. Criação do formulário apenas ao abrir; reutilização dos campos.
- Não altera armazenamento local/IndexedDB, dados compartilhados, API ou cálculos de regras. Mantida confirmação explícita de publicação e substituição de cópias locais.
- Noticiário e Atlas mantidos até decisão de retirada; auditoria em produção registrou ambas as rotas OK em mobile. A experiência relatada precisa ser reproduzida; conteúdo de Noticiário vazio e 53 locais no Atlas.
- Testes de latência simulada e troca de ficha; não atribuir ganho medido de tempo antes da comparação. Publicar somente após validação.
