// Share-card picture (JPEG) drawn on the server, so its content can't be faked.
// `Image` is passed in (imagescript), so the same code runs in Deno and in Node tests.

export type CardText = {
  iq: number; label: string; cls: string; pctLine: string; rankLine?: string; cta: string; link: string;
};

// deno-lint-ignore no-explicit-any
export async function renderCard(Image: any, o: CardText, fonts: { bold: Uint8Array; reg: Uint8Array }): Promise<Uint8Array> {
  const W = 900, H = 1120;
  const BLUE = 0x2f7cf6ff, INK = 0x14171cff, MUTED = 0x7c8591ff, WHITE = 0xffffffff;
  const SOFT = 0xe8f0feff, FILL = 0xbfd5fcff, LINE = 0xdfe3e8ff, LINK = 0x9fc2ffff;
  const img = new Image(W, H).fill(BLUE);
  img.composite(new Image(W - 80, H - 80).fill(WHITE).roundCorners(36), 40, 40);

  const text = async (s: string, size: number, color: number, x: number, y: number, font: Uint8Array, align = 'left') => {
    const t = await Image.renderText(font, size, s, color);
    const px = align === 'center' ? Math.round((W - t.width) / 2) : align === 'right' ? x - t.width : x;
    img.composite(t, px, y);
  };
  // Shrinks a line until it fits the card.
  const fit = async (s: string, size: number, font: Uint8Array, max: number) => {
    let sz = size;
    while (sz > 18) { const t = await Image.renderText(font, sz, s, INK); if (t.width <= max) break; sz -= 2; }
    return sz;
  };

  await text('IQ test', 30, BLUE, 90, 88, fonts.bold);
  await text(o.link.replace('https://', ''), 26, MUTED, W - 90, 92, fonts.reg, 'right');
  await text(o.label, 40, MUTED, 0, 170, fonts.reg, 'center');
  await text(String(o.iq), 230, BLUE, 0, 215, fonts.bold, 'center');
  await text(o.cls, await fit(o.cls, 50, fonts.bold, W - 160), INK, 0, 480, fonts.bold, 'center');

  // Bell curve with the player's position.
  const cx0 = 100, cx1 = W - 100, base = 760, top = 590;
  const xOf = (v: number) => cx0 + (v - 55) / 90 * (cx1 - cx0);
  const yOf = (v: number) => base - Math.exp(-(((v - 100) / 15) ** 2) / 2) * (base - top);
  for (let x = cx0; x <= cx1; x++) {
    const v = 55 + (x - cx0) / (cx1 - cx0) * 90, y = Math.round(yOf(v));
    if (v <= o.iq) img.drawBox(x, y, 1, base - y, FILL);
    img.drawBox(x, y - 2, 1, 5, INK);
  }
  img.drawBox(cx0, base, cx1 - cx0, 3, LINE);
  const mx = Math.round(xOf(o.iq)), my = Math.round(yOf(o.iq));
  img.drawBox(mx - 2, top - 40, 5, base - top + 40, BLUE);
  img.drawCircle(mx, my, 13, BLUE);
  img.drawCircle(mx, my, 7, WHITE);
  for (const v of [70, 85, 100, 115, 130]) await text(String(v), 24, MUTED, Math.round(xOf(v)) - 18, base + 14, fonts.reg);

  await text(o.pctLine, await fit(o.pctLine, 32, fonts.reg, W - 160), INK, 0, 830, fonts.reg, 'center');
  if (o.rankLine) {
    const chip = await Image.renderText(fonts.bold, 32, o.rankLine, BLUE);
    const cw = chip.width + 60;
    const chipImg = new Image(cw, 66).fill(SOFT).roundCorners(33);
    chipImg.composite(chip, 30, Math.round((66 - chip.height) / 2));
    img.composite(chipImg, Math.round((W - cw) / 2), 872);
  }

  // Dark footer with the challenge, rounded like the card.
  const fy = H - 40 - 130;
  img.composite(new Image(W - 80, 130).fill(INK).roundCorners(36), 40, fy);
  img.drawBox(40, fy, W - 80, 40, INK);
  await text(o.cta, await fit(o.cta, 34, fonts.bold, W - 160), WHITE, 0, fy + 28, fonts.bold, 'center');
  await text(o.link.replace('https://', ''), 26, LINK, 0, fy + 80, fonts.reg, 'center');
  return await img.encodeJPEG(86);
}

export type GeoCardText = { score: number; total: number; label: string; cls: string; timeLine: string; rankLine?: string; cta: string; link: string };

// Geography result card: big score, one square per question, time and place.
// deno-lint-ignore no-explicit-any
export async function renderGeoCard(Image: any, o: GeoCardText, fonts: { bold: Uint8Array; reg: Uint8Array }): Promise<Uint8Array> {
  const W = 900, H = 1120;
  const GREEN = 0x0f9d6bff, INK = 0x14171cff, MUTED = 0x7c8591ff, WHITE = 0xffffffff;
  const SOFT = 0xe3f5eeff, EMPTY = 0xe6e9eeff, LINK = 0x8fe0c0ff;
  const img = new Image(W, H).fill(GREEN);
  img.composite(new Image(W - 80, H - 80).fill(WHITE).roundCorners(36), 40, 40);
  const text = async (s: string, size: number, color: number, x: number, y: number, font: Uint8Array, align = 'left') => {
    const t = await Image.renderText(font, size, s, color);
    const px = align === 'center' ? Math.round((W - t.width) / 2) : align === 'right' ? x - t.width : x;
    img.composite(t, px, y);
  };
  const fit = async (s: string, size: number, font: Uint8Array, max: number) => {
    let sz = size;
    while (sz > 18) { const t = await Image.renderText(font, sz, s, INK); if (t.width <= max) break; sz -= 2; }
    return sz;
  };
  await text('IQ test · Geo', 30, GREEN, 90, 88, fonts.bold);
  await text(o.link.replace('https://', ''), 26, MUTED, W - 90, 92, fonts.reg, 'right');
  await text(o.label, await fit(o.label, 40, fonts.reg, W - 160), MUTED, 0, 170, fonts.reg, 'center');
  // "13/15": score big, total smaller, centred together.
  const big = await Image.renderText(fonts.bold, 210, String(o.score), GREEN);
  const small = await Image.renderText(fonts.bold, 90, '/' + o.total, MUTED);
  const bx = Math.round((W - big.width - small.width - 10) / 2);
  img.composite(big, bx, 220);
  img.composite(small, bx + big.width + 10, 220 + big.height - small.height - 18);
  await text(o.cls, await fit(o.cls, 50, fonts.bold, W - 160), INK, 0, 480, fonts.bold, 'center');
  // One square per question.
  const n = o.total, gap = 10, size = Math.floor((W - 180 - gap * (n - 1)) / n), x0 = Math.round((W - (size * n + gap * (n - 1))) / 2);
  for (let i = 0; i < n; i++) img.composite(new Image(size, size).fill(i < o.score ? GREEN : EMPTY).roundCorners(8), x0 + i * (size + gap), 600);
  await text(o.timeLine, await fit(o.timeLine, 32, fonts.reg, W - 160), INK, 0, 700, fonts.reg, 'center');
  if (o.rankLine) {
    const chip = await Image.renderText(fonts.bold, 32, o.rankLine, GREEN);
    const cw = chip.width + 60;
    const chipImg = new Image(cw, 66).fill(SOFT).roundCorners(33);
    chipImg.composite(chip, 30, Math.round((66 - chip.height) / 2));
    img.composite(chipImg, Math.round((W - cw) / 2), 770);
  }
  const fy = H - 40 - 130;
  img.composite(new Image(W - 80, 130).fill(INK).roundCorners(36), 40, fy);
  img.drawBox(40, fy, W - 80, 40, INK);
  await text(o.cta, await fit(o.cta, 34, fonts.bold, W - 160), WHITE, 0, fy + 28, fonts.bold, 'center');
  await text(o.link.replace('https://', ''), 26, LINK, 0, fy + 80, fonts.reg, 'center');
  return await img.encodeJPEG(86);
}
