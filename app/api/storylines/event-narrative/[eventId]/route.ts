import { NextRequest, NextResponse } from 'next/server';
import { apiFetch } from 'app/lib/api-fetch';

export async function GET(
  _request: NextRequest,
  { params }: { params: { eventId: string } },
) {
  // One event's own narrative — summary bullets (verdict, reading, ERA5 check,
  // CPC agreement, dates) then its section. A separate object per event, whose
  // path the API reads from the index's `narrative_md` rather than building it
  // from the id: the producer owns that layout and it has moved once already.
  const res = await apiFetch(
    `/api/storylines/event-narrative/${encodeURIComponent(params.eventId)}`,
  );
  return NextResponse.json(await res.json(), { status: res.status });
}
