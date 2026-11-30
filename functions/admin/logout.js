import { endSession } from '../../lib/auth.js';
import { redirect } from '../../lib/http.js';

export async function onRequestPost(ctx) {
  const response = redirect(ctx, '/');
  response.headers.append('Set-Cookie', await endSession(ctx));
  return response;
}
