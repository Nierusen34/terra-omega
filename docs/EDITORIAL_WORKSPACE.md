# Terra Ômega — Editorial Workspace

Base: produção 571e90c699d3c077cc4a3a1df7d5f1ac4d4ebb40. Escopo: consulta e documentação do Universo Oblívio, sem VTT. Este ciclo não altera regras JLU, cânone, artes, API, modelo de privacidade ou publicação. Os seis módulos continuam com suas fontes de verdade e fluxos existentes. Alterações somente em branch de trabalho até validação cumulativa.

## Roadmap
1. Arquitetura administrativa universal.
2. Central Editorial: substituir atalhos dispersos por entrada única, reutilizar gerenciadores atuais; manter publicação, diagnóstico, backup, mídia e Mestre acessíveis.
3. Personagens: abas reais, prévias, estado de edição, acessos contextuais.
4. Organizações: gerenciador e editor no mesmo padrão; preservar a limitação atual de privacidade do arquivo de organizações.
5. Sessões: consulta, criação e edição; preservar Diário e visibilidade.
6. Linha do Tempo: gerenciador, datas, ordem e referências; preservar IDs, links e privacidade.
7. Relações e Grafo: entidades, conexões e layout existentes, sem alterar posições ou regras.
8. Taxonomias: preservar categorias fixas, referências e classificações.
9. Integração: reduzir duplicações comprovadas, retornos contextuais e avisos de edição.
10. Auditoria cumulativa desktop/mobile, acessibilidade, PWA, privacidade, publicação.

## Etapa 1
- Estender adminFoundation, não criar framework: normalize, slugify, unique, seleção e filtros continuam; createTabs, createDraftTracker e setEditorialStatus são opt-in.
- createTabs(root,initial): pares data-ew-tab/data-ew-panel com IDs únicos; controla hidden/ARIA e foco via teclado. Campos permanecem no DOM. Usar uma instância por editor e destroy ao desmontar. Não vincular automaticamente as abas legadas.
- createDraftTracker(snapshot,onChange): snapshot determinístico e normalizado pelo editor, reset após hidratação/salvamento confirmado; refresh após alteração. Sem persistência, sem publicação, sem incluir segredos desnecessários. Cada editor continua responsável por avisos de saída e pelo save real.
- setEditorialStatus: idle/dirty/saving/saved/error, texto seguro, aria-live. Diferenciar salvar local, salvar dados e publicar produção conforme fluxo real.
- CSS administrativo com escopo data-editorial-module, seis superfícies marcadas. Tokens derivados do tema atual, campos legíveis, foco, opções de select, ações e tamanhos mobile. Nenhum layout estrutural, campo, handler ou contrato de edição substituído. CSS carregado pelo núcleo administrativo, não pela página pública ou login isolado. Se falhar, CSS legado permanece. Sem novo script de boot, fonte externa ou dependência.
- Teste estático/isolado de baseline, escopo e status; teste browser de carregamento, navegação por teclado e conservação dos valores. Versão PWA atualizada. Não afirmar aprovação antes da execução.
- Etapa 2 aplicará a central e fluxo de navegação; etapas seguintes adotarão explicitamente os componentes. Não instalar confirmação de saída genérica que possa interromper salvamentos independentes de mídia ou dados privados.

## Etapa 2 — Central Editorial
- Entrada principal coloca Universo e campanha antes de Conteúdo e mídia, Mestre e ferramentas, e Continuidade e publicação. Os seis cartões têm ações principais consistentes e criação contextual onde já existe caminho seguro. Personagens: consulta, criação e lote; Organizações, Relações/Grafo e Taxonomias: gerenciadores existentes; Sessões e Linha do Tempo: navegação canônica para o acervo, com registro/novo evento separados. Nenhuma nova fonte de dados ou listagem duplicada. A consulta pública autenticada é provisoriamente o gerenciador até as etapas especializadas.
- Mantidos 14 módulos, login leve, todas as ferramentas operacionais, alertas de migração, textos pendentes (agora junto ao início), checkpoint e histórico. Nenhuma modificação em persistência, visibilidade, dados ou APIs. Sem nova dependência, CSS no arquivo administrativo já existente. Não há busca global nova nem navegação entre fichas com rascunhos ainda; serão avaliadas nas etapas específicas.
- Testes de estrutura e navegação em ambos os viewports. Produção permanece intacta até etapa 10.

## Etapa 3 — Editor de personagens
- Seis abas reais: Identidade, Retrato, Organização, Ficha, Relações, Mestre. Campos permanecem no DOM e IDs/contratos anteriores são preservados. Prévia do resumo do card com texto atualizado em tempo real e retrato pelo renderizador existente. Cabeçalho e ações permanecem visíveis, apenas corpo rola. Status do card explicitamente separado da classificação.
- Seções recolhíveis, reordenáveis, duplicáveis e removíveis; o coletor existente preserva ordem, HTML e visibilidade. Sem novo editor rico ou duplicação de dados; prévia textual completa da ficha pública será avaliada na integração final.
- Baselines independentes de ficha, segredos, fonte e enquadramento. Aviso ao fechar/cancelar/sair para grafo; salvamentos independentes mantidos. Para salvar ficha, resolver previamente ajustes de mídia pendentes; descartar ajustes de mídia é ação explícita. Atualização de runtime não sobrescreve ajustes pendentes. Segredos não são armazenados fora do modal, respostas assíncronas antigas são descartadas após mudança de personagem/fechamento. Nenhuma alteração de API ou modelo de acesso.
- Testes de abas, prévia, preservação de campos, alterações, seções e descarte incorporados à suíte. Mantida publicação em produção anterior.

## Etapa 4 — Editor de organizações
- Cinco abas reais (Identidade, Estrutura, Dossiê, Relações, Visibilidade), prévia do resumo institucional por ícone, nome, categoria, sede e liderança. Preservados todos os 16 campos e IDs permanentes, classificação e CRUD existente. Busca local por nome, categoria, alias e sede com normalização de acentos, acervo recolhível em celular, rodapé persistente.
- Baseline normalizada via adminFoundation; confirma descarte antes de fechar, criar ou trocar registro. Operações de escrita bloqueiam ações concorrentes e ignoram respostas obsoletas na interface. Logout fecha editor e limpa spoiler. Sem gravação de rascunhos localmente.
- API atual não possui campo de imagem institucional, membros com papéis formais ou visibilidade Mestre; não inventar suporte. Personagens relacionados, locais, rivais e subunidades continuam referências textuais, sem alterações automáticas no grafo. Spoiler é ocultação de interface, não criptografia; aviso explícito. Nenhuma alteração de API, dados canônicos ou regras de privacidade.
- Teste de navegador com dados e escrita simulados, busca, troca protegida, abas, preview, persistência e logout. Produção intacta.

## Etapa 5 — Editor de sessões
- Quatro abas (Identificação, Narrativa, Conexões, Visibilidade), prévia administrativa do resumo do registro (título, datas, visibilidade e contagens), rodapé persistente e retorno ao Diário existente. Todos os oito campos e IDs preservados. Nenhuma lista duplicada, novo módulo ou vínculo automático.
- Baseline normalizada, rascunhos importados tratados como não salvos; confirmação antes de cancelar, trocar registro, abrir novo ou retornar ao Diário. Validação de título leva à aba correta. Escrita bloqueia ações concorrentes; erro mantém formulário. Logout limpa campos e prévia, respostas de escrita obsoletas não repovoam runtime privado. Alterar sessão Mestre existente para Público/Spoiler exige confirmação explícita. Mantidos POST/DELETE, capability de Spoiler, armazenamento criptografado e publicação existentes. Visibilidade é do registro inteiro, não de campos isolados.
- Testes cumulativos atualizados para abas; teste de fluxo privado com escrita simulada, confirmação, rascunho importado e logout. Produção permanece intacta.

## Etapa 6 — Editor da Linha do Tempo
- Cinco abas (Identificação, Cronologia, Acontecimento, Conexões, Visibilidade); prévia administrativa e chave numérica calculada pelo parser existente, sem alterar sua semântica, agrupamento ou ID permanente. Os nove campos e ações antigas são preservados. Eventos de sessão seguem delegados ao Diário, sem duplicação. Retorno à cronologia e reaproveitamento do CSS narrativo da etapa 5.
- Baseline normalizada, aviso de descarte, validação com foco na aba correta, bloqueio de escrita concorrente e confirmação ao desclassificar evento Mestre existente. Limpeza de campos e prévias no logout, proteção contra respostas antigas. A API, a criptografia, os links permanentes, a limpeza de overrides locais após escrita confirmada e as operações de exclusão diretamente no acervo continuam existentes. A prévia mostra a chave efetiva do parser, não promete validação de calendário nem posição ordinal absoluta.
- Testes estruturais e de navegador com escrita simulada, preservação de ID e chave, delegação para sessão e logout. Produção permanece intacta.

## Etapa 7 — Relações e Grafo
- Mantidos quatro modos (Entidades, Relações, Núcleos, Layout visual), agora com estado de aba acessível, teclado, contagem de resultados e filtro contextual de relações por entidade. A criação de relação nesse contexto utiliza a entidade como origem. Busca permanece local; não há nova coleção ou fonte de dados.
- Rascunho único monitorado por baseline compartilhada, sem reinicializar ao entrar por outro modo do editor. Confirmação de descarte e de mudança de registros originalmente Mestre, bloqueio durante persistência, limpeza do DOM administrativo no fechamento/logout e verificação de sessão após awaits. Undo estrutural/layout preserva também tombstones privados. Controle de revisão, API, imagens, geometria, posições, algoritmo de auto-organização e backup continuam existentes. Sem nova edição direta de ficha pelo grafo: acesso existente via referência/rota e editor de personagem mantido.
- CSS administrativo sob demanda; sem mudanças em dados canônicos. Teste de filtro, abas, rascunho, descarte e limpeza. Auditoria cumulativa ainda necessária.

## Etapa 8 — Taxonomias
- Quatro classificações existentes, abas acessíveis, busca por nome/ID, contagem e limites do backend (40 núcleos, 30 tipos, 30 status, 80 tags). IDs permanentes, ordem e contagem de uso preservados; reordenação desabilitada enquanto a busca filtra a lista. Fallbacks other/unknown continuam protegidos contra exclusão; all/featured reservados. Núcleos de personagens são distintos dos núcleos do Grafo; nenhuma sincronização automática.
- Rascunho compartilhado, nomes ainda não adicionados preservados por aba, aviso de descarte, bloqueio durante escrita. Atualizações de runtime não substituem um rascunho; divergência observada nas definições bloqueia salvamento até reabrir. Essa proteção local não é controle de revisão transacional do backend. Validação de limite evita truncamento silencioso, IDs novos seguem normalização de 60 caracteres. Nenhuma alteração de API, dados canônicos ou reconciliação de perfis privados. Contagens de uso dependem do acervo carregado, não são garantia de auditoria transacional.
- Teste de filtro, fallback, abas, rascunho, atualização externa e reabertura. CSS sob demanda. Produção intacta.

## Etapa 9 — Integração (parte A)
- Seis módulos com retorno à Central Editorial usando o guard do rascunho. Confirmação e rolagem de abas compartilhadas em adminFoundation; operações de persistência, mídia, logout e publicação mantêm os próprios contratos. Reentrada no editor de personagem não sobrescreve rascunho. Sem alteração de dados ou API.

### Etapa 9 — Integração (parte B)
- Navegação ficha ↔ editor de relações usa referência canônica exata e confirma saída, mantendo o atalho legado de foco/conexão no mapa. Não cria entidades automaticamente pelo novo atalho.
- Prévia textual da ficha pública sob demanda: somente perfil público e seções públicas, sem copiar HTML nem segredos; exclui elementos internos explicitamente ocultos/restritos, limpa ao fechar. É projeção textual, não renderização final ou garantia de classificação correta do conteúdo pelo autor.
- Fluxos auxiliares de mídia, publicação, cofre, backup e lote mantêm contratos próprios; não unificar à força. Testes de projeção e navegação; revisão visual cumulativa na etapa 10. Sem alterações de API ou dados.
