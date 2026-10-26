// Deploy previews never inherit production database configuration.
import {readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
const url=(process.env.PATNI_PREVIEW_SUPABASE_URL||'').trim(),key=(process.env.PATNI_PREVIEW_SUPABASE_ANON_KEY||'').trim();
const production=await readFile('.env.production','utf8').catch(()=>''),match=production.match(/^VITE_SUPABASE_URL\s*=\s*["']?([^\s"']+)/m);
if(url&&match&&url.replace(/\/+$/,'')===match[1].replace(/\/+$/,''))throw Error('Deploy Preview requires a separate staging Supabase project. Production URL rejected.');
if(!!url!==!!key)throw Error('Set both public PATNI_PREVIEW Supabase settings, or neither.');
const child=spawn('npm',['run','build'],{stdio:'inherit',env:{...process.env,VITE_SUPABASE_URL:url,VITE_SUPABASE_ANON_KEY:key}});
child.on('error',error=>{console.error(error.message);process.exitCode=1;});child.on('exit',code=>{process.exitCode=code??1;});
