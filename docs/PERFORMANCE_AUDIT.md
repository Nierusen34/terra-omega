# Auditoria técnica — Terra Omega, dezembro de 2026

Base: 51e2976b74df9b2b4a3f2978627efa358f0d79ae. 357 arquivos versionados, 186 imagens com 40.947.427 bytes (~40,95 MB), sem duplicatas binárias exatas por SHA Git. Nenhuma imagem excluída ou recomprimida. Inventário de arquivos não equivale a tráfego transferido na abertura.

Principais componentes: CSS global 296.571 bytes; HTML 153.701; grafo 142.173; ficha JLU 213.265; leitor HQ 76.122; catálogo JLU 873.998. Ficha/leitor sob demanda; grafo no runtime público. O PWA pré-armazena o núcleo público e o catálogo JLU; manter capacidade offline.

## Alterações
- Abertura administrativa desautenticada: um script, em vez de 21. Após autenticação, preloads paralelos e execução sequencial na ordem original; chamadas concorrentes deduplicadas e falhas de carregamento podem ser repetidas.
- Eventos de autenticação consultam o estado real. Ações esperam os módulos carregados. Sem alteração da autenticação, APIs de escrita ou dados.
- PWA: chave canônica para assets públicos conhecidos com parâmetros de cache-bust, mantendo network-first; catálogo de quadrinhos disponível offline; rotina cache-first de imagens compartilhada. APIs, arquivos cifrados e respostas privadas não entram no cache público. Preservada a migração das partes do PDF JLU.
- Testes de abertura, ausência de scripts duplicados, cache offline e privacidade adicionados.

## Próximos candidatos, não executados
- Medir tempos e transferência em rede móvel e desktop.
- Carregar ferramentas individualmente após autenticação: mapear entradas externas e dependências de editor, mídia, privacidade e histórico.
- Gerar miniaturas derivadas para cards e grafo, preservando originais. Não excluir possíveis órfãos sem verificar referências dinâmicas, dados privados e históricos.
- Avaliar carregamento do grafo em sua reestruturação. Sem mudança canônica ou visual neste checkpoint.

## Retratos — derivados WebP
- Inventário de 62 imagens públicas em characters/library, 58 derivados válidos pelo nome SHA (17.430.815 bytes originais, 4.201.206 bytes derivados: redução potencial de 75,9% para essas 58). Quatro imagens ainda sem derivado no snapshot analisado.
- Reutilizar derivados existentes; gerar apenas faltantes ou inválidos, máximo 640 px, qualidade 85, sem recortar nem reescrever originais. Preservar transparência. Workflow existente roda após mudanças em portraits/library ou no gerador.
- Cards e nós já solicitam thumb=1; agora também miniaturas independentes no inspetor pequeno e editor visual do grafo. Abertura/ampliação continua com original. Fallback da API e fallback de erro no card preservam disponibilidade. URLs externas e imagens privadas não são convertidas/publicadas por esse pipeline.
- Corrigida a validação do registro de módulos para contar entradas do array, não chamadas ao painel. A falha anterior de Preflight e trigger-vercel era falso positivo.
- O benefício é sobre bytes de imagem enviados ao navegador, não tempo medido de navegação; a API ainda consulta o original para determinar o SHA. A geração precisa terminar antes do checkpoint para evitar disputa de HEAD.

## Administração — segunda etapa
- Login: núcleo de 11 módulos, antes 21; dez módulos carregados apenas ao abrir ferramenta. Controles imediatos de fichas, diário, cronologia, edição textual e monitoramento de checkpoint permanecem no núcleo. Manter privacidade e dependências síncronas foi preferido a uma divisão artificial de todos os componentes.
- Entradas externas mapeadas: busca global, ficha de personagem, editor de personagem, organizações, grafo, diagnóstico; autenticação reavaliada antes/depois de carregar. Compatibilidade de `load()` completo para testes.
- Corrigido teste de cache de quadrinhos que referia o nome antigo do cache após mudança de versão; não enfraquece a asserção de uma única entrada e recuperação offline.
- Teste desktop/mobile verifica 1 script antes do login, 11 após autenticação simulada, carregamento isolado do conteúdo Mestre, deduplicação e bloqueio após logout. Nenhuma alteração em dados canônicos.

## Check-up incremental — 08/12/2026
- Base em produção: 2c5912fb269531188eb90b9c813e2327f1a29658. Inventário: 398 arquivos, 61.152.535 bytes, 47.627.655 bytes em images/ (inclui documentação da pasta), 10.992.788 bytes em data/; nenhuma imagem binária idêntica por SHA entre os arquivos images/. Quality Gate: 96 verificações, zero falhas, três avisos: acervo visual, 10/12 funções e deploy automático pausado intencionalmente. Boot: 39/40 scripts.
- Auditor de produção ajustado à navegação de quatro áreas e 22 rotas e à consulta pública JLU sob demanda; distingue biblioteca vazia de falha e testa abrir uma ficha oficial por GET quando disponível. Medições de recursos por rota, incluindo bytes informados pelo navegador; caches, recursos de terceiros sem TAO e requisições pendentes limitam a comparação. Não confundir inventário do repositório com tráfego de rede.
- API runtime pública: consulta HEAD em toda chamada; reaproveita apenas um snapshot imutável na memória de cada instância serverless, deduplicando leituras concorrentes e descartando falhas. Nove leituras de arquivos evitadas quando a mesma revisão está em cache; cache frio, nova revisão e outra instância continuam consultando os nove arquivos. Sem alteração nos contratos de API, cache HTTP no-store, permissões ou dados. Teste sintético cobre revisão nova, concorrência e recuperação.
- Corrigida contagem informativa da API para 10 funções; nenhuma consolidação de endpoints ou remoção de assets sem evidência. Atualizada documentação do Modo Sessão retirado.
- Próximos candidatos: comparar transferência real em desktop/mobile, medir cold/warm e minimizar CSS/JS sem mudar código fonte, avaliar miniaturas sem apagar originais, estudar divisão do grafo (dependências de busca, editor e privacidade), avaliar cache PWA preservando offline. Não alterar produção antes de testes cumulativos.

## Etapa 2 — limpeza de código
- Grafo: seletor legado de núcleos estava sempre oculto (nativeMode=true), mas gerava botões, contava entidades por núcleo e registrava eventos. Retirados HTML, CSS, estado e handlers exclusivos. Seletor nativo atual, filtros, posições, zoom, perspectiva e API permanecem. Retirado helper privado readGraphScale sem chamadas; chave e escritas de zoom preservadas por compatibilidade.
- JLU: removidos normalizeLetters, highlightPanelField e rollJlu, funções privadas sem consumidores no módulo; teste de recálculo mantém as mesmas asserções, sem argumento inutilizado. Nenhuma regra de cálculo ou campo da ficha alterado.
- Testes de ausência do componente antigo e seleção nativa desktop/mobile; cache PWA versionado. Sem exclusão de imagens ou dados. Não remover rotas e aliases legados usados por links anteriores.

## Etapa 3 — carregamento inicial
- Linha do Tempo: eliminado o renderizador antigo, que criava a cronologia estática antes de o gerenciador moderno reconstruí-la. O índice de eventos continua disponível no boot; visitantes só montam o DOM na primeira consulta, link direto ou busca local (que percorre o DOM). Autenticados continuam a montar a cronologia antes do editor capturar IDs e baseline. Atualizações simultâneas são agrupadas; após a primeira montagem, o comportamento de atualização permanece. Não modificar cálculos, dados, privacidade ou rotas.
- Favoritos: uma leitura/parse de localStorage por passagem de atualização ou montagem, no lugar de leituras repetidas por card. Preservados formato e persistência.
- Mantidos 39 scripts de boot nesta etapa: dependências síncronas de busca, dados, grafo, editor e links tornam arriscado adiar módulos inteiros sem contrato equivalente. Ganho pretendido é redução de montagem DOM e trabalho síncrono, não uma redução de requisições já medida. Testes de primeira consulta, deep links, busca local e regressões; atualizar SW. Validar antes de publicar.

## Etapa 4 — imagens e recursos visuais
- Inventário por SHA Git em 68 retratos/imagens públicas elegíveis: 68 derivados menores disponíveis. Originais 25.371.770 bytes; derivados correspondentes 5.230.250 bytes (redução potencial de 79,4% para uma transferência de cada imagem, não medida de tráfego real). Nenhum original, mapa, HQ ou enquadramento alterado. Dois derivados sem correspondência no inventário atual foram preservados para evitar impacto em histórico/compatibilidade.
- API de miniaturas: antes baixava o original para obter o SHA e depois o derivado. Agora consulta HEAD a cada solicitação, compartilha índice de metadados dos caminhos públicos por revisão imutável e lê diretamente o derivado correspondente. Confere identidade/tamanho, usa original se ausente ou falhar. Cache frio tem custo de consulta da árvore; não afirmar ganho de latência sem medição. Sem alteração de contratos de API, acesso privado, upload, fontes ou cache HTTP. Teste sintético cobre concorrência, atualização, ausência, falha e isolamento de caminhos.
- Capa: clones dos cards de protagonistas deixam de herdar marcadores de listeners e IntersectionObserver que não foram clonados; os fallbacks de retrato e a observação são reinstalados pela hidratação existente. Preservados zoom e imagem original na ficha.
- Mantidas compressão existente, lazy loading de retratos, páginas/miniaturas de HQs e preloading de páginas adjacentes. Não recomprimir mapas com texto, artes ou PDFs sem verificação visual comparativa.

## Etapa 5 — backend, cache e PWA
- PDF oficial fixo: 16 partes Base64, 7.638.812 bytes no Git; continua opcional. Apenas 16 caminhos públicos exatos, sem query, usam cache-first. Reuso offline e migração permanecem. Comprimento e SHA-256 oficiais preservados; cache inválido tenta reload quando online. Atualização futura do PDF exige nova identidade/versionamento e revisão da migração. Nenhum byte do PDF alterado.
- Health público: deduplicação apenas de requisições simultâneas, sem TTL nem cache de autenticação, dados privados ou escrita; falhas não ficam memorizadas.
- PWA: remove update redundante após register; verificações automáticas ao retornar à aba limitadas a uma por minuto e deduplicadas quando simultâneas. Verificação manual imediata (ou usa verificação em curso). Mutação de DOM administrativo só revisa controles offline.
- Mantidas 10 funções serverless, contratos, no-store, exclusão de APIs/arquivos cifrados do cache, rascunhos e chaves legadas. Não consolidar APIs ou limpar armazenamento indiscriminadamente.
- Testes de cache-first, reload, escopo, autorização, health e parte PDF offline. Economia depende de cache aquecido; não equivale a velocidade medida.

## Etapa 6 — regressão de baseline administrativa
- Primeira execução cumulativa: 102 verificações estáticas aprovadas, 115 testes de navegador aprovados, 3 ignorados, 2 falhas da mesma asserção administrativa em desktop/mobile. As 22 rotas não tiveram erros JS nem overflow. O editor podia capturar baseline antes de materializar a cronologia; campos posteriores pareciam edições locais. Corrigida a ordem antes de aplicar overrides e restaurar rascunhos, inclusive carregamento antecipado de ferramentas em contexto de teste. Mantido o DOM sob demanda para visitantes. Testes asseguram ausência de falsos pendentes e detecção de edição real. Nova versão SW para atualização consistente.
