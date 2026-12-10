#!/usr/bin/env node
/* npm run setup — installs the packages of every part (the API engine itself needs only Python 3.10+). */
import { join } from 'node:path';
import { ROOT, npm, step } from './run.mjs';

const ci = ['ci', '--no-audit', '--no-fund'];
step('Shell packages', npm, ci, { cwd: join(ROOT, 'shell') });
step('Diagram app packages', npm, [...ci, '--ignore-scripts'], { cwd: join(ROOT, 'apps/diagram') });
step('Diagram engine packages', npm, ci, { cwd: join(ROOT, 'apps/diagram/server') });
step('API workspace UI packages', npm, ci, { cwd: join(ROOT, 'apps/api/frontend') });
console.log('\n✓ Ready. Next: npm run build, then npm start');
