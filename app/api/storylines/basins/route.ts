import { NextResponse } from 'next/server';
import { apiFetch } from 'app/lib/api-fetch';

// Parameter-less: would be prerendered without this.
export const dynamic = 'force-dynamic';

export async function GET() {
  // The 55 level-4 basin polygons, ~920 KB simplified. Cached an hour upstream
  // and a day at the CDN; fetch once and keep it, as useAdm1Topology does for
  // the admin-1 topology.
  const res = await apiFetch('/api/storylines/basins');
  return NextResponse.json(await res.json(), { status: res.status });
}
