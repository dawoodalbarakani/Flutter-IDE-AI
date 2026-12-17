import { NextRequest } from 'next/server';

export function getPublicOrigin(req: NextRequest): string {
  const configured = process.env.APP_URL;
  if (configured && configured !== 'MY_APP_URL') {
    return configured.replace(/\/+$/, '');
  }
  return req.nextUrl.origin;
}
