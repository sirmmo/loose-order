// A library as a short code: the shop's seed and setup and every move, so that anyone opening it
// replays the same shelves (OpenCurator's saves are exactly that). Moves are written compactly,
// one letter and their numbers each; the whole is base64url.
//
//   o                 open the next box          p<ebook>.<row>.<at>   put a book
//   b<ebook>          a book back to the box     d<kind>.<row>.<at>    a decoration onto a shelf
//   s<row>.<at>.<to>.<toAt>  shift a slot        u<row>.<at>           a decoration back
//   r<ebook> / x<ebook>      to the back room / out of it
const n = (x) => String(x);
const book = (id) => String(id).replace(/^pg/, '');
const unbook = (s) => `pg${s}`;

export function packMoves(log) {
  return log.map((c) => {
    switch (c.type) {
      case 'open': return 'o';
      case 'put': return `p${book(c.item)}.${n(c.row)}.${n(c.at)}`;
      case 'back': return `b${book(c.item)}`;
      case 'deco': return `d${c.kind}.${n(c.row)}.${n(c.at)}`;
      case 'shift': return `s${c.row}.${c.at}.${c.to}.${c.toAt}`;
      case 'undeco': return `u${c.row}.${c.at}`;
      case 'store': return `r${book(c.item)}`;
      case 'unstore': return `x${book(c.item)}`;
      default: throw new Error(`cannot pack ${c.type}`);
    }
  }).join(',');
}

export function unpackMoves(s) {
  if (!s) return [];
  return s.split(',').map((m) => {
    const k = m[0]; const rest = m.slice(1).split('.');
    const num = (i) => { const x = Number(rest[i]); if (!Number.isInteger(x)) throw new Error(`bad move ${m}`); return x; };
    switch (k) {
      case 'o': return { type: 'open' };
      case 'p': return { type: 'put', item: unbook(rest[0]), row: num(1), at: num(2) };
      case 'b': return { type: 'back', item: unbook(rest[0]) };
      case 'd': return { type: 'deco', kind: rest[0], row: num(1), at: num(2) };
      case 's': return { type: 'shift', row: num(0), at: num(1), to: num(2), toAt: num(3) };
      case 'u': return { type: 'undeco', row: num(0), at: num(1) };
      case 'r': return { type: 'store', item: unbook(rest[0]) };
      case 'x': return { type: 'unstore', item: unbook(rest[0]) };
      default: throw new Error(`bad move ${m}`);
    }
  });
}

const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

/** A save (engine.save) as a share code. */
export function encode(save) {
  const s = save.setup;
  const head = [1, s.seed, s.collection || '', s.visitors ? 1 : 0, s.rewards ? 1 : 0].join('~');
  return b64(`${head}|${packMoves(save.log)}`);
}

/** A share code (or a link holding one after #lib=) as { setup, log }. */
export function decode(code) {
  const raw = String(code).trim().replace(/^.*#lib=/, '');
  const text = unb64(raw);
  const [head, moves = ''] = text.split('|');
  const [v, seed, collection, visitors, rewards] = head.split('~');
  if (v !== '1') throw new Error('not a library code');
  return { setup: { seed, collection: collection || null, visitors: visitors === '1', rewards: rewards === '1' }, log: unpackMoves(moves) };
}
