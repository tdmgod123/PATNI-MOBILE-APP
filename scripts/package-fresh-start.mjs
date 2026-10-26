// Replace previously shared reset URLs with the same install-only guarded file.
import {readFile,writeFile} from 'node:fs/promises';
const installer=await readFile('public/maintenance/clean-start.sql.txt','utf8');
for(const file of ['fresh-start-all.sql.txt','final-fresh-start.sql.txt'])await writeFile('public/maintenance/'+file,installer);
console.log('Legacy reset downloads now install guards only; no business update/reset is executed.');
