import {seedDemo,getMetrics,businessDate} from '../src/engine.js';
import {writeFile,mkdir} from 'node:fs/promises';
const s=seedDemo();await mkdir('artifacts',{recursive:true});await writeFile('artifacts/sample-backup.json',JSON.stringify({version:1,exported_at:new Date().toISOString(),events:s.events,closings:s.closings},null,2));console.log(JSON.stringify(getMetrics(s,businessDate(),businessDate()),null,2));
