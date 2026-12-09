# Módulos JavaScript — Terra Omega

O Terra Omega usa JavaScript puro dividido em dois níveis de carregamento: **runtime público** e **ferramentas administrativas sob demanda**.

## Runtime público

Carregado diretamente por `index.html`:

1. `terra-omega.js` — núcleo compartilhado (`TerraOmegaCore` / `TerraOmegaApp`);
2. `js/backend-client.js` — cliente do backend;
3. `js/admin-loader.js` — lazy loader administrativo;
4. `js/runtime-data.js` — atualização dos dados públicos em runtime;
5. `js/data-renderer.js` — renderização de dados canônicos;
6. `js/visibility.js` — Público / Spoiler / Mestre;
7. `js/media.js` e `js/character-media.js` — imagens e enquadramento;
8. `js/navigation.js` e `js/mobile-polish.js` — navegação e mobile;
9. `js/search.js` — busca Local/DC Wiki;
10. `js/command-palette.js` — Busca Global 2.0 / Central de Comandos;
11. `js/characters.js`, `js/home-protagonists.js`, `js/favorites.js` — personagens;
13. `js/graph.js` — Relações 2.0;
14. `js/character-filters.js` — filtros/taxonomias na página;
15. `js/router.js` e `js/world-links.js` — deep links e links entre entidades;
16. `js/sessions.js` — Diário;
17. `js/timeline-manager.js` — Timeline 2.0.

O objetivo é manter o boot público leve. Ferramentas de escrita não devem ser carregadas antes de o usuário abrir Administração.

## Administração sob demanda

`js/admin-loader.js` registra e carrega:

- `js/admin-foundation.js`;
- `js/editor.js`;
- `js/private-content.js`;
- `js/publishing.js`;
- `js/master-migration.js`;
- `js/media-manager.js`;
- `js/media-library.js`;
- `js/portrait-browser.js`;
- `js/master-workspace.js`;
- `js/character-editor.js`;
- `js/taxonomy-manager.js`;
- `js/bulk-editor.js`;
- `js/backup-export.js`;
- `js/session-editor.js`;
- `js/timeline-editor.js`;
- `js/integrity-checker.js`;
- `js/history-manager.js`;
- `js/visibility-manager.js`;
- `js/admin-panel.js`.

## Namespace

`terra-omega.js` expõe:

```js
window.TerraOmegaCore
window.TerraOmegaApp
```

### TerraOmegaCore

Helpers compartilhados de UI e segurança, como:

- `showToast`;
- `showConfirm`;
- `escapeHtml`;
- `escapeAttr`;
- `escapeRegex`.

### TerraOmegaApp

Cada módulo publica somente a pequena API necessária para comunicação entre sistemas.

Novos módulos devem preferir:

```js
window.TerraOmegaApp.nomeDoModulo
```

Algumas funções continuam em `window` exclusivamente por compatibilidade com listeners/HTML antigos que ainda as chamam.

## Regras

1. Um módulo deve ter responsabilidade principal clara.
2. Estado interno permanece dentro do IIFE quando possível.
3. Comunicação entre módulos ocorre por `TerraOmegaApp`, `TerraOmegaCore` ou eventos `terra-omega:*`.
4. Evitar novas variáveis globais.
5. Dados canônicos pertencem a `data/`, não aos módulos de UI.
6. Ferramentas administrativas novas entram no lazy loader, não no boot público.
7. Todo arquivo `js/*.js` deve ter um caminho explícito de carregamento. O Quality Gate reprova módulos órfãos ou registrados duas vezes.
8. Código temporário ou helper sem consumidor deve ser removido antes de integrar ao `main`.


## Fase 14

A camada final antes do PWA inclui:

- **Busca Global 2.0** no runtime público, acionada por `Ctrl+K`;
- **Modo Sessão** foi posteriormente retirado; não faz parte do runtime atual;
- **Backup e Exportação** no lazy loader, reutilizando `/api/publish`.

A Fase 14 não aumenta a contagem serverless.

## Carregamento em etapas (dezembro de 2026)

Visitantes não carregam ferramentas administrativas. Abrir a Administração sem autenticação carrega apenas `js/admin-panel.js`. Após login, o núcleo administrativo é carregado com preloads em paralelo; ferramentas adicionais são carregadas sob demanda. `adminLoader.load()` permanece compatível com os atalhos e editores existentes. A divisão por ferramenta individual exige revisão adicional dos pontos de entrada e dependências compartilhadas.

### Segunda etapa: ferramentas individuais

Login carrega 11 módulos compartilhados (incluindo o painel), mantendo os controles diretos de personagem, sessão e cronologia, conteúdo privado e checkpoint. Dez ferramentas maiores ficam sob demanda: mídia, quadrinhos, retratos DC, conteúdo Mestre, organizações, taxonomias, lote, backup, integridade e visibilidade. `loadCore()` prepara o núcleo; `loadTool(key)` verifica autenticação e carrega a ferramenta; `runTool()` atende atalhos. `load()` completo permanece para testes e compatibilidade explícita, não é acionado pelo fluxo normal.
