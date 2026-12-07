# Terra Omega 2.1 — plano de pré-lançamento

Estado: Release Candidate, congelamento de novas funcionalidades. Produção confirmada RC22 (1e3eac7), deploy 47871914249, auditoria 47872321094 com quatro jobs aprovados. Não confundir RC22 com versão oficial 2.1. Conferir HEAD e deployment_commit em cada retomada.

## Critérios de aceite
1. Segurança: testes unitários de token e probes anônimos de APIs privadas; confirmar WAF distribuído após reautenticação da integração Vercel (leitura negada); decidir seis spoilers; preservar chaves atuais e planejar backup/rotação sem tornar cofres ilegíveis. Não publicar informações privadas nem reescrever histórico sem autorização específica.
2. JLU: conferir catálogo e fórmulas pelo livro básico e ficha rápida anexados ao projeto. Revisar por categoria, documentar páginas, cobertura real e exceções manuais. Não inventar regras nem mudar fichas reais. Testar Tier, PAX, poderes, origens, arquétipos, exportação/importação/compartilhamento. Não declarar revisão integral sem evidência.
3. Visual e funcional: auditoria 22 rotas x desktop/mobile; recuperar capturas por logs, ampliar testes explícitos de controles, modais, navegação, erros, foco, contraste. Usar dados fictícios em testes de edição. Não confundir inventário de controles com execução de todos.
4. PWA: offline, cache, atualização, conexão lenta, Android/iOS. Emulação não substitui aparelhos reais; solicitar participação apenas onde necessário.
5. Recuperação: backup completo autorizado, teste de restauração isolado, fichas e cofre em dispositivos distintos, checkpoint e reversão. Não sobrescrever conteúdo existente.
6. Beta fechado: grupo real, pelo menos uma sessão, registrar problemas e corrigir. Preparar guia do jogador, guia do Mestre e notas da versão; revisar direitos de uso de materiais DC/livro antes de divulgar além do grupo.
7. Release: somente após critérios acordados, atualizar versões, criar release GitHub, publicar e auditar. Manter 2.0 até então.

## Próxima ação
Verificar o commit de segurança pré-lançamento e sua publicação; obter logs da auditoria automática. Prosseguir com revisão de permissões, segurança e auditoria mecânica; registrar bloqueios reais. O firewall requer reautenticação do usuário, e a migração dos spoilers exige decisão explícita. O beta exige participação dos jogadores. Não adicionar grandes recursos antes da versão 2.1.

## Evidências da retomada — 07/12/2026
- 5266594: quality, browser, smoke e auditoria ampla aprovados (47873123246, 47873123330, 47873530365). 8b2bf29: segurança de cache e teste local de login aprovados, publicação confirmada (47873938437, 47873938396); auditoria pós-deploy ainda a conferir.
- Revisão mecânica em andamento: bases de Tier D–S e categorias/custos de catálogo conferidos parcialmente pelo livro; restrições de Velocista e exceção Ascensão Divina revisadas com testes novos. Efeitos individuais, benefícios de Origem, equipamentos, casos especiais, revisão de Tier S, exportação/compartilhamento e demais cenários continuam sujeitos a cobertura explícita.
- Bloqueios de release mantidos: WAF sem acesso de leitura, decisão de spoilers, teste autenticado em aparelhos reais, restauração isolada e beta de sessão real. Versão oficial permanece 2.0.

## Recuperação e beta
- Novo pacote de recuperação: snapshot consistente, JLU compartilhado criptografado, verificação de integridade e árvore completa, teste isolado da restauração. Aguardam validação automatizada; backup autenticado real e restauração em ambiente independente continuam necessários.
- Guias e roteiro de beta: docs/GUIAS_E_NOTAS_PRE_LANCAMENTO_2_1.md. Ainda não são notas de uma versão lançada.

## Revisão da criação — 07/12/2026
- 0fc2d17 publicado e auditado (47875640966, 47875640843, 47876068897). Novo pacote valida Sistemas de Força por Grau e confirmação, Limitação e quantidade de habilidades de Arquétipo. Testes de regressão sem fichas reais; aguardam execução. Revisão do Tier S, benefícios de Origem e efeitos individuais ainda aberta. Não lançar 2.1.

## Benefícios de Origem
- be3b452: Quality Gate e deploy aprovados, SHA READY. Novo pacote valida evolução de benefícios gratuitos, requisitos gerais de Artefatos e escolhas de Arquétipo; mantém exceções manuais. Quality/deploy/auditoria do pacote novo pendentes. Não modificar fichas canônicas. Continuam pendentes validação de Homo Magi, Construto, Clone, Ascensão Divina e efeitos específicos, segurança distribuída, testes reais e beta.

## Revisão das 15 Origens
- fa27869 publicado e auditado (47886474422, 47886474536, 47886893702). Matriz de auditoria em docs/AUDITORIA_ORIGENS_JLU.md. Novo pacote de escolhas explícitas e avisos, testes de regressão. Aguardar quality/deploy/auditoria. Próximo: efeitos individuais dos Poderes e integração Modo Mesa; segurança distribuída, testes autenticados reais, restauração, beta continuam bloqueadores.

## Poderes — lote 1
- 7cc2000 publicado e auditado. Treinamento Marcial revisado; quatro entradas de Poder, 50 técnicas, regras de aquisição e ativação. Novo pacote aguarda validação. Ficha sem registro estruturado de técnicas escolhidas; efeitos e consumo de Determinação continuam manuais. Próximo lote Superpoderes; não certificar 94 entradas integralmente.

## Poderes — lote 2
- 786415d publicado e auditado (47891475646, 47891475433, 47891885562). Lote 2: seis Superpoderes, 49 habilidades, correções de metadados e avisos. 10/94 entradas nos lotes, não certificação integral. Novo pacote aguarda quality/deploy/auditoria. Modo Mesa continua manual quanto a Carga, efeitos temporários e manutenção; próximo Campo de Força. Mantidos bloqueadores da versão 2.1.

## Poderes — lote 3
- 6b98dab publicado e Quality Gate aprovado; auditoria pós-deploy a confirmar. Lote 3: seis entradas, 60 habilidades e uma lista de opções (pp. 86–95), 16/94 acumuladas. Novo pacote aguarda validação; efeitos de defesa temporários e controle de DET manual no Modo Mesa. Próximo Disparo Energético. Versão oficial 2.0.

- 51b90ac: rejeitado no Quality Gate por asserção textual antiga de elegibilidade marcial; teste novo passou. Corrigida a asserção em commit posterior, sujeito a revalidação. Auditoria de 6b98dab aprovada (47894169746).

## Poderes — lote 4
- 8dd7405 publicado e Quality Gate aprovado; auditoria ampla a confirmar. Sete entradas/58 habilidades pp. 95–103, correção de habilidade omitida, custos especiais e avisos, 23/94 acumuladas. Novo pacote aguarda testes e publicação; próximos Superpoderes a partir de Força de Aceleração. Efeitos de combate ainda manuais. Sem release 2.1.

## Poderes — lote 5
- e2c4ebf publicado; auditoria ampla a confirmar. Cinco Poderes pp. 103–110, 44 habilidades e uma regra geral, revisão de Força de Aceleração no Modo Mesa, correção p. 71 da Absorção de Memória. 28/94 entradas acumuladas. Novo pacote aguarda validação. Próxima Hidrocinese. Efeitos temporários continuam manuais; bloqueadores de release mantidos.

## Poderes — lote 6
- 4424ebc publicado, Quality Gate aprovado; auditoria ampla a confirmar. Oito entradas pp. 110–119, 68 habilidades; título e habilidade omitida recuperados, custos e avisos revisados, 36/94 acumuladas. Novo pacote aguarda validação. Próxima A Matriz Nuclear. Efeitos circunstanciais e DET ainda manuais. Não lançar 2.1.

## Poderes — lote 7
- 4fb8360 READY, quality aprovado; confirmar pipeline/auditoria. 4424ebc auditoria aprovada. Seis Poderes/55 habilidades pp. 119–127; 42/94 acumuladas. Avisos, metadados e Iniciativa Cronal de referência/importação. Novo pacote sujeito a validação. Próxima Metamorfose Corporal; efeitos circunstanciais e Defesa manual, bloqueadores 2.1 mantidos.

## Poderes — lote 8
- 2c947cf publicado, quality e deploy aprovados; auditoria ampla a confirmar. Lote 7 anterior a este; 4fb8360 auditado. Sete Poderes/55 habilidades pp. 127–134, 49/94 acumuladas. Novo pacote aguarda validação. Corpo Robusto: interpretação +2 Resistência por Grau pendente de decisão do Editor, comportamento atual mantido explicitamente como provisório. Próximo Supersalto. Efeitos temporários manuais e bloqueadores de release mantidos.

## Poderes — lote 9
- e0e7d66 READY, quality aprovado; confirmar pipeline/auditoria. 2c947cf auditoria aprovada. Cinco Poderes, 31 habilidades e 12 modalidades sensoriais, 54/94 acumuladas. Escolha explícita de Sentidos Aprimorados, preços diferenciados e custos especiais; pacote aguarda validação. Próximo Teletransporte. Bloqueadores 2.1 permanecem.

## Poderes — lote 10
- 02dc73d publicado e quality/deploy aprovados; auditoria ampla a confirmar. Seis Poderes pp. 140–147, 50 habilidades e 10 adaptações, três entradas recuperadas, 60/94 acumuladas. Novo pacote aguarda validação. Próxima Projeção Espiritual. Efeitos circunstanciais manuais, pendências editoriais documentadas, bloqueadores de lançamento preservados.

## Poderes — lote 11
- 8969b94 sem execução de pipeline localizada; 02dc73d era o último deploy confirmado. Novo pacote cumulativo: seis entradas/40 habilidades, 66/94 acumuladas; encerrada revisão de metadados dos Superpoderes. Quality Gate/deploy/auditoria ainda precisam confirmação. Regeneração por Rodada permanece manual com nota na importação. Próxima Magia, bloqueadores e decisões editoriais preservados.


### Checkpoint — revisão transversal
- Quality Gate de d7089d3 aprovado (47905545033); Smoke Test 47905583651 aprovado. Isso certifica aquele commit, não os posteriores.
- Decisões do responsável: Pedra Filosofal 15 PAX/Grau; Tier S seguir texto do livro sem adaptação; Equipamento Único manual. Catálogo, aviso e teste atualizados.
- Conhecimentos: PDF pp. 182–188 e Ficha Rápida pp. 2–3 consultados; 19 entradas, 57 habilidades e 4 PAX por Conhecimento, sem Graus. Teste permanente 9674769. Testes isolados: [{"pass":"JLU: 19 Conhecimentos, 57 habilidades, 4 PAX por Conhecimento e ausência de Graus (pp. 182–188)"},{"pass":"JLU: seis Artefatos finais, 18 registros, custos e exceções (pp. 180–182)"}]. Próximo: Traços e Limitações. Vercel atualizada e Quality Gate pós-alterações ainda não confirmados. Versão 2.0.


### Traços e Limitações — revisão transversal
- Livro local pp. 188–198 e Ficha Rápida consultados. Catálogo: 36 Traços (13 simples/4 PAX, 14 intermediários/6 PAX, 9 avançados/12 PAX), 26 entradas de Limitação incluindo categorias e regra opcional. Limitações comuns não concedem PAX; regra opcional reduz custo de evolução do Poder em 1, mínimo 2, exclui Artefatos e exige acordo do Editor.
- be67687: avisos de sete pré-requisitos de Traços, Portador, Bilionário, Intelecto Brilhante, Força Interior, Casca-Grossa e Limitações; modificadores e descontos existentes preservados, sem automação nova. Pré-requisitos são avisos, não bloqueios de compra; descontos e bônus especiais seguem revisão manual. 3e0add4: regressão permanente, executada isoladamente com sucesso (36 Traços, 26 entradas, 14 cenários).
- Checkpoint c7812ae: Quality Gate 47906205276, Vercel 47906204784, Pages 47906200984, Smoke 47906491541 e auditoria abrangente 47906592393, todos sucesso. Novos commits ainda sem certificação completa. Próximo: equipamentos, armas e armaduras; revisão de custos e atributos mantém pendentes descontos especiais. Versão 2.0; nenhuma ficha real alterada.


### Equipamentos — revisão transversal
- Livro básico pp. 69–71 e Ficha Rápida consultados por extração direta dos PDFs. 22 entradas adicionadas em d9bf8c7: 2 tipos de arma, 1 ampliação de alcance, 3 materiais especiais, 5 armaduras, 11 apetrechos. f7ffa15: categoria consultável e avisos de registro manual, não cumulatividade, armadura incompatível com Exoesqueleto, munição e usos. Não modificar esquema nem fichas reais. dc09ff7: teste de regressão isolado aprovado; b51f359: total geral atualizado de 205 para 227. Equipamentos comuns sem campo dedicado na Ficha Rápida: registro e modificadores manuais; não há novo rastreador funcional de usos no Modo Mesa. Equipamento Único permanece manual. Escudos não recebem tabela autônoma de custos nas pp. 69–71. Checkpoint afd63dd: Quality Gate 47907213738, Vercel 47907213727 e Pages 47907212450 aprovados; novos commits ainda aguardam confirmação do Quality Gate e deploy. Próximo: atributos, PAX, Tiers e evolução; revisar descontos especiais de Traços e cálculo Tier S. Versão oficial 2.0.


## Checkpoint integrado — 07/12/2026
- 7c673c0/c6808d2/f910b6d: Tier S, 10 PAX por incremento +3 comprado neste Tier, histórico explícito de compras anteriores a 5 PAX, importação/publicação preservam histórico. Fichas sem confirmação mantêm estimativa anterior com aviso; não certificadas individualmente.
- f72999c/e53dff1/f759657: importação para Modo Mesa permite nova sessão ou continuação, preserva DET atual inclusive zero e condições na continuação; não sincroniza automaticamente ficha publicada. Regressão textual de Regeneração corrigida.
- fa37181/a667e89/1e6baba: descontos de Bilionário e Intelecto Brilhante, prioridade de concessões de Origem, custos manuais preservados. Adaptação expressamente aprovada: Mordomo 12→9 PAX com Bilionário. Catálogo identifica regra própria.
- 1e6baba: Quality Gate 47909633465 (87 aprovações, 3 avisos, 0 falhas), Vercel 47909633600, Pages 47909631551, Smoke 47909803533 e auditoria 47909937477 aprovados. Auditoria: 22 rotas por dispositivo, 27 testes por ambiente desktop/mobile, 1720+1124 controles inventariados, zero falhas de rota, erros de página e overflow. Não equivale a testes de cada controle ou aparelhos físicos.
- Decisão do responsável: revisão e melhorias de segurança suspensas até nova solicitação. Firewall padrão confirmado após reconexão; nenhuma regra personalizada ativada. Não contratar recursos pagos ou sujeitos a cobrança por excedente. Pendências de segurança ficam adiadas, não certificadas nem resolvidas por essa decisão.
- Próxima fase: beta funcional fechado, teste em aparelhos reais, fluxo de ficha e Modo Mesa, PWA e recuperação não destrutiva conforme escopo autorizado. Não lançar 2.1 sem aceite. Nenhuma ficha canônica alterada.


## Aceite de publicação — 07/12/2026
Responsável autorizou publicar 2.1 sem beta fechado, com revisão adicional de segurança adiada e sem serviços pagos. Testes físicos, sessão real e restauração independente não executados. Checkpoint funcional anterior 1e6baba; documentação cf8f7be. Publicação condicionada ao pipeline existente de testes e deploy; verificar SHA em produção antes de declarar concluída.
