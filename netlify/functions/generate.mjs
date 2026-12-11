export default async function(request) {
  const json = (data,status=200) => Response.json(data,{status});
  if(request.method !== 'POST') return json({error:'POST gerekli'},405);
  const {CF_ACCOUNT_ID,CF_API_TOKEN}=process.env;
  if(!CF_ACCOUNT_ID || !CF_API_TOKEN) return json({error:'Netlify CF_ACCOUNT_ID ve CF_API_TOKEN ayarlanmalı.'},503);
  try {
    const {prompt}=await request.json();
    if(typeof prompt !== 'string' || !prompt.trim() || prompt.length>4000) return json({error:'Geçersiz prompt'},400);
    const response=await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(CF_ACCOUNT_ID)}/ai/run/@cf/black-forest-labs/flux-1-schnell`,{
      method:'POST',headers:{Authorization:`Bearer ${CF_API_TOKEN}`,'Content-Type':'application/json'},
      body:JSON.stringify({prompt:prompt.trim(),width:1280,height:720,steps:4})
    });
    const type=response.headers.get('content-type')||'';
    if(response.ok && type.startsWith('image/')) return json({image:`data:${type.split(';')[0]};base64,${Buffer.from(await response.arrayBuffer()).toString('base64')}`});
    const data=await response.json();
    if(!response.ok || data.success===false) return json({error:`Cloudflare ${response.status}: ${data.errors?.map(e=>e.message).join('; ') || 'Üretim başarısız'}`},502);
    const image=data.result?.image;
    if(typeof image!=='string' || !image) return json({error:'Cloudflare görsel döndürmedi.'},502);
    return json({image:image.startsWith('data:')?image:'data:image/jpeg;base64,'+image});
  } catch(error) { return json({error:String(error.message||error).split(CF_API_TOKEN).join('[gizli]')},502); }
}
