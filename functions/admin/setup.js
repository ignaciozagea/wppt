import { hashPassword, startSession } from '../../lib/auth.js';
import { adminCount } from '../../lib/db.js';
import { html } from '../../lib/html.js';
import { readForm, redirect, textLen } from '../../lib/http.js';
import { APP_NAME, errorList, page } from '../../lib/views.js';

// Solo disponible mientras no exista ningún administrador
function view(ctx, username = '', errors = []) {
  return page(ctx, 'Crear administrador', html`
    <div class="card auth-box">
      <h1>Bienvenido</h1>
      <p class="muted">Crea tu cuenta de administrador de ${APP_NAME}. Solo se pide la primera vez.</p>
      ${errorList(errors)}
      <form method="post">
        <div class="field">
          <label for="username">Usuario</label>
          <input type="text" id="username" name="username" value="${username}" required autofocus>
        </div>
        <div class="field">
          <label for="password">Contraseña <small>(mín. 8 caracteres)</small></label>
          <input type="password" id="password" name="password" required minlength="8">
        </div>
        <div class="field">
          <label for="password2">Repite la contraseña</label>
          <input type="password" id="password2" name="password2" required minlength="8">
        </div>
        <button class="btn btn-primary" type="submit">Crear administrador</button>
      </form>
    </div>`, { admin: true });
}

export async function onRequestGet(ctx) {
  if (await adminCount(ctx.env.DB) > 0) return redirect(ctx, '/admin/login');
  return view(ctx);
}

export async function onRequestPost(ctx) {
  const db = ctx.env.DB;
  if (await adminCount(db) > 0) return redirect(ctx, '/admin/login');

  const f = await readForm(ctx.request);
  const username = f.str('username');
  const password = f.raw('password');
  const errors = [];
  if (textLen(username) < 3 || textLen(username) > 50) errors.push('El usuario debe tener entre 3 y 50 caracteres.');
  if (password.length < 8) errors.push('La contraseña debe tener al menos 8 caracteres.');
  if (password !== f.raw('password2')) errors.push('Las contraseñas no coinciden.');
  if (errors.length) return view(ctx, username, errors);

  const res = await db.prepare('INSERT INTO admins (username, password_hash) VALUES (?, ?)')
    .bind(username, await hashPassword(password)).run();
  const response = redirect(ctx, '/admin/equipos', ['ok', '¡Administrador creado! Empieza dando de alta las parejas.']);
  response.headers.append('Set-Cookie', await startSession(ctx, res.meta.last_row_id));
  return response;
}
