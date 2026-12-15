function escapeHtml(text: string) {
  const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return text.replace(/[&<>"']/g, character => entities[character]);
}

export function accountEmailMessage(code: string) {
  const subject = 'Verifica tu nuevo correo de cuenta en Necto';
  const intro = 'El equipo de soporte inició un cambio de correo para tu cuenta de dueño en Necto.';
  const instructions = 'Si solicitaste este cambio, confirma el código con el equipo de Necto en tu caso de soporte. Vence en 15 minutos y solo se puede usar una vez.';
  const warning = 'Si no lo solicitaste, no compartas este código y comunícate con soporte.';
  const text = [intro, '', `Tu código: ${code}`, '', instructions, warning].join('\n');
  const html = `<!doctype html><html lang="es">
<body style="padding:24px;background:#f6f5fb;font:16px/1.5 Arial,sans-serif;color:#212121">
  <main style="max-width:480px;margin:auto;padding:24px;border-radius:16px;background:white">
    <strong style="color:#ff3f1a;font-size:24px">Necto</strong>
    <h1 style="font-size:24px;color:#190088">Verifica tu nuevo correo</h1>
    <p>${escapeHtml(intro)}</p>
    <div style="background:#efe6d3;color:#190088;text-align:center;font-size:32px;letter-spacing:6px;padding:12px">${escapeHtml(code)}</div>
    <p>${escapeHtml(instructions)}</p><p>${escapeHtml(warning)}</p>
  </main>
</body></html>`;
  return { subject, text, html };
}
