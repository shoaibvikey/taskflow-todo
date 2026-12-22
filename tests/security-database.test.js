import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const alice='11111111-1111-4111-8111-111111111111';
const bob='22222222-2222-4222-8222-222222222222';
const task='33333333-3333-4333-8333-333333333333';
const session='44444444-4444-4444-8444-444444444444';
const factor='55555555-5555-4555-8555-555555555555';
async function role(name='authenticated', id=alice, aal='aal1') {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,aal})]);
  // Only test-owned constant role names are accepted.
  assert.ok(['authenticated','anon','service_role'].includes(name));
  await db.exec('set role '+name);
}
async function scalar(sql,params=[]) {return Object.values((await db.query(sql,params)).rows[0])[0];}
before(async()=>{
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create table auth.mfa_factors(id uuid primary key,user_id uuid,status text);
    create function auth.jwt() returns jsonb language sql stable as
      $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(auth.jwt()->>'sub','')::uuid $$;
    grant usage on schema auth to anon,authenticated,service_role;
    grant execute on function auth.jwt(), auth.uid() to anon,authenticated,service_role;
  `);
  for(const file of ['schema.sql','features.sql','project-removal.sql','workspace-tools.sql','dsa-practice.sql','security-hardening.sql'])
    await db.exec(await readFile(new URL('../supabase/'+file,import.meta.url),'utf8'));
  await db.query('insert into auth.users values ($1),($2)',[alice,bob]);
  await db.query("insert into public.tasks(id,user_id,title) values ($1,$2,'Private task')",[task,alice]);
});
after(async()=>{await db.close();});
test('RLS isolates reads, writes and ownership changes across accounts',async()=>{
  await role('authenticated',bob);
  assert.equal(await scalar('select count(*)::int from public.tasks'),0);
  assert.equal((await db.query("update public.tasks set title='changed' where id=$1",[task])).affectedRows,0);
  await assert.rejects(db.query("insert into public.tasks(user_id,title) values ($1,'forged')",[alice]));
  await role('authenticated',alice);
  assert.equal(await scalar('select count(*)::int from public.tasks'),1);
  await assert.rejects(db.query('update public.tasks set user_id=$1 where id=$2',[bob,task]));
});
test('focus sessions cannot reference another account’s task',async()=>{
  await role('authenticated',bob);
  await assert.rejects(db.query(`insert into public.focus_sessions(id,user_id,task_id,duration_seconds,started_at,completed_at)
    values ($1,$2,$3,60,now(),now())`,[session,bob,task]));
  await role('authenticated',alice);
  await db.query(`insert into public.focus_sessions(id,user_id,task_id,duration_seconds,started_at,completed_at)
    values ($1,$2,$3,60,now(),now())`,[session,alice,task]);
});
test('anonymous and authenticated clients cannot access server-only budgets or deliveries',async()=>{
  for(const name of ['anon','authenticated']) {
    await role(name);
    await assert.rejects(db.query('select * from public.taskflow_api_budgets'));
    await assert.rejects(db.query("select public.taskflow_consume_budget($1,'music-search')",[alice]));
    await assert.rejects(db.query('select * from public.notification_deliveries'));
  }
  await role('anon');
  await assert.rejects(db.query('select * from public.tasks'));
});
test('MFA policy blocks enrolled aal1 sessions and permits aal2',async()=>{
  await db.exec('reset role');
  await db.query("insert into auth.mfa_factors values ($1,$2,'verified')",[factor,alice]);
  await role('authenticated',alice,'aal1');
  assert.equal(await scalar('select count(*)::int from public.tasks'),0);
  await assert.rejects(db.query("insert into public.tasks(user_id,title) values ($1,'blocked')",[alice]));
  await role('authenticated',alice,'aal2');
  assert.equal(await scalar('select count(*)::int from public.tasks'),1);
  await db.exec('reset role');
  await db.query('delete from auth.mfa_factors where id=$1',[factor]);
});
test('shared budgets enforce per-user limits and reject unknown operations',async()=>{
  await role('service_role');
  for(let i=0;i<6;i++)assert.equal(await scalar("select public.taskflow_consume_budget($1,'music-search')",[alice]),true);
  assert.equal(await scalar("select public.taskflow_consume_budget($1,'music-search')",[alice]),false);
  assert.equal(await scalar("select public.taskflow_consume_budget($1,'music-search')",[bob]),true);
  assert.equal(await scalar("select public.taskflow_consume_budget($1,'unknown')",[bob]),false);
});
test('stored payload and push destinations are bounded',async()=>{
  await role('authenticated',alice);
  await assert.rejects(db.query("insert into public.tasks(user_id,title,notes) values ($1,'large',repeat('x',20001))",[alice]));
  await assert.rejects(db.query(`insert into public.push_subscriptions(user_id,endpoint,keys) values ($1,'https://127.0.0.1/x','{}')`,[alice]));
  await db.query(`insert into public.push_subscriptions(user_id,endpoint,keys) values
    ($1,'https://fcm.googleapis.com/fcm/send/test',jsonb_build_object('p256dh',repeat('A',87),'auth',repeat('B',22)))`,[alice]);
});
test('YouTube import operations share a global quota across users',async()=>{
  await db.exec('reset role');
  await db.exec(`insert into public.taskflow_api_budgets(operation,subject,window_start,used)
    values ('youtube-import','global',date_trunc('day',now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles',7999)`);
  await role('service_role');
  assert.equal(await scalar("select public.taskflow_consume_budget($1,'youtube-playlist')",[alice]),false);
  assert.equal(await scalar("select public.taskflow_consume_budget($1,'youtube-video')",[bob]),true);
  assert.equal(await scalar("select public.taskflow_consume_budget($1,'youtube-video')",[alice]),false);
});
