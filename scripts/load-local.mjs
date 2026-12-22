// Isolated PostgreSQL benchmark. Never connects to a supplied database URL.
import { mkdtemp, readFile, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import pg from 'pg';

const bin = process.env.PG_BIN;
const ci = process.argv.includes('--ci-service');
if (ci && (process.env.GITHUB_ACTIONS !== 'true' || process.env.TASKFLOW_EPHEMERAL_DB !== '1'))
  throw new Error('The service mode is restricted to the ephemeral GitHub Actions job.');
if (!ci && !bin) throw new Error('Set PG_BIN to a PostgreSQL 16+ bin directory.');
const integer = (key, fallback, max) => {
  const n = Number(process.env[key] || fallback);
  if (!Number.isSafeInteger(n) || n < 1 || n > max) throw new Error('Invalid ' + key);
  return n;
};
const users = integer('LOAD_USERS', 10000, 100000);
const connections = integer('LOAD_CONNECTIONS', 48, 96);
const dir = ci ? null : await mkdtemp(join(tmpdir(), 'taskflow-load-'));
const data = dir && join(dir, 'data'), socket = dir && join(dir, 'socket');
const run = (name, args) => {
  const result = spawnSync(join(resolve(bin), name), args, { encoding:'utf8', timeout:120000 });
  if (result.status !== 0) throw new Error(name + ' failed: ' + (result.stderr || result.error || result.stdout));
};
const id = n => {
  const h = createHash('md5').update('user' + n).digest('hex');
  return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
};
const percentile = (values, p) => {
  const sorted = [...values].sort((a,b)=>a-b);
  return Math.round(sorted[Math.max(0,Math.ceil(p*sorted.length)-1)] * 100) / 100;
};
let started = false, pool;
try {
  if (!ci) {
    await mkdir(socket, {mode:0o700});
    run('initdb', ['-D',data,'--auth=trust','--no-locale','--encoding=UTF8','--username=taskflow_lab']);
    run('pg_ctl', ['-D',data,'-l',join(dir,'postgres.log'),'-o',
      "-c listen_addresses='' -c unix_socket_directories='" + socket + "' -c unix_socket_permissions=0700 -c max_connections=105",'-w','start']);
    started = true;
  }
  // CI can only use the fixed loopback service and dedicated disposable database.
  pool = new pg.Pool({host:ci?'127.0.0.1':socket, port:5432, user:'taskflow_lab',
    ...(ci?{password:'taskflow_lab'}:{}), database:ci?'taskflow_load_test':'postgres', max:connections,
    connectionTimeoutMillis:30000, idleTimeoutMillis:30000});
  const target=await pool.query("select current_database() db, to_regnamespace('auth') is null empty");
  assert.equal(target.rows[0].db,ci?'taskflow_load_test':'postgres');
  assert.equal(target.rows[0].empty,true,'Refusing to use an initialized database');
  await pool.query(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create table auth.mfa_factors(id uuid primary key,user_id uuid,status text);
    create function auth.jwt() returns jsonb language sql stable as
      $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(auth.jwt()->>'sub','')::uuid $$;
    grant usage on schema auth to anon,authenticated,service_role;
    grant execute on function auth.jwt(),auth.uid() to anon,authenticated,service_role;
  `);
  for (const file of ['schema.sql','features.sql','project-removal.sql','workspace-tools.sql',
    'dsa-practice.sql','security-hardening.sql','rls-performance.sql','foreign-key-indexes.sql']) {
    await pool.query(await readFile(new URL('../supabase/' + file, import.meta.url),'utf8'));
  }
  await pool.query("insert into auth.users select md5('user'||n)::uuid from generate_series(1,$1::int) n",[users]);
  await pool.query(`insert into public.tasks(user_id,title,due_date)
    select id,'Synthetic task '||j,current_date from auth.users cross join generate_series(1,3) j`);
  // Each request uses its own transaction and the same role/claim model as PostgREST.
  async function transaction(role, user, aal, fn) {
    const c = await pool.connect();
    try {
      await c.query('begin');
      await c.query('set local role ' + role);
      await c.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:user,aal})]);
      const result = await fn(c);
      await c.query('commit');
      return result;
    } catch (e) {
      await c.query('rollback').catch(()=>{});
      throw e;
    } finally { c.release(); }
  }
  // These probes exercise the actual deployed migrations on isolated PostgreSQL.
  const alice=id(1), bob=id(users > 1 ? 2 : 1);
  if (users > 1) {
    const hidden=await transaction('authenticated',bob,'aal1',c=>c.query(
      'select count(*)::int n from public.tasks where user_id=$1',[alice]));
    assert.equal(hidden.rows[0].n,0);
    await assert.rejects(transaction('authenticated',bob,'aal1',c=>c.query(
      "insert into public.tasks(user_id,title) values ($1,'forged')",[alice])));
  }
  await assert.rejects(transaction('authenticated',alice,'aal1',c=>c.query(
    "select public.taskflow_consume_budget($1,'dsa-sync')",[alice])));
  await pool.query("insert into auth.mfa_factors values (md5('factor')::uuid,$1,'verified')",[alice]);
  const blocked=await transaction('authenticated',alice,'aal1',c=>c.query('select count(*)::int n from public.tasks'));
  assert.equal(blocked.rows[0].n,0);
  const verified=await transaction('authenticated',alice,'aal2',c=>c.query('select count(*)::int n from public.tasks'));
  assert.equal(verified.rows[0].n,3);
  await pool.query("delete from auth.mfa_factors where user_id=$1",[alice]);
  const latency=[], service=[], errors=[];
  const start=performance.now();
  await Promise.all(Array.from({length:users},(_,i)=>(async()=>{
    const dispatched=performance.now();
    try {
      await transaction('authenticated',id(i+1),'aal1',async c=>{
        const result=await c.query('select id,title,completed from public.tasks where user_id=$1 order by created_at',[id(i+1)]);
        assert.equal(result.rowCount,3);
        if(i%5===0) await c.query('update public.tasks set completed=true where id=$1',[result.rows[0].id]);
      });
    } catch(e) { errors.push(String(e.message)); }
    finally {
      latency.push(performance.now()-start);
      service.push(performance.now()-dispatched);
    }
  })()));
  const elapsed=performance.now()-start;
  assert.equal(errors.length,0,errors.slice(0,3).join('; '));
  // Concurrent calls contend on the same global budget row.
  const before=await pool.query("select date_trunc('day',now() at time zone 'America/Los_Angeles')::text d");
  const budgetResults=await Promise.all(Array.from({length:200},(_,i)=>
    transaction('service_role',id(i+1),'aal1',c=>c.query(
      "select public.taskflow_consume_budget($1,'music-search') allowed",[id(i+1)]))
      .then(r=>r.rows[0].allowed)));
  const after=await pool.query("select date_trunc('day',now() at time zone 'America/Los_Angeles')::text d");
  const accepted=budgetResults.filter(Boolean).length;
  if(before.rows[0].d===after.rows[0].d) assert.equal(accepted,80);
  const report={
    environment:ci?'isolated CI PostgreSQL, simulated Auth claims':'isolated local PostgreSQL, simulated Auth claims',
    users, connectionPool:connections, readRequests:users, writeRequests:Math.ceil(users/5),
    burstSeconds:Math.round(elapsed)/1000, requestsPerSecond:Math.round(users*1000/elapsed),
    burstCompletionMs:{p50:percentile(latency,.5),p95:percentile(latency,.95),p99:percentile(latency,.99)},
    requestMsIncludingPoolWait:{p50:percentile(service,.5),p95:percentile(service,.95),p99:percentile(service,.99)},
    errors:errors.length, securityProbes:'passed', concurrentBudget:{attempted:200,accepted,denied:200-accepted}
  };
  console.log(JSON.stringify(report,null,2));
} finally {
  if(pool) await pool.end();
  if(started) {
    try { run('pg_ctl',['-D',data,'-m','fast','-w','stop']); started=false; }
    catch(e) { console.error('Could not stop temporary PostgreSQL; retained '+dir, e.message); }
  }
  if(dir && !started) await rm(dir,{recursive:true,force:true});
}
