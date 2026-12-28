# Mind Flow

App web para criar e organizar mapas mentais, sem conta nem servidor. É um site estático (React 19, TypeScript, Vite, Tailwind 4) publicado na Vercel: cada push para `main` publica.

## Comandos

- `npm run dev`: servidor de desenvolvimento em http://localhost:3000
- `npm run lint`: verificação de tipos
- `npm test`: testes unitários (`test:unit`, Vitest) e de browser (`test:e2e`, Playwright; na primeira vez, `npx playwright install chromium`)
- `npm run build`: build de produção em `dist/` (fora do Git)
- `npm run preview`: serve o build

## Estrutura

- `src/App.tsx`: liga os hooks aos componentes e guarda o estado da interface
- `src/hooks/`: mapas e gravação (`useMaps`), desfazer/refazer (`useHistory`), teclado (`useShortcuts`)
- `src/components/`: topo, menu de exportação, canvas e controlos, painel de estilo, lista de mapas, janelas
- `src/utils/`: medição dos tópicos (`measure`), layout, ligações, vista e posição do menu do tópico (`viewport`), fontes, exportação e mapa de exemplo
- `src/types.ts`: formato dos dados
- `src/**/*.test.ts`: testes unitários; `e2e/`: testes de browser
- `index.css`: Tailwind e animações

## Regras

- O tamanho de um tópico vem sempre de `measureTopic`. O canvas, o layout e a exportação não calculam medidas próprias.
- Os mapas dos utilizadores vivem em localStorage na chave `mind_flow_maps`. Nunca quebrar mapas existentes; qualquer mudança de formato precisa de migração e teste.
- Interface em português europeu. O termo é "tópico", nunca "balão" ou "nó".
- Sem dependências novas sem perguntar.
- Nenhuma chave de API no código do cliente.
- Antes de terminar: `npm run lint`, `npm test` e `npm run build`.
