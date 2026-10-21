import {createClient} from '@supabase/supabase-js';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const required=['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','GOOGLE_DRIVE_FOLDER_ID','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','GOOGLE_REFRESH_TOKEN'];for(const key of required)if(!process.env[key])throw Error('Missing server setting: '+key);
const db=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
async function checked(res){if(!res.ok)throw Error('Backup service request failed with HTTP '+res.status);return res.json()}
try{
 const {data,error}=await db.rpc('service_backup');if(error)throw Error(error.message);const body=JSON.stringify(data),checksum=createHash('sha256').update(body).digest('hex'),stamp=new Date().toISOString().replace(/[:.]/g,'-'),name='PATNI-BACKUP-'+stamp+'.json';
 const dir=resolve(process.env.BACKUP_DIRECTORY||'backups');await mkdir(dir,{recursive:true,mode:0o700});await writeFile(resolve(dir,name),body,{mode:0o600});await writeFile(resolve(dir,name+'.sha256'),checksum,{mode:0o600});
 const token=await checked(await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:process.env.GOOGLE_CLIENT_ID,client_secret:process.env.GOOGLE_CLIENT_SECRET,refresh_token:process.env.GOOGLE_REFRESH_TOKEN,grant_type:'refresh_token'}),signal:AbortSignal.timeout(30000)}));
 const boundary='patni_'+crypto.randomUUID();const multipart=`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({name,parents:[process.env.GOOGLE_DRIVE_FOLDER_ID],appProperties:{sha256:checksum,app:'PATNI'}})}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
 const file=await checked(await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,size,appProperties',{method:'POST',headers:{Authorization:'Bearer '+token.access_token,'Content-Type':'multipart/related; boundary='+boundary},body:multipart,signal:AbortSignal.timeout(30000)}));
 if(file.appProperties?.sha256!==checksum||Number(file.size)!==Buffer.byteLength(body))throw Error('Drive backup verification failed');
 const {error:logError}=await db.from('backup_runs').insert({drive_file_id:file.id,checksum,status:'SUCCESS'});if(logError)throw Error('Backup delivered but status recording failed');console.log(JSON.stringify({status:'SUCCESS',events:data.events.length,checksum,driveFileId:file.id}));
}catch(error){await db.from('backup_runs').insert({status:'FAILED'});console.error('Backup failed: '+error.message+'. Original database is unchanged.');process.exitCode=1;}
