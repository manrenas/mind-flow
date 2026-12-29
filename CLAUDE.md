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
- `src/hooks/`: mapas (`useMaps`), gravação com espera (`useSaving`), desfazer/refazer por mapa e por interação (`useHistory`), teclado (`useShortcuts`), avisos (`useNotices`), aparência (`useLook`), movimento do mapa e da câmara (`useMapMotion`)
- `src/components/`: `Glass` (o único vidro da app), `Panel` e `Modal` (com ele), `controls` (botões e campos comuns), topo, barra inferior, painéis dos mapas, do estilo e "mais", canvas e controlos, janelas
- `src/utils/`: validação (`parseMap`), armazenamento (`mapStore`) e migração (`migration`) dos mapas, textos dos avisos (`messages`), medição dos tópicos (`measure`), layout, ligações, vista e posição do menu do tópico (`viewport`), fontes, exportação e mapa de exemplo
- `src/types.ts`: formato dos dados
- `src/**/*.test.ts`: testes unitários; `e2e/`: testes de browser
- `index.css`: Tailwind, animações e as disposições `desk:`, `phone:` (menos de 768 px de largura ou de 500 de altura) e `lying:` (telemóvel deitado)

## Regras

- O tamanho de um tópico vem sempre de `measureTopic`. O canvas, o layout e a exportação não calculam medidas próprias.
- Os mapas dos utilizadores vivem em localStorage, um registo por mapa (`mind_flow:map:<id>`; formato em `src/utils/mapStore.ts`). Nunca quebrar mapas existentes; qualquer mudança de formato precisa de migração e teste.
- Eliminar um mapa só o marca no seu registo. Backups e eliminados com menos de 30 dias nunca se apagam sem perguntar.
- Sem `alert()` nem `confirm()`: avisos com `useNotices`, e confirmações na interface.
- A chave antiga `mind_flow_maps` só se lê: nunca se altera nem se apaga.
- O que vem de fora (armazenamento, ficheiros, outro separador) passa por `parseMap`. O original de um mapa estragado é sempre guardado antes de o reparar.
- A app tem de funcionar em http://IP:3000, sem Web Locks nem `crypto.subtle`, e com o localStorage bloqueado.
- As cores da interface vêm só das variáveis CSS que `src/utils/theme.ts` calcula (o teste recusa cores fixas), e o vidro só de `Glass`. A aparência vive em `mind_flow:look`, à parte dos mapas.
- Movimento: durações e curvas só nos tokens de `index.css`, lidos por `src/utils/motion.ts`. Nunca passa pelo estado: o React tem sempre as posições finais, e `useMapMotion` só mostra o caminho até lá, sem um render por fotograma. Tudo para com "Menos movimento" e com `prefers-reduced-motion`.
- Interface em português europeu. O termo é "tópico", nunca "balão" ou "nó".
- Sem dependências novas sem perguntar.
- Nenhuma chave de API no código do cliente.
- Antes de terminar: `npm run lint`, `npm test` e `npm run build`.
