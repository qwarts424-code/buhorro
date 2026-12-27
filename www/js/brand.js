// Nombres en un solo lugar. Si cambian, cambiar también <title> en index.html.
const APP = 'Buhorro', MASCOT = 'Mango';
// Apagado a pedido: el enlace para llevar una pregunta a Claude y su recomendación en la bienvenida.
// Con true vuelven los dos.
const TO_CLAUDE = false;

// El búho, dibujado con luz desde la izquierda. mood: 'ok' | 'alert'
const owl = (mood = 'ok') => `<svg class="owl" viewBox="0 0 120 128" role="img" aria-label="${MASCOT}, el búho">
<path fill="#d97400" d="M22 14c10 1 18 6 24 12h28c6-6 14-11 24-12 1 12-1 20-5 28 9 12 13 26 11 42-3 24-20 38-44 38S19 108 16 84c-2-16 2-30 11-42-4-8-6-16-5-28z"/>
<path fill="#ffa21f" d="M22 14c10 1 18 6 24 12h28c6-6 14-11 24-12 1 12-1 20-5 28 5 7 8 14 10 21-6 34-34 52-68 50C26 106 18 96 16 84c-2-16 2-30 11-42-4-8-6-16-5-28z"/>
<path fill="#ffe3b0" d="M60 62c17 0 27 12 27 29 0 18-11 28-27 28s-27-10-27-28c0-17 10-29 27-29z"/>
<path stroke="#e58a12" stroke-width="3" d="M47 86l5 5 5-5M63 86l5 5 5-5M55 99l5 5 5-5"/>
<path fill="#b85f00" d="M17 66c10 6 15 16 14 33-10-4-16-15-14-33zM103 66c-10 6-15 16-14 33 10-4 16-15 14-33z"/>
<circle cx="41" cy="48" r="20" fill="#fff4dc"/><circle cx="79" cy="48" r="20" fill="#fff4dc"/>
<g class="eyes"><circle cx="43" cy="49" r="11" fill="#1c1630"/><circle cx="77" cy="49" r="11" fill="#1c1630"/><circle cx="39" cy="45" r="4" fill="#fff"/><circle cx="73" cy="45" r="4" fill="#fff"/></g>
${mood === 'alert' ? '<path stroke="#b85f00" stroke-width="5" d="M27 25l22 8M93 25l-22 8"/>' : ''}
<path fill="#e6261f" d="M60 54l8 8c-1 6-4 10-8 12-4-2-7-6-8-12z"/><path fill="#ff6a4d" d="M60 54l-8 8c1 6 4 10 8 12z"/>
<path stroke="#e6261f" stroke-width="5" d="M46 120v4M53 121v4M67 121v4M74 120v4"/></svg>`;
