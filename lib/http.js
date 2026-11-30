export function isSecure(ctx) {
  return new URL(ctx.request.url).protocol === 'https:';
}

export function parseCookies(request) {
  const out = {};
  for (const part of (request.headers.get('Cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    try {
      out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      // cookie mal formada: se ignora
    }
  }
  return out;
}

export function cookie(name, value, { maxAge, secure = false } = {}) {
  let c = `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax`;
  if (secure) c += '; Secure';
  if (maxAge !== undefined) c += `; Max-Age=${maxAge}`;
  return c;
}

/** Redirección (303) con mensaje flash opcional: ['ok' | 'error' | 'info', texto]. */
export function redirect(ctx, location, flash = null) {
  const headers = new Headers({ Location: location });
  if (flash) {
    headers.append('Set-Cookie', cookie('wppt_flash', JSON.stringify([flash]), { maxAge: 60, secure: isSecure(ctx) }));
  }
  return new Response(null, { status: 303, headers });
}

export function query(ctx, name) {
  return new URL(ctx.request.url).searchParams.get(name);
}

/** Id positivo o 0 si no es válido. */
export function toId(value) {
  const s = String(value ?? '').trim();
  return /^\d{1,9}$/.test(s) && Number(s) > 0 ? Number(s) : 0;
}

export function toInt(value, fallback) {
  const s = String(value ?? '').trim();
  return /^-?\d{1,6}$/.test(s) ? Number(s) : fallback;
}

export function textLen(s) {
  return [...s].length;
}

/** Lee un formulario y devuelve un acceso cómodo a sus campos. */
export async function readForm(request) {
  const fd = await request.formData();
  return {
    str: (k) => String(fd.get(k) ?? '').trim(),
    raw: (k) => String(fd.get(k) ?? ''),
    all: (k) => fd.getAll(k).map(String),
    has: (k) => fd.has(k),
  };
}
