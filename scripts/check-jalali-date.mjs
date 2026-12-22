// Every day from Jalali 1390 to 1420 must convert back to the same Gregorian date.
import {readFileSync} from "node:fs";

const lines=readFileSync(new URL("../workshop.html",import.meta.url),"utf8").split("\n");
const pick=prefix=>{const line=lines.find(l=>l.startsWith(prefix));if(!line)throw new Error("Missing in workshop.html: "+prefix);return line};
const convert=new Function([pick("function digits("),pick("const jalaliParts="),pick("function jalaliToISO("),"return jalaliToISO"].join("\n"))();
const parts=new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn",{timeZone:"UTC",year:"numeric",month:"2-digit",day:"2-digit"});
let total=0,bad=0;
for(let t=Date.UTC(2011,2,21);t<Date.UTC(2042,2,19);t+=86400000){
  const p=Object.fromEntries(parts.formatToParts(new Date(t)).map(x=>[x.type,x.value]));
  total++;
  try{if(convert(p.year+"/"+p.month+"/"+p.day)!==new Date(t).toISOString().slice(0,10))bad++}catch{bad++}
}
for(const invalid of ["1405/12/30","1405/07/31","1405/13/01","abc"]){
  try{convert(invalid);bad++;console.log("accepted invalid date "+invalid)}catch{}
}
console.log((total-bad)+"/"+total+" days convert");
if(bad)process.exit(1);
