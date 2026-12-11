import { InferenceClient } from "@huggingface/inference";
export default async function(request) {
  const json = (data,status=200) => Response.json(data,{status});
  if(request.method !== "POST") return json({error:"POST gerekli"},405);
  if(!process.env.HF_TOKEN || !process.env.ACCESS_CODE) return json({error:"Netlify HF_TOKEN ve ACCESS_CODE ayarlanmalı."},503);
  try {
    const {prompt,accessCode} = await request.json();
    if(accessCode !== process.env.ACCESS_CODE) return json({error:"Erişim kodu yanlış veya eksik."},403);
    if(typeof prompt !== "string" || !prompt.trim() || prompt.length > 4000) return json({error:"Geçersiz prompt"},400);
    const client = new InferenceClient(process.env.HF_TOKEN);
    const blob = await client.textToImage({provider:"auto",model:"black-forest-labs/FLUX.1-schnell",inputs:prompt.trim(),parameters:{width:1280,height:720,num_inference_steps:4}});
    const mime = blob.type.startsWith("image/") ? blob.type : "image/png";
    return json({image:"data:"+mime+";base64,"+Buffer.from(await blob.arrayBuffer()).toString("base64")});
  } catch(error) {
    const message = String(error.message || error).replace(/hf_[A-Za-z0-9]+/g,"[gizli]");
    return json({error:message},502);
  }
}
