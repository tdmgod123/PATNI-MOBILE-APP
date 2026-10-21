import {createClient} from '@supabase/supabase-js';
if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Configure server-only Supabase credentials');
const db=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const {data,error}=await db.rpc('scheduled_close');if(error)throw Error(error.message);console.log(JSON.stringify({newClosingReports:data}));
