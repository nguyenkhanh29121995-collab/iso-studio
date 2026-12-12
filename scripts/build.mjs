#!/usr/bin/env node
/* npm run build — everything the gateway serves:
 *   shell/dist                 the studio shell
 *   apps/diagram/dist-studio   the diagram app built for /diagram/ (VITE_API_URL=/diagram)
 *   apps/diagram/server/dist   the Diagram engine (node dist/main.js)
 *   apps/api/frontend-dist     the API workspace UI (served by the API engine itself)
 */
import { join } from 'node:path';
import { ROOT, npm, step } from './run.mjs';

// the dependency rule first (docs/architecture.md): no install needed, and a broken rule stops the build
step('Architecture: dependency rule', process.execPath, ['scripts/check-architecture.mjs'], { cwd: ROOT });
step('Shell: message types from the contract', process.execPath, ['scripts/gen-studio-messages.mjs', '--check'], { cwd: ROOT });
step('Shell', npm, ['run', 'build'], { cwd: join(ROOT, 'shell') });
step('Diagram app (for /diagram/)', npm, ['run', 'build:studio'], { cwd: join(ROOT, 'apps/diagram') });
step('Diagram engine', npm, ['run', 'build'], { cwd: join(ROOT, 'apps/diagram/server') });
step('API workspace UI', npm, ['run', 'build'], { cwd: join(ROOT, 'apps/api/frontend') });
console.log('\n✓ Built. Start the studio with: npm start');
