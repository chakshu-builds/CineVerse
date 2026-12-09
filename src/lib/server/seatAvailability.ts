import { PrismaClient } from "@prisma/client";

interface AvailabilitySnapshot {
  screening: {
    id:string; movieId:string; movieTitle:string; hlsStreamSrc:string;
    auditoriumId:string; auditoriumName:string; chain:string;
    screeningDate:string; showtime:string; language:string; isDemo:boolean;
  };
  seats: Array<{
    screeningSeatId:string; seatId:string; meshName:string; displayCode:string;
    row:string; seatNumber:number; detailedCategory:string; deck:string;
    sofaPairLabel:string|null; pricePaise:number; status:string;
    heldByMe:boolean; holdExpiresAt:string|null;
  }>;
}

/** One uncached statement/snapshot. Expired holds are available immediately;
 * mutation transactions still perform the authoritative expiry cleanup and locks. */
export async function readSeatAvailability(client: PrismaClient, screeningId:string, guestSessionId?:string) {
  const rows = await client.$queryRaw<AvailabilitySnapshot[]>`
    SELECT jsonb_build_object(
      'id',s.id,'movieId',s."movieId",'movieTitle',m.title,'hlsStreamSrc',m."hlsStreamSrc",
      'auditoriumId',s."auditoriumId",'auditoriumName',a.name,'chain',a.chain,
      'screeningDate',s."screeningDate",'showtime',s.showtime,'language',s.language,'isDemo',s."isDemo"
    ) AS screening,
    COALESCE(jsonb_agg(jsonb_build_object(
      'screeningSeatId',ss.id,'seatId',ss."seatId",'meshName',seat."meshName",
      'displayCode',seat."displayCode",'row',seat.row,'seatNumber',seat."seatNumber",
      'detailedCategory',seat."detailedCategory",'deck',seat.deck,'sofaPairLabel',seat."sofaPairLabel",
      'pricePaise',ss."pricePaise",
      'status',CASE WHEN ss.status='HELD' AND h.id IS NULL THEN 'AVAILABLE' ELSE ss.status::text END,
      'heldByMe',COALESCE(ss.status='HELD' AND h."guestSessionId"=${guestSessionId ?? null},false),
      'holdExpiresAt',CASE WHEN ss.status='HELD' AND h."guestSessionId"=${guestSessionId ?? null}
        THEN to_char(h."expiresAt",'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') ELSE NULL END
    ) ORDER BY seat.row,seat."seatNumber") FILTER(WHERE ss.id IS NOT NULL),'[]'::jsonb) AS seats
    FROM "Screening" s
    JOIN "Movie" m ON m.id=s."movieId"
    JOIN "Auditorium" a ON a.id=s."auditoriumId"
    LEFT JOIN "ScreeningSeat" ss ON ss."screeningId"=s.id
    LEFT JOIN "Seat" seat ON seat.id=ss."seatId"
    LEFT JOIN "SeatHold" h ON h."screeningSeatId"=ss.id AND h."expiresAt">CURRENT_TIMESTAMP
    WHERE s.id=${screeningId}
    GROUP BY s.id,m.id,a.id
  `;
  return rows[0] ?? null;
}
