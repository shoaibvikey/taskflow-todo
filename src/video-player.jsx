import React from 'react';
import { Check, Play, RotateCcw } from 'lucide-react';
import { Modal } from './ui';
import { assignmentDone, formatDuration } from './planning';
import { isPlayable, videoEmbedUrl } from './video-utils';

export function VideoAssignmentRow({task,video,onPlay,onToggle,busy,showCourse=false}) {
  const done=assignmentDone(task,video), playable=isPlayable(task,video);
  return <div className={'video-assignment'+(done?' video-done':'')}>
    <button className={'check-button'+(done?' checked':'')} disabled={busy}
      aria-label={(done?'Mark unwatched: ':'Mark watched: ')+video.title} onClick={()=>onToggle(task,video)}>
      {done&&<Check size={15} strokeWidth={3}/>}
    </button>
    <div className="video-assignment-copy"><strong>{video.title}</strong>
      <small>{showCourse&&task.title+' · '}{video.day} · {formatDuration(video.end-video.start)}
        {video.start>0||video.end<video.seconds?' segment':''}</small>
    </div>
    {playable&&<button className="secondary video-play-button" onClick={()=>onPlay(task,video)}><Play size={15}/> Play</button>}
  </div>;
}

export function VideoWatchModal({task,video,onToggle,onClose,busy}) {
  const done=assignmentDone(task,video);
  const src=isPlayable(task,video)?videoEmbedUrl(video.id,video.start,video.end,video.seconds):null;
  return <Modal title={video.title} subtitle={task.title+' · '+video.day} onClose={onClose} wide>
    {src?<div className="embedded-player">
      <iframe title={'Play '+video.title} src={src}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/>
    </div>:<p className="muted">This video has no imported YouTube ID. Import the playlist again to play it here.</p>}
    <p className="muted">Watch here in Taskflow, then mark this {video.end-video.start<video.seconds?'segment':'video'} when finished.</p>
    <div className="modal-actions">
      <button className="secondary" onClick={onClose}>Close</button>
      <button className="primary" disabled={busy} onClick={()=>onToggle(task,video)}>
        {done?<RotateCcw size={16}/>:<Check size={16}/>} {done?'Mark unwatched':'Mark watched'}
      </button>
    </div>
  </Modal>;
}
