import React, { useEffect, useRef, useState } from 'react';
import { Check, Play, RotateCcw, LoaderCircle } from 'lucide-react';
import { Modal } from './ui';
import { assignmentDone, formatDuration } from './planning';
import { isPlayable, videoEmbedUrl, playerErrorMessage } from './video-utils';
import { loadYouTubePlayer } from './youtube-player';

function EmbeddedVideo({video}) {
  const host=useRef(null);
  const [attempt,setAttempt]=useState(0);
  const [status,setStatus]=useState('loading');
  const [error,setError]=useState('');
  const src=videoEmbedUrl(video.id,video.start,video.end,video.seconds,window.location.origin);
  useEffect(()=>{
    const container=host.current;
    let active=true,player;
    setStatus('loading');setError('');
    const frame=document.createElement('iframe');
    frame.title='Play '+video.title;
    frame.referrerPolicy='strict-origin-when-cross-origin';
    frame.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    frame.allowFullscreen=true;
    frame.src=src;
    container.appendChild(frame);
    const slow=setTimeout(()=>{if(active)setStatus(s=>s==='loading'?'slow':s);},10000);
    loadYouTubePlayer().then(YT=>{
      if(!active)return;
      player=new YT.Player(frame,{events:{
        onReady:()=>{if(active){clearTimeout(slow);setStatus('ready');}},
        onError:e=>{if(active){clearTimeout(slow);setError(playerErrorMessage(e.data));setStatus('error');}},
      }});
    }).catch(()=>{if(active){clearTimeout(slow);setStatus('unverified');}});
    return ()=>{
      active=false;clearTimeout(slow);
      try{player?.destroy();}catch{}
      container.replaceChildren();
    };
  },[src,video.title,attempt]);
  return <>
    <div className="embedded-player">
      <div className="embedded-player-host" ref={host}/>
      {status==='loading'&&<div className="player-overlay" role="status"><LoaderCircle className="player-spinner" size={25}/> Loading video…</div>}
      {status==='error'&&<div className="player-overlay" role="alert">{error}</div>}
    </div>
    {['slow','unverified','error'].includes(status)&&<div className="player-message" role="status">
      <span>{status==='error'?error:status==='slow'?'YouTube is taking longer than usual to load.':'Playback status is unavailable. You can try the player controls.'}</span>
      <button className="secondary" onClick={()=>setAttempt(n=>n+1)}>Retry</button>
    </div>}
  </>;
}

export function VideoAssignmentRow({task,video,onPlay,onToggle,busy,showCourse=false}) {
  const done=assignmentDone(task,video), playable=isPlayable(task,video);
  return <div className={'video-assignment'+(showCourse?' toggle-row':'')+(done?' video-done':'')}
    onClick={showCourse?e=>{if(!busy&&!e.target.closest('button, a, input, select, textarea, [role="button"]')) onToggle(task,video);}:undefined}>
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
  const playable=isPlayable(task,video);
  return <Modal title={video.title} subtitle={task.title+' · '+video.day} onClose={onClose} wide>
    {playable?<EmbeddedVideo video={video}/>:<p className="muted">This video has no imported YouTube ID. Import the playlist again to play it here.</p>}
    <p className="muted">Watch here in Taskflow, then mark this {video.end-video.start<video.seconds?'segment':'video'} when finished.</p>
    <div className="modal-actions">
      <button className="secondary" onClick={onClose}>Close</button>
      <button className="primary" disabled={busy} onClick={()=>onToggle(task,video)}>
        {done?<RotateCcw size={16}/>:<Check size={16}/>} {done?'Mark unwatched':'Mark watched'}
      </button>
    </div>
  </Modal>;
}
