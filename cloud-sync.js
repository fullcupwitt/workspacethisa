/* My Workspace V6.1 — revision-checked delta sync + three-way merge + Realtime notifications. */
'use strict';
const cloud = (() => {
  const SESSION = 'workspace-cloud-session-v1', META = 'workspace-cloud-meta-v61';
  const LIMIT = 12 * 1024 * 1024;
  const DEFAULT_URL = 'https://rwpruptzvhddaobkgmiz.supabase.co';
  const DEFAULT_KEY = 'sb_publishable_vcQ7VOOPd2yAfQmv5nKnXA_ynGZIVeI';
  let busy = false, timer, paused = false, message = 'Cloud ยังไม่เชื่อมต่อ', tone = 'idle';
  let session = null;
  const LAST='workspace-supabase-last-v61';
  function lastLabel(){try{const x=JSON.parse(localStorage.getItem(LAST)||'null');return session&&x?.scope===scope(session)?new Date(x.at).toLocaleString('th-TH'):'ยังไม่เคยซิงก์';}catch{return 'ยังไม่เคยซิงก์';}}
  function recordSync(){try{localStorage.setItem(LAST,JSON.stringify({scope:scope(session),at:Date.now()}));}catch{} if($('cloudLast'))$('cloudLast').textContent=lastLabel();}
  try { session = JSON.parse(localStorage.getItem(SESSION) || 'null'); } catch {}
  const canonical = value => JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
  async function hash(v) { const bytes = new TextEncoder().encode(canonical(v)); return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), x => x.toString(16).padStart(2,'0')).join(''); }
  const clone = v => JSON.parse(JSON.stringify(v));
  const scope = s => s.url + '|' + s.userId;
  function announce(text, kind = 'idle') {
    message = text; tone = kind;
    if(['drive','local'].includes(localStorage.getItem('workspace-provider'))) return;
    const b = $('cloudStatus'); if (b) { b.dataset.tone = kind; b.title = text; b.setAttribute('aria-label', text); b.querySelector('span').textContent = text; }
    if ($('cloudMessage')) $('cloudMessage').textContent = text;
  }
  function keepSession(s) { if (s) localStorage.setItem(SESSION, JSON.stringify(s)); else localStorage.removeItem(SESSION); session = s; }
  function metaRead() { return new Promise((ok, fail) => { const r = db.transaction('data').objectStore('data').get(META); r.onsuccess = () => ok(r.result || null); r.onerror = () => fail(r.error); }); }
  function write(meta, snapshot) { return new Promise((ok, fail) => { const tx = db.transaction('data','readwrite'), store = tx.objectStore('data'); if (snapshot !== undefined) store.put(snapshot,'workspace'); if (meta === null) store.delete(META); else store.put(meta,META); tx.oncomplete = ok; tx.onerror = tx.onabort = () => fail(tx.error || Error('บันทึกข้อมูลไม่สำเร็จ')); }); }
  function checkConfig(url,key) {
    url = url.trim().replace(/\/+$/,''); key = key.trim();
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) throw Error('ใช้ Project URL รูปแบบ https://xxxx.supabase.co');
    if (!key.startsWith('sb_publishable_')) throw Error('ใช้ Publishable key (sb_publishable_...) เท่านั้น ห้ามใช้ Secret key');
    return {url,key};
  }
  async function request(s,path,method='GET',body,token,extra={}) {
    const r = await fetch(s.url+path,{method,headers:{apikey:s.key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store',signal:AbortSignal.timeout?.(20000)});
    const raw=await r.text(); let data; try { data=raw?JSON.parse(raw):null; } catch { throw Error('เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง'); }
    if(!r.ok){ const e=Error(r.status===401?'การเข้าสู่ระบบหมดอายุหรือไม่ถูกต้อง':r.status===403?'ไม่มีสิทธิ์เข้าถึง Cloud':r.status===409?'ข้อมูล Cloud เปลี่ยนแปลง กรุณาตรวจสอบ':(data?.msg||data?.message||data?.error_description||'Cloud error '+r.status)); e.status=r.status; throw e; } return data;
  }
  function authSession(cfg,r,old) {
    const userId=r.user?.id || old?.userId; if(!userId||!r.access_token||!r.refresh_token) throw Error('ไม่ได้รับ session ที่สมบูรณ์');
    return {...cfg,userId,email:r.user?.email||old?.email||'',access:r.access_token,refresh:r.refresh_token,expires:Date.now()+Number(r.expires_in||3600)*1000};
  }
  async function token(force=false) {
    if(!session) throw Error('กรุณาเข้าสู่ระบบ');
    const expected=scope(session), previousAccess=session.access;
    const refresh=async()=>{
      let saved;try{saved=JSON.parse(localStorage.getItem(SESSION)||'null');}catch{}
      if(!saved||scope(saved)!==expected)throw Error('Session เปลี่ยน กรุณาเข้าสู่ระบบใหม่');
      session=saved;
      if((force&&session.access===previousAccess)||Date.now()+60000>=session.expires){
        const old=session;
        let r;
        try{r=await request(old,'/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:old.refresh});}
        catch(e){if([400,401,403].includes(e.status)){keepSession(null);throw Error('Session หมดอายุ กรุณาเข้าสู่ระบบใหม่');}throw e;}
        const next=authSession({url:old.url,key:old.key},r,old);
        if(next.userId!==old.userId)throw Error('บัญชีไม่ตรงกัน');
        keepSession(next);
      }
      return session.access;
    };
    return navigator.locks?.request?navigator.locks.request('workspace-supabase-session',refresh):refresh();
  }
  async function api(path,method,body,extra) { try {const t=await token();return await request(session,path,method,body,t,extra);} catch(e){if(e.status!==401||!session)throw e;const t=await token(true);return request(session,path,method,body,t,extra);} }
  async function getRow() { const a=await api('/rest/v1/workspace_sync_v61?select=revision,payload,updated_at&user_id=eq.'+encodeURIComponent(session.userId)); if(!Array.isArray(a)||a.length>1)throw Error('ข้อมูล Cloud ไม่ถูกต้อง'); const row=a[0]||null; if(row&&(!Number.isSafeInteger(row.revision)||row.revision<1||!valid(row.payload)))throw Error('ข้อมูล Cloud ไม่เข้ากันกับ V5'); return row; }
  const {merge,delta,eq}=WorkspaceMerge;
  let conflictInfo=[], ws=null, wsScope='', wsToken='', wsReady=false, heartbeat=null, wsRef=0, rtRetry=0;
  function closeRealtime(){clearInterval(heartbeat);heartbeat=null;wsReady=false;const old=ws;ws=null;wsScope='';if(old)try{old.close();}catch{}}
  function realtime(){
    if(!session||!navigator.onLine||localStorage.getItem('workspace-provider')==='drive'||localStorage.getItem('workspace-provider')==='local'){closeRealtime();return;}
    if(ws&&wsScope===scope(session)&&wsToken===session.access)return;
    if(Date.now()<rtRetry)return;closeRealtime();
    try{const s=session, socket=new WebSocket(s.url.replace('https:','wss:')+'/realtime/v1/websocket?apikey='+encodeURIComponent(s.key)+'&vsn=1.0.0');ws=socket;wsScope=scope(s);wsToken=s.access;
      const topic='realtime:workspace-v61-'+s.userId;
      const send=(topic,event,payload)=>{if(socket.readyState===1)socket.send(JSON.stringify({topic,event,payload,ref:String(++wsRef)}));};
      socket.onopen=()=>{if(ws!==socket){socket.close();return;}send(topic,'phx_join',{config:{broadcast:{ack:false,self:false},presence:{key:''},postgres_changes:[{event:'*',schema:'public',table:'workspace_sync_v61',filter:'user_id=eq.'+s.userId}]},access_token:s.access});heartbeat=setInterval(()=>send('phoenix','heartbeat',{}),25000);};
      socket.onmessage=e=>{if(ws!==socket)return;try{const m=JSON.parse(e.data);if(m.event==='phx_reply'&&m.topic===topic&&m.payload?.status==='ok'){wsReady=true; schedule();}if(m.event==='postgres_changes'){schedule();}if(m.event==='phx_error'||m.event==='phx_close'||(m.event==='system'&&m.payload?.status==='error')){socket.close();}}catch{}};
      socket.onerror=()=>socket.close();socket.onclose=()=>{if(ws===socket){closeRealtime();rtRetry=Date.now()+10000;}};
    }catch{rtRetry=Date.now()+15000;}
  }
  async function push(snapshot,row) {
    if(new TextEncoder().encode(JSON.stringify(snapshot)).length>LIMIT)throw Error('ข้อมูลเกิน 12 MB กรุณาสำรอง JSON และลดขนาดไฟล์แนบ');
    const rev=row?.revision||0;
    const result=rev===0?await api('/rest/v1/workspace_sync_v61','POST',{user_id:session.userId,revision:1,payload:snapshot},{Prefer:'return=representation'}):await api('/rest/v1/rpc/workspace_apply_v61','POST',{p_revision:rev,p_ops:delta(row.payload,snapshot)});
    if(!Array.isArray(result)||result.length!==1||result[0].revision!==rev+1){const e=Error('Cloud เปลี่ยนแปลงระหว่างซิงก์');e.status=409;throw e;}
    if(!eq(result[0].payload,snapshot))throw Error('ผล Cloud ไม่ตรงกับข้อมูลที่ส่ง กรุณาสำรองก่อนตรวจสอบ');
    return result[0];
  }
  function editing(){return ($('modal').open&&!$('cloudMessage'))||(!$('cloudMessage')&&['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName));}
  function conflictReport(c){conflictInfo=c;const el=$('cloudConflicts');if(el)el.textContent=c.length?c.map(v=>v.path).join(' · '):'';}
  function download(payload,name){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
  async function commitLocal(base,next,rev){
    if(!valid(next)||!valid(base))throw Error('โครงสร้างข้อมูลไม่ถูกต้อง');
    const previous=state, previousSelected=selected, persisted=clone(next);
    const changed=!eq(state,next);if(changed){state=persisted;if(!state.projects.some(x=>x.id===selected))selected=state.projects[0]?.id;}
    const job=saving.then(()=>write({scope:scope(session),rev,base:clone(base)},persisted));saving=job.catch(()=>{});
    if(changed)render();try{await job;}catch(e){if(changed&&state===persisted){state=previous;selected=previousSelected;render();}throw e;}
  }
  async function run(mode='auto') {
    if(['drive','local'].includes(localStorage.getItem('workspace-provider'))){closeRealtime();return;}
    if(busy||!session||!state||!db)return;
    if(!navigator.onLine){closeRealtime();announce('ออฟไลน์ · เก็บในเครื่อง','offline');return;}
    if(document.hidden&&mode==='auto')return;
    if(editing()){announce('รอให้แก้ไขงานเสร็จก่อน · ยังไม่ตรวจสอบ Cloud','offline');return;}
    busy=true;announce('กำลังตรวจสอบ Supabase…','working');
    try{
      await saving;if($('saveState').textContent==='บันทึกไม่สำเร็จ')throw Error('การบันทึกในเครื่องไม่สำเร็จ');
      const meta=await metaRead();if(meta&&meta.scope!==scope(session))throw Error('เครื่องนี้ผูกกับบัญชีอื่น กรุณาสำรองและยกเลิกการผูก');
      const original=clone(state);const local=migrate(clone(original));let row=await getRow();realtime();
      const remote=row?migrate(clone(row.payload)):null;
      const base=meta?.base?migrate(clone(meta.base)):null;
      let next;
      if(!meta?.base){
        if(remote&&eq(local,remote))next=local;
        else if(mode==='local'&&!row){if(!confirm('สร้าง Cloud V6.1 จากข้อมูลในเครื่อง? ตรวจสอบว่าเป็นไฟล์กู้คืนครบ 7 งานแล้ว และสำรอง JSON ก่อน'))return announce('ยกเลิก · ยังไม่ซิงก์','offline');next=local;}
        else if(mode==='remote'&&row){if(!confirm('รับข้อมูล V6.1 จาก Cloud แทนข้อมูลในเครื่อง? โปรดสำรองข้อมูลในเครื่องก่อน'))return announce('ยกเลิก · ยังไม่ซิงก์','offline');next=remote;}
        else return announce(row?'เริ่มต้น V6.1 · สำรองแล้วเลือกข้อมูล Cloud เป็นหลัก':'Cloud V6.1 ยังว่าง · นำเข้าไฟล์กู้คืนก่อนสร้าง Cloud','conflict');
      }else{
        if(!row)return announce('Cloud V6.1 หายไป · หยุดซิงก์เพื่อป้องกันข้อมูลสูญหาย','conflict');
        if(row.revision<meta.rev)return announce('Cloud ย้อนเวอร์ชัน · หยุดซิงก์','conflict');
        if(row.revision===meta.rev&&!eq(remote,base))return announce('Cloud ไม่ตรงกับ Revision เดิม · หยุดซิงก์','conflict');
        const prefer=mode==='prefer-local'?'local':mode==='prefer-remote'?'remote':'';
        const merged=merge(base,local,remote,prefer);conflictReport(merged.conflicts);
        if(merged.conflicts.length&&!prefer)return announce('ข้อมูลขัดแย้ง '+merged.conflicts.length+' จุด · สำรองและเลือกเฉพาะจุดขัดแย้ง','conflict');
        if(merged.conflicts.length&&prefer&&!confirm('ใช้ค่าจาก '+(prefer==='local'?'เครื่องนี้':'Cloud')+' เฉพาะ '+merged.conflicts.length+' จุดที่ขัดแย้ง? รายการอื่นจะรวมตามปกติ โปรดสำรองก่อน'))return announce('ยกเลิก · ยังมีข้อมูลขัดแย้ง','conflict');
        next=merged.value;
      }
      if(!valid(next))throw Error('ข้อมูลหลังรวมไม่ถูกต้อง');
      if(!eq(state,original)||editing())return announce('ข้อมูลเพิ่งเปลี่ยน · รอตรวจสอบใหม่','offline');
      if(!row||!eq(row.payload,next))row=await push(next,row);
      // Verify a fresh server read, not merely the cached revision or response.
      const verified=await getRow();if(!verified||verified.revision!==row.revision||!eq(verified.payload,next)){announce('Cloud เปลี่ยนอีกครั้ง · รอตรวจสอบใหม่','offline');return;}
      if(editing()||!eq(state,original)){announce('มีการแก้ไขระหว่างซิงก์ · เก็บข้อมูลในเครื่อง รอตรวจสอบใหม่','offline');return;}
      await commitLocal(next,next,verified.revision);
      if(!eq(state,next)){announce('มีข้อมูลใหม่รอส่ง','offline');return;}
      conflictReport([]);paused=false;recordSync();announce('Supabase · ตรวจสอบตรงกัน · r'+verified.revision,'ok');
    }catch(e){if(e.status===409||e.status===23505)announce('Cloud เปลี่ยนแปลง · รอตรวจสอบใหม่','offline');else announce('ยังไม่ซิงก์ · '+e.message,'error');}
    finally{busy=false;}
  }
  function schedule(){clearTimeout(timer); if(session)timer=setTimeout(()=>run(),500);}
  async function signIn(){
    if(busy)return;busy=true;
    try {
      if(session)throw Error('ออกจากระบบเดิมก่อน');
      const cfg=checkConfig($('cloudUrl').value,$('cloudKey').value), email=$('cloudEmail').value.trim(), password=$('cloudPassword').value;
      if(!email||!password)throw Error('กรอกอีเมลและรหัสผ่าน');
      const r=await request(cfg,'/auth/v1/token?grant_type=password','POST',{email,password}); const next=authSession(cfg,r);
      const m=await metaRead(); if(m&&m.scope!==scope(next))throw Error('บัญชีไม่ตรงกับข้อมูลที่ผูกไว้ กรุณาสำรองและยกเลิกการผูกก่อน');
      keepSession(next); paused=false; announce('เข้าสู่ระบบแล้ว','working');
    }catch(e){announce(e.message,'error');return;}finally{busy=false;}
    if($('modal').open&&$('cloudMessage')){$('modal').close();open();}await run('check');
  }
  async function signOut(){if(busy||!session)return;busy=true;try{try{await request(session,'/auth/v1/logout?scope=local','POST',{},session.access);}catch{}keepSession(null);closeRealtime();paused=false;announce('ออกจากระบบ · เก็บข้อมูลในเครื่อง');}finally{busy=false;}if($('cloudMessage')){$('modal').close();open();}}
  async function unlink(){if(busy||session)return;if(!confirm('ยกเลิกการผูก Cloud ของเครื่องนี้? ข้อมูลในเครื่องไม่ถูกลบ แต่บัญชีใหม่อาจได้รับข้อมูลเดิมหากเลือกอัปโหลดเอง โปรดสำรอง JSON ก่อน'))return;try{await write(null);paused=false;announce('ยกเลิกการผูกแล้ว');}catch(e){announce(e.message,'error');}}
  function downloadLocal(){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));a.download='workspace-local-backup-'+localDate()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
  async function downloadRemote(){if(busy||!session)return;busy=true;try{const row=await getRow();if(!row)throw Error('Cloud ยังไม่มีข้อมูล');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(row.payload,null,2)],{type:'application/json'}));a.download='workspace-cloud-rev-'+row.revision+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}catch(e){announce(e.message,'error');}finally{busy=false;}}
  function open(){
    if(!state)return;const s=session;
    modal('Supabase Sync · V6.1.2',`<div class="cloud-panel"><strong id="cloudMessage" role="status">${esc(message)}</strong><small>ข้อมูลบันทึกลงเครื่องก่อนเสมอ · ซิงก์เมื่อเปิดแอปและออนไลน์</small></div>${s?`<p>บัญชี: <strong>${esc(s.email)}</strong></p><small>${esc(s.url)}</small><div class="sync-detail"><span>ซิงก์ล่าสุด</span><strong id="cloudLast">${esc(lastLabel())}</strong></div><small>จดจำ Session และต่ออายุสิทธิ์เมื่อออนไลน์</small><button type="button" id="cloudCheck">ตรวจสอบ / ซิงก์ตอนนี้</button><div class="filebox"><strong>เริ่มต้น V6.1 / แก้ข้อมูลขัดแย้ง</strong><p class="muted">เครื่องแรกนำเข้าไฟล์กู้คืนก่อนสร้าง Cloud · เครื่องถัดไปสำรองก่อนรับ Cloud · หลังเริ่มแล้วระบบรวมรายการอัตโนมัติ</p><button type="button" id="cloudExport">สำรอง Cloud เป็น JSON</button><button type="button" id="cloudLocal">สร้าง Cloud V6.1 จากเครื่องนี้ (ครั้งแรก)</button><button type="button" id="cloudRemote">รับข้อมูล Cloud V6.1 (ครั้งแรก)</button><p id="cloudConflicts" class="muted"></p><button type="button" id="cloudConflictExport">สำรองรายงานจุดขัดแย้ง</button><button type="button" id="cloudPreferLocal">ใช้ค่าเครื่องนี้เฉพาะจุดขัดแย้ง</button><button type="button" id="cloudPreferRemote">ใช้ค่า Cloud เฉพาะจุดขัดแย้ง</button></div><button type="button" id="cloudLogout">ออกจากระบบ (เก็บข้อมูลในเครื่อง)</button>`:`<label for="cloudUrl">Supabase Project URL</label><input id="cloudUrl" type="url" placeholder="https://xxxx.supabase.co" autocomplete="off"><label for="cloudKey">Publishable key</label><input id="cloudKey" placeholder="sb_publishable_..." autocomplete="off"><label for="cloudEmail">อีเมล</label><input id="cloudEmail" type="email" autocomplete="username"><label for="cloudPassword">รหัสผ่าน</label><input id="cloudPassword" type="password" autocomplete="current-password"><button type="button" class="primary" id="cloudLogin">เข้าสู่ระบบ</button><button type="button" id="cloudUnlink">ยกเลิกการผูกบัญชีเดิม (ถ้าต้องเปลี่ยนบัญชี)</button>`}<button type="button" id="cloudBackup">สำรองข้อมูลในเครื่องเป็น JSON</button><small>ใช้บัญชี Supabase เดียวกันทุกอุปกรณ์ · จำกัดข้อมูลรวม 12 MB · รวมข้อมูลสามทาง · Realtime พร้อม Polling สำรอง</small><button type="button" id="cloudLegacy">การตั้งค่าเซิร์ฟเวอร์เดิม / AI ออนไลน์</button><button type="button" id="cloudProvider">ตั้งค่า / เปลี่ยนผู้ให้บริการ Cloud</button>`,()=>{});
    if ($('cloudUrl')) $('cloudUrl').value = DEFAULT_URL;
    if ($('cloudKey')) $('cloudKey').value = DEFAULT_KEY;
    $('form').querySelector('[type=submit]').textContent='ปิด';
    const bind=(id,fn)=>{if($(id))$(id).onclick=fn;};
    bind('cloudLogin',signIn);bind('cloudLogout',signOut);bind('cloudUnlink',unlink);bind('cloudCheck',()=>run('check'));bind('cloudLocal',()=>run('local'));bind('cloudRemote',()=>run('remote'));bind('cloudBackup',downloadLocal);bind('cloudConflictExport',()=>download(conflictInfo,'workspace-conflicts-v61'));bind('cloudPreferLocal',()=>run('prefer-local'));bind('cloudPreferRemote',()=>run('prefer-remote'));conflictReport(conflictInfo);bind('cloudExport',downloadRemote);bind('cloudProvider',()=>window.workspaceChooseProvider());bind('cloudLegacy',()=>{$('modal').close();legacySyncModal();});
    announce(session?message:'Supabase · กรุณาเข้าสู่ระบบ',session?tone:'idle');if(s&&!busy)run('check');
  }
  const legacySyncModal=syncModal;
  const originalModal=modal;modal=function(...args){originalModal(...args);$('form').querySelector('[type=submit]').textContent='บันทึก';};
  syncModal=open;
  $('cloudStatus').onclick=open;
  const originalSave=save;save=function(...args){const r=originalSave(...args);if(session)announce('มีข้อมูลรอตรวจสอบ Cloud','offline');schedule();return r;};
  addEventListener('online',()=>{if(session){announce('ออนไลน์ · รอซิงก์','working');schedule();}});
  addEventListener('offline',()=>{closeRealtime();announce('ออฟไลน์ · เก็บในเครื่อง','offline');});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
  $('modal').addEventListener('close',schedule);
  setInterval(()=>{realtime();run();},15000);
  announce(session?'Supabase · รอซิงก์':'Supabase · กรุณาเข้าสู่ระบบ');schedule();
  return {open,isBusy:()=>busy};
})();
