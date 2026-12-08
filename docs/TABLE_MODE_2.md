# Modo Mesa 2.0 — fundação e navegação

## Escopo inicial
Cinco áreas: Mesa, Combate, Cenas (cena, objetivos, pistas), Elenco (personagens, NPCs) e Consulta (mapas). As oito visualizações anteriores permanecem, com identificadores de rascunho compatíveis. Nenhuma regra JLU foi alterada.

## Arquitetura e pendências
- Modo Mesa e Modo Sessão compartilham o rascunho versionado em sessionStorage; trocar de aba interna preserva texto ainda não registrado. O armazenamento não equivale a um backup persistente.
- Cofre remoto AES-256-GCM: salvamento manual com revisão otimista e commit Git; não exige deploy para recuperar o rascunho. Não transformar cada interação em commit.
- O estado de combate, cenas e condições é temporário e não deve alterar fichas canônicas automaticamente.
- Próximas fases: controles de combate, consulta de fichas e regras com referência oficial, narrativa, recuperação/segurança (incluindo revisão de retenção local após logout), validação desktop/mobile/PWA.
- A nova navegação mantém os mesmos IDs de visualização e handlers, para preservar os testes existentes.

## Fase 3 — combate
- Livro básico pp. 38, 209, 213–216 e ficha rápida: iniciativa, determinação, turno e condições mantidos; nenhuma regra nova. Não aplicar automaticamente dano, condições, ações extras, regeneração, vantagem cumulativa ou efeitos de poderes.
- Ordem de iniciativa antes dos formulários; turno atual, próximo participante, ajustes de DET ±1/±5 e desfazer uma mutação de combate (memória desta abertura, não modifica ficha). Campos detalhados e criação em módulos recolhíveis.
- Importação mantém uma referência limitada aos atributos, poderes, traços, conhecimentos, limitações, bloqueio/esquiva, sem alterar a ficha compartilhada. Rolagem de referência d20/d6/d8/d12 com modificador manual e seleção simples de vantagem/desvantagem no d20; o Editor resolve exceções e resultados.
- Testes de navegador atualizados para a navegação e controles; homologação e produção continuam na etapa final.

## Fase 4 — narrativa e cenas
- Livro básico pp. 211 e 222–224: Tensão escolhida pelo Editor; relógios de 2/4/6/8 segmentos e avanço pelo resultado final (inclusive Quase!). Nenhuma alteração nas funções de cálculo.
- Cena editável, campos preservados no rascunho, arquivamento local com histórico de relógios e opção de transportar relógios para a próxima cena. Elenco, combate, objetivos e pistas não são reiniciados. Nenhuma publicação automática.
- Busca e filtros locais de elenco, objetivos e pistas; resumo dos relógios na Mesa e consulta de Tensão recolhível. Histórico é privado, não é automaticamente incluído no Diário.
