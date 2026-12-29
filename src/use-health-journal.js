import { useEffect, useRef, useState } from 'react';
import { supabase } from './data';
import { emptyHealth, normalizeHealth } from './health';

const keyFor = id => 'taskflow.health.v1.'+id;
function read(id) {
  try {
    const raw=localStorage.getItem(keyFor(id));
    return raw ? normalizeHealth(JSON.parse(raw)) : emptyHealth();
  } catch { return null; }
}
export function useHealthJournal(userId) {
  const [initial]=useState(()=>read(userId));
  const [journal,setJournal]=useState(initial||emptyHealth());
  const current=useRef(journal);
  const stored=useRef(null);
  if (stored.current===null) {
    try { stored.current=localStorage.getItem(keyFor(userId))||''; } catch { stored.current=''; }
  }
  const [error,setError]=useState(initial?'':'The local journal could not be read. Restore a backup before making changes.');
  const [locked,setLocked]=useState(!initial);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    function update(e) {
      if (e.key!==keyFor(userId) && e.key!==null) return;
      const next=read(userId);
      try { stored.current=localStorage.getItem(keyFor(userId))||''; } catch { return; }
      if (!next) {setLocked(true);setError('The journal changed on another tab and could not be read. Restore a backup.');return;}
      current.current=next;setJournal(next);setLocked(false);setError('The journal was updated in another tab.');
    }
    window.addEventListener('storage',update);
    return ()=>window.removeEventListener('storage',update);
  },[userId]);
  function save(next, restore=false) {
    if (locked && !restore) return false;
    const valid=normalizeHealth(next);
    if (!valid) { setError('The journal contains invalid entries.'); return false; }
    try {
      const latest=localStorage.getItem(keyFor(userId))||'';
      if (latest!==stored.current) {setError('The journal changed in another tab. Reload it before saving.');return false;}
      const encoded=JSON.stringify(valid);
      localStorage.setItem(keyFor(userId),encoded); stored.current=encoded;
      current.current=valid; setJournal(valid); setLocked(false); setError(''); return true;
    } catch { setError('Could not save on this device. Check browser storage space and permissions.'); return false; }
  }
  async function fetchBackup() {
    if (!supabase) throw new Error('Account backup is unavailable.');
    const {data,error}=await supabase.from('health_journals').select('journal,revision,updated_at').eq('user_id',userId).maybeSingle();
    if (error) throw new Error('Account backup is unavailable. The health journal database migration may need to be applied.');
    return data;
  }
  async function backup(expectedRevision) {
    if (busy || locked) return false;
    setBusy(true); setError('');
    try {
      const row={user_id:userId,journal:current.current,revision:crypto.randomUUID(),updated_at:new Date().toISOString()};
      let result;
      if (expectedRevision) {
        result=await supabase.from('health_journals').update(row).eq('user_id',userId).eq('revision',expectedRevision).select('revision').maybeSingle();
        if (!result.error && !result.data) throw new Error('The backup changed on another device. Check it again.');
      } else result=await supabase.from('health_journals').insert(row);
      if (result.error) throw new Error('Could not save the backup. Check the database setup or check for an existing backup.');
      return true;
    } catch (e) { setError(e.message); return false; }
    finally { setBusy(false); }
  }
  async function deleteBackup(revision) {
    if (busy || !supabase || !revision) return false;
    setBusy(true); setError('');
    try {
      const result=await supabase.from('health_journals').delete().eq('user_id',userId).eq('revision',revision).select('revision').maybeSingle();
      if (result.error) throw new Error('Could not delete the account backup.');
      if (!result.data) throw new Error('The backup changed on another device. Check it again.');
      return true;
    } catch (e) {setError(e.message);return false;}
    finally {setBusy(false);}
  }
  return {journal,save,error,setError,locked,busy,fetchBackup,backup,deleteBackup};
}
