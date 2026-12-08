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

## Fase 5 — continuidade e segurança
- Salvamento protegido no cabeçalho de todas as áreas, consulta/recuperação na Mesa. GET antes do POST e expectedRevision no servidor; conflitos não sobrescrevem automaticamente. Cópia exata do estado enviado, mesmo se o Mestre continuar editando durante a requisição.
- Indicador distingue rascunho nesta aba, cópia protegida atualizada e falha de armazenamento. Aviso ao sair da página com alterações não protegidas, sujeito às regras do navegador. Sem escrita persistente em localStorage e sem autosave remoto a cada interação.
- Modo Sessão preserva nota não registrada, consolida cenas e relógios como rascunho privado por padrão quando contém informações Mestre; revisão humana antes de salvar no Diário. APIs de leitura de rascunho exigem autenticação; interface limpa ao perder acesso.
- Limites: cofre remoto depende de conexão, autenticação e configuração GitHub/Vercel, 200 KB por rascunho. Salvamento gera commit criptografado, mas não exige deploy para recuperação. sessionStorage é temporário e não criptografado, não protege contra acesso direto ao perfil do navegador; fechar a aba offline pode perder progresso não salvo. Nenhuma sincronização contínua nem apagamento automático do cofre.

## Fase 6 — acabamento e checkpoint
- Ajustes de layout em celulares (cinco áreas na parte inferior, cabeçalho flexível, área de trabalho rolável, alvos de toque e foco visível). Desktop mantém navegação superior.
- Modo Sessão e Mesa compartilham estados de objetivos e pistas; campos e notas em edição são preservados na transição; conclusão considera cena ainda em edição e não descarta dados.
- Rolagem rápida evita reutilizar modificadores de outro participante/tipo de dado. Regra de DET esgotada conforme p. 213; marcação manual. Vantagem/desvantagem conforme livro p. 34, modificadores cumulativos permanecem manuais.
- Testes integrados adicionados: transição entre modos, ajuste de DET, iniciativa, arquivamento, atualização de cópia, conflito remoto simulado, largura responsiva. Checkpoint oficial [vercel-hook] executa testes JLU em desktop/mobile, preflight e smoke de produção antes de confirmar publicação. Cofre real e PWA instalado exigem teste manual autenticado; não usar dados canônicos nos testes.
