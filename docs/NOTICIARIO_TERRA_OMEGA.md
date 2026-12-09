# Noticiário — Terra Omega
Etapa 4A do roadmap. Rota pública `#/cidade/noticiario`; a seção Eventos continua independente.
- Quatro veículos existentes; sete editorias de navegação propostas, sem definir novos fatos.
- Filtro por veículo, editoria e texto; ordem por data fictícia de publicação, não pelo relógio do visitante. Agenda anual lida de data/events.js, explicitamente não é notícia de ocorrência confirmada.
- O acervo de matérias começa vazio. Não foi autorizada uma matéria específica. Não copiar automaticamente sessões, timeline, rumores, fichas ou dados Mestre.
- Publicação inicial por atualização revisada de data/news.js no GitHub. Não há ainda editor administrativo de notícias; essa próxima melhoria precisa manter rascunhos privados fora do repositório público.
- O arquivo é público inclusive no histórico e no cache offline. Nunca armazenar rascunhos, spoilers, segredos ou materiais ainda não autorizados nele. Validação no cliente não é controle de acesso.
- Registro aceito: id estável único; status "published"; visibility "public"; publication "farol", "vbn", "cais" ou "sentinela"; category "cidade", "seguranca", "politica", "cultura", "economia", "transporte" ou "mundo"; date YYYY-MM-DD (data interna da história); title, summary, body (lista não vazia de parágrafos de texto simples), source (referência editorial pública).
- Não há mudança de cânone, publicação de notícia, imagem nova, infraestrutura paga ou versão oficial nesta etapa. Validar testes e revisão visual antes do merge.
