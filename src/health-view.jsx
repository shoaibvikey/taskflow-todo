import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, CalendarDays, ChevronLeft, ChevronRight, Clock3, Download, Pencil, Plus, Scale, Settings2, Trash2, Upload, Utensils } from 'lucide-react';
import { Modal, PanelHeading } from './ui';
import { useHealthJournal } from './use-health-journal';
import { foodTotals, loadFoodCatalog, searchFoods } from './food';
import {
  ACTIVITY_LEVELS, MEAL_TYPES, caloriePlan, dailyBalance, daySummary, durationLabel, emptyHealth, fastElapsed,
  localDate, macroCalories, normalizeHealth, planForDay, reopenHealthDay, shiftHealthDay, snapshotHealthDay, validateMeal, validHealthSettings, weightForDay,
} from './health';
import './health.css';

const uid = () => crypto.randomUUID();
const fmt = n => Math.round(n).toLocaleString();
const dayLabel = d => new Date(d+'T12:00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
const dateTime = d => new Date(d).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
const inputTime = d => { const t=new Date(d); return localDate(t)+'T'+String(t.getHours()).padStart(2,'0')+':'+String(t.getMinutes()).padStart(2,'0'); };
const SAFETY = 'Fasting may be unsafe for people who are pregnant or breastfeeding, have diabetes, take glucose-lowering medication, or have a history of eating disorders. Ask a healthcare professional before fasting. Stop if you feel unwell.';

function SettingsForm({settings,onSave,onClose}) {
  const [s,setS]=useState(settings), [error,setError]=useState('');
  const change=e=>setS(v=>({...v,[e.target.name]:e.target.value}));
  function submit(e) {
    e.preventDefault();
    const problem=validHealthSettings(s);
    if (problem) {setError(problem);return;}
    onSave(s);
  }
  return <Modal title="Health settings" subtitle="Your settings stay on this device unless you back them up." onClose={onClose}>
    <form onSubmit={submit}>
      <div className="form-grid">
        <label>Age (18+)<input name="age" type="number" min="18" max="120" step="1" value={s.age} onChange={change} placeholder="Years"/></label>
        <label>Equation option<select name="sex" value={s.sex} onChange={change}><option value="">Not selected</option><option value="female">Female</option><option value="male">Male</option></select></label>
      </div>
      <p className="muted">The resting-energy equation uses a sex-specific coefficient. Leave it blank to skip the estimate.</p>
      <div className="form-grid">
        <label>Height (cm)<input name="heightCm" type="number" min="50" max="260" step="any" value={s.heightCm} onChange={change}/></label>
        <label>Weight (kg)<input name="weightKg" type="number" min="20" max="500" step="any" value={s.weightKg} onChange={change}/></label>
      </div>
      <label>Activity level<select name="activity" value={s.activity} onChange={change}><option value="">Not selected</option>
        {ACTIVITY_LEVELS.map(a=><option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
      <label className="health-check"><input type="checkbox" checked={s.excludeEnergyEstimate} onChange={e=>setS(v=>({...v,excludeEnergyEstimate:e.target.checked}))}/>
        Skip calorie estimates if pregnant, breastfeeding or advised by a clinician</label>
      <label>Calorie planning<select name="targetMode" value={s.targetMode} onChange={change}>
        <option value="auto">Calculate automatically</option><option value="manual">Use a personal target</option></select></label>
      {s.targetMode==='auto'?<label>Desired daily deficit (kcal)<input name="deficitGoal" type="number" min="0" max="1000" step="1" value={s.deficitGoal} onChange={change} required/>
        <span className="muted">Use 0 to plan for maintenance. The starting value is editable.</span></label>:
        <label>Personal daily target (kcal)<input name="targetCalories" type="number" min="1" max="10000" step="1" value={s.targetCalories} onChange={change} required/></label>}
      <label>Fasting timer goal (hours)<input name="fastHours" type="number" min="1" max="24" step="0.5" value={s.fastHours} onChange={change} required/></label>
      <p className="muted">Calorie estimates are approximate. Ask a healthcare professional about an appropriate goal for you.</p>
      {error&&<p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary">Save settings</button></div>
    </form>
  </Modal>;
}

function FoodPicker({catalog,portions,setPortions,onPick}) {
  const [query,setQuery]=useState('');
  const results=useMemo(()=>catalog?searchFoods(catalog.foods,query):[],[catalog,query]);
  function add(food) {
    if (!portions.some(p=>p.id===food[0]) && portions.length<30) {
      setPortions([...portions,{id:food[0],grams:100}]);onPick(food);
    }
    setQuery('');
  }
  const totals=catalog?foodTotals(portions,catalog.byId):null;
  return <div className="health-food-picker">
    <label>Search USDA foods<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="e.g. cooked rice, banana, egg" maxLength={80}
      onKeyDown={e=>{if(e.key==='Enter')e.preventDefault();}}/></label>
    {!catalog&&<p className="muted">Loading food database…</p>}
    {query.trim().length>=2&&catalog&&<div className="health-food-results">{results.length?results.map(food=>
      <button type="button" key={food[0]} disabled={portions.some(p=>p.id===food[0])||portions.length>=30} onClick={()=>add(food)}>
        <span>{food[1]}</span><small>{food[2]} kcal / 100 g</small><Plus size={15}/></button>):<p className="muted">No matching foods.</p>}</div>}
    {portions.map(p=><div className="health-portion" key={p.id}>
      <span>{catalog?.byId.get(p.id)?.[1]||'Unknown food #'+p.id}</span>
      <label>Grams<input type="number" min="1" max="5000" step="any" value={p.grams} required
        onChange={e=>setPortions(rows=>rows.map(r=>r.id===p.id?{...r,grams:e.target.value}:r))}/></label>
      <button type="button" className="icon-button" aria-label="Remove food" onClick={()=>setPortions(rows=>rows.filter(r=>r.id!==p.id))}><Trash2 size={16}/></button>
    </div>)}
    {totals&&<p className="health-food-total"><strong>{fmt(totals.calories)} kcal</strong> · {totals.protein} g protein · {totals.carbs} g carbs · {totals.fat} g fat</p>}
    <p className="muted">Values are estimates per edible portion from <a href="https://fdc.nal.usda.gov/" target="_blank" rel="noreferrer">USDA FoodData Central</a>. Choose the matching raw or cooked food.</p>
  </div>;
}

function MealForm({meal,day,onSave,onClose}) {
  const [m,setM]=useState(meal||{id:uid(),day,type:'Breakfast',name:'',calories:'',protein:'',carbs:'',fat:''});
  const [mode,setMode]=useState(meal?(meal.foods?.length?'foods':'label'):'foods'), [error,setError]=useState('');
  const [portions,setPortions]=useState(meal?.foods||[]), [catalog,setCatalog]=useState(null), [catalogError,setCatalogError]=useState('');
  useEffect(()=>{
    if (mode!=='foods'||catalog) return;
    let live=true;
    loadFoodCatalog().then(value=>{if(live)setCatalog(value);}).catch(()=>{if(live)setCatalogError('Food database could not load. Try another entry method.');});
    return ()=>{live=false;};
  },[mode,catalog]);
  const change=e=>setM(v=>({...v,[e.target.name]:e.target.value}));
  const calculated=macroCalories(m.protein,m.carbs,m.fat);
  function submit(e) {
    e.preventDefault();
    const totals=mode==='foods'&&catalog?foodTotals(portions,catalog.byId):null;
    if (mode==='foods'&&!totals) {setError('Add at least one food with a valid portion.');return;}
    const entry={...m,name:m.name.trim(),foods:mode==='foods'?portions.map(p=>({id:p.id,grams:Number(p.grams)})):[],
      ...(mode==='foods'?totals:{}),calories:mode==='foods'?totals.calories:mode==='macros'?calculated:m.calories};
    const problem=validateMeal(entry);
    if (problem || entry.day>localDate()) {setError(problem||'Choose today or an earlier date.');return;}
    if (onSave({...entry,calories:Number(entry.calories)})) onClose();
  }
  return <Modal title={meal?'Edit meal':'Log a meal'} onClose={onClose}>
    <form onSubmit={submit}>
      <label>Meal name<input name="name" value={m.name} onChange={change} maxLength={120} placeholder="e.g. Rice and lentils" required/></label>
      <div className="form-grid"><label>Date<input type="date" name="day" value={m.day} max={localDate()} onChange={change} required/></label>
        <label>Meal type<select name="type" value={m.type} onChange={change}>{MEAL_TYPES.map(t=><option key={t}>{t}</option>)}</select></label></div>
      <label>Calculate calories using<select value={mode} onChange={e=>{setMode(e.target.value);setError('');}}>
        <option value="foods">Search foods and portions</option><option value="label">Enter calories</option><option value="macros">Protein, carbs and fat</option></select></label>
      {mode==='foods'&&<><FoodPicker catalog={catalog} portions={portions} setPortions={setPortions}
        onPick={food=>setM(v=>v.name?v:{...v,name:food[1].slice(0,120)})}/>
        {catalogError&&<p className="form-error" role="alert">{catalogError}</p>}</>}
      {mode==='label'&&<label>Total calories (kcal)<input name="calories" type="number" min="0" max="10000" step="1" value={m.calories} onChange={change} required/></label>}
      {mode!=='foods'&&<div className="health-macros">{[['protein','Protein (g)'],['carbs','Carbs (g)'],['fat','Fat (g)']].map(([key,label])=>
        <label key={key}>{label}{mode==='label'?' · optional':''}<input name={key} type="number" min="0" max="1000" step="any" value={m[key]} onChange={change} required={mode==='macros'}/></label>)}</div>}
      {mode==='macros'&&<p className="muted">Estimated total · {calculated===null?'—':fmt(calculated)} kcal. Uses 4 kcal/g for protein and carbs and 9 kcal/g for fat.</p>}
      {error&&<p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary">Save meal</button></div>
    </form>
  </Modal>;
}

function FastEditor({fast,active,onSave,onClose}) {
  const [start,setStart]=useState(inputTime(fast.start)), [end,setEnd]=useState(active?'':inputTime(fast.end)), [error,setError]=useState('');
  function submit(e) {
    e.preventDefault();
    const a=Date.parse(start), b=active?Date.now():Date.parse(end);
    if (!Number.isFinite(a)||!Number.isFinite(b)||a>b||b>Date.now()) {setError('Choose valid times in the past, with the end after the start.');return;}
    if (onSave({...fast,start:new Date(a).toISOString(),...(active?{}:{end:new Date(b).toISOString()})})) onClose();
  }
  return <Modal title="Edit fast times" onClose={onClose}><form onSubmit={submit}>
    <label>Started at<input type="datetime-local" value={start} onChange={e=>setStart(e.target.value)} required/></label>
    {!active&&<label>Ended at<input type="datetime-local" value={end} onChange={e=>setEnd(e.target.value)} required/></label>}
    {error&&<p className="form-error" role="alert">{error}</p>}
    <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary">Save times</button></div>
  </form></Modal>;
}

function WeightForm({day,weight,existingDays,editing,onSave,onClose}) {
  const [date,setDate]=useState(day), [kg,setKg]=useState(weight||''), [error,setError]=useState('');
  function submit(e) {
    e.preventDefault();
    if (date!==day && existingDays.includes(date)) {setError('A check-in already exists for this date. Edit it from weight history.');return;}
    if (onSave({day:date,weightKg:Number(kg)})) onClose();
  }
  return <Modal title="Weight check-in" subtitle="One weight entry is kept per day." onClose={onClose}>
    <form onSubmit={submit}>
      <label>Date<input type="date" value={date} max={localDate()} readOnly={editing} onChange={e=>setDate(e.target.value)} required/></label>
      <label>Weight (kg)<input type="number" min="20" max="500" step="any" value={kg} onChange={e=>setKg(e.target.value)} required/></label>
      {error&&<p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary">Save check-in</button></div>
    </form>
  </Modal>;
}

function BodyOverview({plan,weight,day,logs,onLog,onDelete,onSettings,locked}) {
  const [history,setHistory]=useState(false);
  return <section className="tool-card health-body">
    <PanelHeading icon={Scale} title="Body overview" subtitle={dayLabel(day)+' · latest available weight'}/>
    <div className="health-body-stats">
      <div><span>Body mass index</span><strong>{plan.bmi===null?'—':plan.bmi.toFixed(1)}</strong><small>{plan.category||'Screening estimate'}</small></div>
      <div><span>Weight</span><strong>{weight?Number(weight).toLocaleString():'—'}</strong><small>kg</small></div>
    </div>
    <div className="health-actions"><button className="secondary" disabled={locked} onClick={onLog}><Plus size={16}/> Weight check-in</button>
      <button className="secondary" onClick={onSettings}><Settings2 size={16}/> Height and settings</button></div>
    <p className="muted">BMI is a screening measure. Adult categories are shown from age 20. It does not measure body fat. <a href="https://www.cdc.gov/bmi/about/index.html" target="_blank" rel="noreferrer">CDC guidance</a></p>
    {logs.length>0&&<details className="health-history" onToggle={e=>setHistory(e.currentTarget.open)}><summary>Weight history ({logs.length})</summary>
      {history&&[...logs].sort((a,b)=>b.day.localeCompare(a.day)).map(w=><div className="health-entry" key={w.day}>
        <div><strong>{w.weightKg} kg</strong><small>{dayLabel(w.day)}</small></div>
        <button className="icon-button" aria-label={'Edit weight for '+w.day} disabled={locked} onClick={()=>onLog(w)}><Pencil size={16}/></button>
        <button className="icon-button" aria-label={'Delete weight for '+w.day} disabled={locked} onClick={()=>onDelete(w.day)}><Trash2 size={16}/></button>
      </div>)}</details>}
  </section>;
}

function balanceLabel(deficit) {
  return deficit===0?'At estimated maintenance':fmt(Math.abs(deficit))+' kcal '+(deficit>0?'deficit':'surplus');
}
function Comparison({summary,plan,settings,stored,complete,onToggle,onSettings,locked}) {
  const balance=dailyBalance(summary.calories,plan,summary.rows.length>0);
  return <section className="tool-card health-comparison">
    <PanelHeading icon={Activity} title="Daily calorie balance" subtitle="Automatically calculated for the selected day"/>
    <div className="health-total"><strong>{fmt(summary.calories)}</strong><span>kcal consumed</span></div>
    <div className="health-compare-row"><div><strong>Estimated maintenance</strong><span>{plan.maintenance===null?'Complete health settings':fmt(plan.maintenance)+' kcal/day'}</span></div></div>
    <div className="health-compare-row"><div><strong>Daily intake target</strong><span>{plan.target===null?'Unavailable':fmt(plan.target)+' kcal/day'}</span></div></div>
    {plan.goalDeficit!=null&&<div className="health-compare-row"><div><strong>Planned balance</strong><span>{balanceLabel(plan.goalDeficit)}</span></div></div>}
    {plan.target!==null&&<div className="health-progress" aria-label="Intake toward target"><span style={{width:Math.min(100,summary.calories/plan.target*100)+'%'}}/></div>}
    <div className="health-compare-row"><div><strong>Estimated daily balance{!complete&&' · provisional'}</strong><span>{balance?.deficit==null?'Log meals and complete settings':balanceLabel(balance.deficit)}</span></div>
      {complete&&<b>Day complete</b>}</div>
    {balance?.remaining!=null&&<p className="muted">{balance.remaining===0?'At intake target':fmt(Math.abs(balance.remaining))+' kcal '+(balance.remaining>0?'remaining to target':'over target')}</p>}
    {(plan.tooLow||plan.needsReview)&&<p className="health-safety">A weight-loss target is unavailable for these settings. Discuss an appropriate goal with a healthcare professional.</p>}
    {settings.excludeEnergyEstimate&&<p className="muted">Energy estimates are paused in Health settings.</p>}
    {plan.resting!==null&&<p className="muted">Estimated resting energy · {fmt(plan.resting)} kcal/day. Maintenance includes an activity estimate.</p>}
    {plan.maintenance===null&&!settings.excludeEnergyEstimate&&<button className="secondary" onClick={onSettings}><Settings2 size={16}/> Set up estimates</button>}
    {balance?.deficit!=null&&<button className="secondary" disabled={locked} onClick={onToggle}>{complete?'Reopen day':'Mark day complete'}</button>}
    <p className="muted">Balance compares estimated maintenance with food logged so far. {complete?'This day is marked complete.':'It is provisional until you mark the day complete.'} {!stored&&'No saved estimate exists for this day, so current settings are used.'}</p>
  </section>;
}

function WeekComparison({journal,day,setDay,weekEnd,setWeekEnd}) {
  const days=Array.from({length:7},(_,i)=>shiftHealthDay(weekEnd,i-6));
  const summaries=days.map(d=>daySummary(journal.meals,d));
  const plans=days.map(d=>planForDay(journal,d));
  const totals=summaries.map(s=>s.calories);
  const balances=summaries.map((s,i)=>dailyBalance(s.calories,plans[i],s.rows.length>0)?.deficit??null);
  const counted=balances.filter((b,i)=>b!==null&&journal.completedDays.includes(days[i]));
  const sum=counted.reduce((a,b)=>a+b,0);
  const max=Math.max(1,...plans.map(p=>p.target||0),...totals);
  function moveWeek(offset) {
    const next=shiftHealthDay(weekEnd,offset);
    const end=next>localDate()?localDate():next;
    setWeekEnd(end);setDay(end);
  }
  return <section className="tool-card health-week"><PanelHeading icon={CalendarDays} title="Seven-day tracker" subtitle="Select a day to view its meals and balance"/>
    <div className="health-week-nav"><button className="icon-button" aria-label="Previous seven days" onClick={()=>moveWeek(-7)}><ChevronLeft size={17}/></button>
      <span>{dayLabel(days[0])} – {dayLabel(weekEnd)}</span>
      <button className="icon-button" aria-label="Next seven days" disabled={weekEnd>=localDate()} onClick={()=>moveWeek(7)}><ChevronRight size={17}/></button></div>
    <div className="health-bars">{days.map((d,i)=><button key={d} className={d===day?'selected':''} onClick={()=>setDay(d)}
      aria-label={dayLabel(d)+', '+(summaries[i].rows.length?fmt(totals[i])+' kcal':'No meals logged')}>
      <span className="health-bar-track"><i style={{height:(totals[i]/max*100)+'%'}}/></span>
      <strong>{summaries[i].rows.length?fmt(totals[i]):'—'}</strong><small>{new Date(d+'T12:00:00').toLocaleDateString(undefined,{weekday:'short'})}</small>
    </button>)}</div>
    <div className="health-compare-row"><div><strong>Completed days’ balance</strong><span>{counted.length?counted.length+' of 7 days complete with estimates':'No completed days with estimates yet'}</span></div>
      {counted.length>0&&<b>{balanceLabel(sum)}</b>}</div>
    <div className="health-day-balances">{days.map((d,i)=><button key={d} onClick={()=>setDay(d)}><span>{dayLabel(d)}</span><strong>{balances[i]===null?'—':balanceLabel(balances[i])+(journal.completedDays.includes(d)?'':' · provisional')}</strong></button>)}</div>
  </section>;
}

export function HealthView({user}) {
  const health=useHealthJournal(user.id);
  const {journal,save,error,locked,busy}=health;
  const [day,setDay]=useState(localDate), [weekEnd,setWeekEnd]=useState(localDate), [modal,setModal]=useState(null), [now,setNow]=useState(Date.now());
  const [notice,setNotice]=useState(''), [pending,setPending]=useState(null), [showHistory,setShowHistory]=useState(false);
  const fileInput=useRef(null);
  useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),30000);return ()=>clearInterval(id);},[]);
  const summary=useMemo(()=>daySummary(journal.meals,day),[journal.meals,day]);
  const plan=planForDay(journal,day);
  const weight=weightForDay(journal,day);
  const bodyPlan=caloriePlan({...journal.settings,weightKg:weight});
  const active=journal.activeFast;
  const close=useCallback(()=>setModal(null),[]);
  function selectDay(next) {
    setDay(next);
    if (next>weekEnd || next<shiftHealthDay(weekEnd,-6)) setWeekEnd(next);
  }
  function commit(next) { setNotice(''); return save(next); }
  function saveSettings(settings) {
    let next=reopenHealthDay({...journal,settings},localDate());
    if (settings.weightKg!=='' && Number(settings.weightKg)!==Number(weightForDay(journal,localDate()))) {
      next={...next,weightLogs:[...(journal.weightLogs||[]).filter(w=>w.day!==localDate()),{day:localDate(),weightKg:Number(settings.weightKg)}]};
    }
    if (next.meals.some(m=>m.day===localDate()) || next.dayPlans.some(p=>p.day===localDate()))
      next=snapshotHealthDay(next,localDate(),true);
    if (commit(next)) close();
  }
  function saveMeal(meal) {
    const next={...journal,meals:journal.meals.some(m=>m.id===meal.id)?journal.meals.map(m=>m.id===meal.id?meal:m):[...journal.meals,meal]};
    const previous=journal.meals.find(m=>m.id===meal.id);
    return commit(snapshotHealthDay(reopenHealthDay(previous?reopenHealthDay(next,previous.day):next,meal.day),meal.day));
  }
  function saveWeight(entry,previousDay) {
    const logs=(journal.weightLogs||[]).filter(w=>w.day!==entry.day&&w.day!==previousDay);
    const next={...journal,weightLogs:[...logs,entry]};
    return commit(snapshotHealthDay(reopenHealthDay(next,entry.day),entry.day,true));
  }
  function toggleDay() {
    const next=journal.completedDays.includes(day)?reopenHealthDay(journal,day):
      {...snapshotHealthDay(journal,day),completedDays:[...journal.completedDays,day]};
    commit(next);
  }
  function startFast() {
    if (!journal.settings.age) {setNotice('Enter your age in Health settings before starting a fast.');setModal({type:'settings'});return;}
    if (!active&&commit({...journal,activeFast:{id:uid(),start:new Date().toISOString(),goalHours:Number(journal.settings.fastHours)}})) setNow(Date.now());
  }
  function endFast() {
    if (!active) return;
    const end=new Date().toISOString();
    if (Date.parse(end)<Date.parse(active.start)) {health.setError('The device clock is earlier than the fast start. Edit the start time first.');return;}
    commit({...journal,activeFast:null,fasts:[{...active,end},...journal.fasts]});
  }
  function exportJournal() {
    const blob=new Blob([JSON.stringify(journal,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob), a=document.createElement('a');
    a.href=url;a.download='taskflow-health-'+localDate()+'.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function importJournal(e) {
    const file=e.target.files?.[0]; e.target.value='';
    if (!file) return;
    try {
      if (file.size>1000000) throw new Error('Journal file is too large.');
      const next=normalizeHealth(JSON.parse(await file.text()));
      if (!next) throw new Error('This is not a valid Taskflow health journal.');
      setPending({action:'import',journal:next});setNotice('');health.setError('');
    } catch(err) {health.setError(err.message||'Could not read the journal file.');}
  }
  async function checkBackup(action) {
    setNotice('');setPending(null);health.setError('');
    try {
      const row=await health.fetchBackup();
      if (action!=='backup' && !row) {setNotice('No account backup exists yet.');return;}
      if (action==='restore' && !normalizeHealth(row.journal)) throw new Error('The account backup is invalid or unsupported.');
      setPending({action,row});
    } catch(e) {health.setError(e.message);}
  }
  async function confirmBackup() {
    if (!pending) return;
    if (pending.action==='restore' || pending.action==='import' || pending.action==='clear') {
      const replacement=pending.action==='restore'?pending.row.journal:pending.action==='import'?pending.journal:null;
      if (save(replacement||emptyHealth(),true)) {setNotice(pending.action==='clear'?'Local journal cleared.':'Journal restored on this device.');setPending(null);}
    } else if (pending.action==='delete-backup') {
      if (await health.deleteBackup(pending.row.revision)) {setNotice('Account backup deleted. Your local journal is unchanged.');setPending(null);}
    } else if (await health.backup(pending.row?.revision)) {setNotice('Health journal backed up to your account.');setPending(null);}
  }
  return <div className="health-page">
    {error&&<p className="form-error" role="alert">{error}</p>}
    {notice&&<p className="muted" role="status">{notice}</p>}
    <div className="health-toolbar"><p className="muted">Private journal · saved on this device</p>
      <button className="secondary" onClick={()=>setModal({type:'settings'})}><Settings2 size={17}/> Health settings</button></div>
    <div className="health-grid">
      <BodyOverview plan={bodyPlan} weight={weight} day={day} logs={journal.weightLogs||[]} locked={locked}
        onLog={entry=>setModal({type:'weight',entry:entry||journal.weightLogs.find(w=>w.day===day)})}
        onDelete={date=>setModal({type:'delete-weight',id:date})} onSettings={()=>setModal({type:'settings'})}/>
      <Comparison summary={summary} plan={plan} settings={journal.settings} stored={journal.dayPlans.some(p=>p.day===day)}
        complete={journal.completedDays.includes(day)} onToggle={toggleDay} onSettings={()=>setModal({type:'settings'})} locked={locked}/>
      <section className="tool-card health-fast"><PanelHeading icon={Clock3} title="Fasting timer" subtitle={active?'Fast in progress':'Ready when you are'}/>
        <div className="health-timer" aria-live="off">{active?durationLabel(fastElapsed(active.start,now)):'0h 00m'}</div>
        <p className="muted">{active?'Started '+dateTime(active.start)+' · Goal '+active.goalHours+'h':'Timer goal · '+journal.settings.fastHours+'h'}</p>
        {active&&<div className="health-fast-progress"><span style={{width:Math.min(100,fastElapsed(active.start,now)/(active.goalHours*3600000)*100)+'%'}}/></div>}
        <div className="health-actions">{active?<><button className="primary" disabled={locked} onClick={endFast}>End fast</button>
          <button className="secondary" disabled={locked} onClick={()=>setModal({type:'fast',fast:active,active:true})}><Pencil size={16}/> Edit time</button></>:
          <button className="primary" disabled={locked} onClick={startFast}><Clock3 size={17}/> Start fasting</button>}</div>
        <p className="health-safety">{SAFETY}</p>
        <details className="health-history" onToggle={e=>setShowHistory(e.currentTarget.open)}><summary>Fasting history ({journal.fasts.length})</summary>
          {showHistory&&(journal.fasts.length?journal.fasts.map(f=><div className="health-entry" key={f.id}><div><strong>{durationLabel(fastElapsed(f.start,f.end))}</strong>
            <small>{dateTime(f.start)} – {dateTime(f.end)}</small></div>
            <button className="icon-button" aria-label="Edit fast" disabled={locked} onClick={()=>setModal({type:'fast',fast:f})}><Pencil size={16}/></button>
            <button className="icon-button" aria-label="Delete fast" disabled={locked} onClick={()=>setModal({type:'delete-fast',id:f.id})}><Trash2 size={16}/></button></div>):<p className="muted">No completed fasts yet.</p>)}
        </details>
      </section>
      <section className="tool-card health-meals"><PanelHeading icon={Utensils} title="Daily meals" subtitle="Track what you consumed"/>
        <div className="health-meal-toolbar"><label>Journal date<input type="date" value={day} max={localDate()} onChange={e=>{if(e.target.value)selectDay(e.target.value);}}/></label>
          <button className="primary" disabled={locked} onClick={()=>setModal({type:'meal'})}><Plus size={17}/> Log meal</button></div>
        {summary.rows.length?summary.rows.map(m=><div className="health-entry" key={m.id}><div><strong>{m.name}</strong><small>{m.type} · {fmt(m.calories)} kcal</small></div>
          <button className="icon-button" aria-label={'Edit '+m.name} disabled={locked} onClick={()=>setModal({type:'meal',meal:m})}><Pencil size={16}/></button>
          <button className="icon-button" aria-label={'Delete '+m.name} disabled={locked} onClick={()=>setModal({type:'delete-meal',id:m.id})}><Trash2 size={16}/></button>
        </div>):<p className="muted">No meals logged for this day.</p>}
      </section>
      <WeekComparison journal={journal} day={day} setDay={setDay} weekEnd={weekEnd} setWeekEnd={setWeekEnd}/>
    </div>
    <section className="tool-card health-backup"><PanelHeading icon={Download} title="Journal storage" subtitle="Your journal is saved on this device. Export a file to keep a copy."/>
      <div className="health-actions"><button className="secondary" disabled={locked} onClick={exportJournal}><Download size={16}/> Export file</button>
        <button className="secondary" onClick={()=>fileInput.current?.click()}>Import file</button>
        <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={importJournal}/>
        <button className="secondary" onClick={()=>setPending({action:'clear'})}>Clear local journal</button></div>
      <p className="muted">Optional account backup uploads your health journal to your Taskflow account storage.</p>
      <div className="health-actions"><button className="secondary" disabled={busy||locked} onClick={()=>checkBackup('backup')}><Upload size={16}/> Back up journal</button>
        <button className="secondary" disabled={busy} onClick={()=>checkBackup('restore')}><Download size={16}/> Restore backup</button>
        <button className="secondary" disabled={busy} onClick={()=>checkBackup('delete-backup')}><Trash2 size={16}/> Delete account backup</button></div>
      {pending&&<div className="health-confirm" role="status"><p>{pending.action==='restore'?'Replace this device’s journal with the account backup?':
        pending.action==='import'?'Replace this device’s journal with the imported file?':
        pending.action==='clear'?'Permanently clear the local journal?':
        pending.action==='delete-backup'?'Permanently delete the account backup? Your local journal will stay on this device.':
        pending.row?'Replace the existing account backup?':'Upload this journal to your account?'}</p>
        {pending.row&&<p className="muted">Backup updated {dateTime(pending.row.updated_at)}</p>}
        <div className="health-actions"><button className="secondary" onClick={()=>setPending(null)}>Cancel</button>
          <button className="primary" disabled={busy} onClick={confirmBackup}>Confirm</button></div></div>}
    </section>
    {modal?.type==='settings'&&<SettingsForm settings={{...journal.settings,weightKg:weightForDay(journal,localDate())}} onClose={close} onSave={saveSettings}/>}
    {modal?.type==='meal'&&<MealForm meal={modal.meal} day={day} onClose={close} onSave={saveMeal}/>}
    {modal?.type==='weight'&&<WeightForm day={modal.entry?.day||day} weight={modal.entry?.weightKg||weight} existingDays={journal.weightLogs.map(w=>w.day)}
      editing={Boolean(modal.entry)} onClose={close}
      onSave={entry=>saveWeight(entry,modal.entry?.day)}/>}
    {modal?.type==='fast'&&<FastEditor fast={modal.fast} active={modal.active} onClose={close} onSave={f=>commit(modal.active?
      {...journal,activeFast:f}:{...journal,fasts:journal.fasts.map(x=>x.id===f.id?f:x)})}/>}
    {modal?.type?.startsWith('delete-')&&<Modal title="Delete journal entry?" onClose={close}><p className="muted">This will remove the entry from this device.</p>
      <div className="modal-actions"><button className="secondary" onClick={close}>Cancel</button><button className="danger" onClick={()=>{
        const meal=modal.type==='delete-meal'?journal.meals.find(m=>m.id===modal.id):null;
        const next=modal.type==='delete-meal'?reopenHealthDay({...journal,meals:journal.meals.filter(m=>m.id!==modal.id)},meal?.day):
          modal.type==='delete-weight'?snapshotHealthDay(reopenHealthDay({...journal,weightLogs:journal.weightLogs.filter(w=>w.day!==modal.id)},modal.id),modal.id,true):
          {...journal,fasts:journal.fasts.filter(f=>f.id!==modal.id)};
        if(commit(next))close();
      }}>Delete</button></div></Modal>}
  </div>;
}
