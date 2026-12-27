// Categorías de fábrica. Los id se guardan en cada movimiento: no cambiarlos.
const CATS = [
  { id: 'super', type: 'gasto', name: 'Súper', d: 'M3 4h2l2.5 11h10L20 7H6M9 20h.01M16 20h.01' },
  { id: 'comida', type: 'gasto', name: 'Comer afuera', d: 'M6 3v7a2 2 0 004 0V3M8 12v9M17 21v-7h-3V8c0-3 1.500-5 3-5z' },
  { id: 'transporte', type: 'gasto', name: 'Transporte', d: 'M5 4h14v13H5zM5 11h14M8 17v3M16 17v3M8.500 14h.01M15.500 14h.01' },
  { id: 'casa', type: 'gasto', name: 'Casa', d: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z' },
  { id: 'servicios', type: 'gasto', name: 'Servicios', d: 'M13 3L5 14h6l-1 7 8-11h-6z' },
  { id: 'salud', type: 'gasto', name: 'Salud', d: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z' },
  { id: 'ropa', type: 'gasto', name: 'Ropa', d: 'M8 4L3 7l2 5 2-1v9h10v-9l2 1 2-5-5-3a4 4 0 01-8 0z' },
  { id: 'salidas', type: 'gasto', name: 'Salidas', d: 'M4 7h16v4a1.500 1.500 0 000 3v4H4v-4a1.500 1.500 0 000-3zM14 7v11' },
  { id: 'estudio', type: 'gasto', name: 'Estudio', d: 'M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14' },
  { id: 'creditos', type: 'gasto', name: 'Créditos', d: 'M3 6h18v12H3zM3 10h18M7 14h4' },
  { id: 'otros', type: 'gasto', name: 'Otros', d: 'M5 12h.01M12 12h.01M19 12h.01' },
  { id: 'sueldo', type: 'ingreso', name: 'Sueldo', d: 'M3 8h18v12H3zM9 8V4h6v4M3 13h18' },
  { id: 'extra', type: 'ingreso', name: 'Trabajo extra', d: 'M14 6a4 4 0 015-1l-3 3 1 2 2 0 2-2a4 4 0 01-6 4l-8 8-3-3 8-8a4 4 0 012-3z' },
  { id: 'regalo', type: 'ingreso', name: 'Regalo', d: 'M4 9h16v4H4zM6 13v8h12v-8M12 9v12M12 9C8 9 7 4 10 4c2 0 2 5 2 5s0-5 2-5c3 0 2 5-2 5' },
  { id: 'otrosin', type: 'ingreso', name: 'Otros', d: 'M5 12h.01M12 12h.01M19 12h.01' }
];
const TAG = 'M4 4h8l8 8-8 8-8-8zM8.500 8.500h.01';
const NONE = { name: 'Sin categoría', d: TAG };
const icon = d => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
