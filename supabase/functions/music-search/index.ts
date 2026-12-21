import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

// Limit repeated requests per signed-in user on this worker. YouTube enforces project quotas.
const searches = new Map<string, number[]>();
function allowSearch(id: string) {
  const now = Date.now();
  for (const [key, times] of searches) {
    if (times[times.length - 1] <= now - 60000) searches.delete(key);
  }
  const recent = (searches.get(id) || []).filter(time => time > now - 60000);
  if (recent.length >= 6) return false;
  searches.set(id, [...recent, now]);
  return true;
}

type Video = { id: { videoId: string }, snippet: { title: string, channelTitle: string } };
const entities: Record<string, string> = { amp: '&', quot: '"', '#39': "'", lt: '<', gt: '>' };
const decode = (text: string) => text.replace(/&(amp|quot|#39|lt|gt);/g, (_, name) => entities[name]);

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed.' }, 405);
  const token = req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return reply({ error: 'Sign in to search.' }, 401);
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
  const { data: { user }, error } = await client.auth.getUser(token);
  if (error || !user) return reply({ error: 'Sign in again to search.' }, 401);
  const body = await req.json().catch(() => null);
  const q = typeof body?.query === 'string' ? body.query.trim() : '';
  if (!q || q.length > 120) return reply({ error: 'Enter up to 120 characters.' }, 400);
  const key = Deno.env.get('YOUTUBE_API_KEY');
  if (!key) return reply({ error: 'YouTube search is unavailable.' }, 503);
  if (!allowSearch(user.id)) return reply({ error: 'Please wait a minute before searching again.' }, 429);

  const params = new URLSearchParams({
    key, part: 'snippet', type: 'video', videoCategoryId: '10', q, maxResults: '10',
    videoEmbeddable: 'true', videoSyndicated: 'true', safeSearch: 'moderate',
    fields: 'items(id/videoId,snippet(title,channelTitle))',
  });
  try {
    const res = await fetch('https://www.googleapis.com/youtube/v3/search?' + params, {
      signal: AbortSignal.timeout(12000),
    });
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 429 || /quota|limit/i.test(data?.error?.errors?.[0]?.reason || '')) {
        return reply({ error: 'YouTube search limit reached. Try a public YouTube link.' }, 429);
      }
      return reply({ error: 'YouTube search is unavailable. Try a public YouTube link.' }, 502);
    }
    return reply({ items: (data.items || []).map((video: Video) => ({
      id: video.id.videoId, title: decode(video.snippet.title), channel: decode(video.snippet.channelTitle),
    })) });
  } catch {
    return reply({ error: 'Could not reach YouTube. Please retry.' }, 502);
  }
});
