import { requireAdmin } from '../../lib/auth.js';
import { html } from '../../lib/html.js';
import { query, readForm, redirect, textLen, toId } from '../../lib/http.js';
import { errorList, page, teamCell } from '../../lib/views.js';

const EMPTY = { id: 0, name: '', player1: '', player2: '' };

async function view(ctx, form = EMPTY, errors = []) {
  const { results: teams } = await ctx.env.DB.prepare(
    `SELECT t.*, (SELECT COUNT(*) FROM league_teams lt WHERE lt.team_id = t.id) AS leagues
     FROM teams t ORDER BY t.name COLLATE NOCASE`
  ).all();

  return page(ctx, 'Parejas', html`
    <div class="page-head">
      <div>
        <h1>Parejas</h1>
        <p>Cada equipo está formado por una pareja de jugadores.</p>
      </div>
    </div>

    <div class="grid grid-2">
      <div class="card">
        <h2>${form.id ? 'Editar pareja' : 'Nueva pareja'}</h2>
        ${errorList(errors)}
        <form method="post" action="/admin/equipos">
          <input type="hidden" name="action" value="save">
          <input type="hidden" name="id" value="${form.id}">
          <div class="field">
            <label for="player1">Jugador 1</label>
            <input type="text" id="player1" name="player1" value="${form.player1}" required maxlength="100" autofocus>
          </div>
          <div class="field">
            <label for="player2">Jugador 2</label>
            <input type="text" id="player2" name="player2" value="${form.player2}" required maxlength="100">
          </div>
          <div class="field">
            <label for="name">Nombre de la pareja <small>(opcional)</small></label>
            <input type="text" id="name" name="name" value="${form.name}" maxlength="100" placeholder="Si lo dejas vacío: Jugador 1 / Jugador 2">
          </div>
          <div class="actions">
            <button class="btn btn-primary" type="submit">${form.id ? 'Guardar cambios' : 'Añadir pareja'}</button>
            ${form.id ? html`<a class="btn btn-ghost" href="/admin/equipos">Cancelar</a>` : ''}
          </div>
        </form>
      </div>

      <div class="card">
        <h2>Parejas registradas (${teams.length})</h2>
        ${!teams.length ? html`<p class="muted">Aún no hay parejas. Añade la primera con el formulario.</p>` : html`
          <div class="table-scroll">
          <table class="table">
            <thead><tr><th>Pareja</th><th class="num">Ligas</th><th></th></tr></thead>
            <tbody>${teams.map((t) => html`
              <tr>
                <td>${teamCell(t)}</td>
                <td class="num">${t.leagues}</td>
                <td>
                  <div class="actions" style="justify-content:flex-end">
                    <a class="btn btn-sm btn-ghost" href="/admin/equipos?edit=${t.id}">Editar</a>
                    <form method="post" action="/admin/equipos" class="inline" onsubmit="return confirm('¿Eliminar esta pareja?')">
                      <input type="hidden" name="action" value="delete">
                      <input type="hidden" name="id" value="${t.id}">
                      <button class="btn btn-sm btn-danger" type="submit" ${t.leagues ? html`disabled title="Participa en una liga"` : ''}>Borrar</button>
                    </form>
                  </div>
                </td>
              </tr>`)}
            </tbody>
          </table>
          </div>`}
      </div>
    </div>`, { admin: true });
}

export async function onRequestGet(ctx) {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  const editId = toId(query(ctx, 'edit'));
  let form = EMPTY;
  if (editId) {
    const row = await ctx.env.DB.prepare('SELECT * FROM teams WHERE id = ?').bind(editId).first();
    if (row) {
      form = {
        id: row.id,
        name: row.name === `${row.player1} / ${row.player2}` ? '' : row.name,
        player1: row.player1,
        player2: row.player2,
      };
    }
  }
  return view(ctx, form);
}

export async function onRequestPost(ctx) {
  const denied = await requireAdmin(ctx);
  if (denied) return denied;

  const db = ctx.env.DB;
  const f = await readForm(ctx.request);
  const action = f.str('action');

  if (action === 'delete') {
    try {
      await db.prepare('DELETE FROM teams WHERE id = ?').bind(toId(f.str('id'))).run();
      return redirect(ctx, '/admin/equipos', ['ok', 'Pareja eliminada.']);
    } catch {
      return redirect(ctx, '/admin/equipos', ['error', 'No se puede eliminar: esta pareja participa en alguna liga. Elimina antes la liga.']);
    }
  }

  const form = { id: toId(f.str('id')), name: f.str('name'), player1: f.str('player1'), player2: f.str('player2') };
  const errors = [];
  if (!form.player1 || !form.player2) errors.push('Indica el nombre de los dos jugadores de la pareja.');
  for (const [k, label] of [['name', 'El nombre de la pareja'], ['player1', 'El jugador 1'], ['player2', 'El jugador 2']]) {
    if (textLen(form[k]) > 100) errors.push(`${label} no puede superar 100 caracteres.`);
  }
  if (errors.length) return view(ctx, form, errors);

  const name = form.name || `${form.player1} / ${form.player2}`;
  if (form.id) {
    await db.prepare('UPDATE teams SET name = ?, player1 = ?, player2 = ? WHERE id = ?')
      .bind(name, form.player1, form.player2, form.id).run();
    return redirect(ctx, '/admin/equipos', ['ok', `Pareja «${name}» actualizada.`]);
  }
  await db.prepare('INSERT INTO teams (name, player1, player2) VALUES (?, ?, ?)')
    .bind(name, form.player1, form.player2).run();
  return redirect(ctx, '/admin/equipos', ['ok', `Pareja «${name}» añadida.`]);
}
