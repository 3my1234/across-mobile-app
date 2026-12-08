// Profile and banner photos: no crop screen (small phones lose the photo there) and shrunk before upload.
const fs=require('node:fs'),assert=require('node:assert/strict');
const profile=fs.readFileSync('components/NativeProviderProfile.tsx','utf8'),app=fs.readFileSync('App.tsx','utf8'),prep=fs.readFileSync('components/prepareListingPhoto.ts','utf8');
const pick=(src,from,to)=>src.slice(src.indexOf(from),src.indexOf(to,src.indexOf(from)));
const business=pick(profile,'const media = (banner: boolean)','const remove = '),personal=pick(app,'async function pickAvatar()','presignResponse');
for(const [name,code] of [['business photo',business],['personal photo',personal]]){
 assert.doesNotMatch(code,/allowsEditing|aspect:/,name+': no crop screen');
 assert.match(code,/prepareListingPhoto\(/,name+': shrunk before upload');
 assert.match(code,/catch \{ ?\/\* send the photo as it is \*\/ ?\}/,name+': a failed shrink still sends the photo');
}
assert.match(business,/banner \? 1600 : 1080/);assert.match(personal,/, 1080\)/);
assert.match(business,/Alert\.alert\('Your photo did not save'/,'a failure is said where the person is looking');
assert.match(prep,/maxWidth:maxSide,maxHeight:maxSide/);assert.match(prep,/maxSide=2048\)/,'listing photos keep 2048');
console.log('Profile photos passed: no crop screen, shrunk before upload, failures shown at once.');
