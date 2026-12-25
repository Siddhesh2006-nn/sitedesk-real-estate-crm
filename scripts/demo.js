import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
process.env.DATA_DIR = resolve(".demo");
mkdirSync(process.env.DATA_DIR, {recursive:true});
const stamp = hours => new Date(Date.now()-hours*3600000).toISOString();
const projects = ["Cedar Heights","Lakeview Gardens","Orchid Park"].map((name,i)=>({id:"p"+i,name,location:["Baner","Wakad","Kharadi"][i],city:"Pune",status:"active"}));
const leads = ["Maya Shah","Kabir Patel","Aditi Rao","Zara Mehta","Rohan Das","Vihaan Roy","Nisha Kapoor","Riya Sen","Dev Kumar","Mira Jain","Isha Sharma","Neha Batra"].map((name,i)=>({
id:"l"+i,name,phone:"+120255501"+(10+i),status:["qualifying","new","visit_booked","contacted","negotiation","visited","won"][i%7],created_at:stamp(i*11+1),last_inbound_at:stamp(i+1),source:["website","facebook","whatsapp"][i%3],project_interest:projects[i%3].name,project_id:projects[i%3].id,budget_max:8000000+i*500000,score:90-i*5,bucket:i<3?"hot":"warm",opt_in:true}));
const messages=["Do you have a two-bedroom home at Cedar Heights?","Yes, the garden-facing homes are available.","Could we visit tomorrow morning?"].map((body,i)=>({body,id:"m"+i,lead_id:"l0",direction:i===1?"out":"in",created_at:stamp(1-i/4),status:"read"}));
writeFileSync(".demo/source.json",JSON.stringify({projects,leads,messages,staff:[],site_visits:[],followup_log:[]}));
await import("../server.js");
