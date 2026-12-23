import {readFileSync, writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";

const html=readFileSync(new URL("../workshop.html",import.meta.url),"utf8");
const required=["vehiclePlate","vehicleMake","vehicleModel","vehicleSpecVariant","vehicleTransmission","vehicleCatalogId","vehicleModelManual","vehicleModelIsManual"];
for(const id of required){
  if(!html.includes('id="'+id+'"'))throw new Error("Missing required vehicle form field: "+id);
}
for(const token of [
  'vehicle_plate:$("vehiclePlate").value.trim()',
  'mode=makes',
  'mode=models',
  'mode:"specs"',
  'params.set("year",year)',
  'پلاک: ',
  'vehicleSpecCache=[]',
  '$("vehicleTransmission").value=""',
  'vehicleCatalogCache[0].make'
]){
  if(!html.includes(token))throw new Error("Missing required vehicle workflow behavior: "+token);
}
const match=html.match(/<script>([\s\S]*?)<\/script>/);
if(!match)throw new Error("Inline workshop script was not found.");
const path="/tmp/nova-workshop-inline.js";
writeFileSync(path,match[1]);
const result=spawnSync(process.execPath,["--check",path],{encoding:"utf8"});
if(result.status!==0)throw new Error(result.stderr||"Inline JavaScript syntax check failed.");
console.log("Vehicle registration form checks passed.");
