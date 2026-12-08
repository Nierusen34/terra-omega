# Grafo de Relações 3.0 — Etapa 1
## Auditoria inicial (07/12/2026)
Base: snapshot público do grafo em data/graph-overrides.js e fallback data/relations.js; taxonomia em data/character-meta.js; fichas em data/character-overrides.js. Não inspecionamos o cofre privado.

- 5 núcleos no grafo, 13 no cadastro; 38 nós, 39 relações; 24 personagens com ficha representados, 48 de 72 fichas públicas sem nó.
- Nenhum ID duplicado ou extremidade de relação inexistente nos snapshots.
- Cobertura por núcleo (fichas cadastradas / representadas, antes da etapa; contagens sobrepostas quando há múltiplos núcleos):
  - Família Queen 7/4; Projeto Sumdac 5/5; Marcianos 4/4; Salvatierras 9/0; Bloody Mary 3/0; Liga da Justiça 6/6; Bat Família 7/5; Ilha Solara 8/1; A Muralha 7/2; Coral Gate 9/1; Downtown 7/1; O Dique 4/1; Vanguard Bay 3/0.

## Mudanças propostas nesta branch
- Registrar os 13 núcleos canônicos nos dois snapshots, mantendo IDs estáveis dos nós e relações, coordenadas e retratos. Aliases legados wayne→gotham, marciano→martian, lobo→lobo-cadmus.
- Sincronizar as associações dos 24 nós de personagens existentes com a taxonomia; manter associações das demais entidades, exceto aliases legados. Preservar os cinco quadrantes espaciais e suas dimensões nesta etapa; reorganização visual é posterior.
- Compatibilidade de leitura de associações privadas legadas, sem escrever no cofre. Filtrar relações não autorizadas na expansão por núcleo e busca; filtrar contadores de núcleos por visibilidade.
- Quality Gate passa a informar divergências e cobertura, sem bloquear criação legítima de nova ficha antes da sincronização automática.
- Cores dos oito núcleos novos são provisórias para a etapa visual. Nenhuma relação nova, alteração de ficha ou atualização canônica por inferência.

## Próximas fases
1. Validar a branch e resolver o checkpoint administrativo antes de publicar.
2. Sincronização automática do cadastro com o grafo, incluindo as 48 fichas públicas ausentes sem inventar relações; respeitar tombstones, visibilidade e overrides. Revisar relações canônicas de forma explícita.
3. Interface e organização visual, perspectivas Núcleos/Rede geral/Individual.
4. Exploração: filtros, caminhos, profundidade, painel integrado, lista móvel.
5. Administração, segurança e revisão de continuidade.
6. Otimização, testes desktop/mobile/PWA e publicação.

## Etapa 2 — sincronização canônica
- Correção administrativa confirmada em produção: 81b5d5f, Quality Gate e checkpoint Vercel aprovados.
- O runtime deriva nós ausentes do cadastro público, com ID determinístico, retrato vinculado e núcleos da taxonomia. A geração não cria nenhuma relação. Nós explícitos mantêm IDs, mídia, posições, rótulos e associações autorais. Nós automáticos seguem mudanças posteriores de núcleos; seu posicionamento provisório fica em área livre abaixo da rede existente.
- A avaliação isolada da função com os dados reais resultou em 72/72 fichas públicas, 86 nós e 39 relações, 86 IDs distintos e idempotência. Os 38 nós originais e as 39 relações permaneceram idênticos aos da etapa 1. O snapshot não foi regravado: os 48 novos nós são derivados em runtime e podem ser materializados ao salvar uma edição do grafo.
- Tombstones, fichas Mestre e Spoiler não geram nós públicos. Filtros respeitam o nível de acesso do cadastro e do grafo; um nó automático de ficha excluída não aparece. Vínculos autorais antigos não são apagados silenciosamente. Não foram feitas migrações do cofre ou limpeza de histórico público.
- Revisão automatizada de cobertura, IDs estáveis, idempotência, visibilidade e mudança de núcleo em scripts/quality-check.mjs; teste adicional de navegador em tests/browser/visual-smoke.spec.mjs. A validação integral do PR e a revisão semântica dos relacionamentos permanecem necessárias antes de publicar.
- Decisão: excluir diretamente um nó automático vinculado a ficha pública ativa não é permitido; a ficha é a fonte de existência. Relações continuam editáveis. O limite de publicação legado da API ainda é de 180 nós e 500 relações; a ampliação e a proteção contra truncamento serão tratadas antes de liberar crescimento adicional.
- Próxima fase: organização visual e exploração da rede expandida, com testes de desktop/mobile/PWA e preservação de posições. Revisar relações descritas nas fichas explicitamente, distinguindo informações públicas, spoilers e segredos, antes de criar novos vínculos.


## Etapa 3 — perspectivas visuais
- Layout publicado preservado como padrão. Projeções por núcleos, rede geral e individual são exclusivamente visuais; posições autorais, retratos e vínculos permanecem intactos.
- Testes isolados: 86 entidades, 39 relações, 13 agrupamentos por núcleo e 8 componentes/grupos na rede geral. Navegador desktop/mobile: 62/62 aprovados no commit e3814ce (workflow 47975961609), Quality Gate aprovado.

## Etapa 4 — exploração
- Painel recolhível de exploração, com seletores de profundidade 1–3, origem/destino, caminho mais curto e lista navegável de entidades filtradas.
- BFS sobre o grafo autorizado: percorre vínculos nos dois sentidos, preservando a direção original na sequência exibida. Busca de caminho usa a rede completa autorizada, muda para Rede geral e limpa os filtros; nenhum vínculo é inferido. A profundidade e a visualização individual obedecem ao filtro de tipo de relação.
- Caminho recalculado ao mudar a visibilidade; origem/destino não autorizados removidos. Filtros de busca, núcleo, tipo de entidade e relação combinados, com limpeza do destaque de caminho quando o escopo muda. A lista usa a mesma seleção visível do mapa.
- Validação isolada dos dados reais: Oliver → Tristan → Jason → Bruce (3 vínculos); perspectiva individual de Oliver: 6/10/11 entidades e 5/13/14 relações nos graus 1/2/3; Oliver a vb-shaw sem caminho registrado. Nenhuma mutação dos dados originais.
- Quality Gate ampliado com fixture de conexões públicas, Spoiler e Mestre; teste de navegador adicional cobre caminho, destaque, lista, graus e mudança de visibilidade. A execução integrada precisa ser confirmada antes da publicação.
- Não foram alterados os arquivos de dados canônicos, cofre Mestre ou produção. Próxima etapa: administração e segurança (limites de API, truncamento, persistência, permissões e revisão de continuidade).


## Etapa 5 — administração e segurança
- Etapa 4 confirmada: 64/64 testes de navegador e Quality Gate no a4b5df4.
- API: limites máximos 600 nós, 2400 relações, 100 núcleos, 100 quadrantes e 100 associações por nó. Excedentes e campos longos rejeitados em vez de truncados; IDs duplicados, extremidades inexistentes e auto-relações são rejeitados. Limite adicional de 950.000 bytes por arquivo renderizado (incluindo envelope criptografado); capacidade real depende da extensão dos dados e do armazenamento.
- GET autenticado e sem cache fornece snapshot integral e revisão derivada do conteúdo. POST exige revisão correspondente e escreve os snapshots público e criptografado usando HEAD fixado; conflito 409 conserva o rascunho aberto. Runtime público também lê arquivos do mesmo HEAD.
- Servidor aplica nível mais restritivo do cadastro, dos nós e do vínculo; omissões de conteúdo Mestre exigem exclusão explicitamente confirmada e rebaixamento direto de Mestre é bloqueado. Núcleos exclusivamente privados não são copiados para o público; incompatibilidades de associação bloqueiam edição para revisão.
- Cliente obtém snapshot autenticado antes de editar ou salvar conexão rápida; fecha rascunhos e descarta respostas atrasadas ao encerrar sessão. Backup de posições exclui nós Mestre; restauração completa do padrão é bloqueada quando há conteúdo Mestre.
- Central de Comandos e busca usam rede autorizada; exportação HTML pública omite a rede interativa renderizada (preserva o texto de apresentação). Exportação JSON e backup criptografado não foram reformulados.
- Testes isolados sobre dados sintéticos confirmaram 181 nós aceitos, excesso rejeitado, IDs e extremidades validados, omissão/rebaixamento Mestre rejeitados e propagação de visibilidade. Novos testes do Quality Gate e navegador (conflito de revisão e logout) adicionados. Nenhum cofre real foi descriptografado ou alterado e nenhum salvamento em produção foi executado.
- Revisão narrativa de relações permanece manual; nenhuma conexão inferida. Próxima fase: validar integração final e capacidade, cache PWA, revisão visual, publicação controlada e verificação pós-deploy. Outras APIs de edição do cofre não foram objeto de uma auditoria de concorrência integral nesta etapa.


## Etapa 6 — preparação da publicação v2.2
- Candidato incorpora as correções administrativas de main (81b5d5f) por merge explícito fa59063; conflito de sw.js resolvido com a versão terra-omega-pwa-v2.2.0-20261208-graph3. Nenhum arquivo de ficha ou cofre foi regravado.
- Otimização: renderização compartilha grafo autorizado, limites geométricos e índice de quadrantes durante o cálculo das arestas. Resolução automática de retratos só quando o grafo está visível, fila de até quatro consultas concorrentes, intervalo de tentativa de 60 s e renderização coalescida por quadro. A privacidade permanece verificada antes de consultar cada retrato.
- Auditoria isolada do candidato contra main: 72 fichas públicas representadas, 86 entidades, 13 núcleos, 39 relações integralmente idênticas, todas as coordenadas autorais preservadas. Teste sintético com 600 entidades e 2400 vínculos validou coordenadas finitas e distintas e ausência de perda nas projeções gerais; não constitui benchmark do navegador.
- Changelog v2.2 atualizado, cache PWA invalidado; teste offline ampliado para mapa, perspectivas e busca de caminho sem acesso ao backend.
- O Quality Gate do primeiro candidato detectou uma asserção textual obsoleta da assinatura de visibleEdges; atualizada para verificar o índice e o reuso de geometria, além do teste de rede ampliada.
- Publicação somente após Quality Gate e suíte integrada aprovados para a revisão final, com checkpoint Vercel e confirmação da versão de produção. Não há criação inferida de vínculos; a revisão semântica do cânone depende de aprovação do Mestre. O cofre real não foi aberto.

## Consolidação canônica — revisão de usabilidade
- Mestre confirmou Hank como segurança do prédio de Tristan; respeito mútuo George/Riot; responsabilidade materna de Misha sobre Malik; rivalidade territorial Augusto/Matheus ainda não explorada; Alia independente dos protagonistas; Shaw desconhece a investigação de Osias; Silas sabe de Lila; amizade antiga de Roselie e Verity.
- Relações documentadas em fichas, cronologia, sessões e cadastros de instituições foram aprovadas. Hipóteses restantes não foram inseridas. Rivalidade ainda não explorada, conhecimento de Silas e organizações previamente Spoiler mantidos nesse nível de visualização. Alden permanece isolado. Nenhum conteúdo do cofre modificado.
- 85 novos vínculos, 128 no total, 66/72 personagens ligados considerando Público e Spoiler; 65 ligados por vínculos públicos. Novos nós institucionais com afiliação comprovada. Arestas anteriores preservadas, exceto três refinamentos autorizados.

## Segunda consolidação canônica
- 16 novos vínculos confirmados pelo Mestre. Alden Mitchell e Pops Carter permanecem intencionalmente isolados. Relações escolares distinguem amizade (Dante/Brigitte) de antigos colegas (Dante/Lucia e Lucia/Brigitte). Rivalidade científica, mentoria de Oliver/Roy, vínculos profissionais, divergência policial e amizades registradas sem inferir reciprocidade. Antipatia Marcos/Sofia, privatização pretendida por Donovan, distanciamento Mama/Matheus e rivalidade Boris/Markov classificados provisoriamente como Spoiler. Preservados os 128 vínculos anteriores e o cofre. Total: 144 vínculos e 70/72 fichas conectadas considerando Público e Spoiler.
