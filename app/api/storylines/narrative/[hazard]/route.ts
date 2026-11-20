import { NextRequest, NextResponse } from 'next/server';
import { apiFetch } from 'app/lib/api-fetch';

export async function GET(
  _request: NextRequest,
  { params }: { params: { hazard: string } },
) {
  // The whole FLOOD_EVENTS.md / DROUGHT_EVENTS.md, ~32 KB. One
  // `## N. <Country>, ... (`<event_id>`)` section per event; the caller splits
  // on `## ` and matches the backticked event_id.
  const res = await apiFetch(
    `/api/storylines/narrative/${encodeURIComponent(params.hazard)}`,
  );
  return NextResponse.json(await res.json(), { status: res.status });
}
