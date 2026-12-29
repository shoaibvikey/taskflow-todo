import React, { useMemo, useState } from 'react';
import { Check, ExternalLink, Pencil } from 'lucide-react';
import { Modal } from './ui';
import { assignmentDone, assignmentKey, courseStats, dateKey, fullDateLabel, videoSchedule } from './planning';
import { CODING_PLATFORMS, codingCoursePlan, codingFinishDate, codingProblemUrl } from './coding-course';

export function CodingScheduleFields({start,setStart,end,setEnd,daily,setDaily,mode,setMode,count}) {
  const finish = mode==='daily' ? codingFinishDate(start,count,daily) : null;
  return <>
    <label>Start date<input type="date" value={start} onChange={e=>setStart(e.target.value)} required/></label>
    <fieldset className="course-pace"><legend>Plan by</legend>
      <div className="pace-options">
        {[['end','Finish date'],['daily','Questions per day']].map(([value,label])=>
          <label key={value}><input type="radio" name="coding-pace" checked={mode===value}
            onChange={()=>setMode(value)}/><span>{label}</span></label>)}
      </div>
    </fieldset>
    {mode==='end' ? <label>Finish date<input type="date" value={end} min={start} onChange={e=>setEnd(e.target.value)} required/></label> :
      <label>Questions per day<input type="number" min="1" max="1000" step="1" value={daily} onChange={e=>setDaily(e.target.value)} required/></label>}
    {finish&&<p className="muted">Estimated finish · {fullDateLabel(finish)}</p>}
  </>;
}

export function CodingPlanForm({task,onSave,onClose,busy}) {
  const course=task.course, stats=courseStats(task);
  const [title,setTitle]=useState(task.title), [start,setStart]=useState(stats.start);
  const [mode,setMode]=useState(course.pace==='questions'?'daily':'end');
  const [end,setEnd]=useState(stats.end), [daily,setDaily]=useState(course.pace==='questions'?course.target:2);
  const [error,setError]=useState('');
  function submit(e) {
    e.preventDefault();
    try {
      const plan=codingCoursePlan({platform:course.platform,title,count:course.items.length,start,mode,end,daily});
      onSave({...task,title:plan.title,due_date:start,course:{...course,...plan,items:course.items}});
    } catch (err) { setError(err.message); }
  }
  return <Modal title="Edit coding course" className="course-form-modal" onClose={onClose}>
    <form onSubmit={submit}>
      <label>Course name<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={200} required/></label>
      <CodingScheduleFields {...{start,setStart,end,setEnd,daily,setDaily,mode,setMode}} count={course.items.length}/>
      <p className="muted">Changing the plan reschedules questions. Your solved history stays recorded.</p>
      {error&&<p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>Save</button></div>
    </form>
  </Modal>;
}

function QuestionEditor({task,question,onClose,onUpdate,busy}) {
  const [title,setTitle]=useState(question.title), [url,setUrl]=useState(question.url||''), [error,setError]=useState('');
  async function submit(e) {
    e.preventDefault();
    const link=codingProblemUrl(task.course.platform,url);
    if (!title.trim()) { setError('Enter a question name.'); return; }
    if (url.trim()&&!link) { setError('Enter an HTTPS link on the selected coding platform.'); return; }
    const items=task.course.items.map(item=>item.id===question.id?{...item,title:title.trim(),url:link||''}:item);
    const saved=await onUpdate({...task,course:{...task.course,items}});
    if (saved) onClose();
  }
  return <Modal title="Edit question" onClose={onClose}>
    <form onSubmit={submit}>
      <label>Question name<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={200} required/></label>
      <label>Problem URL <span className="muted">(optional)</span><input type="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://…"/></label>
      {error&&<p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>Save</button></div>
    </form>
  </Modal>;
}

function QuestionList({task,items,onToggle,onEdit,busy}) {
  const [page,setPage]=useState(0), [query,setQuery]=useState('');
  const filtered=items.filter(q=>q.title.toLowerCase().includes(query.trim().toLowerCase()));
  const pages=Math.max(1,Math.ceil(filtered.length/25)), current=Math.min(page,pages-1);
  return <div>
    <label>Find a question<input type="search" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}} placeholder="Search questions"/></label>
    <div className="video-list">{filtered.slice(current*25,(current+1)*25).map(q=>{
      const done=assignmentDone(task,q), url=codingProblemUrl(task.course.platform,q.url);
      return <div className={'video-assignment'+(done?' video-done':'')} key={assignmentKey(q)}>
        <button className={'check-button'+(done?' checked':'')} disabled={busy} onClick={()=>onToggle(task,q)}
          aria-label={(done?'Mark unsolved: ':'Mark solved: ')+q.title}>{done&&<Check size={15} strokeWidth={3}/>}</button>
        <div className="video-assignment-copy"><strong>{q.title}</strong><small>{q.day} · {done?'Solved':'Unsolved'}</small></div>
        {url&&<a className="icon-button" href={url} target="_blank" rel="noopener noreferrer" aria-label={'Open '+q.title}><ExternalLink size={16}/></a>}
        <button className="icon-button" onClick={()=>onEdit(q)} aria-label={'Edit '+q.title}><Pencil size={16}/></button>
      </div>;
    })}</div>
    {!filtered.length&&<p className="muted">No matching questions.</p>}
    {pages>1&&<div className="modal-actions"><button className="secondary" disabled={!current} onClick={()=>setPage(current-1)}>Previous</button>
      <span className="muted">{current+1} / {pages}</span><button className="secondary" disabled={current+1>=pages} onClick={()=>setPage(current+1)}>Next</button></div>}
  </div>;
}

export function CodingCourseDetail({task,onUpdate,onEdit,onClose,onToggle,busy}) {
  const stats=courseStats(task), schedule=useMemo(()=>videoSchedule(task),[task]);
  const [day,setDay]=useState(()=>dateKey()<stats.start?stats.start:dateKey()>stats.end?stats.end:dateKey());
  const [editing,setEditing]=useState(null), [showAll,setShowAll]=useState(false);
  const platform=CODING_PLATFORMS[task.course.platform];
  if (editing) return <QuestionEditor key={editing.id} {...{task,onUpdate,busy}} question={editing} onClose={()=>setEditing(null)}/>;
  const planned=schedule.filter(q=>q.day===day);
  return <Modal title={task.title} subtitle={'Challenge ends '+fullDateLabel(stats.end)} className="course-detail-modal" onClose={onClose}>
    <div className="course-progress"><span style={{width:stats.percent+'%'}}/></div>
    <div className="course-stats"><strong>{stats.percent}% complete</strong><span>{stats.videos} / {stats.items.length} questions solved</span></div>
    {platform&&<a className="secondary" href={platform.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/> Browse {platform.name}</a>}
    <p className="muted">Mark questions as solved here. Add a problem name and link using the pencil beside each question.</p>
    {stats.done&&<p className="muted">Challenge complete.</p>}
    <details className="plan-preview" open><summary>Daily question schedule</summary>
      <label className="date-field">Plan date<input type="date" value={day} min={stats.start} max={stats.end} onChange={e=>setDay(e.target.value)}/></label>
      {planned.length?<QuestionList {...{task,busy,onToggle}} items={planned} onEdit={setEditing}/>:<p className="muted">No questions planned for this date.</p>}
    </details>
    <details className="plan-preview" onToggle={e=>setShowAll(e.currentTarget.open)}><summary>All questions</summary>
      {showAll&&<QuestionList {...{task,busy,onToggle}} items={schedule} onEdit={setEditing}/>}
    </details>
    <div className="modal-actions"><button className="secondary" onClick={()=>onEdit(task)}>Edit plan</button><button className="primary" onClick={onClose}>Close</button></div>
  </Modal>;
}
