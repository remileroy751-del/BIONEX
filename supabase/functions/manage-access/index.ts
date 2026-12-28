import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const cors={ 'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type' };
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function makeCode(prefix:string){let s=prefix;for(let i=0;i<3;i++)s+=alphabet[Math.floor(Math.random()*alphabet.length)];return s;}
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 try{
  const authHeader=req.headers.get('Authorization')||'';
  const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:authHeader}}});
  const {data:{user},error:authErr}=await client.auth.getUser();if(authErr||!user)throw new Error('Connexion requise.');
  const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const {data:actor}=await admin.from('profiles').select('id,role,is_active').eq('id',user.id).single();
  if(!actor?.is_active||!['super_admin','admin'].includes(actor.role))throw new Error('Droits insuffisants.');
  const body=await req.json();
  if(body.action==='toggle'){
   const {error}=await admin.from('profiles').update({is_active:!!body.is_active}).eq('id',body.profile_id);if(error)throw error;
   await admin.from('access_codes').update({is_active:!!body.is_active}).eq('profile_id',body.profile_id);
   return new Response(JSON.stringify({ok:true}),{headers:{...cors,'Content-Type':'application/json'}});
  }
  if(body.action==='reset') {
   const {data:target,error:targetErr}=await admin.from('profiles').select('id,role').eq('id',body.profile_id).single();if(targetErr||!target)throw new Error('Utilisateur introuvable.');
   if(target.role==='super_admin')throw new Error('Réinitialisation du compte principal interdite depuis cette interface.');
   const newCode=makeCode(target.role==='admin'?'A':'B');const {error:resetErr}=await admin.rpc('bionex_create_access_code',{p_profile:target.id,p_code:newCode,p_prefix:target.role==='admin'?'A':'B',p_creator:actor.id});if(resetErr)throw resetErr;
   return new Response(JSON.stringify({ok:true,code:newCode}),{headers:{...cors,'Content-Type':'application/json'}});
  }
  let full_name=body.full_name,phone=body.phone,role=body.role;
  if(body.action==='approve'){
   const {data:r,error}=await admin.from('registration_requests').select('*').eq('id',body.request_id).eq('status','pending').single();if(error||!r)throw new Error('Demande introuvable.');
   full_name=r.full_name;phone=r.phone;role=r.requested_role;
  }else if(body.action!=='create')throw new Error('Action inconnue.');
  if(!full_name||!phone||!['admin','agent'].includes(role))throw new Error('Informations incomplètes.');
  const code=makeCode(role==='admin'?'A':'B');const syntheticEmail=`bgs-${crypto.randomUUID()}@accounts.bionex.invalid`;const randomPassword=`${crypto.randomUUID()}!${crypto.randomUUID()}`;
  const {data:created,error:createErr}=await admin.auth.admin.createUser({email:syntheticEmail,password:randomPassword,email_confirm:true,user_metadata:{full_name,phone}});if(createErr)throw createErr;
  const {error:profileErr}=await admin.from('profiles').update({full_name,phone,role,is_active:true}).eq('id',created.user.id);if(profileErr)throw profileErr;
  const {error:codeErr}=await admin.rpc('bionex_create_access_code',{p_profile:created.user.id,p_code:code,p_prefix:role==='admin'?'A':'B',p_creator:actor.id});if(codeErr)throw codeErr;
  if(body.action==='approve')await admin.from('registration_requests').update({status:'approved',reviewed_by:actor.id,reviewed_at:new Date().toISOString()}).eq('id',body.request_id);
  return new Response(JSON.stringify({ok:true,code,full_name,phone,role}),{headers:{...cors,'Content-Type':'application/json'}});
 }catch(e){return new Response(JSON.stringify({error:e.message}),{status:400,headers:{...cors,'Content-Type':'application/json'}})}
});
