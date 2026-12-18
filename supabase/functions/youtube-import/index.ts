import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (data: unknown, status = 200) => Response.json(data, {status,headers:cors});
function parse(raw: string): {type:string,id:string} {
  const u=new URL(raw);
  const host=u.hostname.toLowerCase().replace(/^www[.]/,'');
  if(!['https:','http:'].includes(u.protocol)||!['youtube.com','m.youtube.com','music.youtube.com','youtu.be'].includes(host)) throw new Error('Use a YouTube URL.');
  const list=u.searchParams.get('list'), parts=u.pathname.split('/').filter(Boolean);
  const video=host==='youtu.be'?parts[0]:u.searchParams.get('v')||(['shorts','live','embed'].includes(parts[0])?parts[1]:null);
  if(list&&/^[A-Za-z0-9_-]{10,150}$/.test(list))return {type:'playlist',id:list};
  if(video&&/^[A-Za-z0-9_-]{11}$/.test(video))return {type:'video',id:video};
  throw new Error('Invalid video or playlist ID.');
}
function duration(value:string):number {
  const m=value.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  return m?Number(m[1]||0)*86400+Number(m[2]||0)*3600+Number(m[3]||0)*60+Number(m[4]||0):0;
}
Deno.serve(async req=>{
  if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
  if(req.method!=='POST')return reply({error:'Method not allowed'},405);
  const token=req.headers.get('Authorization')?.replace(/^Bearer\s+/i,'');
  if(!token)return reply({error:'Sign in first.'},401);
  const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!);
  const {data:{user},error:authError}=await client.auth.getUser(token);
  if(authError||!user)return reply({error:'Invalid session.'},401);
  const key=Deno.env.get('YOUTUBE_API_KEY');
  if(!key)return reply({error:'YouTube API is not configured.'},503);
  async function api(resource:string,params:Record<string,string>) {
    const url=new URL('https://www.googleapis.com/youtube/v3/'+resource);
    for(const [k,v] of Object.entries({...params,key:key!}))url.searchParams.set(k,v);
    let res:Response;
    try { res=await fetch(url,{signal:AbortSignal.timeout(15000)}); }
    catch { throw new Error('Could not reach YouTube. Please retry.'); }
    if(!res.ok) {
      const details=await res.json().catch(()=>null);
      const reasons=(details?.error?.errors||[]).map((e:any)=>e.reason);
      if(reasons.some((r:string)=>['quotaExceeded','dailyLimitExceeded','rateLimitExceeded'].includes(r)))
        throw new Error('YouTube API quota was reached. Try again later.');
      if(res.status===400||res.status===403)
        throw new Error('YouTube rejected the API request. Check the API key and YouTube Data API settings.');
      throw new Error('YouTube is unavailable. Please retry.');
    }
    return await res.json();
  }
  try {
    const {url}=await req.json();
    if(typeof url!=='string'||url.length>2048) return reply({error:'Invalid URL.'},400);
    const ref=parse(url);
    let title='', ids:string[]=[];
    if(ref.type==='playlist') {
      const p=await api('playlists',{part:'snippet,contentDetails',id:ref.id});
      if(!p.items?.length)return reply({error:'Playlist not found or not public.'},404);
      title=p.items[0].snippet.title;
      if(p.items[0].contentDetails.itemCount>1000)return reply({error:'Playlists are limited to 1,000 videos.'},400);
      let pageToken='';
      do {
        const p=await api('playlistItems',{part:'contentDetails',playlistId:ref.id,maxResults:'50',...(pageToken?{pageToken}:{})});
        ids.push(...(p.items||[]).map((i:any)=>i.contentDetails.videoId).filter(Boolean));
        if(ids.length>1000)return reply({error:'Playlists are limited to 1,000 videos.'},400);
        pageToken=p.nextPageToken||'';
      }while(pageToken);
      ids=[...new Set(ids)];
    } else ids=[ref.id];
    const byId=new Map<string,any>();
    for(let i=0;i<ids.length;i+=50) {
      const r=await api('videos',{part:'snippet,contentDetails',id:ids.slice(i,i+50).join(','),maxResults:'50'});
      for(const v of r.items||[])byId.set(v.id,{id:v.id,title:v.snippet.title.slice(0,200),seconds:duration(v.contentDetails.duration)});
    }
    const items=ids.map(id=>byId.get(id)).filter(v=>v&&v.seconds>0);
    if(!items.length)return reply({error:'No accessible, completed videos with known duration were found.'},404);
    if(!title)title=items[0].title;
    return reply({title:title.slice(0,200),items,omitted:ids.length-items.length});
  }catch(e){return reply({error:e instanceof Error?e.message:'Import failed.'},400);}
});
