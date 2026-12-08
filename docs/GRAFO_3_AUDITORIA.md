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
