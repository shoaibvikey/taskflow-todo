let apiPromise;

export function loadYouTubePlayer() {
  if(window.YT?.Player)return Promise.resolve(window.YT);
  if(apiPromise)return apiPromise;
  apiPromise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://www.youtube.com/iframe_api';
    script.async=true;
    let timer,deadline;
    function finish(error) {
      clearInterval(timer);clearTimeout(deadline);script.onerror=null;
      if(error){script.remove();reject(error);}else resolve(window.YT);
    }
    script.onerror=()=>finish(new Error('YouTube player API could not be loaded.'));
    timer=setInterval(()=>{if(window.YT?.Player)finish();},100);
    deadline=setTimeout(()=>finish(new Error('YouTube player API timed out.')),20000);
    document.head.appendChild(script);
  }).catch(error=>{apiPromise=null;throw error;});
  return apiPromise;
}
