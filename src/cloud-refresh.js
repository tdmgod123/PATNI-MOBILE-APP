// Refresh confirmed records when a device resumes or reconnects. Drafts stay local.
export function watchCloudRefresh({refresh,canRefresh=()=>true,win=window,doc=document,pollMs=60000}) {
  let running=false,stopped=false;
  const check=async()=>{
    if(stopped||running||win.navigator.onLine===false||doc.visibilityState==='hidden'||!canRefresh())return;
    running=true;
    try{await refresh()}catch{/* The caller displays the connection error. */}
    finally{running=false}
  };
  win.addEventListener('focus',check);
  win.addEventListener('online',check);
  doc.addEventListener('visibilitychange',check);
  const timer=win.setInterval(check,pollMs);
  return ()=>{
    stopped=true;
    win.clearInterval(timer);
    win.removeEventListener('focus',check);
    win.removeEventListener('online',check);
    doc.removeEventListener('visibilitychange',check);
  };
}
