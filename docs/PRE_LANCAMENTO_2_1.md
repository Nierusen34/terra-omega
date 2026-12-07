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
