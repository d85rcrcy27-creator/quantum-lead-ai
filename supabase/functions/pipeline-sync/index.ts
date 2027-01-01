// pipeline-sync: opportunity -> engagement conversion, report, on-demand payment links.
// Inbound only. Never contacts customers/platforms, never submits proposals/bids, never spends.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(b:unknown,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{...cors,"content-type":"application/json"}});
Deno.serve(async(req)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
  if(req.method==="GET")return json({service:"pipeline-sync",ready:true,actions:["sync","report","payment_link"]});
  if(req.method!=="POST")return json({error:"method_not_allowed"},405);
  const url=Deno.env.get("SUPABASE_URL")!;
  const db=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
  const auth=req.headers.get("Authorization")??"";
  const token=auth.replace(/^Bearer\\s+/i,"");
  // Scheduled runs may use the service-role key as bearer; interactive runs use a user JWT.
  const isService = token===Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  let callerId: string | null = null;
  if(!isService){
    const {data,error}=await db.auth.getUser(token);
    if(error||!data.user)return json({error:"unauthorized"},401);
    callerId=data.user.id;
  }
  let body:any; try{body=await req.json();}catch{return json({error:"invalid_json"},400);}
  const action=String(body?.action??"report");
  if(action==="sync"){
    if(!isService)return json({error:"forbidden"},403);
    const {data,error}=await db.rpc("sync_opportunity_engagements",{p_include_priced_discovered:body?.include_priced_discovered!==false});
    if(error)return json({error:"sync_failed",detail:error.message},500);
    const summary={created:0,existing:0};
    for(const r of data??[]){ if(r.action==="created")summary.created++; else summary.existing++; }
    const {data:report}=await db.rpc("opportunity_pipeline_report");
    return json({ok:true,...summary,report});
  }
  if(action==="report"){
    if(!isService){
      const {data:profile,error:profileError}=await db.from("profiles").select("role").eq("id",callerId).maybeSingle();
      if(profileError)return json({error:"authorization_check_failed"},500);
      if(profile?.role!=="admin")return json({error:"forbidden"},403);
    }
    const {data,error}=await db.rpc("opportunity_pipeline_report");
    if(error)return json({error:"report_failed",detail:error.message},500);
    const {data:rows}=await db.from("opportunity_payment_dashboard").select("*").order("estimated_value",{ascending:false,nullsFirst:false}).limit(100);
    return json({ok:true,report:data,rows:rows??[]});
  }
  if(action==="payment_link"){
    const engagementId=String(body?.engagement_id??"");
    const leg=String(body?.leg??body?.payment_type??"down_payment");
    if(!engagementId||!["down_payment","final_payment"].includes(leg))return json({error:"engagement_id and valid leg required"},400);
    const {data:eng}=await db.from("engagements").select("*").eq("id",engagementId).maybeSingle();
    if(!eng)return json({error:"engagement_not_found"},404);
    // Autopilot (service-role) may generate a deposit link ONLY after customer
    // agreement: proposal_accepted, leg unverified, amount > 0. Owner JWT unchanged.
    const actor=isService?"service_role_autopilot":"owner_jwt";
    if(isService&&!(eng.proposal_accepted===true&&eng[leg+"_verified"]!==true&&Number(eng[leg])>0)){
      await db.from("audit_events").insert({owner_id:eng.created_by,event_type:"payment_link_rejected_pre_acceptance",source_app:"quantum-lead-ai",entity_type:"engagement",entity_id:engagementId,metadata:{actor,leg,proposal_accepted:eng.proposal_accepted===true}});
      return json({error:"payment_link_requires_acceptance",detail:"Service-role deposit links require proposal_accepted=true, unverified leg, amount>0."},403);
    }
    await db.from("audit_events").insert({owner_id:eng.created_by,event_type:"payment_link_requested",source_app:"quantum-lead-ai",entity_type:"engagement",entity_id:engagementId,metadata:{actor,leg,amount:Number(eng[leg])}});
    const rail=String(body?.rail??eng.payment_rail??(String(eng.currency).toUpperCase()==="BTC"?"strike":"stripe")).toLowerCase();
    const fn=rail==="strike"?"strike-invoice":"stripe-checkout";
    const res=await fetch(`${url}/functions/v1/${fn}`,{method:"POST",
      headers:{Authorization:auth,"Content-Type":"application/json"},
      body:JSON.stringify({action:"create",engagement_id:engagementId,payment_type:leg})});
    const out=await res.json().catch(()=>({}));
    return json({ok:res.ok,rail,...out},res.status);
  }
  return json({error:"unknown_action"},400);
});
