import {readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const walk=p=>readdirSync(p,{withFileTypes:true}).flatMap(e=>e.isDirectory() && !['node_modules','.git'].includes(e.name)?walk(`${p}/${e.name}`):e.isFile() && e.name.endsWith('.js')?[`${p}/${e.name}`]:[]);
for(const file of walk('.')) {const r=spawnSync(process.execPath,['--check',file],{stdio:'inherit'});if(r.status!==0)process.exit(r.status || 1);}
console.log('JavaScript syntax: OK');
