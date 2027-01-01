# Buhorro

App de finanzas personales. Un solo código web (`www/`), sin paso de compilación, para iOS y Android.

- `js/format.js`: fechas y montos (centavos enteros, formato argentino).
- `js/categories.js`: categorías de fábrica.
- `js/store.js`: guardado. En claude.ai usa datos privados por persona; fuera de ahí, `localStorage`.
- `js/brand.js`: nombre de la app, de la mascota y su dibujo. El nombre también está en `index.html` (título y encabezado).
- `img/icono.svg`: logo. `css/monedas.css`: marca de agua, generada con `tools/marca_de_agua.py`.
- `js/credits.js`: créditos en cuotas, en pesos, dólares o UVA (`uva: true`, cuota y préstamo en centésimos de UVA). Cada cuota pagada es un gasto con `credit`.
- `js/rent.js`: calculadora de alquileres (IPC, ICL o porcentaje fijo). El contrato se guarda en `cfg/alquiler`.
- `js/tools.js`: sección Herramientas (calculadora e interés compuesto; la de alquileres está en `rent.js`). El promedio del S&P 500 está en `SP500`, con su fuente: actualizarlo una vez por año.
- `js/market.js`: panel de mercado. Las listas de papeles están ahí; los precios y la variación del día (`d`, en %) salen de `data/precios.json`. Los que la persona sigue van en `cfg/mercado`.
- `js/live.js`: precios al entrar a Mercado, directo desde data912 y DolarApi, y hace cuánto son. Los horarios de cada rueda están en `MARKETS`. Si una fuente no responde quedan los precios que dejó la tarea diaria.
- `js/map.js`: mapa de los índices. S&P 500 y Dow salen de `data/indices.json` (pesos de los fondos SPY y DIA, variación de data912). Los pesos del Merval están en `MERVAL` y se actualizan a mano cada tres meses, después de la revisión de MSCI.
- `js/cards.js`: tarjetas. Una compra es un gasto con `card` y `fees`; cuenta entera en el Resumen el día de la compra y por cuota en el resumen de la tarjeta.
- `js/invest.js`: inversiones. Con código y cantidad el valor sale de `cfg/precios` (acciones, CEDEARs y bonos de data912; fondos de ArgentinaDatos), que carga la tarea diaria. El resto se carga a mano; el plazo fijo se calcula con la TNA.
- `js/goals.js`: metas de ahorro y lo que dice Mango sobre ellas.
- `js/rates.js`: conversor y cotizaciones. En claude.ai lee el documento `rates/latest`; afuera consulta DolarApi y ExchangeRate-API. UVA, ICL e IPC: documento `rates/indices` en claude.ai; afuera, API del BCRA (variables 31 y 40) y datos.gob.ar. Falta probar en la app empaquetada que esas API respondan desde el celular.
- `js/config.js`: dirección y clave pública de Supabase. Vacío: sin cuentas, guarda en el dispositivo.
- `js/motion.js`: números que cuentan y barras que crecen desde lo último que se vio. `js/glass.js`: cápsula de cristal de los menús (`.seg` y `nav`).
- `js/remote.js`: login con invitación, guardado con copia local y cambios en espera sin señal, cuenta, instalación y bienvenida. `vendor/supabase.js` es supabase-js 2.121.0.
- `js/demo.js`: ejemplo con datos inventados, armados respecto de hoy. Se abre desde "Tu cuenta" o con `#ejemplo`, sin cuenta; no lee ni escribe los datos de nadie.
- Aviso de privacidad: `#pSheet` en `index.html`. Actualizarlo (y su fecha) si la app guarda algo nuevo o se conecta con otro servicio.
- `sw.js`, `manifest.webmanifest`: instalación y uso sin señal. Al agregar un archivo a `www/`, sumarlo a la lista de `sw.js`.
- `js/answers.js`: respuestas de Mango a preguntas comunes, calculadas en el dispositivo y sin IA. Si no entiende devuelve `null`. `suggest()` elige las preguntas parecidas que se ofrecen para tocar; cada una de `QUESTIONS` tiene que tener respuesta siempre.
- `js/mango.js`: consejos y chat. Dentro de claude.ai contesta Claude; afuera contesta `answers.js` y ofrece preguntas parecidas. El enlace para llevar lo demás a claude.ai/new?q= está apagado: se prende con `TO_CLAUDE` en `js/brand.js`. Para sumar IA afuera: pasar a `use()` una función que llame a un servidor propio, que es donde va la clave.
- `js/app.js`: pantallas.

Movimiento: `{ type: gasto|ingreso, cur: ARS|USD, cat, cents, note, date: AAAA-MM-DD, at }`.
Se lee la colección entera: alcanza para unos miles de movimientos.

## Poner en línea

1. Repositorio público en GitHub (Pages gratis lo exige) con esta carpeta en la raíz, y Pages con origen GitHub Actions. `.github/workflows/sitio.yml` publica `www/` y actualiza `www/data/` de lunes a viernes 17:41 (Argentina) con `tools/precios.mjs`.
2. Proyecto en Supabase: correr `supabase/schema.sql`, apagar la confirmación por mail (el servicio de mail incluido solo le escribe al equipo del proyecto) y copiar URL y clave pública (`publishable` o `anon`, nunca `service_role`) a `js/config.js`.
3. Enlace para invitar: `https://<usuario>.github.io/<repo>/#invitacion=<código>`, con el código de `select code from private.invite;`. No guardar el código en el repositorio.

Contraseña olvidada, en el editor SQL de Supabase: `update auth.users set encrypted_password = extensions.crypt('NUEVA', extensions.gen_salt('bf')) where email = 'MAIL';`

El plan gratis de Supabase puede pausar un proyecto con poca actividad durante 7 días (se reactiva desde su panel) y no trae copias de seguridad descargables.

Borrar la cuenta: cada persona puede desde “Tu cuenta”, con su contraseña (`delete_my_account` en `supabase/schema.sql`). Borra también sus datos y no se puede deshacer.

Pendiente para las tiendas: empaquetar `www/` con Capacitor.
