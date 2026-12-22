import { secureRequest, checkBudget, requestFailure } from '../_shared/edge-security.ts';
import { readJson, readTextLimited } from '../_shared/security.js';

type Video = { id: { videoId: string }, snippet: { title: string, channelTitle: string } };
const entities: Record<string, string> = { amp: '&', quot: '"', '#39': "'", lt: '<', gt: '>' };
const decode = (text: string) => text.replace(/&(amp|quot|#39|lt|gt);/g, (_, name) => entities[name]);

Deno.serve(async req => {
  const auth = await secureRequest(req);
  if (auth.response) return auth.response;
  const { userId, reply } = auth;
  let body;
  try { body = await readJson(req); } catch (e) { return requestFailure(e, reply); }
  const q = typeof body.query === 'string' ? body.query.trim() : '';
  if (!q || q.length > 120) return reply({error:'Enter up to 120 characters.'},400);
  const key = Deno.env.get('YOUTUBE_API_KEY');
  if (!key) return reply({error:'YouTube search is unavailable.'},503);
  const denied = await checkBudget(userId!, 'music-search', reply);
  if (denied) return denied;
  const params = new URLSearchParams({
    key, part:'snippet', type:'video', videoCategoryId:'10', q, maxResults:'10',
    videoEmbeddable:'true', videoSyndicated:'true', safeSearch:'moderate',
    fields:'items(id/videoId,snippet(title,channelTitle))',
  });
  try {
    const res = await fetch('https://www.googleapis.com/youtube/v3/search?' + params, {
      redirect:'error', signal:AbortSignal.timeout(12000),
    });
    const data = JSON.parse(await readTextLimited(res.body, 500000));
    if (!res.ok) {
      if (res.status === 429 || /quota|limit/i.test(data?.error?.errors?.[0]?.reason || ''))
        return reply({error:'YouTube search limit reached. Try a public YouTube link.'},429);
      return reply({error:'YouTube search is unavailable. Try a public YouTube link.'},502);
    }
    const items = (Array.isArray(data.items) ? data.items : []).slice(0,10)
      .filter((v:Video) => /^[A-Za-z0-9_-]{11}$/.test(v?.id?.videoId) &&
        typeof v?.snippet?.title === 'string' && typeof v?.snippet?.channelTitle === 'string')
      .map((v:Video) => ({id:v.id.videoId,title:decode(v.snippet.title).slice(0,200),channel:decode(v.snippet.channelTitle).slice(0,200)}));
    return reply({items});
  } catch { return reply({error:'Could not reach YouTube. Please retry.'},502); }
});
