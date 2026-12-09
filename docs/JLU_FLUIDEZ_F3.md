# F3 — Biblioteca de fichas
- Uma biblioteca com duas fontes: publicações e cópias locais. Busca sem acentos, filtro de Tier, ordem alfabética ou recentes, contagem e lotes de 24 cards. Sem retratos ou PDF por card.
- Abrir cópia local evita download de ficha completa; atualização da publicação é uma ação separada, com confirmação existente. Nenhuma edição local é publicada automaticamente.
- A lista continua vindo da API sem cache persistente; se falhar, informar erro e, quando houver dados da mesma visita, sinalizar que a lista é anterior. Cópias locais continuam acessíveis.
- Em caso de falha no download, não fechar a biblioteca nem substituir a ficha local. Mantidos seleção original, publicação/retirada autenticadas e acesso por dossiê.
- Não recriar opções do seletor quando o conteúdo não mudou.
- Testes incluem filtro e abertura local sem requisição individual, cancelamento da atualização; os dados de teste são sintéticos. Sem novas regras ou dependências.

- Correção pontual do grafo: o retrato independente no inspetor só é criado ao selecionar a entidade; usar carregamento imediato em vez de lazy nesse retrato evita que o navegador adie a imagem quando o painel estiver fora da área visível. O arquivo de Armek existe no repositório. Confirmar em teste cumulativo antes de publicar.
