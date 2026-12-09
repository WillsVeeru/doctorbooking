const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

function renderer(){
 // Browser rasterisation is isolated here; these tests exercise PDF layout and bytes.
 const context={fillRect(){},drawImage(){},measureText(text){return {width:text.length*6}}};
 const sandbox={TextEncoder,Uint8Array,Blob,URL,atob,setTimeout,document:{baseURI:'http://localhost/',createElement(){return {getContext:()=>context,toDataURL:()=> 'data:image/jpeg;base64,/9j/2Q=='}}},Image:class{set src(value){queueMicrotask(()=>this.onload())}}};
 vm.createContext(sandbox);vm.runInContext(fs.readFileSync(path.join(__dirname,'../prescription-pdf.js'),'utf8'),sandbox);return sandbox.createPrescriptionPdf;
}
const record={booking:{id:'MY-DOC-20431',time:'10:30 AM'},patient:{name:'Lakshmi Kumar',age:57,relation:'Mother'},doctor:{name:'Dr. Meera Iqbal',qualification:'MBBS, MD, DM (Cardiology)',specialty:'Cardiology',hospital:'Lotus Heart Institute',location:'Banjara Hills'},dateLabel:'1 Dec 2026',modeLabel:'In-clinic consultation',summary:'Follow-up consultation completed. Previous reports and the current medicine list were reviewed.',followUpLabel:'15 Dec 2026',currentMedicines:[{name:'Amlodipine',strength:'5 mg',form:'Tablet',timings:['Morning']},{name:'Metformin',strength:'500 mg',form:'Tablet',timings:['Morning','Evening']}],newMedicines:[{name:'Vitamin D3',strength:'1,000 IU',form:'Tablet',timings:['Afternoon']}]};

test('branded record fits one page and PDF object offsets are valid',async()=>{
 const blob=await renderer()(record);assert.equal(blob.type,'application/pdf');
 const bytes=Buffer.from(await blob.arrayBuffer()),pdf=bytes.toString('latin1');
 assert.match(pdf,/\/Count 1\b/);assert.match(pdf,/\/Logo 5 0 R/);assert.match(pdf,/Morning/);assert.match(pdf,/Afternoon/);assert.match(pdf,/Evening/);assert.match(pdf,/MY-DOC-20431/);
 const xref=Number(pdf.match(/startxref\n(\d+)/)[1]);assert.equal(pdf.slice(xref,xref+4),'xref');
 const entries=pdf.slice(xref).split('\n').slice(3).filter(line=>/^\d{10} 00000 n/.test(line));
 entries.forEach((entry,i)=>assert.ok(pdf.slice(Number(entry.slice(0,10))).startsWith(`${i+1} 0 obj`)));
});
test('long medicine lists continue across pages with repeated table headings',async()=>{
 const medicines=Array.from({length:30},(_,i)=>({...record.currentMedicines[0],name:'Medicine '+(i+1)}));
 const pdf=Buffer.from(await (await renderer()({...record,currentMedicines:medicines})).arrayBuffer()).toString('latin1');
 assert.ok(Number(pdf.match(/\/Count (\d+)/)[1])>1);assert.match(pdf,/Current medicines.*continued/);assert.match(pdf,/Medicine 30/);
});
