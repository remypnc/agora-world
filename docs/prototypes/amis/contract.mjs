import { randomUUID } from "node:crypto";

const fail=(code)=>{throw Object.assign(new Error(code),{code});};
const ensure=(trueValue,code)=>{if(!trueValue)fail(code);};
const scalar=(s)=>typeof s==="string" && /^[a-zA-Z0-9/_-]{1,100}$/.test(s);
const exactly=(o,keys)=>{ensure(o && typeof o==="object" && !Array.isArray(o),"INVALID_INPUT");ensure(Object.keys(o).length===keys.length && keys.every(k=>Object.hasOwn(o,k)),"FIELDS_NOT_ALLOWED");};
const copy=(o)=>structuredClone(o);

// The actor ID always comes from a trusted authenticated adapter in production;
// callers in this isolated proof supply only synthetic actors.
export function createCollabProof({accounts,agents,project,verifyRepoAccess,now=()=>Date.now()}){
  const people=new Set(accounts);
  const agentOwners=new Map(agents.map(a=>[a.id,a.owner]));
  ensure(people.has(project.owner) && scalar(project.id) && scalar(project.repo),"INVALID_FIXTURE");
  const records=new Map(), tasks=new Map(), runs=new Map(), ledger=new Map();
  const templates=new Map(project.shareableTemplates.map(t=>[t.id,copy(t)]));
  const resources=new Map(project.shareableResources.map(t=>[t.id,copy(t)]));
  const marks=[];
  const id=(type)=>type+"_"+randomUUID();
  const checkActor=(actor)=>ensure(people.has(actor),"IDENTITY_REQUIRED");
  const getInvite=(inviteId)=>{const m=records.get(inviteId);ensure(m,"INVITE_NOT_FOUND");return m;};
  const getTask=(taskId)=>{const t=tasks.get(taskId);ensure(t,"TASK_NOT_FOUND");return t;};
  const ownerOnly=(actor)=>{checkActor(actor);ensure(actor===project.owner,"OWNER_ONLY");};
  const canWork=(actor)=>{checkActor(actor);return actor===project.owner||[...records.values()].some(m=>m.invitee===actor&&m.state==="accepted");};
  const taskMember=(actor,t)=>{ensure(canWork(actor),"PROJECT_ACCESS_REQUIRED");ensure(actor===project.owner||actor===t.assignee,"TASK_ACCESS_REQUIRED");};
  const shortMark=(type,actor,target)=>marks.push({type,actor,target,at:now()});
  function invite(owner,invitee){
    ownerOnly(owner);ensure(people.has(invitee)&&invitee!==owner,"INVALID_INVITEE");
    ensure(![...records.values()].some(x=>x.invitee===invitee&&["pending","accepted"].includes(x.state)),"INVITE_ALREADY_OPEN");
    const m={id:id("invite"),projectId:project.id,invitee,state:"pending",at:now()};
    records.set(m.id,m);shortMark("invited",owner,m.id);return copy(m);
  }
  function decideInvite(actor,inviteId,decision){
    checkActor(actor);const m=getInvite(inviteId);
    ensure(m.invitee===actor,"WRONG_INVITEE");ensure(m.state==="pending","INVITE_NOT_PENDING");
    ensure(["accept","decline"].includes(decision),"INVALID_DECISION");
    m.state=decision==="accept"?"accepted":"declined";m.decidedAt=now();
    shortMark(m.state,actor,m.id);return copy(m);
  }
  function revoke(owner,inviteId){
    ownerOnly(owner);const m=getInvite(inviteId);ensure(["pending","accepted"].includes(m.state),"INVITE_ALREADY_CLOSED");
    m.state="revoked";m.decidedAt=now();
    for(const t of tasks.values())if(t.assignee===m.invitee)t.status="access-revoked";
    shortMark("revoked",owner,m.id);return copy(m);
  }
  async function repoState(actor){
    ensure(canWork(actor),"PROJECT_ACCESS_REQUIRED");
    // This adapter is trusted, not client input. It must bind active permission
    // to the expected repository and to the member's mapped GitHub identity.
    const result=await verifyRepoAccess({actor,repo:project.repo});
    if(!canWork(actor))fail("PROJECT_ACCESS_REQUIRED");
    return result?.actor===actor && result.repo===project.repo && result.verified===true && ["pending","accepted","revoked"].includes(result.status)
      ? {repo:project.repo,status:result.status}
      : {repo:project.repo,status:"unverified"};
  }
  function createTask(owner,assignee,input){
    ownerOnly(owner);ensure(canWork(assignee),"PROJECT_ACCESS_REQUIRED");
    exactly(input,["templateId","resourceIds"]);
    ensure(scalar(input.templateId)&&templates.has(input.templateId),"TEMPLATE_NOT_SHAREABLE");
    ensure(Array.isArray(input.resourceIds)&&input.resourceIds.length<=4&&new Set(input.resourceIds).size===input.resourceIds.length,"INVALID_RESOURCES");
    for(const x of input.resourceIds)ensure(scalar(x)&&resources.has(x),"RESOURCE_NOT_SHAREABLE");
    const t={id:id("task"),projectId:project.id,assignee,status:"assigned",templateId:input.templateId,resourceIds:[...input.resourceIds]};
    tasks.set(t.id,t);shortMark("task-assigned",owner,t.id);return copy(t);
  }
  function handoff(actor,taskId){
    const t=getTask(taskId);taskMember(actor,t);ensure(t.status==="assigned","TASK_CLOSED");
    const template=templates.get(t.templateId);
    // Copy only curated, preapproved fields. No supplied raw prompt, attachment
    // blob, private notes, env, tokens, usage records or other project data.
    return {projectId:project.id,taskId:t.id,title:template.title,goal:template.goal,checks:[...template.checks],
      resources:t.resourceIds.map(k=>{const r=resources.get(k);return {id:r.id,label:r.label,path:r.path};}),
      sourceWorkflow:"Proposer via branche puis pull request",productionOwnerOnly:true};
  }
  async function workspaceRoute(actor,taskId){
    const t=getTask(taskId);taskMember(actor,t);ensure(t.status==="assigned","TASK_CLOSED");
    const repo=await repoState(actor);taskMember(actor,t);ensure(t.status==="assigned","TASK_CLOSED");
    return {repo:repo.repo,verifiedRights:repo.status,branch:repo.status==="accepted"?"work/"+t.id:null,
      canProposePR:repo.status==="accepted",productionOwnerOnly:true,canPushMain:false};
  }
  function bindAgent(actor,taskId,agentId){
    const t=getTask(taskId);taskMember(actor,t);ensure(t.assignee===actor && agentOwners.get(agentId)===actor,"AGENT_MUST_BELONG_TO_ASSIGNEE");
    ensure(t.status==="assigned","TASK_CLOSED");
    t.agentId=agentId;shortMark("agent-bound",actor,t.id);return {taskId:t.id,agentId};
  }
  function beginNativeWork(actor,taskId,agentId){
    const t=getTask(taskId);taskMember(actor,t);
    ensure(t.status==="assigned" && t.assignee===actor,"TASK_CLOSED");
    ensure(t.agentId===agentId && agentOwners.get(agentId)===actor,"AGENT_MUST_BELONG_TO_ASSIGNEE");
    // Offline bookkeeping only: no provider transfer, credential or API call.
    const r={id:id("run"),taskId,agentId,actor,mode:"native-own-account",at:now(),reported:false};
    runs.set(r.id,r);shortMark("native-work-started",actor,r.id);
    return {id:r.id,mode:r.mode};
  }
  function recordOwnUsage(actor,runId,units){
    checkActor(actor);const r=runs.get(runId);
    ensure(r&&r.actor===actor,"RUN_ACCESS_REQUIRED");
    ensure(canWork(actor)&&tasks.get(r.taskId)?.status==="assigned","TASK_CLOSED");
    ensure(Number.isSafeInteger(units)&&units>=0&&units<=1000000,"INVALID_USAGE");
    ensure(!r.reported,"USAGE_ALREADY_REPORTED");r.reported=true;
    const old=ledger.get(actor)||[];old.push({runId,units,kind:"self-reported-demo",at:now()});ledger.set(actor,old);
    return {recorded:true};
  }
  function ownUsage(actor){checkActor(actor);return copy(ledger.get(actor)||[]);}
  function productionReview(owner,taskId){
    ownerOnly(owner);getTask(taskId);
    return {taskId,ownerReviewRequired:true,route:"Owner reviews and merges; protected production deployment remains external."};
  }
  function invitationStatus(actor,inviteId){
    checkActor(actor);const m=getInvite(inviteId);ensure(actor===m.invitee||actor===project.owner,"INVITE_ACCESS_REQUIRED");return copy(m);
  }
  return {invite,decideInvite,revoke,repoState,createTask,handoff,workspaceRoute,bindAgent,beginNativeWork,recordOwnUsage,ownUsage,productionReview,invitationStatus};
}
