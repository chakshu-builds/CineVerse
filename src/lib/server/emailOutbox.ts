import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { sendBookingConfirmationEmail } from "./email";

// A uniquely keyed AuditLog delivery-intent row is committed with the booking.
// Existing (eventType, createdAt) and primary-key indexes cover queue scans/claims.
// SENT/FAILED delivery audit events remain separate immutable history records.
type DeliveryState = { origin:string; attempts:number; nextAttemptAt:string; claimedAt?:string; lastError?:string|null };
const prefix = "CONFIRMATION_EMAIL_";

export async function dispatchBookingEmail(bookingId: string): Promise<void> {
  const id = `email-outbox:${bookingId}`;
  const now = new Date().toISOString();
  const claimed = await prisma.$queryRaw<Array<{metadataJson:DeliveryState}>>`
    UPDATE "AuditLog" SET "eventType"='CONFIRMATION_EMAIL_SENDING',
      "metadataJson"="metadataJson" || jsonb_build_object('claimedAt',${now}::text,
        'attempts',COALESCE(("metadataJson"->>'attempts')::int,0)+1)
    WHERE id=${id} AND "eventType"='CONFIRMATION_EMAIL_PENDING'
      AND "metadataJson"->>'nextAttemptAt'<=${now}
    RETURNING "metadataJson"
  `;
  if (!claimed.length) return;
  const state = claimed[0].metadataJson;
  const b = await prisma.booking.findUnique({where:{id:bookingId},include:{
    items:true,tickets:true,screening:{include:{movie:true,auditorium:true}},
  }});
  if (!b) {
    await prisma.auditLog.update({where:{id},data:{eventType:prefix+"ABANDONED"}});
    return;
  }
  const first = b.tickets[0];
  const result = await sendBookingConfirmationEmail({
    bookingId:b.id,bookingRef:b.bookingRef,customerName:b.customerName,customerEmail:b.customerEmail,
    movieTitle:b.screening.movie.title,auditoriumName:b.screening.auditorium.name,
    screeningDate:b.screening.screeningDate,showtime:b.screening.showtime,language:b.screening.language,
    guestCount:b.guestCount,totalPaise:b.totalPaise,
    items:b.items.map(i=>({seatCode:i.seatCode,category:i.category})),
    verificationUrl:first ? `${state.origin}/api/tickets/verify?token=${first.verificationToken}` : `${state.origin}/ticket/${b.bookingRef}`,
  });
  const sent = result.status === "SENT" || result.status === "SKIPPED_DUPLICATE";
  const retryable = !sent && result.status !== "UNKNOWN" && state.attempts < 5;
  await prisma.auditLog.update({where:{id},data:{
    eventType: prefix + (sent ? "DELIVERED" : result.status === "UNKNOWN" ? "UNKNOWN" : retryable ? "PENDING" : "EXHAUSTED"),
    metadataJson:{...state,lastError:result.error ?? null,
      nextAttemptAt:new Date(Date.now()+(result.status==="RATE_LIMITED"?15*60_000:Math.min(30*60_000,30_000*2**state.attempts))).toISOString(),
    } as Prisma.InputJsonObject,
  }});
}

let draining = false;
export async function drainEmailOutbox(): Promise<{ recoveredStale: number; processed: number }> {
  if (draining) return { recoveredStale: 0, processed: 0 };
  draining = true;
  try {
    // A crash after SMTP DATA has ambiguous acceptance. Never blindly resend it.
    const stale = await prisma.auditLog.updateMany({where:{eventType:prefix+"SENDING",
      metadataJson:{path:["claimedAt"],lt:new Date(Date.now()-5*60_000).toISOString()},
    },data:{eventType:prefix+"UNKNOWN"}});
    const jobs = await prisma.auditLog.findMany({where:{eventType:prefix+"PENDING",
      metadataJson:{path:["nextAttemptAt"],lte:new Date().toISOString()},
    },orderBy:{createdAt:"asc"},take:10,select:{bookingId:true}});
    let processed = 0;
    for (const job of jobs) {
      if (job.bookingId) {
        await dispatchBookingEmail(job.bookingId);
        processed++;
      }
    }
    return { recoveredStale: stale.count, processed };
  } finally { draining = false; }
}
