import { API_URL } from "./config";
import { fetchJSONWithTimeout } from "./utils";
import { prepareListingPhoto } from "./prepareListingPhoto";

const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));

// Chat photos are resized like listing photos (<= 2048px, usually < 1 MB) so they
// upload quickly on mobile data, and a dropped connection is retried automatically.
export async function uploadChatImage(token: string, asset: {uri:string;mimeType?:string|null;fileName?:string|null;fileSize?:number}) {
  const original=asset.mimeType || "image/jpeg";
  if (!["image/jpeg","image/png","image/webp"].includes(original)) throw new Error("Choose a JPG, PNG or WebP image.");
  if (asset.fileSize && asset.fileSize>40*1024*1024) throw new Error("This photo is too large. Choose a smaller photo.");
  const photo=await prepareListingPhoto(asset);
  try {
    const mime=photo.mimeType;
    const blob=await fetch(photo.uri).then(response=>response.blob());
    if (blob.size>5*1024*1024) throw new Error("Each photo must be no larger than 5 MB.");
    let signed:{upload_url:string;key:string}|null=null,lastError:Error=new Error("Photo upload failed. Please try again.");
    for (let attempt=0;attempt<3;attempt++) {
      if (attempt>0) await wait(1500*attempt);
      if (!signed) {
        const {response,body}=await fetchJSONWithTimeout(`${API_URL}/api/v1/marketplace/chat-images/presign`,{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify({filename:mime==="image/png"?"photo.png":"photo.jpg",mime_type:mime,size:blob.size})}).catch(()=>({response:{ok:false,status:0},body:{}} as {response:{ok:boolean;status:number};body:any}));
        if (!response.ok || !body.upload_url || !body.key) {
          if (response.status>=400 && response.status<500) throw new Error(body.message || "Photo upload is unavailable. Please try again.");
          lastError=new Error("Could not connect. Check your connection and try again.");continue;
        }
        signed={upload_url:String(body.upload_url),key:String(body.key)};
      }
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),45000);
      try {
        const uploaded=await fetch(signed.upload_url,{method:"PUT",headers:{"Content-Type":mime},body:blob,signal:controller.signal});
        if (uploaded.ok) return {key:signed.key,uri:asset.uri};
        // An expired or rejected link is replaced; storage errors are retried.
        if (uploaded.status===403) signed=null;
        lastError=new Error("Photo upload failed. Please try again.");
      } catch {
        lastError=new Error(controller.signal.aborted?"The photo upload timed out. Check your connection and try again.":"Could not connect. Check your connection and try again.");
      } finally {clearTimeout(timer);}
    }
    throw lastError;
  } finally {photo.cleanup();}
}

// Retain still-valid signed photo URLs during polling so existing images do
// not download again on every history refresh. Message attachments are immutable.
export function mergeChatMessages<T extends {id:string;created_at:string;media_urls?:string[]}>(current:T[],incoming:T[]):T[] {
  const items=new Map(current.map(item=>[item.id,item]));
  for(const message of incoming) {
    const old=items.get(message.id);
    const valid=(uri:string)=>{
      const stamp=uri.match(/[?&]X-Amz-Date=(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/);
      const expiry=uri.match(/[?&]X-Amz-Expires=(\d+)/);
      return !!stamp && !!expiry && Date.UTC(+stamp[1],+stamp[2]-1,+stamp[3],+stamp[4],+stamp[5],+stamp[6])+(+expiry[1])*1000>Date.now()+90000;
    };
    items.set(message.id,old?.media_urls?.length && old.media_urls.length===message.media_urls?.length && old.media_urls.every(valid) ? {...message,media_urls:old.media_urls} : message);
  }
  return Array.from(items.values()).sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)||a.id.localeCompare(b.id));
}
