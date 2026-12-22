import { secureRequest, checkBudget, requestFailure } from '../_shared/edge-security.ts';
import { readJson, readTextLimited } from '../_shared/security.js';
import { validHandle, parseCodeChefProfile, parseLeetCode } from '../_shared/dsa-parsers.js';

Deno.serve(async req => {
  const auth = await secureRequest(req);
  if (auth.response) return auth.response;
  const {userId, reply} = auth;
  let body;
  try { body = await readJson(req); } catch (e) { return requestFailure(e, reply); }
  const {platform, username} = body;
  if (!validHandle(platform,username)) return reply({error:'Enter a valid platform username.'},400);
  const denied = await checkBudget(userId!, 'dsa-sync', reply);
  if (denied) return denied;
  try {
    const signal = AbortSignal.timeout(18000);
    let snapshot;
    if (platform === 'leetcode') {
      const query = 'query($u:String!,$y:Int!){matchedUser(username:$u){username userCalendar(year:$y){submissionCalendar} submitStatsGlobal{acSubmissionNum{difficulty count}}} recentAcSubmissionList(username:$u,limit:20){title titleSlug timestamp}}';
      async function fetchYear(year:number) {
        const response = await fetch('https://leetcode.com/graphql/', {method:'POST',redirect:'error',signal,
          headers:{'Content-Type':'application/json','User-Agent':'Taskflow/1.0'},
          body:JSON.stringify({query,variables:{u:username,y:year}})});
        if (!response.ok) throw new Error('Unavailable');
        const result = JSON.parse(await readTextLimited(response.body, 2000000));
        if (result.errors?.length) throw new Error('Unavailable');
        return result.data;
      }
      const year = new Date().getUTCFullYear();
      const [current,previous] = await Promise.all([fetchYear(year),fetchYear(year-1)]);
      snapshot = parseLeetCode(current,[previous?.matchedUser?.userCalendar?.submissionCalendar,current?.matchedUser?.userCalendar?.submissionCalendar]);
    } else {
      const response = await fetch('https://www.codechef.com/users/' + encodeURIComponent(username), {
        redirect:'error',signal,headers:{'User-Agent':'Taskflow/1.0',Accept:'text/html'}});
      if (!response.ok) throw new Error('Unavailable');
      snapshot = parseCodeChefProfile(await readTextLimited(response.body,2000000),username);
    }
    return reply({snapshot:{...snapshot,syncedAt:new Date().toISOString()}});
  } catch { return reply({error:'The public profile could not be reached or read. Check the username and try again later.'},502); }
});
