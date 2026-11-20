import { NextRequest, NextResponse } from 'next/server';
import { apiFetch } from 'app/lib/api-fetch';

export async function GET(
  _request: NextRequest,
  { params }: { params: { eventId: string } },
) {
  // The API normalises `schema.edges` from the producer's two-element arrays
  // into {from,to,kind} objects before this sees them, so <CrmaMrDag> gets the
  // one edge shape it reads. Without that every edge silently fails its
  // `if (!a || !b)` guard and the graph draws with no connections.
  const res = await apiFetch(
    `/api/storylines/dag/${encodeURIComponent(params.eventId)}`,
  );
  return NextResponse.json(await res.json(), { status: res.status });
}
