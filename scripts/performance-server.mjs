import fs from 'node:fs';
import {createRequire} from 'node:module';
import {parseEnv} from 'node:util';
import ts from 'typescript';
import {PrismaClient} from '@prisma/client';
const require=createRequire(import.meta.url);
const label=process.argv[2]||'baseline';
const env=parseEnv(fs.readFileSync('.env','utf8'));
Object.assign(process.env,env);
const dir=`.performance/${label}-server`;
if(label!=='baseline'){
  fs.mkdirSync(dir,{recursive:true});
  for(const file of fs.readdirSync('src/lib/server').filter(f=>f.endsWith('.ts')))
    fs.writeFileSync(`${dir}/${file.replace('.ts','.js')}`,ts.transpileModule(fs.readFileSync(`src/lib/server/${file}`,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText);
}
const {getScreeningAvailability}=require(`../${dir}/bookingService.js`);
const {generateTicketPdfBuffer}=require(`../${dir}/email.js`);
const p=new PrismaClient({datasourceUrl:env.NEON_DATABASE_URL,log:[{emit:'event',level:'query'}]});
let queries=[];p.$on('query',e=>queries.push({sql:e.query,duration:e.duration}));
const report={label,neon:{},pdf:{}};
try{
  let start=performance.now();await p.$queryRaw`SELECT 1`;report.neon.freshClientConnectionMs=performance.now()-start;
  report.neon.computeColdStart='Not measured: production compute was not suspended';
  report.neon.warmSelectOneMs=[];
  for(let i=0;i<8;i++){start=performance.now();await p.$queryRaw`SELECT 1`;report.neon.warmSelectOneMs.push(performance.now()-start)}
  const s=await p.screening.findFirst({where:{movieId:'king'}});
  // Baseline expiry cleanup is a no-op; prevent any mutation of a live hold.
  const expired=await p.seatHold.count({where:{screeningId:s.id,expiresAt:{lte:new Date()}}});
  if(expired)throw Error('Skip baseline query timing while expired live holds exist');
  report.neon.availabilityMs=[];
  for(let i=0;i<8;i++){queries=[];start=performance.now();const a=await getScreeningAvailability(s.id,undefined,p);report.neon.availabilityMs.push(performance.now()-start);if(a.seats.length!==250)throw Error('Seat invariant');}
  report.neon.availabilityStatements=queries.length;
  report.neon.queryTimesMs=queries.map(q=>q.duration);
  report.neon.indexes=await p.$queryRaw`SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' AND tablename IN ('ScreeningSeat','SeatHold','Booking','AuditLog')`;
  report.neon.seatPlan=await p.$queryRaw`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT ss.id,seat."displayCode",h."expiresAt" FROM "ScreeningSeat" ss JOIN "Seat" seat ON seat.id=ss."seatId" LEFT JOIN "SeatHold" h ON h."screeningSeatId"=ss.id WHERE ss."screeningId"=${s.id}`;
  const payload={bookingId:'benchmark',bookingRef:'CV-BENCHMARK',customerName:'Performance Fixture',customerEmail:'fixture@example.invalid',movieTitle:'KING',auditoriumName:'CineVerse Grand',screeningDate:'2099-01-01',showtime:'18:00',language:'English',guestCount:1,totalPaise:24900,items:[{seatCode:'A1',category:'CLASSIC'}],verificationUrl:'http://localhost/api/tickets/verify?token=performance-fixture'};
  report.pdf.samplesMs=[];
  for(let i=0;i<10;i++){start=performance.now();const pdf=await generateTicketPdfBuffer(payload);report.pdf.samplesMs.push(performance.now()-start);report.pdf.bytes=pdf.length;}
  report.smtp='No real email sent. Gmail handshake measured separately; inbox delivery not measured.';
  fs.writeFileSync(`.performance/${label}-server.json`,JSON.stringify(report,null,2));
  console.log(JSON.stringify({neonConnect:report.neon.freshClientConnectionMs,availability:report.neon.availabilityMs,statements:report.neon.availabilityStatements,pdf:report.pdf}));
}finally{await p.$disconnect();await require(`../${dir}/prisma.js`).prisma.$disconnect()}
