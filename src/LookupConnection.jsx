import React,{useState} from 'react';
import {Loader2,RefreshCw,ExternalLink} from 'lucide-react';
import {reviewOnly,supabase} from './cloud';
import {lookupError} from './lookup';
export function LookupConnection({demo}){
  const [busy,setBusy]=useState(false),[status,setStatus]=useState(null),[error,setError]=useState('');
  const check=async()=>{if(busy)return;setBusy(true);setError('');setStatus(null);try{
    if(demo||!supabase)throw Error('Connect the real owner account to check this service.');
    if(reviewOnly)throw Error('Lookup checks are disabled during read-only review.');
    const {data,error}=await supabase.functions.invoke('tac-lookup',{body:{action:'status'}});
    if(error)throw error;
    if(!data||typeof data.configured!=='boolean')throw Error('The lookup server returned an unexpected status response.');
    setStatus(data);
  }catch(e){setError(lookupError(e))}finally{setBusy(false)}};
  return <div className="lookup-connection"><button type="button" className="secondary" onClick={check} disabled={busy}>{busy?<Loader2 className="spin" size={16}/>:<RefreshCw size={16}/>} Check lookup connection</button>
    {error&&<p role="alert" className="error-text">{error}</p>}
    {status&&<div role="status"><p><strong>{status.configured?'Backend connected · provider credential configured':'Backend connected · provider key still needed'}</strong></p><p>{status.configured?'Credential presence is confirmed; a real supported-IMEI lookup is still needed to verify it.':'Manual entry and Repeat Model remain available. No external provider requests were made by this check.'}</p><p>Provider: {status.provider} · Attempts today: {status.attempts_today} / {status.daily_limit}</p></div>}
    <p><a href="/IMEI-SETUP.md" target="_blank" rel="noreferrer">Lookup setup <ExternalLink size={13}/></a></p>
  </div>;
}
