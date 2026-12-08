import {Image as CompressorImage} from 'react-native-compressor';
import {File} from 'expo-file-system';
// maxSide: profile pictures need far less than listing photos; smaller is faster on weak phones and networks.
export async function prepareListingPhoto(input:{uri:string;mimeType?:string|null;fileSize?:number|null},maxSide=2048) {
 if(!/^(file|content|ph):\/\//i.test(input.uri))throw Error('Choose a photo from your phone.');
 const uri=await CompressorImage.compress(input.uri,{compressionMethod:'manual',maxWidth:maxSide,maxHeight:maxSide,quality:.85,output:input.mimeType==='image/png'?'png':'jpg',returnableOutputType:'uri'});
 const cleanup=()=>{if(uri!==input.uri&&uri.startsWith('file://'))try{const file=new File(uri);if(file.exists)file.delete();}catch{}};
 const size=new File(uri).size;
 if(!Number.isFinite(size)||size<=0||size>10*1024*1024){cleanup();throw Error('This photo is too big. Cut it smaller or choose another photo.');}
 return {uri,fileName:input.mimeType==='image/png'?'listing.png':'listing.jpg',mimeType:input.mimeType==='image/png'?'image/png':'image/jpeg',fileSize:size,cleanup};
}
