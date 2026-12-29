export function isPlayable(task,video) {
  return task.course?.type !== 'coding' && !task.course?.estimated && /^[A-Za-z0-9_-]{11}$/.test(video.id);
}

export function videoEmbedUrl(id,start=0,end=0,duration=0,origin='') {
  if(!/^[A-Za-z0-9_-]{11}$/.test(id))return null;
  const url=new URL('https://www.youtube-nocookie.com/embed/'+id);
  url.searchParams.set('playsinline','1');
  url.searchParams.set('autoplay','1');
  url.searchParams.set('rel','0');
  if(origin && /^https?:\/\//.test(origin)) {
    url.searchParams.set('enablejsapi','1');
    url.searchParams.set('origin',origin);
  }
  if(start>0)url.searchParams.set('start',String(Math.floor(start)));
  if(end>start&&end<duration)url.searchParams.set('end',String(Math.ceil(end)));
  return url.href;
}

export function playerErrorMessage(code) {
  if(code===101||code===150)return 'The video owner does not allow playback in embedded players.';
  if(code===100)return 'This video is unavailable or private.';
  if(code===153)return 'YouTube could not verify this embedded player.';
  return 'YouTube could not play this video here.';
}

