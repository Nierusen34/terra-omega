# Terra Omega — Política Operacional

## Objetivo

O caminho oficial de desenvolvimento e publicação do Terra Omega não depende da conexão Vercel do ChatGPT e evita deploys repetitivos durante implementação.

## Branches oficiais

### `main`

- representa o estado integrado do projeto;
- alimenta o GitHub Pages;
- é a origem dos checkpoints de produção para a Vercel;
- também recebe commits de conteúdo gerados pelo próprio editor do Terra Omega.

### `dev`

- é o branch oficial para desenvolvimento de código;
- recebe as alterações técnicas feitas durante uma etapa;
- executa **Terra Omega quality gate** e **Terra Omega dev smoke**;
- não deve publicar GitHub Pages nem acionar a produção Vercel;
- só é integrado ao `main` quando a etapa está validada.

## Fluxo oficial de desenvolvimento

1. Antes de começar uma etapa, consultar o `main`.
2. Sincronizar `dev` com o estado mais recente de `main` quando houver novos commits de conteúdo/checkpoint.
3. Implementar código no `dev`.
4. Fazer quantos commits forem necessários no `dev`; execuções anteriores do Quality Gate/smoke podem ser canceladas automaticamente quando substituídas por commits mais novos.
5. Exigir:
   - **Terra Omega quality gate** ✅
   - **Terra Omega dev smoke** ✅
6. Integrar `dev` → `main` em um único ciclo de integração.
7. O GitHub Pages é atualizado somente depois da integração no `main`.
8. Confirmar Quality Gate + Pages + smoke do `main`.
9. Quando o usuário aprovar, usar **Administração → Histórico e Produção → Publicar checkpoint**.
10. O checkpoint cria o commit `[vercel-hook]` e o workflow **Vercel production checkpoint** executa Quality Gate → Deploy Hook → smoke test → confirmação exata do SHA em `/api/health`.

## Conteúdo editado pelo site

O editor do Terra Omega continua escrevendo conteúdo em `main`, pois `main` é a linha canônica da campanha.

Isso inclui personagens, sessões, relações, Linha do Tempo, mídia, taxonomias e demais conteúdos administráveis.

Se o usuário editar conteúdo enquanto houver desenvolvimento aberto em `dev`, o `dev` deve ser sincronizado novamente com `main` antes da integração final.

## Serverless

A arquitetura otimizada usa **8 funções serverless de nível superior**.

Rotas antigas removidas como funções continuam compatíveis via `vercel.json`:

- `/api/master-template` → `/api/master?action=template`
- `/api/master-finalize` → `/api/master?action=finalize`
- `/api/private-sessions` → `/api/session?action=private`
- `/api/status` → `/api/health?mode=status`

Meta operacional: manter **até 9 funções** sempre que possível e nunca ultrapassar o limite de 12.

## Carregamento do frontend

A camada pública carrega apenas o necessário para consulta.

Ferramentas administrativas são carregadas sob demanda por `js/admin-loader.js` quando o usuário abre **⚙️ Administração**.

A infraestrutura compartilhada de futuras ferramentas administrativas fica em `js/admin-foundation.js`.

## Imagens

Imagens grandes de cidade/distritos usam WebP otimizado quando a conversão oferece redução segura.

O workflow **Optimize heavy images** pode ser executado manualmente quando novas imagens pesadas forem adicionadas.

## Relação com ChatGPT

- GitHub é a integração principal para desenvolvimento.
- O conector Vercel do ChatGPT é **opcional** e serve apenas para diagnóstico avançado.
- Uma conversa nova não deve solicitar reconexão da Vercel preventivamente.
- Se o conector Vercel retornar 401/403, continuar pelo GitHub e pelo fluxo de checkpoint.
- Não desenvolver diretamente no `main` salvo correção emergencial explicitamente justificada.

## Produção

- URL principal: `https://terra-omega-rpg.vercel.app`
- GitHub Pages funciona como preview integrado do `main`.
- `/api/health` informa SHA e capacidades da produção.
- O painel **Histórico e Produção** compara `main` com o SHA de produção.
- O próprio site publica checkpoints; não é necessário abrir a Vercel manualmente.

## Segurança

- Conteúdo Mestre continua protegido por AES-256-GCM.
- Checkpoints e restaurações preservam o histórico Git.
- Restauração de conteúdo não reverte código.
- Checkpoints anteriores à migração de Privacidade Real são bloqueados.
- O Deploy Hook permanece somente nos secrets do GitHub Actions.

## Regra para novas conversas

Ao continuar o projeto:

1. consultar `main` e `dev`;
2. verificar se `dev` precisa ser sincronizado com `main`;
3. verificar os workflows recentes;
4. desenvolver no `dev`;
5. validar Quality Gate + dev smoke;
6. integrar no `main` somente quando a etapa estiver pronta;
7. usar o checkpoint do site para produção.

Não pedir ao usuário para desconectar/reconectar Vercel sem um erro real que exija especificamente o conector Vercel.

## Confiabilidade da publicação e fichas JLU

- Publicar ficha oficial JLU grava a revisão compartilhada; o leitor público consulta `/api/jlu-sheets` diretamente. Não é preciso criar um checkpoint estrutural para cada publicação de ficha.
- Confira a revisão pelo link público em navegador sem autenticação. A confirmação no painel distingue a gravação no servidor da confirmação na biblioteca pública.
- Alterações estruturais, de privacidade e de mídia continuam sujeitas aos controles de checkpoint existentes; não se reduzem os testes para tornar uma publicação mais rápida.
- O status do checkpoint diferencia fila/execução, SHA validado, falha de validação, versão substituída por produção posterior e consulta indisponível. Ao retomar uma operação recente/ativa, o backend reutiliza o checkpoint; não reenvia um hook automaticamente.
- O job de publicação é serializado; o candidato ainda precisa ser o main antes do hook. Se um commit novo muda o main, revalide o histórico antes de publicar.
- O smoke de produção verifica o SHA exato e abre anonimamente até cinco revisões oficiais recentes, além das barreiras de acesso do Mestre.
- O PWA revalida o cache HTTP de código público, preserva a consulta offline em falha de conexão e não faz cache de API/arquivos privados. Atualizações continuam sem recarregar automaticamente o trabalho do Mestre.

## Compatibilidade entre endereços públicos

- `terra-omega-rpg.vercel.app` e `terra-z.vercel.app` são aliases verificados do mesmo projeto Vercel; `nierusen34.github.io` é o GitHub Pages. O frontend pode estar em qualquer um deles, inclusive uma instalação antiga do PWA. A lista CORS deve manter esses endereços exatos (nunca um curinga); toda edição continua exigindo a sessão do Mestre.
- O smoke de produção verifica a biblioteca JLU com o cabeçalho Origin real do endereço antigo e do GitHub Pages, além de verificar abertura e bloqueio de escrita anônima. A atualização do backend corrige também clientes antigos sem depender de limpar cache.

## Links e diagnóstico público

- O botão Link atual e os atalhos de compartilhamento copiam o endereço principal `https://terra-omega-rpg.vercel.app/` quando usados em qualquer um dos três hosts oficiais. Conservam a rota e não incluem parâmetros de consulta. O roteador e o PWA continuam funcionando no endereço de instalação; não há redirecionamento obrigatório.
- Erros públicos JLU apresentam códigos compartilháveis (HTTP 401/403/404/409/429/5xx, JLU-OFFLINE, JLU-REDE, JLU-TEMPO, JLU-RESPOSTA, JLU-CONFIG, JLU-CONSULTA). Falhas de rede/CORS não podem ser distinguidas com certeza pelo navegador; não presumir que a internet caiu. O cliente não mostra conteúdo bruto do servidor, credenciais ou informações privadas. A consulta tem limite de 20 s em navegadores com AbortController, preserva a lista anterior da sessão e permite nova tentativa; gravações não mudam.

## Atualização do site simplificada

- Na Central, use **Atualizar site publicado** uma vez. O painel reaproveita a revisão exibida e a API valida o HEAD; se houve alterações concorrentes, o painel atualiza o estado e pede novo clique, sem publicar uma versão inesperada.
- O histórico permanece disponível para diagnóstico e restauração de conteúdo, mas não é uma etapa necessária da publicação.
- O acompanhamento mostra etapas e motivos de bloqueio conhecidos, guarda apenas o SHA e o instante de início no navegador, e pode ser retomado sem criar novo checkpoint. Não é preciso manter a Central aberta. Em ausência de diagnóstico detalhado, continua disponível o status geral.
- O Quality Gate é executado em paralelo com a classificação; quando os testes de navegador são necessários, desktop e mobile são validados em jobs paralelos. O hook só executa após todos os controles exigidos passarem. O SHA em produção e as barreiras de privacidade continuam obrigatórios.
- Testes de campanha usam registros sintéticos no navegador em vez de fixar o título de uma sessão canônica, permitindo editar e adicionar sessões sem quebrar a publicação.
- O deploy hook continua apontando para main: alterações gravadas durante os testes podem exigir nova publicação. Nenhum hook é enviado se o candidato já não for main no momento da verificação.
