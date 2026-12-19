import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { validHandle, parseCodeChefProfile, parseLeetCode } from '../_shared/dsa-parsers.js';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed.' }, 405);
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return reply({ error: 'Sign in to Taskflow first.' }, 401);
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
  const { data: { user }, error } = await client.auth.getUser(token);
  if (error || !user) return reply({ error: 'Your Taskflow session has expired.' }, 401);
  let body;
  try { body = await req.json(); } catch { return reply({ error: 'Invalid request.' }, 400); }
  const { platform, username } = body;
  if (!validHandle(platform, username)) return reply({ error: 'Enter a valid platform username.' }, 400);
  try {
    const signal = AbortSignal.timeout(18000);
    let snapshot;
    if (platform === 'leetcode') {
      const query = 'query($u:String!,$y:Int!){matchedUser(username:$u){username userCalendar(year:$y){submissionCalendar} submitStatsGlobal{acSubmissionNum{difficulty count}}} recentAcSubmissionList(username:$u,limit:20){title titleSlug timestamp}}';
      async function fetchYear(year: number) {
        const response = await fetch('https://leetcode.com/graphql/', { method: 'POST', redirect: 'error', signal,
          headers: { 'Content-Type': 'application/json', 'User-Agent': 'Taskflow/1.0' },
          body: JSON.stringify({ query, variables: { u: username, y: year } }) });
        if (!response.ok) throw new Error('LeetCode is unavailable. Please try again later.');
        const result = await response.json();
        if (result.errors?.length) throw new Error('LeetCode could not share this calendar. Check profile privacy and try again.');
        return result.data;
      }
      const year = new Date().getUTCFullYear();
      const [current, previous] = await Promise.all([fetchYear(year), fetchYear(year - 1)]);
      snapshot = parseLeetCode(current, [previous?.matchedUser?.userCalendar?.submissionCalendar, current?.matchedUser?.userCalendar?.submissionCalendar]);
    } else {
      const response = await fetch('https://www.codechef.com/users/' + encodeURIComponent(username), {
        redirect: 'error', signal, headers: { 'User-Agent': 'Taskflow/1.0', 'Accept': 'text/html' } });
      if (!response.ok) throw new Error('CodeChef profile is unavailable. Check the username and try again.');
      const html = await response.text();
      if (html.length > 2000000) throw new Error('CodeChef profile response was too large.');
      snapshot = parseCodeChefProfile(html, username);
    }
    return reply({ snapshot: { ...snapshot, syncedAt: new Date().toISOString() } });
  } catch (e) {
    const message = e instanceof Error && !['TypeError','TimeoutError','AbortError'].includes(e.name) ? e.message : 'The platform could not be reached. Please try again later.';
    return reply({ error: message }, 502);
  }
});
