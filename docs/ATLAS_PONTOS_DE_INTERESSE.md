# Atlas — Pontos de Interesse
Etapa 4B. Rota: #/atlas/pontos-de-interesse. Catálogo público derivado diretamente de data/locations.js (52 pontos detalhados, 3 locais estratégicos; excluídos 2 registros de spoiler, 53 públicos na base atual). Não copia o acervo nem cria coordenadas, descrições ou vínculos fictícios.
- Busca por nome, tipo, área e descrição pública; filtros por distrito/área e tipo. Links para distritos e mapa existente.
- Organizações e acontecimentos ligados somente por correspondência exata de nome normalizado em relatedLocations/locations e visibilidade explícita public. Não presume vínculo de personagem, não cria relação por proximidade. Não usa campos spoiler. Personagens e locais nacionais não foram vinculados automaticamente: faltam relações estruturadas inequívocas para o índice.
- Os registros legados de locais sem campo visibility são públicos conforme convenção do dossiê; valores desconhecidos ou explicitamente não públicos são excluídos do novo catálogo. Isso não migra nem protege conteúdo estático legado.
- Noticiário: corrigido excesso do orçamento de boot (41/40) com carregamento sob demanda do renderizador. Pontos de Interesse também sob demanda. PWA precache dos módulos; cache atualizado. Orçamento não alterado.
- Sem alterações de cânone, imagens ou backend; validação final antes de merge.
