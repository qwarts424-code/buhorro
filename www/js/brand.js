// Nombres en un solo lugar. Si cambian, cambiar también <title> en index.html.
const APP = 'Buhorro', MASCOT = 'Mango';
// Apagado a pedido: el enlace para llevar una pregunta a Claude y su recomendación en la bienvenida.
// Con true vuelven los dos.
const TO_CLAUDE = false;

// El búho, dibujado con luz desde la izquierda. mood: 'ok' | 'alert'
const owl = (mood = 'ok') => `<svg class="owl" viewBox="0 0 120 128" role="img" aria-label="${MASCOT}, el búho">
<path fill="#5a5f67" d="M22 14c10 1 18 6 24 12h28c6-6 14-11 24-12 1 12-1 20-5 28 9 12 13 26 11 42-3 24-20 38-44 38S19 108 16 84c-2-16 2-30 11-42-4-8-6-16-5-28z"/>
<path fill="#a4a9b0" d="M22 14c10 1 18 6 24 12h28c6-6 14-11 24-12 1 12-1 20-5 28 5 7 8 14 10 21-6 34-34 52-68 50C26 106 18 96 16 84c-2-16 2-30 11-42-4-8-6-16-5-28z"/>
<path fill="#e6e8ea" d="M60 62c17 0 27 12 27 29 0 18-11 28-27 28s-27-10-27-28c0-17 10-29 27-29z"/>
<path stroke="#80858d" stroke-width="3" d="M47 86l5 5 5-5M63 86l5 5 5-5M55 99l5 5 5-5"/>
<path fill="#33363b" d="M17 66c10 6 15 16 14 33-10-4-16-15-14-33zM103 66c-10 6-15 16-14 33 10-4 16-15 14-33z"/>
<circle cx="41" cy="48" r="20" fill="#d8b25f"/><circle cx="79" cy="48" r="20" fill="#d8b25f"/>
<g class="eyes"><circle cx="43" cy="49" r="11" fill="#101113"/><circle cx="77" cy="49" r="11" fill="#101113"/><circle cx="39" cy="45" r="4" fill="#fff"/><circle cx="73" cy="45" r="4" fill="#fff"/></g>
${mood === 'alert' ? '<path stroke="#33363b" stroke-width="5" d="M27 25l22 8M93 25l-22 8"/>' : ''}
<path fill="#1b1d20" d="M60 54l8 8c-1 6-4 10-8 12-4-2-7-6-8-12z"/><path fill="#4a4e55" d="M60 54l-8 8c1 6 4 10 8 12z"/>
<path stroke="#1b1d20" stroke-width="5" d="M46 120v4M53 121v4M67 121v4M74 120v4"/></svg>`;
