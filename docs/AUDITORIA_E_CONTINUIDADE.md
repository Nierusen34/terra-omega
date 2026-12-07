# Terra Omega — protocolo de auditoria e continuidade

## Acesso
- Produção: https://terra-omega-rpg.vercel.app/
- Repositório: Nierusen34/terra-omega, main.
- Em chat, usar GitHub para ler e modificar código e verificar resultados. Para inspeção gráfica, consultar o workflow Terra Omega comprehensive site audit: capturas JPEG e inventário de controles por rota/dispositivo; o log contém AUDIT_ROUTE, AUDIT_SUMMARY e AUDIT_IMAGE_PART para a rota selecionada. Para inspeção manual interativa, usar Work/Computer Use se disponível.
- Acionar workflow manualmente pelo GitHub Actions ou por commit de auditoria com [site-audit], sem [vercel-hook] quando não se deseja publicar. A auditoria pública bloqueia requisições que escrevem dados. Testes administrativos devem usar dados fictícios isolados. Não clicar indiscriminadamente em controles destrutivos em produção.
- Inventário não é teste de comportamento de todos os botões: criar casos explícitos com resultado esperado para cada fluxo novo, incluindo estados de erro, mobile, teclado, offline e permissões.

## Checkpoint
- Versão oficial 2.0; ficha V5 RC19. Última produção confirmada antes desta auditoria: 4556cc0 (criador de ameaças e cofre da mesa). Conferir SHA de produção e Actions em cada retomada.
- Implementados: persistência JLU, totais e capa PDF, galeria e vínculos explícitos, combate, cenas, ameaças, cofre privado manual, expiração de autenticação, biblioteca e PWA sob demanda.
- Pendentes: central da campanha, imagens e grafo, limitação distribuída de login, auditoria integral das regras e automatizações, validação autenticada real em dispositivos distintos, versão 2.1.
- Respeitar o cânone Terra Ômega, livro básico JLU, ficha rápida, privacidade do Mestre e identidade VANGUARD HEROIC 01. Não alterar fichas reais durante testes.

## Continuidade entre conversas
Quando o contexto ficar longo ou houver sinais de perda de continuidade, atualizar este checkpoint com SHAs, estado dos testes, decisões, bugs e próxima ação. O usuário precisa abrir a nova conversa no projeto JLU; não há ação disponível para criar chats automaticamente. Mensagem sugerida: "Retome o Terra Omega a partir de docs/AUDITORIA_E_CONTINUIDADE.md no GitHub. Confira o HEAD, a versão de produção e os últimos testes antes de continuar. Preserve cânone, arte e dados."

## Auditoria inicial — 07/12/2026
- Run 47822638269: desktop 22/22 rotas, nenhum erro JS, overflow ou imagem quebrada detectado na amostra; 25 testes funcionais desktop e 25 mobile passaram. Captura desktop da capa recuperada dos logs e inspecionada visualmente. Mobile: falsos positivos por tentativa de clicar em menu lateral recolhido; auditoria corrigida para abrir menu, clicar na rota e verificar fechamento. Não significa que todos os botões foram testados.
- A auditoria agora gera previews de até três rotas, com identificadores AUDIT_IMAGE_PART <slug> <índice> <base64> e AUDIT_IMAGE_END <slug> <comprimento>. Recuperar logs, concatenar partes por slug e verificar comprimento antes de visualizar. Service workers bloqueados na inspeção pública para garantir interceptação de métodos de escrita; offline segue testado no ambiente isolado.

## Retomada após auditoria 2
- Run 47823211680: 22/22 rotas desktop e mobile, 50/50 testes isolados, nenhum erro JS ou overflow horizontal; capturas reais JLU recuperadas nas duas resoluções. Infraestrutura funcional, cobertura individual de todos os controles ainda incompleta.
- Pacote seguinte: central pública da campanha, proteção contra resposta atrasada das sessões privadas, índice de nós na renderização do grafo, uniformização dos controles JLU RC20. Verificar execução Vercel antes de declarar publicado.
- Atenção de segurança: conteúdo marcado restricted permanece no HTML estático. Ocultar via CSS/JS não equivale a criptografar. Planejar migração autenticada e reversível sem perder cânone; não declarar resolvida nem reproduzir conteúdo privado em relatórios.

## Segurança complementar
- RC20 f784196 publicada. Seis blocos `restricted` são spoilers por definição atual; conversão para Mestre exige confirmação do editor. Ferramenta Administração > Proteger blocos restritos criada, migração atômica para cofre AES-256-GCM com preservação de overrides, recuperação em visão completa autenticada. Não executar sem confirmação; histórico público antigo permanece acessível. Campos migrados ficam somente leitura no site, sem editor público. Backup completo inclui cofre de blocos e rascunho de mesa quando existentes.
- Login: limitação local por instância, não distribuída. WAF/armazenamento compartilhado ainda necessário. Grafo: agrupa atualizações de retratos por frame; imagens originais preservadas. Otimização binária e revisão integral JLU pendentes.

## RC21 / retratos e revisão JLU
- Pacote 8e560e6 publicado. Revisão livro pp. 65, 103, 128–130, 203 e 213: Força de Aceleração +3 Agilidade/Grau (aviso manual, sem alterar fichas antigas); incompatível com Velocidade Sobre-Humana. Iniciativa importada considera +5 de Velocidade Sobre-Humana quando não conflitante e penalidade de Mente de O Gênio; demais efeitos situacionais manuais. RD continua manual.
- Miniaturas WebP até 640 px geradas pelo workflow portrait-thumbnails, vinculadas ao SHA do arquivo original. Apenas cards pequenos e grafo; API retorna original caso miniatura não exista. Não altera originais, HQs ou mapas. Publicar o HEAD gerado após confirmar geração, Quality Gate e browser gate; o commit do bot por si só não dispara Vercel. Auditoria integral JLU ainda pendente. Migração dos seis spoilers exige confirmação do editor.

- Geração confirmada: commit 76f1486, 58 derivados, 17.430.815 bytes originais vs 4.201.206 bytes derivados (75,9% menor para o conjunto de navegação, não para o site inteiro). Smoke de produção registra bytes reais do retrato Riot; auditoria ampla agora dispara após deploy bem-sucedido, com captura focada na ficha e grafo. Conferir Actions e SHA antes de declarar RC21 publicada.

## RC22 / validação
- RC21 1839bdf publicada: auditoria automática 47870132404, 22/22 desktop e mobile, 52/52 testes, zero erros JS/overflow. Riot 307.616 -> 95.742 bytes em produção. WAF: projeto localizado, leitura firewall negada (404 de escopo); reautenticação Vercel necessária, não substituir configuração às cegas.
- RC22: regra específica p. 103 limita Força de Aceleração a Velocistas, não sugere custo para combinação inválida; custos manuais preservados, alerta explícito. Campos de custo sem alteração não perdem marcador automático. Tensão no Modo Mesa baseada na tabela p. 211 (25 combinações verificadas; S usa Atributo Base; D–A Impossível é mínimo). Teste Playwright acrescentado. Confirmar publicação e auditoria. Revisão de todos os efeitos e exceções ainda não concluída; não declarar certificação integral. Migração de spoilers continua voluntária; histórico público permanece.

## Transição para pré-lançamento 2.1
- RC22 1e3eac7 confirmada na Vercel (47871914249); auditoria 47872321094: quatro jobs aprovados. Plano atualizado em docs/PRE_LANCAMENTO_2_1.md.
- Primeiro pacote de segurança do ciclo: validação estrita de tokens, falha fechada se chave ausente, no-store centralizado, teste isolado de assinatura/expiração/formato/cache e 10 sondagens anônimas de leitura no smoke. Conferir resultados do novo commit e da produção; não afirmar aprovação antes dos logs.
- Não abrir conversa automaticamente: usuário deve criar novo chat JLU e indicar os dois documentos. Autorização para continuar etapas técnicas já dada; congelar funcionalidades e não lançar 2.1 antes da validação final.

## Pré-lançamento — retomada 07/12/2026
- 5266594: Quality Gate 47873123246 aprovado, testes de token confirmados nos logs; deploy 47873123330 aprovado, SHA esperado ativo e 10 sondagens anônimas aprovadas. Browser gate 12/12. Auditoria anterior 47872321094: 22 rotas por resolução, 27+27 testes isolados, zero erros JS/overflow; inventário 1720/1124 controles, não equivale a cobertura de cada controle.
- Firewall Vercel consultado novamente: 404 de permissão, reautenticação necessária. Não alterar chaves nem migrar os seis spoilers sem decisão específica.
- Novo pacote: PWA exclui respostas Cache-Control private/no-store inclusive na tradução, reconhece caminhos privados percent-encoded; cache versionado. Testes isolados de política e login (limitação local, reset, CORS), sem dados reais. Conferir Quality Gate, browser gate, SHA de produção e auditoria antes de marcar aprovado. Limite de login ainda NÃO distribuído. Versão permanece 2.0.

## Pré-lançamento — auditoria de Origens
- 8b2bf29 publicado, deployment 47873938396 concluído com sucesso, smoke com SHA esperado e dez sondagens privadas aprovadas. Auditoria 47873530365 do pacote anterior 5266594: quatro jobs aprovados, 22+22 rotas, 27+27 testes, zero erros JS/overflow. Auditoria pós-8b2bf29 a verificar.
- Conferidos livro pp. 49–51, 53, 58–60, 71–72, 74–182 (cabeçalhos de custos), 183–195 (faixas de Conhecimentos e Traços) e Ficha Rápida. Catálogo tem 15 Origens, 15 Arquétipos, 94 entradas de Poder, 19 Conhecimentos, 36 Traços, 26 Limitações. Custos base dos poderes com tarifa expressa conferidos; Sentidos Aprimorados, Pedra Filosofal e Equipamento Único requerem tratamento específico/manual. Isso não certifica as descrições de todas as habilidades nem seus efeitos.
- Achados p. 58: Velocista não adquire Superpoderes fora do Kit; não sugerir custo dobrado. Novo Deus no Tier A pode escolher um Poder fora do Kit ao custo padrão; como a escolha não está registrada explicitamente, pedir custo manual em A/S, sem presumir quais poderes recebem desconto. Preservar custos já registrados quando a compra exige revisão. Incluídos testes de custo e aviso. Conferir novo Quality Gate e deploy. Nenhuma ficha canônica editada.

- a630bf8: novos testes de regra passaram, mas Quality Gate 47874568875 rejeitou divergência da versão de carregamento entre js/navigation.js e js/jlu-sheet.js. Corrigido no commit seguinte; não considerar a630bf8 aprovado/publicado. Revalidar antes de avançar.

## Pré-lançamento — recuperação
- 8b2bf29: auditoria ampla 47874342746 concluída com sucesso. ad8e5be: Quality Gate 47874889616 e deploy 47874889612 aprovados após corrigir divergência do carregador da ficha.
- Encontrados backup com SHA capturado depois das leituras e ausência de fichas compartilhadas. Correção fixa SHA antes de enumerar, verifica SHA/tamanho de cada arquivo, inclui cofres opcionais e arquivos criptografados JLU, bloqueia árvore truncada, impede exportação pública de qualquer arquivo criptografado e recusa snapshot JSON acima de 3,5 MB. Restauração segue restrita ao escopo existente; não restaura fichas compartilhadas nem cofres novos automaticamente. Teste isolado com GitHub simulado, sem dados reais. Confirmar Quality Gate, deploy e auditoria antes de declarar aprovado.
- Backup real exige sessão autenticada do editor. JSON não inclui imagens binárias, fichas locais ou chaves; preservar commit Git, exportações locais e chaves separadamente. Não restaurar produção para testar. Guias e roteiro de beta em docs/GUIAS_E_NOTAS_PRE_LANCAMENTO_2_1.md.

## Pré-lançamento — revisão da criação do Herói
- Produção 0fc2d17 confirmada READY; Quality Gate 47875640966, deploy 47875640843 e auditoria 47876068897 (quatro jobs) aprovados. A auditoria 47875253514 também foi aprovada após rerun. Backup real/restauração isolada ainda pendentes.
- Livro pp. 49–51, 53, 60, 167 e Ficha Rápida consultados: bases e escolhas D–S, PAX 5 por +3, Determinação 2 PAX por ponto, representação de Sistemas de Força. Corrigida isenção de Potência: exige confirmação explícita da melhoria e correspondência do Grau de um único Exoesqueleto (G1=10, +3 por Grau); quando válida não é compra direta sujeita ao limite do Tier. Sem Grau inequívoco ou valor correspondente, alerta e não concede isenção. A Potência de uma ficha não é alterada. Revisão de Limitação de todos Heróis e número/duplicidade de habilidades do Arquétipo D–S; apenas avisos, não remove escolhas. Testes sintéticos. Confirmar quality, deploy e auditoria do novo commit.
- Tier S: mantém provisoriamente custo dobrado acima de +21; texto p. 50 admite discussão sobre aplicar 10 PAX a todas compras no Tier S, e Ficha Rápida calcula 5 por +3 sem distinção. Não alterar sem esclarecer interpretação de mesa. Benefícios de Origem, evolução de gratuidade e efeitos individuais seguem em auditoria.

## Pré-lançamento — benefícios de Origem (07/12/2026)
- be3b452 READY na Vercel; Quality Gate 47885737988, deploy 47885738024 aprovados. Auditoria 47886156912 em andamento ao iniciar revisão. Livro pp. 53–60, 71–72, 78, 154, 170–171, 176, 192 e Ficha Rápida consultados. Grau gratuito do Kit distinto dos benefícios de Origem. Nova aquisição assistida registra custo automático de Grau 1 quando inequívoco; evolução do mesmo Poder mantém marcador, desconta um Grau concedido pela Origem; custos manuais existentes preservados e divergências avisadas. Não presume desconto combinado na mesma linha nem evolução de Artefato fora do Kit; Sentidos Aprimorados e outras tarifas especiais permanecem manuais. Valida Artefatos (Portador ou concessão, exceção Herança Amazona; Braceletes exigem Amazona), escolhas catalogadas de Arquétipo e impede sugestões contraditórias de Kit pela biblioteca. Novo teste sintético cobre seis benefícios e exceções. Sem alteração de fichas reais. Confirmar quality, deploy e auditoria.
- P. 154 confirma desconto de 1 PAX/Grau para uma única tradição Homo Magi escolhida na criação, imutável; mantém manual para evitar presumir escolha. Construto (Melhoria/elemento), Clone (matriz e Algo Mais), Ascensão Divina, efeitos circunstanciais, requisitos específicos de habilidades e Tier S ainda requerem revisão. Não considerar auditoria mecânica integral concluída.

## Auditoria das 15 Origens — 07/12/2026
- fa27869 confirmado READY, Quality Gate 47886474422, deploy 47886474536, auditoria 47886893702 aprovados. Conferidos livro pp. 53–59 e 154, Ficha Rápida p. 2. Matriz de revisão em docs/AUDITORIA_ORIGENS_JLU.md. Correções: escolha explícita de tradição Homo Magi, elemento e Computador Embutido de Construto, Ascensão Divina selecionada no A/S, limite de Metahumano, alerta Sangue de Krypton por Tier, revisão Clone/Mítico. Convenção de preenchimento em linhas existentes, não regra de mesa. Não presumir escolhas ou sobrescrever custos manuais. Ainda manual: Clone, efeitos circunstanciais, outros Poderes fora do Kit de Novo Deus, imutabilidade da escolha de tradição (controle editorial), interação crédito/benefício. Confirmar testes e deploy; não certificar todas as mecânicas.

## Poderes — lote 1: Treinamento Marcial
- 7cc2000 READY; Quality Gate 47888062007, deploy 47888062295 e auditoria 47888452654 aprovados. Livro pp. 71–78 e Ficha Rápida pp. 2–3 reabertos. Catálogo contém 3 treinamentos, 50 técnicas e Treinamento Adicional. Corrigida elegibilidade vs aquisição, custos de ativação por Grau, Passivas, compra repetível e pré-requisito de Treinamento Adicional. Sem automatizar escolha, efeitos ou consumo de Determinação no Modo Mesa. Teste real das funções e 50 títulos. Documentação docs/AUDITORIA_PODERES_JLU.md. Confirmar quality/deploy/auditoria; nenhum dado canônico modificado.
