import { NextRequest, NextResponse } from 'next/server';
import { apiFetch } from 'app/lib/api-fetch';

export async function GET(
  _request: NextRequest,
  { params }: { params: { eventId: string } },
) {
  // Every number the narrative cites. Under the two-package rule the chat words
  // these; it must not add numbers of its own.
  const res = await apiFetch(
    `/api/storylines/facts/${encodeURIComponent(params.eventId)}`,
  );
  return NextResponse.json(await res.json(), { status: res.status });
}
