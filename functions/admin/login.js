import { startSession, verifyPassword } from '../../lib/auth.js';
import { adminCount } from '../../lib/db.js';
import { html } from '../../lib/html.js';
import { readForm, redirect } from '../../lib/http.js';
import { page } from '../../lib/views.js';

function view(ctx, username = '', error = '') {
  return page(ctx, 'Acceso administrador', html`
    <div class="card auth-box">
      <h1>Acceso admin</h1>
      <p class="muted">Introduce tus credenciales de administrador.</p>
      ${error ? html`<div class="alert alert-error">${error}</div>` : ''}
      <form method="post">
        <div class="field">
          <label for="username">Usuario</label>
          <input type="text" id="username" name="username" value="${username}" required autofocus>
        </div>
        <div class="field">
          <label for="password">Contraseña</label>
          <input type="password" id="password" name="password" required>
        </div>
        <button class="btn btn-primary" type="submit">Entrar</button>
      </form>
    </div>`, { admin: true });
}

export async function onRequestGet(ctx) {
  if (await adminCount(ctx.env.DB) === 0) return redirect(ctx, '/admin/setup');
  if (ctx.data.admin) return redirect(ctx, '/admin');
  return view(ctx);
}

export async function onRequestPost(ctx) {
  const f = await readForm(ctx.request);
  const username = f.str('username');
  const admin = await ctx.env.DB.prepare('SELECT * FROM admins WHERE username = ?').bind(username).first();

  if (admin && await verifyPassword(f.raw('password'), admin.password_hash)) {
    const response = redirect(ctx, '/admin');
    response.headers.append('Set-Cookie', await startSession(ctx, admin.id));
    return response;
  }
  await new Promise((r) => setTimeout(r, 400));
  return view(ctx, username, 'Usuario o contraseña incorrectos.');
}
