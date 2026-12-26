// Use the long edge as the user's size setting, including for panoramas.
export function photoSize(width:number,height:number,edge:number){
 const factor=Math.max(100,Math.min(520,edge))/Math.max(width,height);
 return {width:width*factor,height:height*factor};
}
export function resizePhoto(width:number,height:number,dx:number,dy:number,handle:"e"|"s"|"se"){
 const ratio=handle==="e"?dx/width:handle==="s"?dy/height:(dx*width+dy*height)/(width*width+height*height);
 return photoSize(width,height,Math.max(width,height)*(1+ratio));
}

export async function importedPhoto(file:File,width:number,height:number){
 const url=URL.createObjectURL(file);
 try{
 const img=new Image();
 img.src=url;
 await img.decode();
 if(img.naturalWidth&&img.naturalHeight)return photoSize(img.naturalWidth,img.naturalHeight,Math.max(width,height));
 }catch{ /* The card retries sizing when its cover loads. */ }
 finally{URL.revokeObjectURL(url)}
 return {width,height};
}
