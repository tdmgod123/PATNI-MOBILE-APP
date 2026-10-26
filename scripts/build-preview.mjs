// Same Supabase project and same Netlify site; preview defaults to read-only UI.
import {loadEnv} from 'vite';
import {spawn} from 'node:child_process';
const mode=process.env.PATNI_PREVIEW_MODE||'READ_ONLY';
if(!['READ_ONLY','APPROVED_TESTING'].includes(mode))throw Error('PATNI_PREVIEW_MODE must be READ_ONLY or APPROVED_TESTING.');
const env=loadEnv('production',process.cwd(),'');
if(!env.VITE_SUPABASE_URL||!env.VITE_SUPABASE_ANON_KEY)throw Error('Existing Supabase public configuration is required.');
const child=spawn('npm',['run','build'],{stdio:'inherit',env:{...process.env,VITE_SUPABASE_URL:env.VITE_SUPABASE_URL,VITE_SUPABASE_ANON_KEY:env.VITE_SUPABASE_ANON_KEY,VITE_REVIEW_ONLY:mode==='READ_ONLY'?'true':'false'}});
child.on('error',error=>{console.error(error.message);process.exitCode=1;});child.on('exit',code=>{process.exitCode=code??1;});
