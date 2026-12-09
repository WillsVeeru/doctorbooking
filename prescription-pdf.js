// Branded PDF export. Text stays selectable; only the supplied logo is rasterised.
async function createPrescriptionPdf(record) {
 const encoder=new TextEncoder(), ascii=value=>String(value??'').replace(/\u00b7/g,' | ').replace(/[\u2013\u2014]/g,'-').replace(/[^\x20-\x7e]/g,' '), escape=value=>ascii(value).replace(/[\\()]/g,'\\$&');
 const canvas=document.createElement('canvas');canvas.width=864;canvas.height=193;
 const context=canvas.getContext('2d');
 const logo=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Unable to load the Mr. Yoda logo. Please try again.'));img.src=new URL('assets/mryoda-logo.svg',document.baseURI).href});
 context.fillStyle='#ffffff';context.fillRect(0,0,864,193);context.drawImage(logo,0,0,864,193);
 const jpeg=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.96).split(',')[1]),char=>char.charCodeAt(0));
 const W=595.28,H=841.89,M=36,CW=W-2*M,pages=[];let commands=[],y=0;
 const rgb=hex=>[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255).toFixed(3)).join(' ');
 const rect=(x,top,w,h,color)=>commands.push(`${rgb(color)} rg ${x} ${H-top-h} ${w} ${h} re f`);
 const rule=(top)=>rect(M,top,CW,.7,'#dfe8e1');
 const text=(value,x,top,size=12,bold=false,color='#244236')=>{size=Math.max(12,size);commands.push(`BT /${bold?'FB':'FR'} ${size} Tf ${rgb(color)} rg 1 0 0 1 ${x} ${H-top-size} Tm (${escape(value)}) Tj ET`)};
 const wrap=(value,width,size=12,bold=false)=>{context.font=`${bold?'bold ':''}${size}px Arial`;const lines=[];let line='';for(const word of ascii(value).split(/\s+/)){const candidate=line?line+' '+word:word;if(line&&context.measureText(candidate).width>width){lines.push(line);line=word}else line=candidate}if(line)lines.push(line);return lines};
 const paragraph=(value,x,top,width,size=12,color='#53695d')=>{const lines=wrap(value,width,size);lines.forEach((line,i)=>text(line,x,top+i*18,size,false,color));return top+lines.length*18};
 const header=(continued=false)=>{rect(0,0,W,6,'#2b9545');commands.push(`q 134 0 0 29.93 ${M} ${H-67} cm /Logo Do Q`);text('CONSULTATION RECORD',W-205,40,12,true,'#268b39');text(record.booking.id,W-205,58,12,false,'#65796c');text(continued?'Consultation record - continued':'Consultation summary',M,91,23,true);if(!continued)text('& digital prescription',M,121,16,false,'#5b7263');rule(138);y=156};
 const start=()=>{commands=[];header(pages.length>0)};
 const finish=()=>{rule(H-56);text('Record preview - fictional patient and clinician details.',M,H-43,10,false,'#75877c');text('Mr. Yoda  |  '+(pages.length+1),W-127,H-43,10,false,'#75877c');pages.push(commands.join('\n'))};
 const room=height=>{if(y+height>H-76){finish();start()}};
 const section=title=>{room(50);text(title,M,y,14,true);y+=25};
 start();
 const meta=[['PATIENT',record.patient.name],['AGE / RELATION',record.patient.age+' years | '+record.patient.relation],['CONSULTATION DATE',record.dateLabel],['APPOINTMENT',record.booking.id],['TIME (IST)',record.booking.time],['CONSULTATION TYPE',record.modeLabel]];
 const col=CW/3,rowHeight=52;rect(M,y,CW,rowHeight*2,'#f1f7f2');
 for(let i=0;i<meta.length;i++){const x=M+(i%3)*col+12,top=y+Math.floor(i/3)*rowHeight+11;text(meta[i][0],x,top,10,true,'#6b8171');paragraph(meta[i][1],x,top+18,col-22,12,'#244236')}
 y+=rowHeight*2+16;
 text(record.doctor.name,M,y,15,true);y+=23;y=paragraph(record.doctor.qualification+' | '+record.doctor.specialty,M,y,CW);y=paragraph(record.doctor.hospital+', '+record.doctor.location,M,y,CW);y+=13;rule(y);y+=16;
 section('Consultation summary');y=paragraph(record.summary,M,y,CW);y+=12;
 const medicines=(title,items)=>{section(title);const widths=[185,74,83,93,88.28],labels=['Medicine','Strength','Morning','Afternoon','Evening'];
  const tableHead=()=>{rect(M,y,CW,28,'#e9f3eb');let x=M;labels.forEach((label,i)=>{text(label,x+9,y+7,11,true,'#356449');x+=widths[i]});y+=28};
  tableHead();if(!items.length){room(32);text('No medicines recorded.',M+9,y+9);y+=32}
  items.forEach((item,index)=>{const names=wrap(item.name,widths[0]-18,12,true),height=Math.max(40,names.length*17+25);if(y+height>H-76){finish();start();section(title+' (continued)');tableHead()}rect(M,y,CW,height,index%2?'#f7faf7':'#ffffff');let x=M;names.forEach((line,i)=>text(line,x+9,y+9+i*17,12,true));text(item.form||'',x+9,y+10+names.length*17,10,false,'#718477');x+=widths[0];paragraph(item.strength,x+9,y+11,widths[1]-16,11);x+=widths[1];['Morning','Afternoon','Evening'].forEach((period,i)=>{const specified=Array.isArray(item.timings)&&item.timings.length;text(specified?(item.timings.includes(period)?'Yes':'-'):'Not set',x+9,y+11,12,item.timings?.includes(period),'#356449');x+=widths[i+2]});y+=height;rule(y)});y+=12};
 medicines('Current medicines',record.currentMedicines);medicines('New medicines',record.newMedicines);
 room(70);rect(M,y,CW,66,'#f0f6f1');text('Follow-up review',M+12,y+10,12,true);text(record.followUpLabel,M+12,y+30,14,true,'#268b39');y+=83;
 finish();
 // Assemble binary streams with byte-accurate object offsets.
 const objects=[null,null,encoder.encode('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'),encoder.encode('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>')];
 const join=parts=>{const result=new Uint8Array(parts.reduce((sum,p)=>sum+p.length,0));let offset=0;parts.forEach(part=>{result.set(part,offset);offset+=part.length});return result};
 objects.push(join([encoder.encode(`<< /Type /XObject /Subtype /Image /Width 864 /Height 193 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`),jpeg,encoder.encode('\nendstream')]));
 const kids=[];pages.forEach(content=>{const pageId=objects.length+1,streamId=pageId+1;kids.push(pageId+' 0 R');objects.push(encoder.encode(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /FR 3 0 R /FB 4 0 R >> /XObject << /Logo 5 0 R >> >> /Contents ${streamId} 0 R >>`));const bytes=encoder.encode(content);objects.push(join([encoder.encode(`<< /Length ${bytes.length} >>\nstream\n`),bytes,encoder.encode('\nendstream')]))});
 objects[0]=encoder.encode('<< /Type /Catalog /Pages 2 0 R >>');objects[1]=encoder.encode(`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages.length} >>`);
 const parts=[encoder.encode('%PDF-1.4\n')],offsets=[0];let position=parts[0].length;objects.forEach((object,i)=>{offsets.push(position);const bytes=join([encoder.encode(`${i+1} 0 obj\n`),object,encoder.encode('\nendobj\n')]);parts.push(bytes);position+=bytes.length});const xref=position;
 parts.push(encoder.encode(`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`));
 return new Blob(parts,{type:'application/pdf'});
}

async function downloadPrescriptionPdf(record){
 const blob=await createPrescriptionPdf(record),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='prescription-'+record.booking.id+'.pdf';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
