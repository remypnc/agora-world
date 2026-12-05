import { createCollabProof } from "./contract.mjs";
export const fake={owner:"remy_fixture",friend:"amis_fixture",outsider:"tiers_fixture",
 friendAgent:"claude_ami_fixture",ownerAgent:"dotty_owner_fixture",otherAgent:"agent_tiers_fixture",
 repo:"agora-fixtures/demo-collab",project:"ville-demo"};
export function fixture(){
 const observations=new Map();
 const proof=createCollabProof({
   accounts:[fake.owner,fake.friend,fake.outsider],
   agents:[{id:fake.friendAgent,owner:fake.friend},{id:fake.ownerAgent,owner:fake.owner},{id:fake.otherAgent,owner:fake.outsider}],
   project:{id:fake.project,owner:fake.owner,repo:fake.repo,
     shareableTemplates:[{id:"review-demo",title:"Vérifier la carte de la ville de démonstration",goal:"Tester les clics du site fictif et noter les écarts visibles.",checks:["Mobile","Clavier","Capture"],internalNote:"fixture privée non partageable"}],
     shareableResources:[{id:"demo-readme",label:"Notice publique de la démo",path:"docs/demo.md",internalNote:"fixture privée non partageable"}]},
   verifyRepoAccess:async ({actor})=>observations.get(actor)
 });
 // Private test stub, never expose as route in a real service.
 const observeRepo=(actor,status,extra={})=>observations.set(actor,{actor,repo:fake.repo,status,verified:true,...extra});
 return {proof,observeRepo};
}
