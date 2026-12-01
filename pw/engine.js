// PERSPECTIVE — world engine: rendering, movement, proximity, transitions.
import * as A from './art.js';
import { buildVillage, buildInterior, doorOf, LOCATIONS, LOTS, decorTags } from './world.js';
import { store } from './store.js';
import { effective } from './research.js';
import { loadImg } from './api.js';
const { T, PAL } = A;

const SPEED = 82; // world px / s
const MOOD_ICON = { confused: '?', curious: '!', delighted: '♥', skeptical: '~', worried: '…', frustrated: '#', confident: '✓', indifferent: '·' };

export class Game {
  constructor(canvas, overlay, ui) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.ov = overlay; this.ui = ui;
    this.keys = new Set(); this.scale = 3; this.cam = { x: 0, y: 0 }; this.t = 0; this.paused = false;
    this.player = { x: 0, y: 0, dir: 0, f: 0, ft: 0, moving: false, path: null, look: { skin: '#e7b891', hair: '#2b2026', style: 'short', shirt: '#d9552f', pants: '#2f2d3a', acc: 'none', accent: '#f2c14e' } };
    this.ents = []; this.bubbles = new Map(); this.card = null; this.sceneId = null;
    this.particles = [];
    this.bindInput(); this.resize(); addEventListener('resize', () => this.resize());
  }
  get S() { return store.state; }
  get rm() { return this.S.settings.reducedMotion; }

  resize() {
    const w = innerWidth, h = innerHeight, dpr = devicePixelRatio || 1;
    this.cv.width = Math.floor(w * dpr); this.cv.height = Math.floor(h * dpr); this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
    this.dpr = dpr; this.scale = Math.max(2, Math.floor(Math.min(w / (27 * T), h / (16 * T)) * dpr)) ; this.ctx.imageSmoothingEnabled = false;
  }

  // ---------------------------------------------------------------- scenes
  effFor = (gid) => effective(gid);
  load(sceneId, at) {
    this.sceneId = sceneId; this.card = null;
    this.scene = sceneId === 'village' ? buildVillage(this.S, this.effFor) : buildInterior(sceneId, this.S, this.effFor);
    const sp = at || this.scene.spawn || { x: 25.5 * T, y: 26 * T };
    Object.assign(this.player, { x: sp.x, y: sp.y, path: null, moving: false });
    this.spawnResidents(); this.clearBubbles();
    this.S.player = { scene: sceneId, x: this.player.x, y: this.player.y, dir: this.player.dir }; store.save('player');
    this.ui.onScene(sceneId, this.scene);
    this.snapCam();
    this.prepExtras();
    this.endNudge(); this.player.idle = 0; this.buildLabels();
  }
  rebuild() { // after state changes that alter the look of the current scene
    const keepPos = { x: this.player.x, y: this.player.y }; const card = this.card;
    const ents = this.ents;
    this.scene = this.sceneId === 'village' ? buildVillage(this.S, this.effFor) : buildInterior(this.sceneId, this.S, this.effFor);
    Object.assign(this.player, keepPos);
    const old = new Map(ents.map(e => [e.id, e])); this.spawnResidents();
    this.ents.forEach(e => { const o = old.get(e.id); if (o) { e.x = o.x; e.y = o.y; e.dir = o.dir; e.mode = o.mode; e.tx = o.tx; e.ty = o.ty; e.mood = o.mood; e.home = o.mode === 'gathered' ? o.home : e.home; } });
    this.card = card; this.prepExtras(); this.buildLabels();
  }
  async prepExtras() {
    const ex = this.scene.extra || {};
    this.pinImgs = []; this.oldImg = null;
    if (ex.pinboard) { for (const d of this.S.designs.slice(-4)) this.pinImgs.push(await loadImg(d.thumb)); }
    if (ex.oldFrame && this.S.baselineDesignId) { const d = store.design(this.S.baselineDesignId); if (d) this.oldImg = await loadImg(d.thumb); }
  }
  spawnResidents() {
    this.ents = [];
    const spots = this.scene.residentSpots || {};
    for (const [gid, list] of Object.entries(spots)) {
      const g = store.group(gid); if (!g) continue;
      const tags = decorTags(effective(gid).all);
      store.residentsOf(gid).forEach((r, i) => {
        const s = list[i % list.length]; const x = s[0] * T + (i >= list.length ? 12 : 0), y = s[1] * T;
        const look = A.lookFromSeed(r.seed, { palette: r.palette });
        this.ents.push({ id: r.id, kind: 'resident', gid, name: r.name, look, fr: A.charFrames(look), x, y, home: { x, y }, dir: 0, f: 0, ft: Math.random(), mode: 'idle', wait: 1 + Math.random() * 3, mood: null, pace: tags.has('pace'), cautious: tags.has('blinds') });
      });
    }
    for (const n of this.scene.npcs || []) {
      if (n.id === 'wren') { const look = { skin: '#e7b891', hair: '#c9c4bd', style: 'bun', shirt: '#5c7a52', pants: '#3a3f52', acc: 'glasses', accent: '#f2c14e' };
        this.ents.push({ id: 'wren', kind: 'mentor', name: 'Wren', look, fr: A.charFrames(look), x: n.at[0] * T, y: n.at[1] * T, home: { x: n.at[0] * T, y: n.at[1] * T }, dir: 0, f: 0, ft: 0, mode: 'still', wait: 9e9 }); }
    }
  }
  residentEnts(gid) { return this.ents.filter(e => e.kind === 'resident' && (!gid || e.gid === gid)); }

  async transition(fn) {
    const fade = document.getElementById('fade');
    if (!this.rm) { fade.classList.add('on'); await wait(260); }
    fn();
    if (!this.rm) { await wait(60); fade.classList.remove('on'); }
  }
  enter(loc) {
    if (LOCATIONS[loc]?.outdoor) return this.transition(() => this.load('village', doorOf(loc)));
    this.ui.sfx?.('door');
    return this.transition(() => this.load(loc));
  }
  exitToVillage() { const loc = this.sceneId; return this.transition(() => { this.load('village', doorOf(loc)); this.player.dir = 0; }); }
  travel(loc) { if (loc === this.sceneId) return; if (LOCATIONS[loc]?.outdoor || loc === 'village') return this.transition(() => this.load('village', loc === 'village' ? null : doorOf(loc))); return this.enter(loc); }

  // ---------------------------------------------------------------- input
  bindInput() {
    addEventListener('keydown', e => {
      if (this.ui.capturing(e)) return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) { this.keys.add(k); this.player.path = null; e.preventDefault(); }
      if (k === 'enter') { if (this.ui.promptAction('primary')) e.preventDefault(); }
      if (k === 'c') this.ui.promptAction('compare');
      if (k === 'u') this.ui.promptAction('update');
    });
    addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());
    this.cv.addEventListener('pointerdown', e => {
      if (this.paused) return;
      const w = this.toWorld(e.clientX, e.clientY);
      const ent = this.hitEntity(w.x, w.y);
      if (ent) { this.walkTo(ent.x, ent.y + 10, () => this.ui.clickEntity(ent)); return; }
      const z = (this.scene.interact || []).find(z => Math.hypot(z.x - w.x, z.y - 8 - w.y) < 20);
      if (z) { this.walkTo(z.x, z.y, () => this.ui.interact(z)); return; }
      this.walkTo(w.x, w.y);
    });
    // drag a design from the inventory onto a resident or the room
    this.cv.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('text/design')) { e.preventDefault(); const w = this.toWorld(e.clientX, e.clientY); this.dropHover = this.hitEntity(w.x, w.y, 26); } });
    this.cv.addEventListener('dragleave', () => this.dropHover = null);
    this.cv.addEventListener('drop', e => {
      const id = e.dataTransfer.getData('text/design'); if (!id) return; e.preventDefault(); this.dropHover = null;
      const w = this.toWorld(e.clientX, e.clientY); const ent = this.hitEntity(w.x, w.y, 26);
      this.ui.dropDesign(id, ent, w);
    });
  }
  toWorld(cx, cy) { return { x: this.cam.x + cx * this.dpr / this.scale, y: this.cam.y + cy * this.dpr / this.scale }; }
  toScreen(x, y) { return { x: (x - this.cam.x) * this.scale / this.dpr, y: (y - this.cam.y) * this.scale / this.dpr }; }
  hitEntity(x, y, r = 14) { let best = null, bd = r; for (const e of this.ents) { const d = Math.hypot(e.x - x, e.y - 10 - y); if (d < bd) { bd = d; best = e; } } return best; }

  // ---------------------------------------------------------------- movement
  solidAt(px, py) { const s = this.scene; const tx = Math.floor(px / T), ty = Math.floor(py / T); if (tx < 0 || ty < 0 || tx >= s.w || ty >= s.h) return true; return !!s.solid[ty * s.w + tx]; }
  blocked(x, y) { return this.solidAt(x - 4, y - 3) || this.solidAt(x + 4, y - 3) || this.solidAt(x - 4, y + 1) || this.solidAt(x + 4, y + 1); }
  walkTo(x, y, then) {
    const s = this.scene; const st = [Math.floor(this.player.x / T), Math.floor(this.player.y / T)];
    let goal = [Math.floor(x / T), Math.floor(y / T)];
    const free = (a, b) => a >= 0 && b >= 0 && a < s.w && b < s.h && !s.solid[b * s.w + a];
    if (!free(...goal)) { let best = null, bd = 1e9; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const a = goal[0] + dx, b = goal[1] + dy; if (free(a, b)) { const d = Math.hypot(a * T + 8 - x, b * T + 8 - y); if (d < bd) { bd = d; best = [a, b]; } } } if (!best) return; goal = best; }
    const path = astar(s, st, goal); if (!path) return;
    this.player.path = path.map(([a, b]) => ({ x: a * T + 8, y: b * T + 10 })); this.player.onArrive = then || null;
    if (path.length <= 1 && then) { this.player.path = null; then(); }
  }

  update(dt) {
    this.t += dt; const p = this.player;
    let vx = 0, vy = 0;
    if (!this.paused) {
      const k = this.keys;
      if (k.has('arrowleft') || k.has('a')) vx -= 1; if (k.has('arrowright') || k.has('d')) vx += 1;
      if (k.has('arrowup') || k.has('w')) vy -= 1; if (k.has('arrowdown') || k.has('s')) vy += 1;
      if (!vx && !vy && p.path) {
        const n = p.path[0]; const dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy);
        if (d < 2) { p.path.shift(); if (!p.path.length) { p.path = null; const f = p.onArrive; p.onArrive = null; f && f(); } }
        else { vx = dx / d; vy = dy / d; }
      }
    }
    p.moving = !!(vx || vy);
    if (p.moving) {
      const l = Math.hypot(vx, vy); vx /= l; vy /= l; const sp = SPEED * dt;
      if (Math.abs(vx) > Math.abs(vy)) p.dir = vx < 0 ? 1 : 2; else p.dir = vy < 0 ? 3 : 0;
      const nx = p.x + vx * sp; if (!this.blocked(nx, p.y)) p.x = nx; else if (p.path) p.x = nx; // path tiles are free; tolerate corners
      const ny = p.y + vy * sp; if (!this.blocked(p.x, ny)) p.y = ny; else if (p.path) p.y = ny;
      p.ft += dt * 7; p.f = Math.floor(p.ft) % 4;
    } else { p.f = 0; }
    // exits
    if (this.sceneId !== 'village' && p.y > (this.scene.h - 1) * T + 2 && !this._exiting) { this._exiting = true; this.exitToVillage().then(() => this._exiting = false); }
    // residents
    for (const e of this.ents) this.updateEnt(e, dt);
    // particles
    this.particles = this.particles.filter(q => (q.life -= dt) > 0); this.particles.forEach(q => { q.x += q.vx * dt; q.y += q.vy * dt; });
    if (this.sceneId === 'village' && Math.random() < dt * 2.2) { const ch = this.scene.props.find(q => q.chimney); if (ch) this.particles.push({ x: ch.chimney.x + 4, y: ch.chimney.y, vx: 3 + Math.random() * 3, vy: -9, life: 2.6, max: 2.6, r: 2 }); }
    this.updateNudge(dt);
    this.updateCam(dt);
    this.ui.tick(dt);
  }
  updateEnt(e, dt) {
    if (e.mode === 'still') { e.f = 0; return; }
    if (e.mode === 'walk' || e.mode === 'gather') {
      const dx = e.tx - e.x, dy = e.ty - e.y, d = Math.hypot(dx, dy); const sp = (e.mode === 'gather' ? 60 : (e.pace ? 46 : 22)) * dt;
      if (d < 1.5) { e.x = e.tx; e.y = e.ty; e.f = 0; if (e.mode === 'gather') { e.mode = 'gathered'; e.dir = e.faceDir ?? 0; e.done && e.done(); } else { e.mode = 'idle'; e.wait = (e.pace ? 0.6 : 2) + Math.random() * (e.pace ? 1.5 : 5); } return; }
      e.x += dx / d * Math.min(sp, d); e.y += dy / d * Math.min(sp, d);
      e.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0); e.ft += dt * (e.mode === 'gather' ? 8 : 5); e.f = Math.floor(e.ft) % 4; return;
    }
    if (e.mode === 'gathered') { e.f = 0; return; }
    e.f = 0; e.wait -= dt;
    if (e.wait <= 0 && !this.bubbles.has(e.id)) {
      const R = e.pace ? 30 : 12; let tries = 6;
      while (tries--) { const tx = e.home.x + (Math.random() * 2 - 1) * R, ty = e.home.y + (Math.random() * 2 - 1) * R * 0.6; if (!this.blocked(tx, ty)) { e.tx = tx; e.ty = ty; e.mode = 'walk'; break; } }
      if (e.mode !== 'walk') e.wait = 2;
      if (Math.random() < 0.3) e.dir = Math.floor(Math.random() * 4);
    }
  }
  // Residents walk to a semicircle around the design.
  gather(gid, designThumb) {
    const g = this.scene.gather?.[gid]; const ents = this.residentEnts(gid); if (!g || !ents.length) return Promise.resolve();
    if (g.table && designThumb) loadImg(designThumb).then(img => this.card = { img: A.designCard(img, 18, 26), x: g.table.x + 6, y: g.table.y - 24 });
    else if (designThumb) loadImg(designThumb).then(img => this.card = { img: A.designCard(img, 18, 26), x: g.x - 11, y: g.y - 46, easel: true });
    const n = ents.length; const promises = ents.map((e, i) => new Promise(res => {
      const ang = Math.PI * (0.15 + 0.7 * (n === 1 ? 0.5 : i / (n - 1)));
      const tx = g.x + Math.cos(ang) * 30 - 0, ty = g.y + Math.sin(ang) * 14 + 4;
      e.faceDir = 3; e.home = { x: tx, y: ty };
      if (this.rm) { e.x = tx; e.y = ty; e.mode = 'gathered'; e.dir = 3; return res(); }
      e.tx = tx; e.ty = ty; e.mode = 'gather'; e.done = res;
    }));
    return Promise.race([Promise.all(promises), wait(2600)]);
  }
  release(gid) { this.residentEnts(gid).forEach(e => { if (e.mode === 'gathered' || e.mode === 'gather') { e.mode = 'idle'; e.wait = 3 + Math.random() * 4; } }); }

  // ---------------------------------------------------------------- bubbles (DOM, crisp text)
  say(id, text, opts = {}) {
    let b = this.bubbles.get(id);
    if (!b) { b = { el: document.createElement('div') }; b.el.className = 'bubble'; this.ov.appendChild(b.el); this.bubbles.set(id, b);
      b.el.addEventListener('click', () => { const ent = this.ents.find(x => x.id === id); if (ent) this.ui.clickEntity(ent, true); }); }
    b.el.className = 'bubble' + (opts.thinking ? ' thinking' : '') + (opts.mood ? ' m-' + opts.mood : '') + (opts.small ? ' small' : '');
    const who = (this.ents.find(x => x.id === id)?.name || '').replace(/[<&]/g, '');
    b.el.innerHTML = opts.thinking ? (text ? `<b class="who">${who}</b><span class="txt">${String(text).replace(/[<&]/g, '')}</span>` : '') + '<span class="dots"><i></i><i></i><i></i></span>' : `<b class="who">${who}</b><span class="txt"></span>${opts.mood ? `<span class="mood">${opts.mood}</span>` : ''}`;
    if (!opts.thinking) { const t = b.el.querySelector('.txt'); if (this.rm || opts.instant) t.textContent = text; else typeText(t, text, 14); }
    const ent = this.ents.find(x => x.id === id); if (ent && opts.mood) ent.mood = opts.mood;
    b.until = opts.ttl ? this.t + opts.ttl : Infinity; requestAnimationFrame(() => b.el.classList.add('in'));
  }
  unsay(id) { const b = this.bubbles.get(id); if (b) { b.el.remove(); this.bubbles.delete(id); } }
  clearBubbles() { for (const id of [...this.bubbles.keys()]) this.unsay(id); this.ents.forEach(e => e.mood = null); }
  syncBubbles() {
    for (const [id, b] of this.bubbles) {
      const ent = id === 'player' ? this.player : this.ents.find(x => x.id === id);
      if (!ent || this.t > b.until) { this.unsay(id); continue; }
      const s = this.toScreen(ent.x, ent.y - 25); b.sx = s.x; b.sy = s.y - (id === 'player' ? 0 : 40);
    }
    // keep bubbles from covering each other: place left-to-right, lifting any that would overlap
    const placed = [];
    for (const b of [...this.bubbles.values()].sort((a, c) => a.sx - c.sx)) {
      const w = b.el.offsetWidth, h = b.el.offsetHeight; let y = b.sy;
      let x = Math.max(w / 2 + 8, Math.min(innerWidth - w / 2 - 8, b.sx));
      for (let guard = 0; guard < 8; guard++) {
        const hit = placed.find(r => Math.abs(r.x - x) < (r.w + w) / 2 + 4 && y > r.y - r.h - 4 && y - h < r.y + 4);
        if (!hit) break; y = hit.y - hit.h - 8;
      }
      placed.push({ x, y, w, h }); b.el.classList.toggle('lifted', y < b.sy - 2);
      b.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
    }
  }

  // ---------------------------------------------------------------- camera & render
  snapCam() { const c = this.camTarget(); this.cam.x = c.x; this.cam.y = c.y; }
  camTarget() {
    const vw = this.cv.width / this.scale, vh = this.cv.height / this.scale; const s = this.scene;
    let x = this.player.x - vw / 2, y = this.player.y - vh / 2 - 8;
    const W = s.w * T, H = s.h * T;
    x = W < vw ? (W - vw) / 2 : Math.max(0, Math.min(W - vw, x)); y = H < vh ? (H - vh) / 2 : Math.max(0, Math.min(H - vh, y));
    return { x, y };
  }
  updateCam(dt) { const c = this.camTarget(); const k = this.rm ? 1 : 1 - Math.pow(0.0008, dt); this.cam.x += (c.x - this.cam.x) * k; this.cam.y += (c.y - this.cam.y) * k; }

  render() {
    const x = this.ctx, s = this.scene, sc = this.scale; if (!s) return;
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = this.sceneId === 'village' ? '#2f4a2c' : '#17121b'; x.fillRect(0, 0, this.cv.width, this.cv.height);
    const cx = Math.round(this.cam.x * sc) / sc, cy = Math.round(this.cam.y * sc) / sc;
    x.setTransform(sc, 0, 0, sc, -cx * sc, -cy * sc); x.imageSmoothingEnabled = false;
    x.drawImage(s.ground, 0, 0);
    if (this.sceneId === 'village') this.drawWater(x);
    if (this.sceneId === 'studio' && this.pinImgs?.length) { const pb = s.extra.pinboard; this.pinImgs.forEach((im, i) => { const w = 10, h = 14; const X = pb.x + 4 + i * 13, Y = pb.y + 6 + (i % 2) * 3; x.fillStyle = PAL.cream; x.fillRect(X - 1, Y - 1, w + 2, h + 2); x.drawImage(im, X, Y, w, h); x.fillStyle = PAL.f1; x.fillRect(X + 4, Y - 2, 2, 2); }); }
    if (this.oldImg && s.extra.oldFrame) { const o = s.extra.oldFrame; x.fillStyle = PAL.k1; x.fillRect(o.x - 2, o.y - 2, 22, 30); x.fillStyle = PAL.cream; x.fillRect(o.x - 1, o.y - 1, 20, 28); x.globalAlpha = 0.85; x.drawImage(this.oldImg, o.x, o.y, 18, 26); x.globalAlpha = 1; x.fillStyle = PAL.ink; x.fillRect(o.x + 6, o.y + 28, 6, 2); }
    if (this.nudge) this.drawNudge(x);
    // y-sorted drawables
    const list = [];
    for (const p of s.props) list.push({ y: p.baseY, draw: () => x.drawImage(p.img, Math.round(p.x), Math.round(p.y)) });
    if (this.card) list.push({ y: this.card.y + 40, draw: () => x.drawImage(this.card.img, Math.round(this.card.x), Math.round(this.card.y)) });
    for (const e of this.ents) list.push({ y: e.y, draw: () => this.drawEnt(x, e) });
    list.push({ y: this.player.y, draw: () => this.drawPlayer(x) });
    list.sort((a, b) => a.y - b.y).forEach(d => d.draw());
    // overlays
    for (const q of this.particles) { x.globalAlpha = Math.max(0, q.life / q.max) * 0.7; x.fillStyle = '#e9e4dc'; const r = q.r + (1 - q.life / q.max) * 3; x.fillRect(Math.round(q.x - r / 2), Math.round(q.y - r / 2), Math.round(r), Math.round(r)); }
    x.globalAlpha = 1;
    const beacon = s.props.find(p => p.beacon); if (beacon && Math.sin(this.t * 3) > 0) { x.fillStyle = '#ff8a6a'; x.fillRect(beacon.beacon.x - 2, beacon.beacon.y - 1, 4, 3); }
    // prompt highlight ring under target
    const tg = this.ui.promptTarget; if (tg) { x.strokeStyle = 'rgba(255,240,200,0.8)'; x.lineWidth = 1; const r = 9 + Math.sin(this.t * 5) * 1; x.beginPath(); x.ellipse(Math.round(tg.x), Math.round(tg.y + 1), r, r * 0.45, 0, 0, Math.PI * 2); x.stroke(); }
    if (this.dropHover) { x.strokeStyle = '#ffd98a'; x.lineWidth = 2; x.beginPath(); x.ellipse(this.dropHover.x, this.dropHover.y, 12, 5, 0, 0, Math.PI * 2); x.stroke(); }
    // gentle light for interiors
    if (this.sceneId !== 'village') { x.setTransform(1, 0, 0, 1, 0, 0); const g = x.createRadialGradient(this.cv.width / 2, this.cv.height * 0.45, this.cv.height * 0.2, this.cv.width / 2, this.cv.height / 2, this.cv.width * 0.75); g.addColorStop(0, 'rgba(255,220,160,0)'); g.addColorStop(1, 'rgba(20,10,20,0.45)'); x.fillStyle = g; x.fillRect(0, 0, this.cv.width, this.cv.height); }
    else this.drawAtmosphere(x, cx, cy, sc);
    if (this.raining()) this.drawRain(x);
    this.syncBubbles(); this.syncLabels(); this.ui.syncPrompt();
  }
  // Low trust shows as rain over the whole screen: in a house whose group has it,
  // and in the village when it's set for the whole world or for the plaza.
  raining() {
    if (this.t - (this._rainAt || -9) < 0.5) return this._rain; this._rainAt = this.t;
    const gid = this.sceneId === 'village' ? 'g_plaza' : this.scene?.group?.id;
    let on = false; try { on = !!gid && (this.effFor(gid).all || []).some(c => c.axis === 'trust' && c.value === 'low'); } catch (e) {}
    return (this._rain = on);
  }
  drawRain(x) {
    const W = this.cv.width, H = this.cv.height, sc = this.scale; x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = 'rgba(40,52,78,0.20)'; x.fillRect(0, 0, W, H);
    if (!this.drops || this.drops.length !== 140) this.drops = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), v: 0.8 + Math.random() * 0.5, l: 6 + Math.random() * 6 }));
    const t = this.rm ? 0 : this.t; x.fillStyle = 'rgba(205,222,240,0.55)';
    for (const d of this.drops) { const len = d.l * sc * 0.5, X = ((d.x * W - t * 60 * d.v * sc * 0.5) % W + W) % W, Y = (d.y * H + t * 420 * d.v) % (H + len) - len;
      for (let i = 0; i < len; i += sc) x.fillRect(Math.round(X - i * 0.25), Math.round(Y + i), Math.max(1, sc * 0.5), sc); }
    if (!this.rm) { x.fillStyle = 'rgba(220,232,245,0.5)'; for (let i = 0; i < 18; i++) { const ph = (this.t * 1.7 + i * 0.37) % 1, X = ((i * 997) % 1000) / 1000 * W, Y = ((i * 613) % 1000) / 1000 * H; const r = ph * 4 * sc; x.fillRect(Math.round(X - r), Math.round(Y), Math.round(r * 2), Math.max(1, sc * 0.5)); } }
  }
  // Village light: warm lamp pools, drifting petals, a golden-hour grade and a soft vignette.
  drawAtmosphere(x, cx, cy, sc) {
    const s = this.scene, W = this.cv.width, H = this.cv.height;
    x.setTransform(sc, 0, 0, sc, -cx * sc, -cy * sc);
    x.globalCompositeOperation = 'lighter';
    for (const p of s.props) if (p.lamp) { const lx = p.x + 5, ly = p.y + 5, a = 0.13 + (this.rm ? 0 : Math.sin(this.t * 2 + p.x) * 0.02);
      const g = x.createRadialGradient(lx, ly, 1, lx, ly + 10, 30); g.addColorStop(0, `rgba(255,200,110,${a})`); g.addColorStop(1, 'rgba(255,200,110,0)'); x.fillStyle = g; x.fillRect(lx - 32, ly - 24, 64, 66); }
    x.globalCompositeOperation = 'source-over';
    if (!this.rm) { // petals drift across the view
      if (!this.petals) this.petals = Array.from({ length: 14 }, (_, i) => ({ x: Math.random(), y: Math.random(), v: 0.6 + Math.random() * 0.8, ph: i * 1.7, c: i % 3 ? '#f2b8c6' : '#fbe3a6' }));
      const vw = W / sc, vh = H / sc;
      for (const q of this.petals) { const X = cx + ((q.x * vw + this.t * 9 * q.v) % (vw + 20)) - 10, Y = cy + ((q.y * vh + this.t * 5 * q.v + Math.sin(this.t * 1.3 + q.ph) * 6) % (vh + 20)) - 10;
        x.fillStyle = q.c; x.fillRect(Math.round(X), Math.round(Y), Math.sin(this.t * 3 + q.ph) > 0 ? 2 : 1, 1); }
    }
    x.setTransform(1, 0, 0, 1, 0, 0);
    if (!this._grade || this._grade.w !== W || this._grade.h !== H) { // cache the screen-space grade
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
      const lin = g.createLinearGradient(0, 0, W, H); lin.addColorStop(0, 'rgba(255,214,150,0.10)'); lin.addColorStop(0.55, 'rgba(255,214,150,0.02)'); lin.addColorStop(1, 'rgba(60,40,90,0.10)'); g.fillStyle = lin; g.fillRect(0, 0, W, H);
      const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78); v.addColorStop(0, 'rgba(25,18,30,0)'); v.addColorStop(1, 'rgba(25,18,30,0.34)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
      this._grade = { w: W, h: H, c };
    }
    x.drawImage(this._grade.c, 0, 0);
  }
  drawWater(x) {
    const t = this.t; x.fillStyle = PAL.w3;
    for (let i = 0; i < 9; i++) { const X = 44 * T + ((i * 37 + t * 6) % (5 * T)), Y = 26 * T + ((i * 23) % (5 * T)); if (Math.sin(t * 2 + i) > 0.2) x.fillRect(Math.round(X), Math.round(Y), 3, 1); }
    // fountain water
    const fx = 24 * T, fy = 16.2 * T; for (let i = 0; i < 6; i++) { const a = (t * 2 + i) % 1; x.fillStyle = 'rgba(195,228,230,' + (1 - a) + ')'; x.fillRect(fx + 30 + Math.sin(i * 2) * (4 + a * 10), fy + 6 + a * 18, 2, 2); }
    x.fillStyle = PAL.w2; for (let i = 0; i < 4; i++) if (Math.sin(t * 3 + i * 1.7) > 0) x.fillRect(fx + 12 + i * 11, fy + 26 + (i % 2) * 5, 5, 1);
  }
  drawShadow(x, X, Y) { x.fillStyle = 'rgba(20,20,10,0.25)'; x.fillRect(Math.round(X - 5), Math.round(Y - 1), 10, 2); x.fillRect(Math.round(X - 4), Math.round(Y - 2), 8, 4); }
  drawEnt(x, e) {
    this.drawShadow(x, e.x, e.y);
    const pose = e.cautious && e.mode !== 'walk' && e.mode !== 'gather' && e.dir === 0 ? e.fr.cross[0][0] : e.fr.walk[e.dir][e.f];
    x.drawImage(pose, Math.round(e.x - 8), Math.round(e.y - 23));
  }
  drawIcon(x, X, Y, ch, anim) {
    const bob = anim ? Math.round(Math.sin(this.t * 6)) : 0; X = Math.round(X); Y = Math.round(Y) + bob;
    x.fillStyle = PAL.ink; x.fillRect(X - 5, Y - 6, 10, 9); x.fillStyle = PAL.cream; x.fillRect(X - 4, Y - 5, 8, 7); x.fillStyle = PAL.ink; x.fillRect(X - 1, Y + 3, 2, 2);
    x.fillStyle = PAL.ink; x.font = '7px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, X, Y - 1);
  }
  drawPlayer(x) {
    const p = this.player; this.drawShadow(x, p.x, p.y);
    const fr = A.charFrames(p.look); const carrying = this.S.selected.length > 0;
    let f = p.f, ox = 0, oy = 0;
    if (this.nudge && !p.moving && !this.rm) { // step in place toward the suggested way, with a little lean
      f = Math.floor(this.t * 6) % 4; const lean = Math.max(0, Math.sin(this.t * 3)) * 2;
      ox = p.dir === 1 ? -lean : p.dir === 2 ? lean : 0; oy = p.dir === 3 ? -lean : p.dir === 0 ? lean : 0;
    }
    x.drawImage((carrying ? fr.carry : fr.walk)[p.dir][f], Math.round(p.x - 8 + ox), Math.round(p.y - 23 + oy));
    if (carrying) { const ims = this.ui.selectedThumbs(); ims.slice(0, 2).forEach((im, i) => { if (!im) return; const X = Math.round(p.x - 6 + i * 4), Y = Math.round(p.y - 37 - i * 2 + (p.moving ? (p.f % 2) : 0)); x.fillStyle = PAL.ink; x.fillRect(X - 1, Y - 1, 12, 15); x.fillStyle = PAL.cream; x.fillRect(X, Y, 10, 13); x.drawImage(im, X + 1, Y + 1, 8, 11); }); }
  }
  // ---------------------------------------------------------------- world labels: signboards + name tags
  buildLabels() {
    (this.labels || []).forEach(l => l.el.remove()); this.labels = [];
    const mk = (cls, wx, wy, extra = {}) => { const el = document.createElement('div'); el.className = cls; this.ov.appendChild(el); const l = { el, wx, wy, ...extra }; this.labels.push(l); return l; };
    if (this.sceneId === 'village') {
      const eave = loc => loc.startsWith('lot') ? LOTS[+loc.slice(3)].y * T : LOCATIONS[loc].y * T; // where roof meets wall
      const signs = [...this.scene.props.filter(p => p.building).map(p => ({ loc: p.building, wx: p.x + p.img.width / 2, wy: eave(p.building) + 10 })),
        { loc: 'plaza', wx: (LOCATIONS.plaza.x + LOCATIONS.plaza.w / 2) * T, wy: LOCATIONS.plaza.y * T + 14 }];
      for (const sg of signs) {
        const info = signFor(sg.loc); if (!info) continue;
        const l = mk('sign ' + info.cls, sg.wx, sg.wy, { sign: true });
        l.el.innerHTML = `<b>${esc(info.title)}</b>${info.sub ? `<span>${esc(info.sub)}</span>` : ''}`;
        l.el.title = 'Go to ' + (info.sub || info.title);
        l.el.addEventListener('click', () => { if (!this.paused) this.travel(sg.loc); });
      }
    }
    for (const e of this.ents) mk('nametag ' + e.kind, e.x, e.y, { ent: e });
    this.syncLabels(true);
  }
  syncLabels(force) {
    for (const l of this.labels || []) {
      if (l.ent) {
        const e = l.ent; const r = e.kind === 'resident' ? store.resident(e.id) : null;
        const sig = [e.thinking, r?.name].join('|');
        if (force || sig !== l.sig) { l.sig = sig; l.el.innerHTML = tagHtml(e, r); }
        l.wx = e.x; l.wy = e.y - 24;
      }
      const sc = this.toScreen(l.wx, l.wy); l.sx = sc.x; l.sy = sc.y;
      if (l.ent) { const hide = this.bubbles.has(l.ent.id); if (hide !== l.hidden) { l.hidden = hide; l.el.style.display = hide ? 'none' : ''; } }
      if (!l.ent) l.el.style.transform = `translate(${Math.round(sc.x)}px, ${Math.round(sc.y)}px) translate(-50%, -100%)`;
    }
    // name tags: lift any that would overlap a neighbour
    const placed = [];
    for (const l of (this.labels || []).filter(l => l.ent && !l.hidden).sort((a, b) => b.sy - a.sy)) {
      const w = l.el.offsetWidth, h = l.el.offsetHeight; let y = l.sy;
      for (let g = 0; g < 6; g++) { const hit = placed.find(r => Math.abs(r.x - l.sx) < (r.w + w) / 2 + 2 && y > r.y - r.h - 2 && y - h < r.y + 2); if (!hit) break; y = hit.y - hit.h - 3; }
      placed.push({ x: l.sx, y, w, h });
      l.el.style.transform = `translate(${Math.round(l.sx)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
    }
    if (this.nudge?.el) { const p = this.player; const sc = this.toScreen(p.x, p.y - (this.S.selected.length ? 40 : 26)); this.nudge.el.style.transform = `translate(${Math.round(sc.x)}px, ${Math.round(sc.y)}px) translate(-50%, -100%)`; }
  }

  // ---------------------------------------------------------------- idle nudge: show the player where to go
  updateNudge(dt) {
    const p = this.player;
    const busy = this.paused || this.ui.modalOpen > 0 || this.ui.busy || p.path || document.hidden || this.bubbles.size > 0;
    if (p.moving || busy) { p.idle = 0; if (this.nudge) this.endNudge(); return; }
    p.idle = (p.idle || 0) + dt;
    if (!this.nudge && p.idle > (this.nudgeCount ? 8 : 1.8)) this.startNudge();
  }
  startNudge() {
    const t = this.ui.nudgeTarget?.(); if (!t) { this.player.idle = -6; return; }
    const s = this.scene, p = this.player; const st = [Math.floor(p.x / T), Math.floor(p.y / T)];
    let goal = [Math.floor(t.x / T), Math.floor(t.y / T)];
    const free = (a, b) => a >= 0 && b >= 0 && a < s.w && b < s.h && !s.solid[b * s.w + a];
    if (!free(...goal)) { outer: for (let r = 1; r < 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (free(goal[0] + dx, goal[1] + dy)) { goal = [goal[0] + dx, goal[1] + dy]; break outer; } }
    const path = astar(s, st, goal);
    if (!path || path.length < 2) { this.player.idle = -6; return; }
    const pts = path.map(([a, b]) => ({ x: a * T + 8, y: b * T + 10 }));
    const dx = path[0][0] - st[0], dy = path[0][1] - st[1];
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0);
    p.dir = dir;
    const el = document.createElement('div'); el.className = 'nudge'; // one quiet line, no key cap
    el.innerHTML = `<span class="nl">${esc(t.label)}</span>`;
    this.ov.appendChild(el); requestAnimationFrame(() => el.classList.add('in'));
    this.nudge = { pts: pts.slice(0, 14), end: pts[pts.length - 1], full: pts.length, el };
    this.nudgeCount = (this.nudgeCount || 0) + 1;
  }
  endNudge() { if (this.nudge) { this.nudge.el.remove(); this.nudge = null; } }
  drawNudge(x) {
    const n = this.nudge; const pts = n.pts;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[i + 1] || n.end; const dx = Math.sign(Math.round(b.x - a.x)), dy = Math.sign(Math.round(b.y - a.y));
      const pulse = this.rm ? 0.8 : 0.25 + 0.75 * Math.max(0, Math.sin(this.t * 5 - i * 0.55));
      x.globalAlpha = pulse * (1 - i / (pts.length + 4)); x.fillStyle = '#fff4d6';
      const X = Math.round(a.x), Y = Math.round(a.y - 4);
      if (dx || dy) for (let k = -2; k <= 2; k++) { const off = 2 - Math.abs(k); // chevron
        if (dy) x.fillRect(X + k, Y + (dy < 0 ? off : -off) * 1, 1, 2); else x.fillRect(X + (dx < 0 ? off : -off), Y + k, 2, 1); }
    }
    x.globalAlpha = 1;
    if (n.full <= 14) { const e = n.end; const bob = this.rm ? 0 : Math.round(Math.sin(this.t * 4) * 1.5);
      x.fillStyle = '#fff4d6'; x.fillRect(Math.round(e.x) - 2, Math.round(e.y) - 14 + bob, 5, 5); x.fillRect(Math.round(e.x) - 1, Math.round(e.y) - 9 + bob, 3, 2); x.fillRect(Math.round(e.x), Math.round(e.y) - 7 + bob, 1, 2); }
  }
  start() { let last = performance.now(); const loop = now => { const dt = Math.min(0.05, (now - last) / 1000); last = now; this.update(dt); this.render(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
}

function astar(s, a, b) {
  const W = s.w, H = s.h, key = (x, y) => y * W + x; const open = [[a[0], a[1]]]; const g = new Map([[key(...a), 0]]); const from = new Map(); const closed = new Set();
  const h = (x, y) => Math.abs(x - b[0]) + Math.abs(y - b[1]); let guard = 0;
  while (open.length && guard++ < 6000) {
    open.sort((p, q) => (g.get(key(...p)) + h(...p)) - (g.get(key(...q)) + h(...q))); const [x, y] = open.shift(); const k = key(x, y);
    if (x === b[0] && y === b[1]) { const path = [[x, y]]; let c = k; while (from.has(c)) { c = from.get(c); path.unshift([c % W, Math.floor(c / W)]); } return path.slice(1); }
    closed.add(k);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H || s.solid[key(nx, ny)]) continue; const nk = key(nx, ny); if (closed.has(nk)) continue; const ng = g.get(k) + 1; if (!g.has(nk) || ng < g.get(nk)) { g.set(nk, ng); from.set(nk, k); if (!open.some(p => p[0] === nx && p[1] === ny)) open.push([nx, ny]); } }
  }
  return null;
}
export const wait = ms => new Promise(r => setTimeout(r, ms));
export function typeText(el, text, cps = 40) {
  el.textContent = ''; let i = 0; const id = setInterval(() => { i += 2; el.textContent = text.slice(0, i); if (i >= text.length) clearInterval(id); }, 1000 / cps);
  el._skip = () => { clearInterval(id); el.textContent = text; };
}

const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const LEVEL = { novice: 'Novice', expert: 'Expert', returning: 'Intermediate', custom: 'Custom' };
const LEVEL_TRAIT = { novice: 'New to this', expert: 'Knows the domain', returning: 'Uses the current version', custom: '' };
function signFor(loc) {
  const g = store.groupAt(loc);
  if (loc === 'cafe') return { title: 'NOVICE', sub: g?.name || 'Novice Café', cls: 'lvl novice' };
  if (loc === 'plaza') return { title: 'INTERMEDIATE', sub: g?.name || 'Returning Users’ Plaza', cls: 'lvl inter' };
  if (loc === 'library') return { title: 'EXPERT', sub: g?.name || 'Expert Library', cls: 'lvl expert' };
  if (loc === 'office') return { title: 'SENIOR DESIGNER', sub: 'Wren’s office', cls: 'lvl senior' };
  if (loc === 'studio') return { title: 'DESIGN STUDIO', sub: '', cls: 'fn' };
  if (loc === 'station') return { title: 'WORLD STATION', sub: '', cls: 'fn' };
  if (loc === 'archive') return { title: 'ARCHIVE', sub: '', cls: 'fn' };
  if (loc.startsWith('lot') && g) return { title: g.name.toUpperCase(), sub: 'Custom research house', cls: 'lvl custom' };
  return null;
}
function shortTrait(r) {
  const p = r.profile; if (!p) return '';
  const a = (p.attributes || []).find(a => /occupation|role|job|work|life/i.test(a.key + a.label)) || (p.attributes || [])[0];
  let v = a ? String(a.value) : (p.summary || '');
  v = v.split(/[.;,(]/)[0].trim(); return v.length > 30 ? v.slice(0, 29) + '…' : v;
}
function tagHtml(e, r) { // just name + level, kept quiet
  if (e.kind === 'mentor') return `<b>Wren</b><em>Senior</em>`;
  const g = store.group(e.gid); const lvl = LEVEL[g?.kind] || g?.name || '';
  return `<b>${esc(r?.name || e.name)}</b>${lvl ? `<em>${esc(lvl)}</em>` : ''}${e.thinking ? '<i class="th">…</i>' : ''}`;
}
