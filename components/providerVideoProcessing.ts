type VideoState={status?:string;url?:string;key?:string;message?:string};
export async function waitForProviderVideo(initial:VideoState,key:string,read:(path:string)=>Promise<VideoState>,active:()=>boolean=()=>true,sleep:(ms:number)=>Promise<void>=ms=>new Promise(resolve=>setTimeout(resolve,ms)),maxAttempts=60){
 let state=initial;
 for(let attempt=0;attempt<maxAttempts;attempt++){
  if(state.url)return state;
  if(state.status==='failed')throw Error(state.message||'This video did not work. Please upload it again.');
  if(!active())throw Error('Your video is still being worked on. Open this page again later to check it.');
  await sleep(Math.min(2000+attempt*500,6000));
  state=await read(`/providers/me/videos/status?key=${encodeURIComponent(key)}`);
 }
 throw Error('Your video is still being worked on. Please check it before you upload it again.');
}
