# Modo Mesa 2.0 — fundação e navegação

## Escopo inicial
Cinco áreas: Mesa, Combate, Cenas (cena, objetivos, pistas), Elenco (personagens, NPCs) e Consulta (mapas). As oito visualizações anteriores permanecem, com identificadores de rascunho compatíveis. Nenhuma regra JLU foi alterada.

## Arquitetura e pendências
- Modo Mesa e Modo Sessão compartilham o rascunho versionado em sessionStorage; trocar de aba interna preserva texto ainda não registrado. O armazenamento não equivale a um backup persistente.
- Cofre remoto AES-256-GCM: salvamento manual com revisão otimista e commit Git; não exige deploy para recuperar o rascunho. Não transformar cada interação em commit.
- O estado de combate, cenas e condições é temporário e não deve alterar fichas canônicas automaticamente.
- Próximas fases: controles de combate, consulta de fichas e regras com referência oficial, narrativa, recuperação/segurança (incluindo revisão de retenção local após logout), validação desktop/mobile/PWA.
- A nova navegação mantém os mesmos IDs de visualização e handlers, para preservar os testes existentes.
