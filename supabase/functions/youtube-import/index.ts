import { secureRequest, checkBudget, requestFailure } from '../_shared/edge-security.ts';
import { readJson, readTextLimited } from '../_shared/security.js';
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
  const auth = await secureRequest(req);
  if (auth.response) return auth.response;
  const {userId,reply} = auth;
  let body;
  try { body = await readJson(req); } catch (e) { return requestFailure(e,reply); }
  if(typeof body.url!=='string'||body.url.length>2048)return reply({error:'Invalid URL.'},400);
  let ref;
  try { ref=parse(body.url); } catch { return reply({error:'Use a valid public YouTube URL.'},400); }
  const key=Deno.env.get('YOUTUBE_API_KEY');
  if(!key)return reply({error:'YouTube API is not configured.'},503);
  async function api(resource:string,params:Record<string,string>) {
    const url=new URL('https://www.googleapis.com/youtube/v3/'+resource);
    for(const [k,v] of Object.entries({...params,key:key!}))url.searchParams.set(k,v);
    let res:Response;
    try { res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)}); }
    catch { throw new Error('Could not reach YouTube. Please retry.'); }
    if(!res.ok) {
      const details=await readTextLimited(res.body,500000).then(t=>JSON.parse(t)).catch(()=>null);
      const reasons=(details?.error?.errors||[]).map((e:any)=>e.reason);
      if(reasons.some((r:string)=>['quotaExceeded','dailyLimitExceeded','rateLimitExceeded'].includes(r)))
        throw new Error('YouTube API quota was reached. Try again later.');
      if(res.status===400||res.status===403)
        throw new Error('YouTube rejected the API request. Check the API key and YouTube Data API settings.');
      throw new Error('YouTube is unavailable. Please retry.');
    }
    return JSON.parse(await readTextLimited(res.body,2000000));
  }
  try {
    const denied=await checkBudget(userId!,ref.type==='playlist'?'youtube-playlist':'youtube-video',reply);
    if(denied)return denied;
    let title='', ids:string[]=[];
    if(ref.type==='playlist') {
      const p=await api('playlists',{part:'snippet,contentDetails',id:ref.id});
      if(!p.items?.length)return reply({error:'Playlist not found or not public.'},404);
      title=p.items[0].snippet.title;
      if(p.items[0].contentDetails.itemCount>1000)return reply({error:'Playlists are limited to 1,000 videos.'},400);
      let pageToken='', pages=0;
      do {
        if(++pages>20)return reply({error:'Playlists are limited to 1,000 videos.'},400);
        const p=await api('playlistItems',{part:'contentDetails',playlistId:ref.id,maxResults:'50',...(pageToken?{pageToken}:{})});
        ids.push(...(p.items||[]).map((i:any)=>i.contentDetails.videoId).filter(Boolean));
        if(ids.length>1000)return reply({error:'Playlists are limited to 1,000 videos.'},400);
        pageToken=p.nextPageToken||'';
      }while(pageToken);
      ids=[...new Set(ids)];
    } else ids=[ref.id];
    ids=ids.filter(id=>typeof id==='string' && /^[A-Za-z0-9_-]{11}$/.test(id));
    const byId=new Map<string,any>();
    for(let i=0;i<ids.length;i+=50) {
      const r=await api('videos',{part:'snippet,contentDetails',id:ids.slice(i,i+50).join(','),maxResults:'50'});
      for(const v of r.items||[])byId.set(v.id,{id:v.id,title:v.snippet.title.slice(0,200),seconds:duration(v.contentDetails.duration)});
    }
    const items=ids.map(id=>byId.get(id)).filter(v=>v&&v.seconds>0);
    if(!items.length)return reply({error:'No accessible, completed videos with known duration were found.'},404);
    if(!title)title=items[0].title;
    return reply({title:title.slice(0,200),items,omitted:ids.length-items.length});
  }catch(e){return reply({error:e instanceof Error && ['Could not reach YouTube. Please retry.','YouTube API quota was reached. Try again later.','YouTube rejected the API request. Check the API key and YouTube Data API settings.','YouTube is unavailable. Please retry.'].includes(e.message)?e.message:'YouTube import failed. Please retry.'},502);}
});
