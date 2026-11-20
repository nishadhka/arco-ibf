import { NextResponse } from 'next/server';
import { apiFetch } from 'app/lib/api-fetch';

// No searchParams, so Next.js would prerender this at build time and call the
// unreachable build-sandbox API URL. See CLAUDE.md's force-dynamic gotcha.
export const dynamic = 'force-dynamic';

export async function GET() {
  const res = await apiFetch('/api/storylines/index');
  return NextResponse.json(await res.json(), { status: res.status });
}
