import type { Locator, Page } from '@playwright/test';

/**
 * Element-level layout checks (Gate D.2 review, Issue #8): a page can have no sideways scroll and no
 * axe finding and still clip a figure or squeeze a title into one character per line. These checks
 * read the rendered boxes: each text-bearing element and control against the viewport and against
 * the nearest ancestor that clips it, each control's text against the control, and each word's
 * rendered lines.
 */
export interface LayoutProblem {
  kind: 'offscreen' | 'clipped' | 'spills' | 'broken-word';
  text: string;
  detail: string;
}

export async function layoutProblems(scope: Page | Locator): Promise<LayoutProblem[]> {
  const root = 'goto' in scope ? scope.locator('main') : scope;
  return root.first().evaluate((rootEl: Element) => {
    const problems: Array<{ kind: 'offscreen' | 'clipped' | 'spills' | 'broken-word'; text: string; detail: string }> = [];
    const vw = document.documentElement.clientWidth;
    const short = (s: string) => s.trim().replace(/\s+/g, ' ').slice(0, 60);
    /** Hidden on purpose: aria-hidden, sr-only, or inside a visually hidden box (React Aria's 1 × 1 clipped wrapper). */
    const hiddenByCss = (el: Element) => {
      if (el.closest('[aria-hidden="true"], .sr-only, [hidden]')) return true;
      for (let p: Element | null = el; p && p !== document.body; p = p.parentElement) {
        const cs = getComputedStyle(p);
        const r = p.getBoundingClientRect();
        if ((cs.clip !== 'auto' && cs.clip !== '') || /inset\(50%\)/.test(cs.clipPath) || (r.width <= 1 && r.height <= 1 && cs.overflow !== 'visible')) return true;
      }
      return false;
    };
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none' && !hiddenByCss(el);
    };
    const clipperOf = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (/hidden|clip/.test(cs.overflowX)) return p;
      }
      return null;
    };
    const ownText = (el: Element) => [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim());
    const controls = 'a[href], button, input, select, textarea, [role="button"], [role="link"]';

    for (const el of [rootEl, ...rootEl.querySelectorAll('*')]) {
      if (!shown(el) || !(ownText(el) || el.matches(controls))) continue;
      const r = el.getBoundingClientRect();
      const label = short((el as HTMLElement).innerText || el.getAttribute('aria-label') || el.tagName);
      if (r.right > vw + 1 || r.left < -1) problems.push({ kind: 'offscreen', text: label, detail: `x ${Math.round(r.left)}–${Math.round(r.right)} in a ${vw}px viewport` });
      const clip = clipperOf(el);
      if (clip) {
        const c = clip.getBoundingClientRect();
        if (r.right > c.right + 1 || r.left < c.left - 1) problems.push({ kind: 'clipped', text: label, detail: `x ${Math.round(r.left)}–${Math.round(r.right)} outside its clipping box ${Math.round(c.left)}–${Math.round(c.right)}` });
      }
      if (/hidden|clip/.test(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth + 1) problems.push({ kind: 'clipped', text: label, detail: `content ${el.scrollWidth}px in a ${el.clientWidth}px box` });
      if (el.matches(controls) && !el.matches('input, select, textarea')) {
        // Only text that is shown counts (an sr-only phrase is laid out on one line inside a 1 px box).
        let left = Infinity;
        let right = -Infinity;
        const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = texts.nextNode(); n; n = texts.nextNode()) {
          if (!n.parentElement || !(n.textContent ?? '').trim() || !shown(n.parentElement)) continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          for (const x of range.getClientRects()) {
            if (x.width < 0.5) continue;
            left = Math.min(left, x.left);
            right = Math.max(right, x.right);
          }
        }
        if (right > left && (right > r.right + 1 || left < r.left - 1)) problems.push({ kind: 'spills', text: label, detail: `text ${Math.round(left)}–${Math.round(right)} outside the control ${Math.round(r.left)}–${Math.round(r.right)}` });
      }
    }

    // Words split over lines although the page column could hold them whole.
    const column = rootEl.getBoundingClientRect().width;
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent || !shown(parent)) continue;
      const text = node.textContent ?? '';
      for (const m of text.matchAll(/\S{2,}/g)) {
        const range = document.createRange();
        range.setStart(node, m.index!);
        range.setEnd(node, m.index! + m[0].length);
        const rects = [...range.getClientRects()].filter((x) => x.width > 0.5 && x.height > 0.5);
        if (rects.length < 2) continue;
        const lines: number[] = [];
        for (const x of rects) if (!lines.some((top) => Math.abs(top - x.top) < x.height / 2)) lines.push(x.top);
        const width = rects.reduce((sum, x) => sum + x.width, 0);
        if (lines.length > 1 && width < column * 0.75) problems.push({ kind: 'broken-word', text: m[0], detail: `on ${lines.length} lines, ${Math.round(width)}px wide in a ${Math.round(column)}px column` });
      }
    }
    return problems;
  });
}

/** Rendered lines of an element's text (line boxes, not characters). */
export async function linesOf(el: Locator): Promise<number> {
  return el.evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const lines: number[] = [];
    for (const x of range.getClientRects()) if (x.width > 0.5 && !lines.some((top) => Math.abs(top - x.top) < x.height / 2)) lines.push(x.top);
    return lines.length;
  });
}

export interface FocusStop {
  label: string;
  /** 'hidden': entirely under the header or the bottom bar; 'partial': partly, although it would fit. */
  issue?: 'hidden' | 'partial';
  detail?: string;
}

/**
 * Walks the page with Tab (the browser scrolls each control into view, with the page's scroll padding)
 * and checks every focused control in the content against the sticky header above and the fixed bottom
 * bar below in the real viewport. Controls inside the header or the bar themselves are skipped.
 */
export async function focusWalk(page: Page, options: { header: string; bar: string; max?: number }): Promise<FocusStop[]> {
  const stops: FocusStop[] = [];
  const seen = new Set<string>();
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, 0);
  });
  for (let i = 0; i < (options.max ?? 80); i++) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(({ header, bar }) => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const h = document.querySelector(header);
      const b = document.querySelector(bar);
      if (h?.contains(el) || b?.contains(el)) return { key: `chrome:${el.outerHTML.slice(0, 80)}`, skip: true } as const;
      const r = el.getBoundingClientRect();
      const label = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('data-testid') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 50);
      const key = `${el.tagName}:${el.getAttribute('data-testid') ?? ''}:${label}:${Math.round(r.top + window.scrollY)}`;
      // What is really on top, point by point (z-order included): a grid of points over the control.
      let clear = 0;
      let total = 0;
      for (const fx of [0.1, 0.35, 0.65, 0.9]) {
        for (const fy of [0.15, 0.5, 0.85]) {
          const x = r.left + r.width * fx;
          const y = r.top + r.height * fy;
          total++;
          if (y < 0 || y > window.innerHeight || x < 0 || x > window.innerWidth) continue;
          const hit = document.elementFromPoint(x, y);
          const covered = !!hit && !el.contains(hit) && (!!h?.contains(hit) || !!b?.contains(hit));
          if (!covered) clear++;
        }
      }
      const room = window.innerHeight - (h ? Math.max(0, h.getBoundingClientRect().bottom) : 0) - (b ? b.getBoundingClientRect().height : 0);
      const issue = clear === 0 ? 'hidden' : clear < total && r.height <= room ? 'partial' : undefined;
      return { key, skip: false, label, issue, detail: `control ${Math.round(r.top)}–${Math.round(r.bottom)}: ${total - clear} of ${total} points under the header, the bar or off screen` } as const;
    }, options);
    if (!stop) continue;
    if (seen.has(stop.key)) break;
    seen.add(stop.key);
    if (stop.skip) continue;
    stops.push({ label: stop.label, ...(stop.issue ? { issue: stop.issue, detail: stop.detail } : {}) });
  }
  return stops;
}

/**
 * Wave 2 integration (W2-D1): a reference or figure set left to right (inside an element with `dir="ltr"`, as every
 * reference and amount is) never breaks INSIDE a run of letters or digits ("LSP-PV-2026-000" / "1"). It may still
 * wrap between segments, after a separator. `layoutProblems`' broken-word check only looks at words narrower than
 * three quarters of the column, so a long reference splitting near the column's width went unnoticed.
 * Returns one entry per broken run: the run, and the whole left-to-right text it belongs to.
 */
export async function brokenReferences(scope: Page | Locator): Promise<Array<{ run: string; text: string }>> {
  const root = 'goto' in scope ? scope.locator('body') : scope;
  return root.first().evaluate((rootEl: Element) => {
    const out: Array<{ run: string; text: string }> = [];
    const shown = (el: Element) => {
      const s = getComputedStyle(el);
      return s.display !== 'none' && s.visibility !== 'hidden' && (el as HTMLElement).offsetParent !== null;
    };
    for (const ltr of rootEl.querySelectorAll('[dir="ltr"]')) {
      if (!shown(ltr) || ltr.closest('[dir="ltr"]') !== ltr) continue;
      const walker = document.createTreeWalker(ltr, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent ?? '';
        for (const m of text.matchAll(/[A-Za-z0-9]{2,}/g)) {
          const range = document.createRange();
          range.setStart(node, m.index!);
          range.setEnd(node, m.index! + m[0].length);
          const rects = [...range.getClientRects()].filter((x) => x.width > 0.5 && x.height > 0.5);
          const tops: number[] = [];
          for (const x of rects) if (!tops.some((t) => Math.abs(t - x.top) < x.height / 2)) tops.push(x.top);
          if (tops.length > 1) out.push({ run: m[0], text: (ltr.textContent ?? '').replace(/\u2060/g, '').trim().slice(0, 60) });
        }
      }
    }
    return out;
  });
}

// ---- Wave 3 integration (Issue #35 \u00a76: N1, N2, F-E10-07) ----

/** Text containers inside which a line is judged: a paragraph-like element, else the text's own parent. */
const LINE_CONTAINERS = 'p, li, dd, dt, td, th, h1, h2, h3, h4, h5, h6, figcaption, label, legend, button, a';

/**
 * N2: a "\u00b7" separator standing alone on its line, with neither the character before it nor the one after it (in the
 * same paragraph-like container) on that line. A separator at the end or start of a line beside its neighbour is
 * fine; one on a line of its own is not. Returns each orphan with its container's text.
 */
export async function orphanSeparators(scope: Page | Locator): Promise<Array<{ text: string; detail: string }>> {
  const root = 'goto' in scope ? scope.locator('main') : scope;
  return root.first().evaluate((rootEl: Element, containers: string) => {
    const out: Array<{ text: string; detail: string }> = [];
    const visible = (el: Element) => {
      const s = getComputedStyle(el);
      return s.display !== 'none' && s.visibility !== 'hidden' && (el as HTMLElement).offsetParent !== null && !el.closest('[aria-hidden="true"], .sr-only');
    };
    const rectOf = (node: Node, i: number) => {
      const range = document.createRange();
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      return [...range.getClientRects()].find((x) => x.width > 0.5 && x.height > 0.5) ?? null;
    };
    const sameLine = (a: DOMRect, b: DOMRect) => Math.abs(a.top + a.height / 2 - (b.top + b.height / 2)) < Math.min(a.height, b.height) / 2;
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? '';
      if (!text.includes('\u00b7') || !node.parentElement || !visible(node.parentElement)) continue;
      const container = node.parentElement.closest(containers) ?? node.parentElement;
      // Every visible character of the container in document order, with its node and offset.
      const chars: Array<{ node: Node; i: number; ch: string }> = [];
      const inner = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
      for (let n = inner.nextNode(); n; n = inner.nextNode()) {
        if (!n.parentElement || !visible(n.parentElement)) continue;
        const s = n.textContent ?? '';
        for (let i = 0; i < s.length; i++) if (!/\s/.test(s[i]!)) chars.push({ node: n, i, ch: s[i]! });
      }
      for (let k = 0; k < chars.length; k++) {
        if (chars[k]!.node !== node || chars[k]!.ch !== '\u00b7') continue;
        const dot = rectOf(node, chars[k]!.i);
        if (!dot) continue;
        const prev = k > 0 ? rectOf(chars[k - 1]!.node, chars[k - 1]!.i) : null;
        const next = k < chars.length - 1 ? rectOf(chars[k + 1]!.node, chars[k + 1]!.i) : null;
        const y = (r: DOMRect | null) => (r ? `${Math.round(r.top)}–${Math.round(r.bottom)}` : 'none');
        if ((prev || next) && !(prev && sameLine(prev, dot)) && !(next && sameLine(next, dot))) out.push({ text: (container.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80), detail: `separator at y ${y(dot)}; the character before at ${y(prev)}; after at ${y(next)}` });
      }
    }
    return out;
  }, LINE_CONTAINERS);
}

/**
 * N1: a currency split from its amount although the line could have broken before the currency: "Rs" ends a line,
 * its number starts the next, and something else stands before "Rs" on its line. (An amount wider than the whole
 * line may still wrap between "Rs" and its number: then "Rs" starts its line.) Amounts are the `[data-amount]`
 * elements (S.1's WrapMoney, E.8's and E.9's `Amount`).
 */
export async function splitCurrencies(scope: Page | Locator): Promise<Array<{ amount: string; text: string }>> {
  const root = 'goto' in scope ? scope.locator('main') : scope;
  return root.first().evaluate((rootEl: Element, containers: string) => {
    const out: Array<{ amount: string; text: string }> = [];
    const firstRect = (node: Node, from: number, to: number) => {
      const range = document.createRange();
      range.setStart(node, from);
      range.setEnd(node, to);
      return [...range.getClientRects()].find((x) => x.width > 0.5 && x.height > 0.5) ?? null;
    };
    const sameLine = (a: DOMRect, b: DOMRect) => Math.abs(a.top + a.height / 2 - (b.top + b.height / 2)) < Math.min(a.height, b.height) / 2;
    for (const el of rootEl.querySelectorAll('[data-amount]')) {
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || (el as HTMLElement).offsetParent === null || el.closest('[aria-hidden="true"], .sr-only')) continue;
      const node = [...el.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && /Rs/.test(n.textContent ?? ''));
      if (!node) continue;
      const text = node.textContent ?? '';
      const at = text.indexOf('Rs');
      const digit = text.slice(at + 2).search(/\d/);
      if (digit < 0) continue;
      const cur = firstRect(node, at, at + 2);
      const num = firstRect(node, at + 2 + digit, at + 3 + digit);
      if (!cur || !num || sameLine(cur, num)) continue;
      // What stands before the currency, in document order inside the same paragraph-like container?
      const container = el.parentElement?.closest(containers) ?? el.parentElement ?? el;
      let before: DOMRect | null = null;
      for (let i = at - 1; i >= 0 && !before; i--) if (!/\s/.test(text[i]!)) before = firstRect(node, i, i + 1);
      if (!before) {
        const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n && n !== node; n = walker.nextNode()) {
          const t = n.textContent ?? '';
          for (let i = t.length - 1; i >= 0; i--) {
            if (/\s/.test(t[i]!)) continue;
            const r = firstRect(n, i, i + 1);
            if (r) {
              before = r;
              break;
            }
          }
        }
      }
      if (before && sameLine(before, cur)) out.push({ amount: text.trim(), text: (container.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) });
    }
    return out;
  }, LINE_CONTAINERS);
}

/**
 * F-E10-07: text laid over a progress ring's arc. For every ProgressRing (`[role="img"]` holding an `svg` circle), the
 * text inside the ring must stay within the ring's inner square (inside the stroke), and text beside it (the ring's
 * parent's other children, such as a caption) must not overlap the ring at all.
 */
export async function ringOverlaps(scope: Page | Locator): Promise<Array<{ text: string; detail: string }>> {
  const root = 'goto' in scope ? scope.locator('main') : scope;
  return root.first().evaluate((rootEl: Element) => {
    const out: Array<{ text: string; detail: string }> = [];
    const textRects = (el: Element) => {
      const rects: Array<{ r: DOMRect; text: string }> = [];
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const t = (n.textContent ?? '').trim();
        if (!t || !n.parentElement) continue;
        const s = getComputedStyle(n.parentElement);
        if (s.display === 'none' || s.visibility === 'hidden') continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) if (r.width > 0.5 && r.height > 0.5) rects.push({ r, text: t.slice(0, 40) });
      }
      return rects;
    };
    for (const ring of rootEl.querySelectorAll('[role="img"]')) {
      const svg = ring.querySelector(':scope > svg');
      const circle = svg?.querySelector('circle');
      if (!svg || !circle || (ring as HTMLElement).offsetParent === null) continue;
      const box = svg.getBoundingClientRect();
      const r = Number(circle.getAttribute('r'));
      const stroke = Number(circle.getAttribute('stroke-width'));
      const inner = r - stroke / 2;
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;
      for (const { r: t, text } of textRects(ring)) {
        if (t.left < cx - inner - 1 || t.right > cx + inner + 1 || t.top < cy - inner - 1 || t.bottom > cy + inner + 1) out.push({ text, detail: `inside the ring: x ${Math.round(t.left)}\u2013${Math.round(t.right)}, y ${Math.round(t.top)}\u2013${Math.round(t.bottom)} beyond its inner square ${Math.round(cx - inner)}\u2013${Math.round(cx + inner)} \u00d7 ${Math.round(cy - inner)}\u2013${Math.round(cy + inner)}` });
      }
      for (const sibling of ring.parentElement ? [...ring.parentElement.children].filter((c) => c !== ring) : []) {
        for (const { r: t, text } of textRects(sibling)) {
          if (t.right > box.left + 1 && t.left < box.right - 1 && t.bottom > box.top + 1 && t.top < box.bottom - 1) out.push({ text, detail: `beside the ring, overlapping it: x ${Math.round(t.left)}\u2013${Math.round(t.right)}, y ${Math.round(t.top)}\u2013${Math.round(t.bottom)} over ${Math.round(box.left)}\u2013${Math.round(box.right)} \u00d7 ${Math.round(box.top)}\u2013${Math.round(box.bottom)}` });
        }
      }
    }
    return out;
  });
}
// ---- end Wave 3 integration ----
