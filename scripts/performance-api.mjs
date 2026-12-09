import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {PrismaClient} from '@prisma/client';
const label=process.argv[2]||'baseline';
const base=process.env.CINEVERSE_TEST_URL;
const target=new URL(process.env.DATABASE_URL);
assert.ok(base && ['localhost','127.0.0.1'].includes(target.hostname),'Use the isolated test launcher');
const prisma=new PrismaClient({log:[]});
const report={label, samples:[]};
let screeningId;
try {
  const seats=await prisma.seat.findMany({where:{auditoriumId:'cineverse-grand'}});
  const s=await prisma.screening.create({data:{movieId:'king',auditoriumId:'cineverse-grand',screeningDate:'2098-12-31',showtime:crypto.randomUUID().slice(0,8),language:'English',pricingPaiseJson:{},isDemo:true}});screeningId=s.id;
  await prisma.screeningSeat.createMany({data:seats.map(seat=>({screeningId:s.id,seatId:seat.id,pricePaise:24900}))});
  let cookie='';
  for(let i=0;i<6;i++){
    let start=performance.now();
    const av=await fetch(`${base}/api/screenings/${s.id}/seats`,{headers:{Cookie:cookie}});
    assert.equal(av.status,200);const availability=await av.json();
    const availabilityMs=performance.now()-start;
    cookie=av.headers.get('set-cookie')?.split(';')[0]||cookie;
    const seat=availability.seats.find(x=>x.status==='AVAILABLE');
    start=performance.now();
    const hold=await fetch(base+'/api/holds',{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify({screeningId:s.id,seatIds:[seat.seatId]})});
    assert.equal(hold.status,200);await hold.json();const holdMs=performance.now()-start;
    start=performance.now();
    const booking=await fetch(base+'/api/bookings',{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify({screeningId:s.id,seatIds:[seat.seatId],customerName:'Performance Fixture',customerEmail:`performance-${i}@example.invalid`,customerPhone:'+919000000000',guestCount:1,idempotencyKey:crypto.randomUUID()})});
    const data=await booking.json();assert.equal(booking.status,201);const bookingMs=performance.now()-start;
    report.samples.push({availabilityMs,holdMs,bookingMs,emailStatus:data.emailDelivery?.status});
  }
  fs.writeFileSync(`.performance/${label}-api.json`,JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));
} finally {
  // Give post-response email work time to finish before removing its fixture.
  await new Promise(resolve=>setTimeout(resolve,2000));
  if(screeningId){await prisma.booking.deleteMany({where:{screeningId}});await prisma.screening.delete({where:{id:screeningId}})}
  await prisma.$disconnect();
}
