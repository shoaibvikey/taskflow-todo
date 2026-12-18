export function isPlayable(task,video) {
  return !task.course?.estimated && /^[A-Za-z0-9_-]{11}$/.test(video.id);
}

export function videoEmbedUrl(id,start=0,end=0,duration=0) {
  if(!/^[A-Za-z0-9_-]{11}$/.test(id))return null;
  const url=new URL('https://www.youtube-nocookie.com/embed/'+id);
  url.searchParams.set('playsinline','1');
  url.searchParams.set('autoplay','1');
  url.searchParams.set('rel','0');
  if(start>0)url.searchParams.set('start',String(Math.floor(start)));
  if(end>start&&end<duration)url.searchParams.set('end',String(Math.ceil(end)));
  return url.href;
}

