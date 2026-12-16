import { escapeHtml } from './registration-email';

export function buildPasswordResetEmail(code: string, minutes: number) {
  const subject = 'Tu código para restablecer la contraseña de Necto';
  const intro = 'Escribe este código en la pantalla de recuperación de tu cuenta de dueño.';
  const validity = `Puedes usarlo una sola vez durante ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}.`;
  const notice = 'No compartas este código. Si no solicitaste el cambio, ignora este mensaje. Tu contraseña seguirá igual.';
  const text = [intro, '', `Tu código: ${code}`, validity, '', notice, '', 'Necto'].join('\n');
  const html = `<!doctype html>
<html lang="es">
<body style="margin:0;background:#f6f5fb;padding:24px 12px;color:#212121;font:16px/1.5 'DM Sans',Arial,sans-serif">
  <main style="max-width:460px;margin:auto;background:white;padding:28px;border-radius:16px">
    <strong style="color:#ff3f1a;font-size:24px">Necto</strong>
    <h1 style="color:#190088;font-size:24px">Restablece tu contraseña</h1>
    <p>${escapeHtml(intro)}</p>
    <div style="padding:16px;text-align:center;background:#efe6d3;color:#190088;font-size:32px;font-weight:bold;letter-spacing:6px">${escapeHtml(code)}</div>
    <p>${escapeHtml(validity)}</p>
    <p style="font-size:14px">${escapeHtml(notice)}</p>
  </main>
</body></html>`;
  return { subject, text, html };
}
