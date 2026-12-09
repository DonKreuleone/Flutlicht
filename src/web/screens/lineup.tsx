// Aufstellung, Formation, Rollen, Taktik und Spielplan für automatische Entscheidungen.
import React, { useEffect, useRef, useState } from 'react';
import { useApp, act, myClub, openPlayer, toast } from '../store';
import { Card, Btn, Notice, Seg, Strength, PosTag, Bar, FitBar, Tabs, strengthClass, StrengthLegend } from '../ui';
import { useSlotDrag, nearSlot } from '../drag';
import { MatchBonusPicker } from './office';
import { FORMATIONS, formation, tacticFormation, posFromXY, altPositions, POS_NAMES, squad, checkLineup, slotRating, overall, available, age, posGroup as posGroupOf, STYLE_NAMES, type Lineup, type Player, type Role, type Pos } from '../../engine';

type Sel = { k: 'slot'; i: number } | { k: 'p'; id: string } | null;

export function LineupScreen() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const [sel, setSel] = useState<Sel>(null);
  const [tab, setTab] = useState<'aufstellung' | 'taktik'>(a.params.tab ?? 'aufstellung');
  const f = tacticFormation(club.tactic);
  const custom = !!club.tactic.custom;
  const ps = squad(g, club.id);
  const L = club.lineup;
  const chk = checkLineup(g, club);
  const save = (l: Lineup, fm?: string) => void act({ t: 'lineup', lineup: l, formation: fm }, true);
  const where = (id: string): string => {
    const i = L.xi.indexOf(id);
    if (i >= 0) return 'xi';
    if (L.bench.includes(id)) return 'bank';
    return '';
  };
  const placeInSlot = (id: string, slot: number) => {
    const xi = [...L.xi];
    const bench = L.bench.filter((b) => b !== id);
    const from = xi.indexOf(id);
    const prev = xi[slot];
    if (from >= 0) xi[from] = prev; else if (prev && L.bench.includes(id)) bench.push(prev);
    xi[slot] = id;
    save({ ...L, xi, bench: bench.slice(0, 7) });
    setSel(null);
  };
  const onSlot = (i: number) => {
    if (sel?.k === 'p') return placeInSlot(sel.id, i);
    if (sel?.k === 'slot' && sel.i !== i) {
      const xi = [...L.xi];
      [xi[sel.i], xi[i]] = [xi[i], xi[sel.i]];
      const roles = [...L.roles];
      save({ ...L, xi, roles });
      setSel(null);
      return;
    }
    setSel(sel?.k === 'slot' && sel.i === i ? null : { k: 'slot', i });
  };
  // Element unter dem Zeiger, Hinweise und das Zieh-Etikett zählen nicht als Ziel
  const hitAt = (x: number, y: number): HTMLElement | null => (document.elementsFromPoint(x, y) as HTMLElement[]).find((el) => !el.closest('.toasts, .lu-ghost')) ?? null;
  const drag = useSlotDrag(
    (i, x, y, client) => {
      const hit = hitAt(client.x, client.y);
      const zone = hit?.closest('[data-dropzone]')?.getAttribute('data-dropzone');
      const chip = hit?.closest('[data-bench-chip]')?.getAttribute('data-bench-chip');
      const pid = L.xi[i];
      if (zone && pid) {
        // Vom Feld auf die Bank oder auf die Tribüne
        const xi = L.xi.map((x2) => (x2 === pid ? null : x2));
        if (chip) { xi[i] = chip; save({ ...L, xi, bench: L.bench.map((b) => (b === chip ? pid : b)) }); }
        else if (zone === 'bench' && L.bench.length < 7) save({ ...L, xi, bench: [...L.bench, pid] });
        else if (zone === 'bench') toast('Die Bank ist voll. Ziehen Sie den Spieler direkt auf einen Ersatzspieler, um zu tauschen.', 'info');
        else if (zone === 'tribune') save({ ...L, xi });
        setSel(null);
        return;
      }
      const other = nearSlot(f.xy, i, x, y);
      if (other !== null && other > 0) {
        // Auf einem anderen Spieler abgelegt: Plätze tauschen
        const xi = [...L.xi];
        [xi[i], xi[other]] = [xi[other], xi[i]];
        save({ ...L, xi });
        setSel(null);
        return;
      }
      void act({ t: 'slotMove', slot: i, x, y }, true);
      setSel(null);
    },
    (i) => onSlot(i),
    (i) => i > 0,
  );
  const onPlayer = (id: string) => {
    if (sel?.k === 'slot') return placeInSlot(id, sel.i);
    setSel(sel?.k === 'p' && sel.id === id ? null : { k: 'p', id });
  };
  const toBench = (id: string) => {
    if (L.bench.includes(id)) { save({ ...L, bench: L.bench.filter((b) => b !== id) }); return; }
    if (L.bench.length >= 7) { toast('Die Bank ist voll. Nehmen Sie erst einen Ersatzspieler mit Minus herunter oder ziehen Sie den Spieler direkt auf einen Ersatzspieler.', 'info'); return; }
    const xi = L.xi.map((x) => (x === id ? null : x));
    save({ ...L, xi, bench: [...L.bench, id] });
  };
  const fromXI = (id: string) => save({ ...L, xi: L.xi.map((x) => (x === id ? null : x)) });
  // Spieler aus der Liste oder von der Bank auf das Feld ziehen
  const [ld, setLd] = useState<{ id: string; x: number; y: number; over: string | null; mini: 'top' | 'bottom' | null } | null>(null);
  const lst = useRef<{ id: string; sx: number; sy: number; moved: boolean; armed?: boolean; timer?: ReturnType<typeof setTimeout> } | null>(null);
  // Während eines Zugs per Finger darf die Seite nicht scrollen
  useEffect(() => {
    const stop = (e: TouchEvent) => { if (lst.current?.armed) e.preventDefault(); };
    document.addEventListener('touchmove', stop, { passive: false });
    return () => document.removeEventListener('touchmove', stop);
  }, []);
  const targetAt = (x: number, y: number): string | null => {
    const el = hitAt(x, y);
    // Irgendwo auf dem Spielfeld abgelegt: der nächste Platz gewinnt
    const field = el?.closest('.pitch, .drop-pitch');
    if (field) {
      let best: string | null = null, bd = Infinity;
      field.querySelectorAll('[data-slot]').forEach((n) => {
        const r = (n.querySelector('.dot') ?? n).getBoundingClientRect();
        const d = Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y);
        if (d < bd) { bd = d; best = n.getAttribute('data-slot'); }
      });
      if (best !== null) return `slot:${best}`;
    }
    const chip = el?.closest('[data-bench-chip]');
    if (chip) return `chip:${chip.getAttribute('data-bench-chip')}`;
    const zone = el?.closest('[data-dropzone]');
    return zone ? `zone:${zone.getAttribute('data-dropzone')}` : null;
  };
  const dropTo = (id: string, t: string | null) => {
    if (!t) return;
    if (t.startsWith('slot:')) { placeInSlot(id, Number(t.slice(5))); return; }
    if (t.startsWith('chip:')) {
      // auf einen Ersatzspieler gezogen: tauschen
      const other = t.slice(5);
      if (other === id) return;
      const xi = L.xi.map((x) => (x === id ? other : x));
      const fromXIslot = L.xi.indexOf(id) >= 0;
      const bench = L.bench.includes(id) ? L.bench.map((b) => (b === id ? other : b === other ? id : b)) : L.bench.map((b) => (b === other ? id : b));
      save({ ...L, xi: fromXIslot ? xi : L.xi, bench });
      setSel(null);
      return;
    }
    const zone = t.slice(5);
    const xi = L.xi.map((x) => (x === id ? null : x));
    if (zone === 'bench') {
      if (L.bench.includes(id)) return;
      if (L.bench.length >= 7) { toast('Die Bank ist voll. Ziehen Sie den Spieler direkt auf einen Ersatzspieler, um zu tauschen.', 'info'); return; }
      save({ ...L, xi, bench: [...L.bench, id] });
    } else if (zone === 'tribune') save({ ...L, xi, bench: L.bench.filter((b) => b !== id) });
    setSel(null);
  };
  /** Ist das echte Spielfeld kaum zu sehen, erscheint beim Ziehen ein kleines Spielfeld als Ablage. */
  const miniFor = (y: number): 'top' | 'bottom' | null => {
    const r = drag.ref.current?.getBoundingClientRect();
    if (!r || !r.height) return y > innerHeight / 2 ? 'top' : 'bottom';
    const vis = (Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / r.height;
    return vis >= 0.8 ? null : y > innerHeight / 2 ? 'top' : 'bottom';
  };
  const move = (id: string, x: number, y: number) => setLd((cur) => ({ id, x, y, over: targetAt(x, y), mini: cur && cur.id === id ? cur.mini : miniFor(y) }));
  const endDrag = () => { if (lst.current?.timer) clearTimeout(lst.current.timer); lst.current = null; setLd(null); };
  /**
   * Finger: eigene Touch-Ereignisse statt Pointer-Ereignissen, das läuft auch in Safari auf dem iPhone zuverlässig.
   * Am Griff startet der Zug sofort, sonst nach kurzem Gedrückthalten. Wischen ohne Halten scrollt die Liste.
   */
  const touchDrag = (id: string, handle: boolean) => (e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) return;
    // Knöpfe in der Zeile (plus, minus) behalten ihren normalen Tipp
    if (!handle && (e.target as HTMLElement).closest('button, a, select, input')) return;
    if (handle) e.stopPropagation();
    if (lst.current?.timer) clearTimeout(lst.current.timer);
    const t0 = e.touches[0];
    const st: NonNullable<typeof lst.current> = { id, sx: t0.clientX, sy: t0.clientY, moved: false, armed: handle };
    lst.current = st;
    let last = { x: st.sx, y: st.sy };
    const cleanup = () => {
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onCancel);
      if (st.timer) clearTimeout(st.timer);
      if (lst.current === st) lst.current = null;
    };
    const onMove = (ev: TouchEvent) => {
      const t = ev.touches[0];
      if (!t) return;
      last = { x: t.clientX, y: t.clientY };
      const dist = Math.hypot(t.clientX - st.sx, t.clientY - st.sy);
      if (!st.armed) { if (dist > 10) cleanup(); return; }
      if (ev.cancelable) ev.preventDefault();
      if (!st.moved && dist > 4) st.moved = true;
      if (st.moved) move(id, t.clientX, t.clientY);
    };
    const onEnd = (ev: TouchEvent) => {
      const t = ev.changedTouches[0];
      const x = t?.clientX ?? last.x, y = t?.clientY ?? last.y;
      const moved = st.moved, armed = st.armed;
      cleanup();
      if (moved) { if (ev.cancelable) ev.preventDefault(); setLd(null); dropTo(id, targetAt(x, y)); return; }
      setLd(null);
      if (!handle && !armed && Math.hypot(x - st.sx, y - st.sy) < 10) { if (ev.cancelable) ev.preventDefault(); onPlayer(id); }
    };
    const onCancel = () => { cleanup(); setLd(null); };
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd, { passive: false });
    window.addEventListener('touchcancel', onCancel);
    if (!handle) {
      st.timer = setTimeout(() => {
        if (lst.current !== st) return;
        st.armed = true; st.moved = true;
        try { navigator.vibrate?.(12); } catch { /* ohne Vibration */ }
        move(id, st.sx, st.sy);
      }, 300);
    }
  };
  const rowDrag = (id: string, handle = false) => ({
    onTouchStart: touchDrag(id, handle),
    // Maus und Stift über Pointer-Ereignisse, Finger laufen über die Touch-Ereignisse oben
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'touch') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (handle) e.stopPropagation();
      lst.current = { id, sx: e.clientX, sy: e.clientY, moved: false };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* egal */ }
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'touch') return;
      const st = lst.current;
      if (!st || st.id !== id) return;
      if (!st.moved && Math.hypot(e.clientX - st.sx, e.clientY - st.sy) > 6) st.moved = true;
      if (st.moved) { e.preventDefault(); move(id, e.clientX, e.clientY); }
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'touch') return;
      const st = lst.current;
      lst.current = null;
      if (!st || st.id !== id) return;
      if (st.moved) { setLd(null); dropTo(id, targetAt(e.clientX, e.clientY)); }
      else if (!handle && Math.hypot(e.clientX - st.sx, e.clientY - st.sy) < 8) onPlayer(id);
      if (handle) e.stopPropagation();
    },
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => { if (e.pointerType !== 'touch') endDrag(); },
    onContextMenu: (e: React.MouseEvent) => { if (lst.current) e.preventDefault(); },
    onClick: (e: React.MouseEvent) => { if (e.detail === 0 && !handle) onPlayer(id); },
  });
  const overSlot = ld?.over?.startsWith('slot:') ? Number(ld.over.slice(5)) : null;
  const overZone = ld?.over?.startsWith('zone:') ? ld.over.slice(5) : null;
  const selSlot = sel?.k === 'slot' ? sel.i : null;
  const sorted = [...ps].sort((x, y) => {
    if (selSlot !== null) return slotRating(y, f.slots[selSlot]) - slotRating(x, f.slots[selSlot]);
    const order = ['TW', 'IV', 'LV', 'RV', 'DM', 'ZM', 'LM', 'RM', 'OM', 'ST'];
    return order.indexOf(x.pos) - order.indexOf(y.pos) || overall(y) - overall(x);
  });
  const inXI = new Set(L.xi.filter(Boolean) as string[]);
  const groups: { k: string; title: string; zone?: string; list: Player[] }[] = [
    { k: 'xi', title: 'Startelf', list: L.xi.map((id) => (id ? g.players[id] : null)).filter((p): p is Player => !!p) },
    { k: 'bank', title: 'Ersatzbank', zone: 'bench', list: L.bench.map((id) => g.players[id]).filter(Boolean) },
    { k: 'kader', title: 'Weitere Spieler', zone: 'tribune', list: sorted.filter((p) => !inXI.has(p.id) && !L.bench.includes(p.id) && available(p) && !p.reserve) },
    { k: 'reserve', title: 'Zweite Mannschaft', zone: 'tribune', list: sorted.filter((p) => !inXI.has(p.id) && !L.bench.includes(p.id) && available(p) && p.reserve) },
    { k: 'na', title: 'Verletzt oder gesperrt', list: sorted.filter((p) => !inXI.has(p.id) && !L.bench.includes(p.id) && !available(p)) },
  ];
  if (selSlot !== null) groups.splice(0, 0, { k: 'best', title: `Beste Kandidaten für ${f.slots[selSlot]}`, list: sorted.filter((p) => available(p) && L.xi[selSlot] !== p.id).slice(0, 5) });
  return (
    <div className="stack">
      {ld?.mini && (
        <div className={`drop-pop ${ld.mini}`} data-testid="drop-pitch">
          <div className="drop-pitch">
            {f.slots.map((pos, i) => {
              const id = L.xi[i];
              const p = id ? g.players[id] : null;
              return (
                <div key={i} className={`dp-slot${overSlot === i ? ' over' : ''}${!p ? ' empty' : ''}`} style={{ left: `${f.xy[i][0]}%`, bottom: `${f.xy[i][1]}%` }} data-slot={i}>
                  <span className={`dot ${overSlot === i && g.players[ld.id] ? strengthClass(slotRating(g.players[ld.id], pos)) : p ? strengthClass(slotRating(p, pos)) : ''}`}>{overSlot === i && g.players[ld.id] ? Math.round(slotRating(g.players[ld.id], pos)) : p ? Math.round(slotRating(p, pos)) : '+'}</span>
                  <span className="nm">{p ? p.last : pos}</span>
                </div>
              );
            })}
          </div>
          <div className={`dp-bench${overZone === 'bench' ? ' over' : ''}`} data-dropzone="bench">Auf die Ersatzbank ({L.bench.length}/7)</div>
        </div>
      )}
      {ld && g.players[ld.id] && <div className="lu-ghost" style={{ left: ld.x, top: ld.y }}><PosTag pos={g.players[ld.id].pos} /> {g.players[ld.id].last}</div>}
      <div className="row"><h1 className="grow" style={{ margin: 0 }}>Aufstellung und Taktik</h1><StrengthLegend /></div>
      <Tabs tabs={[['aufstellung', 'Aufstellung'], ['taktik', 'Taktik und Spielplan']]} value={tab} onChange={(v) => setTab(v as any)} />
      {chk.errors.length > 0 && <Notice kind="bad"><b>Aufstellung ungültig.</b> {chk.errors.join(' ')} <Btn small onClick={() => void act({ t: 'autoLineup' })}>Automatisch ergänzen</Btn></Notice>}
      {!chk.errors.length && chk.warnings.length > 0 && <Notice kind="warn">{chk.warnings.join(' ')}</Notice>}
      {tab === 'aufstellung' && (
        <div className="lineup-grid">
          <div className="stack lineup-pitch-col" data-testid="lineup-pitch-col">
            <div className="row">
              <select value={club.tactic.formation} onChange={(e) => save(L, e.target.value)} style={{ width: 'auto' }} aria-label="Formation" data-testid="formation">
                {FORMATIONS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
              <Btn icon="lineup" onClick={() => void act({ t: 'autoLineup' })} testid="auto-lineup">Beste Elf</Btn>
              <Btn small kind="ghost" onClick={() => void act({ t: 'autoLineup', chooseFormation: true })}>mit passender Formation</Btn>
              {custom && <Btn small kind="ghost" onClick={() => void act({ t: 'slotPos', slot: 1, pos: null })} testid="formation-reset">Grundformation {formation(club.tactic.formation).name}</Btn>}
            </div>
            <div className="pitch" data-testid="pitch" ref={drag.ref}>
              <div className="ln" style={{ left: 0, right: 0, top: '50%', height: 0 }} />
              <div className="ln" style={{ left: '35%', width: '30%', top: '43%', height: '14%', borderRadius: '50%' }} />
              <div className="ln" style={{ left: '22%', width: '56%', bottom: 0, height: '16%', borderBottom: 0 }} />
              <div className="ln" style={{ left: '22%', width: '56%', top: 0, height: '16%', borderTop: 0 }} />
              {f.slots.map((pos, i) => {
                const id = L.xi[i];
                const p = id ? g.players[id] : null;
                const bad = p && (!available(p) || p.club !== club.id);
                const d = drag.drag?.i === i ? drag.drag : null;
                const showPos = d ? posFromXY(d.x, d.y) : pos;
                return (
                  <button key={i} className={`slot ${!p ? 'empty' : ''} ${selSlot === i || overSlot === i ? 'sel' : ''} ${overSlot === i ? 'drop-over' : ''} ${bad ? 'err' : ''} ${d ? 'dragging' : ''} ${i > 0 ? 'movable' : ''}`} style={{ left: `${d ? d.x : f.xy[i][0]}%`, bottom: `${d ? d.y : f.xy[i][1]}%` }} {...drag.handlers(i)} data-slot={i} aria-label={`Position ${pos}${p ? `, ${p.last}` : ', leer'}`}>
                    {overSlot === i && ld ? <span className={`dot ${strengthClass(slotRating(g.players[ld.id], pos))}`}>{Math.round(slotRating(g.players[ld.id], pos))}</span>
                      : <span className={`dot ${p ? strengthClass(slotRating(p, showPos)) : ''}`}>{p ? Math.round(slotRating(p, showPos)) : '+'}</span>}
                    <span className="nm">{p ? p.last : showPos}</span>
                    {p && <span className={`slot-fit ${p.fit >= 75 ? 'hi' : p.fit >= 55 ? 'mid' : 'lo'}`} title={`Kondition ${Math.round(p.fit)}`}><i style={{ width: `${Math.max(0, Math.min(100, p.fit))}%` }} /><b>{Math.round(p.fit)}</b></span>}
                    <span className="ps">{showPos}{!d && L.roles[i] !== 'normal' ? ` · ${L.roles[i] === 'offensiv' ? 'off' : 'def'}` : ''}{!d && L.captain === id && id ? ' · C' : ''}</span>
                  </button>
                );
              })}
            </div>
            <div className={`bench-strip${overZone === 'bench' ? ' over' : ''}`} data-dropzone="bench" data-testid="bench-strip">
              <span className="bench-label">Ersatzbank {L.bench.length}/7</span>
              {L.bench.map((id) => { const p = g.players[id]; if (!p) return null; return (
                <span key={id} className={`bench-chip${ld?.over === `chip:${id}` ? ' over' : ''}`} {...rowDrag(id, true)} data-bench-chip={id} title={`${p.last} auf das Feld ziehen`}><PosTag pos={p.pos} />{p.last}<span className={`strength mini ${strengthClass(overall(p))}`}>{Math.round(overall(p))}</span></span>
              ); })}
              {L.bench.length < 7 && <span className="bench-empty">Spieler hierher ziehen</span>}
            </div>
            <details className="lu-help small muted">
              <summary>So funktioniert die Aufstellung</summary>
              <p>Spieler aus der Liste auf eine Position im Feld ziehen setzt sie in die Startelf, auf die Ersatzbank gezogen sitzen sie auf der Bank, auf „Weitere Spieler“ gezogen verlassen sie Elf oder Bank. Es reicht, den Spieler irgendwo auf dem Rasen loszulassen, er landet auf dem nächsten Platz. Auf dem Smartphone den Spieler in der Liste kurz gedrückt halten und dann ziehen, oder sofort über den Griff links. Ist das Spielfeld gerade nicht zu sehen, erscheint beim Ziehen ein kleines Spielfeld als Ablage. Unter jedem Spieler auf dem Feld steht seine Kondition. Spieler auf dem Feld an eine andere Stelle ziehen, dann passt sich die Position automatisch an, zum Beispiel wird ein weiter vorn abgelegter DM zum ZM oder OM. Auf einem anderen Spieler abgelegt tauschen beide die Plätze. Ohne Ziehen geht es auch per Antippen, erst eine Position, dann einen Spieler aus der Liste. Die Zahl zeigt die Stärke auf dieser Position. Für jeden Platz außer dem Tor lässt sich eine andere Position wählen. Viele Spieler beherrschen neben ihrer Hauptposition ein oder zwei ähnliche Positionen fast gleich gut.</p>
            </details>
            {selSlot !== null && (
              <Card title={`Platz ${selSlot + 1}: ${POS_NAMES[f.slots[selSlot]]}`} icon="lineup">
                {selSlot > 0 && (
                  <div className="stack" style={{ gap: 4, marginBottom: 10 }}>
                    <span className="small muted">Position dieses Platzes</span>
                    <div className="row" style={{ gap: 4, flexWrap: 'wrap' }} data-testid="slot-pos">
                      {(['IV', 'LV', 'RV', 'DM', 'ZM', 'LM', 'RM', 'OM', 'ST'] as Pos[]).map((q) => (
                        <button key={q} className={`chip ${f.slots[selSlot] === q ? 'on' : ''}`} onClick={() => void act({ t: 'slotPos', slot: selSlot, pos: q }, true)} data-pos={q}>{q}</button>
                      ))}
                    </div>
                  </div>
                )}
                {L.xi[selSlot] && g.players[L.xi[selSlot]!] && (() => {
                  const p = g.players[L.xi[selSlot]!];
                  const alt = altPositions(p);
                  return <div className="small" style={{ marginBottom: 8 }} data-testid="slot-player-info"><b>{p.last}</b>, {age(p, g.season)} Jahre, gelernte Position {p.pos}{alt.length ? `, kann auch ${alt.join(' und ')}` : ', keine Nebenposition'}.</div>;
                })()}
                <span className="small muted">Rolle</span>
                <Seg<Role> options={[['defensiv', 'Defensiv'], ['normal', 'Normal'], ['offensiv', 'Offensiv']]} value={L.roles[selSlot] ?? 'normal'} onChange={(r) => { const roles = [...L.roles]; roles[selSlot] = r; save({ ...L, roles }); }} />
                <div className="row" style={{ marginTop: 8 }}>
                  {L.xi[selSlot] && <Btn small onClick={() => { fromXI(L.xi[selSlot]!); setSel(null); }}>Position leeren</Btn>}
                  {L.xi[selSlot] && <Btn small onClick={() => openPlayer(L.xi[selSlot]!)}>Spielerdetails</Btn>}
                </div>
              </Card>
            )}
          </div>
          <Card title={`Kader (${ps.length})`} icon="squad" flush className="lineup-list">
            <div className="lu-touch-hint show-sm small muted">Spieler kurz gedrückt halten und aufs Feld oder die Bank ziehen. Oder erst einen Spieler antippen, dann einen Platz im Feld.</div>
            <div className="lu-table" data-testid="lineup-players">
              <div className="lu-row lu-head" aria-hidden="true"><span /><span>Pos</span><span>Name</span><span className="r" title="Alter">Alt</span><span className="c" title="Stärke">{selSlot !== null ? f.slots[selSlot] : 'Stä'}</span><span title="Fitness">Fit</span><span className="r hide-sm" title="Form">Form</span><span /></div>
              {groups.map((gr) => gr.list.length > 0 && (
                <React.Fragment key={gr.k}>
                  <div className={`lu-sec lu-${gr.k}${overZone === gr.zone ? ' over' : ''}`} {...(gr.zone ? { 'data-dropzone': gr.zone } : {})}><span className="grow">{gr.title} <span className="muted">{gr.list.length}{gr.k === 'bank' ? ' von 7' : ''}</span></span>{gr.k === 'kader' && <button type="button" className="btn small lu-sec-btn" onClick={() => void act({ t: 'reserveMany', players: gr.list.map((p) => p.id) })} data-testid="all-to-reserve" title="Alle weiteren Spieler spielen in der zweiten Mannschaft und sammeln dort Spielpraxis">Alle in die Zweite</button>}</div>
                  {gr.list.map((p) => {
                    const isSel = sel?.k === 'p' && sel.id === p.id;
                    const w = where(p.id);
                    return (
                      <div key={p.id} className={`lu-row lu-p g-${posGroupOf(p.pos)}${isSel ? ' sel' : ''}${ld?.id === p.id ? ' dragging' : ''}${!available(p) ? ' na' : ''}`} {...rowDrag(p.id)} data-player={p.id} role="button" tabIndex={0}>
                        <span className="lu-grip" {...rowDrag(p.id, true)} aria-label={`${p.last} ziehen`} title="Ziehen">⠿</span>
                        <PosTag pos={p.pos} />
                        <span className="lu-name"><b>{p.last}</b>{altPositions(p).length > 0 && <span className="muted small lu-alt"> {altPositions(p).join(' ')}</span>}{p.inj ? <span className="tag">verl. {p.inj.w} W.</span> : p.sus ? <span className="tag">gesperrt</span> : null}{p.reserve ? <span className="tag res-tag">II</span> : null}</span>
                        <span className="r num">{age(p, g.season)}</span>
                        <span className="c"><Strength v={selSlot !== null ? slotRating(p, f.slots[selSlot]) : overall(p)} /></span>
                        <span><FitBar v={p.fit} /></span>
                        <span className="r num hide-sm">{Math.round(p.form)}</span>
                        <span className="c">{w !== 'xi' && available(p) && <Btn small kind="ghost" onClick={() => toBench(p.id)} title={w === 'bank' ? 'Von der Bank nehmen' : 'Auf die Bank setzen'} icon={w === 'bank' ? 'minus' : 'plus'} />}</span>
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </Card>
          <Card title="Besondere Aufgaben" icon="star" className="lineup-extra">
            <div className="grid3">
              {([['captain', 'Kapitän'], ['pk', 'Elfmeterschütze'], ['fk', 'Freistoßschütze']] as const).map(([k, l]) => (
                <label key={k} className="field"><span>{l}</span>
                  <select value={L[k] ?? ''} onChange={(e) => save({ ...L, [k]: e.target.value || null })}>
                    {L.xi.filter(Boolean).map((id) => <option key={id!} value={id!}>{g.players[id!]?.last}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </Card>
        </div>
      )}
      {tab === 'taktik' && <TacticPanel />}
    </div>
  );
}

function TacticPanel() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const t = club.tactic;
  const pl = club.plan;
  return (
    <div className="grid2">
      <Card title="Taktik" icon="lineup">
        <div className="stack">
          <MatchBonusPicker />
          <label className="field"><span>Ausrichtung</span>
            <Seg options={[[-2, 'Sehr def.'], [-1, 'Defensiv'], [0, 'Ausgewogen'], [1, 'Offensiv'], [2, 'Sehr off.']]} value={t.mentality} onChange={(v) => void act({ t: 'tactic', tactic: { mentality: v as any } }, true)} />
          </label>
          <label className="field"><span>Spielweise</span>
            <select value={t.style} onChange={(e) => void act({ t: 'tactic', tactic: { style: e.target.value as any } }, true)} data-testid="style">
              {Object.entries(STYLE_NAMES).map(([k, v]) => <option key={k} value={k}>{v[0].toUpperCase() + v.slice(1)}</option>)}
            </select>
          </label>
          <label className="field"><span>Pressing</span><Seg options={[[0, 'Wenig'], [1, 'Normal'], [2, 'Hoch']]} value={t.pressing} onChange={(v) => void act({ t: 'tactic', tactic: { pressing: v as any } }, true)} /></label>
          <label className="field"><span>Zweikampfhärte</span><Seg options={[[0, 'Fair'], [1, 'Normal'], [2, 'Hart']]} value={t.hardness} onChange={(v) => void act({ t: 'tactic', tactic: { hardness: v as any } }, true)} /></label>
          <label className="row"><input type="checkbox" checked={t.offside} onChange={(e) => void act({ t: 'tactic', tactic: { offside: e.target.checked } }, true)} /> Abseitsfalle</label>
        </div>
      </Card>
      <Card title="So wirkt die Taktik" icon="info">
        <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
          <li>Offensive Ausrichtung stärkt den Angriff und schwächt die Abwehr, defensive umgekehrt.</li>
          <li>Kurzpassspiel bringt mehr Ballbesitz, Konterfußball wirkt besonders gegen offensive Gegner und mit schnellen Spielern.</li>
          <li>Flügelspiel lebt von schnellen Außen und kopfballstarken Stürmern, lange Bälle ebenso.</li>
          <li>Hohes Pressing stärkt das Mittelfeld, kostet aber mehr Kraft. Harte Zweikämpfe bringen mehr Karten.</li>
          <li>Die Abseitsfalle verhindert Chancen, kann mit langsamen Verteidigern aber zu freien Durchbrüchen führen.</li>
        </ul>
      </Card>
      <Card title="Spielplan für automatische Entscheidungen" icon="whistle">
        <div className="stack">
          <p className="muted small" style={{ margin: 0 }}>Dieser Plan gilt, wenn Sie ein Spiel nicht live verfolgen, in Online-Ligen ohne Live-Spieltag und solange Sie nicht selbst eingreifen.</p>
          <label className="row"><input type="checkbox" checked={pl.autoSubs} onChange={(e) => void act({ t: 'plan', plan: { autoSubs: e.target.checked } }, true)} /> Automatische Wechsel bei Verletzung und Müdigkeit</label>
          <label className="field"><span>Müdigkeitswechsel ab Minute {pl.subFrom}</span><input type="range" min={45} max={85} step={5} value={pl.subFrom} onChange={(e) => void act({ t: 'plan', plan: { subFrom: Number(e.target.value) } }, true)} /></label>
          <label className="field"><span>Bei Rückstand offensiver spielen ab Minute</span>
            <select value={pl.trailingFrom ?? ''} onChange={(e) => void act({ t: 'plan', plan: { trailingFrom: e.target.value ? Number(e.target.value) : null } }, true)}>
              <option value="">nie</option>{[45, 60, 70, 75, 80].map((m) => <option key={m} value={m}>{m}</option>)}
            </select></label>
          <label className="field"><span>Bei Führung defensiver spielen ab Minute</span>
            <select value={pl.leadingFrom ?? ''} onChange={(e) => void act({ t: 'plan', plan: { leadingFrom: e.target.value ? Number(e.target.value) : null } }, true)}>
              <option value="">nie</option>{[60, 70, 75, 80, 85].map((m) => <option key={m} value={m}>{m}</option>)}
            </select></label>
        </div>
      </Card>
    </div>
  );
}
