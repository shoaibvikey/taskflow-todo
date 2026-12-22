import { createClient } from 'npm:@supabase/supabase-js@2';
import { bearerToken, corsHeaders, needsMfa, RequestError } from './security.js';

export async function secureRequest(req: Request) {
  const cors = corsHeaders(req.headers.get('origin'), Deno.env.get('TASKFLOW_ALLOWED_ORIGINS') || '');
  const reply = (body: unknown, status = 200) => Response.json(body, {status, headers:cors.headers});
  if (!cors.allowed) return {response:reply({error:'Origin not allowed.'},403)};
  if (req.method === 'OPTIONS') return {response:new Response(null,{status:204,headers:cors.headers})};
  if (req.method !== 'POST') return {response:reply({error:'Method not allowed.'},405)};
  const token = bearerToken(req.headers.get('authorization'));
  if (!token) return {response:reply({error:'Sign in to Taskflow first.'},401)};
  try {
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!,
      {auth:{persistSession:false,autoRefreshToken:false}});
    const {data:{user},error} = await client.auth.getUser(token);
    if (error || !user) return {response:reply({error:'Your session has expired. Sign in again.'},401)};
    if (needsMfa(user, token)) return {response:reply({error:'Complete two-factor verification first.'},403)};
    return {userId:user.id, reply};
  } catch { return {response:reply({error:'Authentication is temporarily unavailable.'},503)}; }
}
export async function checkBudget(userId: string, operation: string, reply: (body:unknown,status?:number)=>Response) {
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      {auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error} = await admin.rpc('taskflow_consume_budget',{p_user:userId,p_operation:operation});
    if (error || typeof data !== 'boolean') return reply({error:'Usage limits are temporarily unavailable.'},503);
    if (!data) return reply({error:'Usage limit reached. Please try again later.'},429);
    return null;
  } catch { return reply({error:'Usage limits are temporarily unavailable.'},503); }
}
export function requestFailure(error: unknown, reply: (body:unknown,status?:number)=>Response) {
  return error instanceof RequestError ? reply({error:error.message},error.status) : reply({error:'Invalid request.'},400);
}
