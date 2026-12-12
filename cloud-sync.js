/* My Workspace V6.0 — Supabase snapshot synchronization. */
'use strict';
const cloud = (() => {
  const SESSION = 'workspace-cloud-session-v1', META = 'workspace-cloud-meta-v1';
  const LIMIT = 12 * 1024 * 1024;
  const DEFAULT_URL = 'https://rwpruptzvhddaobkgmiz.supabase.co';
  const DEFAULT_KEY = 'sb_publishable_vcQ7VOOPd2yAfQmv5nKnXA_ynGZIVeI';
  let busy = false, timer, paused = false, message = 'Cloud ยังไม่เชื่อมต่อ', tone = 'idle';
  let session = null;
  const LAST='workspace-supabase-last-v1';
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
    const r = await fetch(s.url+path,{method,headers:{apikey:s.key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store',signal:AbortSignal.timeout(20000)});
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
  async function getRow() { const a=await api('/rest/v1/workspace_snapshots?select=revision,payload,updated_at&user_id=eq.'+encodeURIComponent(session.userId)); if(!Array.isArray(a)||a.length>1)throw Error('ข้อมูล Cloud ไม่ถูกต้อง'); const row=a[0]||null; if(row&&(!Number.isSafeInteger(row.revision)||row.revision<1||!valid(row.payload)))throw Error('ข้อมูล Cloud ไม่เข้ากันกับ V5'); return row; }
  async function push(snapshot,rev) {
    if(new TextEncoder().encode(JSON.stringify(snapshot)).length>LIMIT)throw Error('ข้อมูลเกิน 12 MB กรุณาสำรอง JSON และลดขนาดไฟล์แนบก่อนซิงก์');
    let result;
    if(rev===0)result=await api('/rest/v1/workspace_snapshots','POST',{user_id:session.userId,revision:1,payload:snapshot},{Prefer:'return=representation'});
    else result=await api('/rest/v1/workspace_snapshots?user_id=eq.'+encodeURIComponent(session.userId)+'&revision=eq.'+rev,'PATCH',{revision:rev+1,payload:snapshot,updated_at:new Date().toISOString()},{Prefer:'return=representation'});
    if(!Array.isArray(result)||result.length!==1||result[0].revision!==rev+1){const e=Error('Cloud เปลี่ยนแปลงระหว่างซิงก์');e.status=409;throw e;} return rev+1;
  }
  function decide(meta,localHash,rev,remoteHash) {
    if(!meta) return 'initial';
    if(rev===meta.rev && localHash===meta.hash) return 'same';
    if(rev===meta.rev && localHash!==meta.hash) return 'push';
    if(rev!==meta.rev && rev===0) return 'conflict';
    if(localHash===remoteHash) return 'adopt';
    if(localHash===meta.hash) return 'pull';
    return 'conflict';
  }
  async function pull(row,baseline,expectedHash,manual=false) {
    if(!row)throw Error('Cloud ยังไม่มีข้อมูล');
    if(await hash(state)!==expectedHash)throw Error('ข้อมูลในเครื่องเพิ่งเปลี่ยน กรุณาลองใหม่');
    if(!manual && (($('modal').open && !$('cloudMessage')) || ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)))throw Error('รอให้แก้ไขงานเสร็จก่อน');
    const snapshot=migrate(clone(row.payload)), h=await hash(snapshot);
    // Recheck after the asynchronous hash, then queue an atomic local write.
    if(await hash(state)!==expectedHash)throw Error('ข้อมูลในเครื่องเพิ่งเปลี่ยน กรุณาลองใหม่');
    if(canonical(state)!==canonical(baseline))throw Error('ข้อมูลในเครื่องเพิ่งเปลี่ยน กรุณาลองใหม่');
    if(!manual && (($('modal').open && !$('cloudMessage')) || ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)))throw Error('รอให้แก้ไขงานเสร็จก่อน');
    const prev=state, prevSelected=selected;
    state=snapshot; if(!state.projects.some(x=>x.id===selected))selected=state.projects[0]?.id;
    const persisted=clone(snapshot);
    const job=saving.then(()=>write({scope:scope(session),rev:row.revision,hash:h},persisted));
    render();
    saving=job.catch(()=>{}); try {await job;} catch(e){if(state===snapshot && canonical(state)===canonical(persisted)){state=prev;selected=prevSelected;render();}throw e;}
  }
  async function run(mode='auto') {
    if(localStorage.getItem('workspace-provider')==='drive'||localStorage.getItem('workspace-provider')==='local')return;
    if(busy||!session||!state||!db)return;
    if(!navigator.onLine){announce('ออฟไลน์ · เก็บในเครื่อง','offline');return;}
    if(mode==='auto'&&(paused||document.hidden||$('modal').open||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)))return;
    busy=true; announce('กำลังซิงก์…','working');
    try {
      await saving; if($('saveState').textContent==='บันทึกไม่สำเร็จ')throw Error('การบันทึกในเครื่องไม่สำเร็จ');
      const meta=await metaRead(); if(meta&&meta.scope!==scope(session)){paused=true;throw Error('เครื่องนี้ผูกกับ Cloud บัญชีอื่น กรุณาสำรองและยกเลิกการผูกก่อน');}
      const snapshot=clone(state), h=await hash(snapshot), row=await getRow(), rev=row?.revision||0;
      const remoteHash=row?await hash(migrate(clone(row.payload))):null;
      let action=decide(meta,h,rev,remoteHash);
      if(mode==='local'||mode==='remote'){
        // Require confirmation against the exact revision read for this attempt.
        if(mode==='local'&&!confirm('ใช้ข้อมูลในเครื่องเป็นหลัก '+(rev?'และแทนข้อมูล Cloud รุ่น '+rev:'เพื่อสร้างข้อมูล Cloud ครั้งแรก')+'? โปรดสำรอง JSON ทั้งสองฝั่งก่อน')){announce('ยกเลิก · ยังไม่ซิงก์','offline');return;}
        if(mode==='remote'&&!confirm('แทนข้อมูลในเครื่องทั้งหมดด้วยข้อมูล Cloud รุ่น '+rev+'? โปรดสำรอง JSON ก่อน')){announce('ยกเลิก · ยังไม่ซิงก์','offline');return;}
        action=mode==='local'?'push':'pull';
      }
      if(action==='initial'||action==='conflict'){paused=true;announce(action==='initial'?'เลือกข้อมูลหลักครั้งแรก':'ข้อมูลขัดแย้ง · รอเลือกข้อมูลหลัก','conflict');return;}
      if(action==='push'){
        if(canonical(state)!==canonical(snapshot))throw Error('ข้อมูลเพิ่งเปลี่ยน กรุณาลองใหม่');
        const next=await push(snapshot,rev); await write({scope:scope(session),rev:next,hash:h});
      } else if(action==='pull') await pull(row,snapshot,h,mode==='remote');
      else if(action==='adopt')await write({scope:scope(session),rev,hash:h});
      paused=false; recordSync(); announce('Supabase · ซิงก์แล้ว','ok');
      if(await hash(state)!==h && action!=='pull')schedule();
    } catch(e){if(e.status===409){paused=true;announce('ข้อมูลขัดแย้ง · รอเลือกข้อมูลหลัก','conflict');}else{announce('ยังไม่ซิงก์ · '+e.message,'error');}}
    finally{busy=false;}
  }
  function schedule(){clearTimeout(timer); if(session&&!paused)timer=setTimeout(()=>run(),1600);}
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
  async function signOut(){if(busy||!session)return;busy=true;try{try{await request(session,'/auth/v1/logout?scope=local','POST',{},session.access);}catch{}keepSession(null);paused=false;announce('ออกจากระบบ · เก็บข้อมูลในเครื่อง');}finally{busy=false;}if($('cloudMessage')){$('modal').close();open();}}
  async function unlink(){if(busy||session)return;if(!confirm('ยกเลิกการผูก Cloud ของเครื่องนี้? ข้อมูลในเครื่องไม่ถูกลบ แต่บัญชีใหม่อาจได้รับข้อมูลเดิมหากเลือกอัปโหลดเอง โปรดสำรอง JSON ก่อน'))return;try{await write(null);paused=false;announce('ยกเลิกการผูกแล้ว');}catch(e){announce(e.message,'error');}}
  function downloadLocal(){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));a.download='workspace-local-backup-'+localDate()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
  async function downloadRemote(){if(busy||!session)return;busy=true;try{const row=await getRow();if(!row)throw Error('Cloud ยังไม่มีข้อมูล');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(row.payload,null,2)],{type:'application/json'}));a.download='workspace-cloud-rev-'+row.revision+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}catch(e){announce(e.message,'error');}finally{busy=false;}}
  function open(){
    if(!state)return;const s=session;
    modal('Supabase Sync · V6.0',`<div class="cloud-panel"><strong id="cloudMessage" role="status">${esc(message)}</strong><small>ข้อมูลบันทึกลงเครื่องก่อนเสมอ · ซิงก์เมื่อเปิดแอปและออนไลน์</small></div>${s?`<p>บัญชี: <strong>${esc(s.email)}</strong></p><small>${esc(s.url)}</small><div class="sync-detail"><span>ซิงก์ล่าสุด</span><strong id="cloudLast">${esc(lastLabel())}</strong></div><small>จดจำ Session และต่ออายุสิทธิ์เมื่อออนไลน์</small><button type="button" id="cloudCheck">ตรวจสอบ / ซิงก์ตอนนี้</button><div class="filebox"><strong>เลือกข้อมูลหลัก (ครั้งแรกหรือเมื่อข้อมูลขัดแย้ง)</strong><p class="muted">สำรองทั้งสองฝั่งก่อนเลือก การเลือกจะแทนที่ข้อมูลอีกฝั่งทั้งชุด</p><button type="button" id="cloudExport">สำรอง Cloud เป็น JSON</button><button type="button" id="cloudLocal">ใช้ข้อมูลในเครื่องเป็นหลัก</button><button type="button" id="cloudRemote">ใช้ข้อมูล Cloud เป็นหลัก</button></div><button type="button" id="cloudLogout">ออกจากระบบ (เก็บข้อมูลในเครื่อง)</button>`:`<label for="cloudUrl">Supabase Project URL</label><input id="cloudUrl" type="url" placeholder="https://xxxx.supabase.co" autocomplete="off"><label for="cloudKey">Publishable key</label><input id="cloudKey" placeholder="sb_publishable_..." autocomplete="off"><label for="cloudEmail">อีเมล</label><input id="cloudEmail" type="email" autocomplete="username"><label for="cloudPassword">รหัสผ่าน</label><input id="cloudPassword" type="password" autocomplete="current-password"><button type="button" class="primary" id="cloudLogin">เข้าสู่ระบบ</button><button type="button" id="cloudUnlink">ยกเลิกการผูกบัญชีเดิม (ถ้าต้องเปลี่ยนบัญชี)</button>`}<button type="button" id="cloudBackup">สำรองข้อมูลในเครื่องเป็น JSON</button><small>ใช้บัญชี Supabase เดียวกันทุกอุปกรณ์ · จำกัดข้อมูลรวม 12 MB · ไม่ใช่ระบบรวมข้อมูลอัตโนมัติ</small><button type="button" id="cloudLegacy">การตั้งค่าเซิร์ฟเวอร์เดิม / AI ออนไลน์</button><button type="button" id="cloudProvider">ตั้งค่า / เปลี่ยนผู้ให้บริการ Cloud</button>`,()=>{});
    if ($('cloudUrl')) $('cloudUrl').value = DEFAULT_URL;
    if ($('cloudKey')) $('cloudKey').value = DEFAULT_KEY;
    $('form').querySelector('[type=submit]').textContent='ปิด';
    const bind=(id,fn)=>{if($(id))$(id).onclick=fn;};
    bind('cloudLogin',signIn);bind('cloudLogout',signOut);bind('cloudUnlink',unlink);bind('cloudCheck',()=>run('check'));bind('cloudLocal',()=>run('local'));bind('cloudRemote',()=>run('remote'));bind('cloudBackup',downloadLocal);bind('cloudExport',downloadRemote);bind('cloudProvider',()=>window.workspaceChooseProvider());bind('cloudLegacy',()=>{$('modal').close();legacySyncModal();});
    announce(session?(paused?message:'Supabase · รอซิงก์'):'Supabase · กรุณาเข้าสู่ระบบ',paused?tone:'idle');if(s&&!busy&&!paused)run('check');
  }
  const legacySyncModal=syncModal;
  const originalModal=modal;modal=function(...args){originalModal(...args);$('form').querySelector('[type=submit]').textContent='บันทึก';};
  syncModal=open;
  $('cloudStatus').onclick=open;
  const originalSave=save;save=function(...args){const r=originalSave(...args);schedule();return r;};
  addEventListener('online',()=>{if(session){announce('ออนไลน์ · รอซิงก์','working');schedule();}});
  addEventListener('offline',()=>announce('ออฟไลน์ · เก็บในเครื่อง','offline'));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
  $('modal').addEventListener('close',schedule);
  setInterval(()=>run(),15000);
  announce(session?'Supabase · รอซิงก์':'Supabase · กรุณาเข้าสู่ระบบ');schedule();
  return {decide,open,isBusy:()=>busy};
})();
