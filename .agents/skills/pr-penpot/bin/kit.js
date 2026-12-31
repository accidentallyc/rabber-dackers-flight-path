// Small helpers for drawing in Penpot through its MCP server. See ../SKILL.md for how to load them.
// Raise VERSION with every change, so the copy stored in the Penpot file gets replaced.
const kit = (penpot, storage) => {
const VERSION = 1;
const FONT = 'gfont-inter-tight', MONO = 'gfont-jetbrains-mono';
const line = color => color ? [{ strokeColor: color, strokeWidth: 2, strokeStyle: 'solid', strokeAlignment: 'inner', strokeOpacity: 1 }] : [];
const fill = color => color ? [{ fillColor: color, fillOpacity: 1 }] : [];
const onPage = () => penpot.root.children;
const find = nameOrId => onPage().find(c => c.name === nameOrId || c.id === nameOrId);

// What is on the page. Look here first.
const list = () => onPage().map(c => ({ name: c.name, type: c.type, id: c.id, x: c.x, y: c.y, w: c.width, h: c.height }));

// A free spot under everything else, with room for a title.
const freeSpot = () => ({ x: Math.min(0, ...onPage().map(c => c.x)), y: Math.max(0, ...onPage().map(c => c.y + c.height)) + 120 });

// Draws into one board. Places are relative to the board.
const on = parent => {
  const isPage = parent === penpot.root, left = isPage ? 0 : parent.x, top = isPage ? 0 : parent.y;
  const put = (s, name, x, y) => { s.name = name; parent.appendChild(s); s.x = left + x; s.y = top + y; return s; };
  // o: fill, stroke, radius
  const rect = (name, x, y, w, h, o = {}) => {
    const s = penpot.createRectangle();
    s.resize(w, h); s.borderRadius = o.radius || 0; s.fills = fill(o.fill); s.strokes = line(o.stroke);
    return put(s, name, x, y);
  };
  const oval = (name, x, y, w, h, o = {}) => {
    const s = penpot.createEllipse();
    s.resize(w, h); s.fills = fill(o.fill); s.strokes = line(o.stroke);
    return put(s, name, x, y);
  };
  // o: size, weight ('400', '600', '700'), color, align, mono, lineHeight in px
  const text = (name, value, x, y, w, o = {}) => {
    const t = penpot.createText(value), size = o.size || 14, font = penpot.fonts.findById(o.mono ? MONO : FONT);
    font.applyToText(t, font.variants.find(v => v.fontWeight === (o.weight || '400') && v.fontStyle === 'normal'));
    t.fontSize = String(size); t.fills = fill(o.color || '#1E1E1E');
    if (o.lineHeight) t.lineHeight = String(o.lineHeight / size);
    t.growType = 'auto-height'; t.resize(w, size * 1.4);
    if (o.align) t.align = o.align;
    return put(t, name, x, y);
  };
  // body is the inside of a 24 by 24 svg, drawn with lines
  const icon = (name, body, x, y, w = 24, color = '#1E1E1E') => {
    const s = penpot.createShapeFromSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`);
    s.resize(w, w * s.height / s.width);
    return put(s, name, x, y);
  };
  return { rect, oval, text, icon };
};

const title = (name, value, x, y, w) => on(penpot.root).text('Title ' + name, value, x, y - 60, w, { size: 28, weight: '700' });

// A new, empty board with a title above it.
const board = (name, value, { x, y } = freeSpot(), w = 1440, h = 900) => {
  const b = penpot.createBoard();
  b.name = name; b.resize(w, h); b.x = x; b.y = y; b.borderRadius = 24; b.clipContent = true;
  b.fills = fill('#FFFFFF'); b.strokes = line('#1E1E1E');
  title(name, value, x, y, w);
  return b;
};
// A copy of a board, to change instead of drawing it all again.
const copy = (from, name, value, { x, y } = freeSpot()) => {
  const b = find(from).clone();
  b.name = name; b.x = x; b.y = y;
  title(name, value, x, y, b.width);
  return b;
};
// Copies some pieces of a board into another one. pick(shape, x, y) says which ones. dx and dy move them.
const take = (from, to, pick, dx = 0, dy = 0) => {
  const a = find(from), b = typeof to === 'string' ? find(to) : to;
  return a.children.filter(s => pick(s, s.x - a.x, s.y - a.y)).map(s => {
    const x = s.x - a.x + dx, y = s.y - a.y + dy, c = s.clone();
    b.appendChild(c); c.x = b.x + x; c.y = b.y + y;
    return c;
  });
};

// Every shape on the page as plain data, for save.mjs.
const KEYS = ['id', 'name', 'type', 'x', 'y', 'width', 'height', 'rotation', 'borderRadius', 'borderRadiusTopLeft', 'borderRadiusTopRight', 'borderRadiusBottomLeft', 'borderRadiusBottomRight', 'opacity', 'clipContent', 'characters', 'fontId', 'fontVariantId', 'fontSize', 'fontWeight', 'lineHeight', 'align', 'growType', 'd', 'fills', 'strokes'];
const clean = v => Array.isArray(v) ? v.map(clean)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== '').map(([k, x]) => [k, clean(x)]))
  : typeof v === 'number' ? Math.round(v * 100) / 100 : v;
const dataOf = s => {
  const o = {};
  for (const key of KEYS) {
    let v;
    try { v = s[key]; } catch { continue; } // not every kind of shape has every key
    if (v === undefined || v === null || v === '' || typeof v === 'function' || (Array.isArray(v) && !v.length)) continue;
    o[key] = clean(typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v);
  }
  if (s.children?.length) o.children = s.children.map(dataOf);
  return o;
};
const dump = () => ({ file: penpot.currentFile.name, page: penpot.currentPage.name, shapes: onPage().map(dataOf) });

storage.kit = { VERSION, list, find, freeSpot, on, board, copy, take, dump };
};
