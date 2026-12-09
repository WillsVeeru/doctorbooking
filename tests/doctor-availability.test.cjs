const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const helpers=source.slice(source.indexOf('function scheduleDateBlocked'),source.indexOf('const consultationOptions='));
function clock(instant='2026-12-12T04:00:00Z'){
 const now=new Date(instant);
 class FixedDate extends Date{constructor(...args){super(...(args.length?args:[instant]))}}
 const day=(offset=0)=>{const date=new Date(now);date.setUTCDate(date.getUTCDate()+offset);return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(date)};
 const context={Date:FixedDate,Intl,day,dateLabel:value=>value};
 vm.createContext(context);vm.runInContext(helpers+';this.api={scheduleDateBlocked,scheduledTimes,nextDoctorDate,scheduleSlotAllowed,unavailableDoctor,doctorAvailabilityLabel}',context);return context.api;
}
test('temporary absence blocks only its dates and permits advance booking with the same doctor',()=>{
 const api=clock(),doctor={availability:'2026-12-01',unavailablePeriods:[{from:'2026-12-12',to:'2026-12-15'}]};
 assert.equal(api.nextDoctorDate(doctor),'2026-12-16');
 assert.equal(api.unavailableDoctor(doctor,'Clinic'),false);
 assert.equal(api.scheduleSlotAllowed(doctor,'2026-12-15','10:00 AM'),false);
 assert.equal(api.scheduleSlotAllowed(doctor,'2026-12-16','10:00 AM'),true);
 assert.match(api.doctorAvailabilityLabel(doctor),/Unavailable 2026-12-12.*2026-12-15.*Next available 2026-12-16/);
});
test('future absence leaves earlier available dates bookable',()=>{
 const api=clock(),doctor={unavailableFrom:'2026-12-14',unavailableUntil:'2026-12-16'};
 assert.equal(api.scheduleSlotAllowed(doctor,'2026-12-13','10:00 AM'),true);
 assert.equal(api.scheduleSlotAllowed(doctor,'2026-12-14','10:00 AM'),false);
 assert.equal(api.scheduleSlotAllowed(doctor,'2026-12-17','10:00 AM'),true);
 assert.match(api.doctorAvailabilityLabel(doctor),/Unavailable 2026-12-14.*2026-12-16/);
});
test('next available date may lie beyond the initial seven-day strip',()=>{
 const api=clock(),doctor={isAvailable:false,availableFrom:'2026-12-28'};
 assert.equal(api.nextDoctorDate(doctor),'2026-12-28');
 assert.equal(api.unavailableDoctor(doctor,'Clinic'),false);
 assert.equal(api.scheduleSlotAllowed(doctor,'2026-12-27','10:00 AM'),false);
 assert.equal(api.scheduleSlotAllowed(doctor,'2026-12-28','10:00 AM'),true);
});
test('no future availability disables booking',()=>{
 const api=clock();
 for(const doctor of [{bookingDisabled:true},{isAvailable:false}]){
  assert.equal(api.nextDoctorDate(doctor),null);
  assert.equal(api.unavailableDoctor(doctor,'Clinic'),true);
  assert.equal(api.doctorAvailabilityLabel(doctor),'No appointments available');
 }
});
test('elapsed slots use India time and a 30-minute booking cutoff',()=>{
 const api=clock('2026-12-12T16:00:00Z'),doctor={}; // 21:30 IST, past the final slot cutoff.
 assert.equal(api.scheduledTimes(doctor,'2026-12-12').length,0);
 assert.equal(api.nextDoctorDate(doctor),'2026-12-13');
 assert.equal(api.scheduleSlotAllowed(doctor,'2026-12-11','10:00 AM'),false);
 assert.equal(api.scheduleSlotAllowed(doctor,'2026-12-13','not a time'),false);
});
test('priority unavailability does not prevent a future scheduled appointment',()=>{
 const api=clock(),doctor={priorityAvailable:false,availability:'2026-12-16'};
 assert.equal(api.unavailableDoctor(doctor,'Priority'),true);
 assert.equal(api.unavailableDoctor(doctor,'Clinic'),false);
 assert.equal(api.doctorAvailabilityLabel(doctor,'Priority'),'Priority consultation currently unavailable');
});
