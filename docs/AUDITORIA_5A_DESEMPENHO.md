# Auditoria 5A — desempenho e estabilidade
## Alterações
- Grafo: evita construir SVG e inspetor inicialmente fora da seção. Mantém dados e API de consulta disponíveis; a entrada na seção renderiza. Correção de visibilidade do painel quando seu tab pai está inativo. Atualizações de autorização e visibilidade após renderização continuam sendo processadas.
- Mobile: uma medição de tabelas por frame, apenas página ativa e modais visíveis; leitura de larguras agrupada antes de escrever classes. Atualização ao navegar, redimensionar e receber dados.
- Auditoria existente aceita AUDIT_BASE_URL para executar em ambiente de teste sem enviar alterações à produção; relatórios separados por dispositivo.
- Teste de navegador cobre 24 destinos, estado do grafo antes/depois da primeira consulta, tabela mobile, registra métricas de DOM, recursos, duração de navegação e overflow. As durações são de laboratório, não métricas de usuários reais.
- Cache PWA atualizado. Nenhum novo módulo no boot, dependência, conteúdo, regra ou imagem.
- Índice contextual único, movido para o tab ativo, com delegação de cliques: 120 botões gerados anteriormente passam a 24 (96 botões redundantes eliminados), sem alterar as rotas nem a interface.
## Validação
Quality Gate e Playwright precisam passar no commit cumulativo; não publicar se existirem regressões. Não afirmar ganho percentual de velocidade sem comparação medida em condições equivalentes. A revisão visual completa, teste físico de celular e publicação são etapas posteriores.
