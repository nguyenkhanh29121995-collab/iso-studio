#!/usr/bin/env node
/* npm test — the checks that guard the joins between the parts (each app keeps its own full suite):
 * shell types, the gateway's protections, the diagram app's types, API maps and translations, the Diagram engine's single sign-on, and the API
 * workspace's build pipeline (frontend-dist matches its sources). */
import { join } from 'node:path';
import { ROOT, npm, npx, python, step } from './run.mjs';

step('Shell: types', npm, ['run', 'typecheck'], { cwd: join(ROOT, 'shell') });
step('Diagram app: types', npx, ['tsc', '--noEmit', '-p', 'tsconfig.app.json'], { cwd: join(ROOT, 'apps/diagram') });
step('Gateway: sign-in limits, headers, one account', process.execPath, ['--test', 'gateway/test/guard.test.mjs'], { cwd: ROOT });
step('Diagram app: API maps', npx, ['vitest', 'run', 'tests/core/studio-map.test.ts'], { cwd: join(ROOT, 'apps/diagram') });
step('Diagram app: every string translated', npx, ['vitest', 'run', 'tests/core/i18n-complete.test.ts'], { cwd: join(ROOT, 'apps/diagram') });
step('Diagram engine: studio single sign-on', process.execPath, ['--import', 'tsx', '--test', 'test/studio-sso.test.ts'], { cwd: join(ROOT, 'apps/diagram/server') });
step('API workspace: build pipeline', python, ['tests/check_v95_build_pipeline.py'], { cwd: join(ROOT, 'apps/api') });
console.log('\n✓ All studio checks passed');
