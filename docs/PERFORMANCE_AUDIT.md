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
