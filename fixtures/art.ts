import sharp from "sharp";
// A seeded, layered screen print for the sample hiking club.
export async function poster() {
  let seed = 77;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let svg =
    '<svg width="1800" height="720" xmlns="http://www.w3.org/2000/svg"><rect width="1800" height="720" fill="#f9f5e9"/><circle cx="1260" cy="221" r="143" fill="#f38c50"/>';
  function path(color: string, points: string) {
    svg += '<path fill="' + color + '" d="M' + points + 'Z"/>';
  }
  function ridge(points: number[], color: string, trees = 0) {
    let line = "";
    const step = 1800 / (points.length - 1);
    for (let x = 0; x < 1800; x += 3) {
      const i = Math.floor(x / step),
        y =
          points[i] +
          (points[i + 1] - points[i]) * (x / step - i) +
          random() * 5 +
          Math.sin(x / 16) * 4 +
          Math.sin(x / 7) * 2;
      line += x + " " + y + " ";
      if (trees && random() > 0.35) {
        const h = trees * (0.1 + random() ** 3),
          w = h * 0.15;
        for (let j = 0; j < 4; j++) {
          const top = y - h + j * h * 0.17,
            span = w * (0.5 + j / 5);
          path(
            color,
            x +
              " " +
              top +
              " " +
              (x - span) +
              " " +
              (top + h * 0.54) +
              " " +
              (x + span) +
              " " +
              (top + h * 0.54),
          );
        }
      }
    }
    path(color, line + "1800 720 0 720");
  }
  ridge(
    [
      222, 165, 248, 278, 241, 316, 226, 197, 267, 213, 178, 238, 287, 230, 270,
      235, 210, 135, 197, 144, 93,
    ],
    "#e5c6a0",
  );
  ridge(
    [
      115, 209, 174, 241, 330, 275, 322, 253, 318, 337, 298, 357, 288, 321, 282,
      204, 228, 133, 218,
    ],
    "#97afa5",
  );
  ridge(
    [
      148, 233, 259, 340, 368, 342, 398, 334, 397, 377, 345, 363, 310, 274, 238,
      175,
    ],
    "#5b8986",
  );
  ridge(
    [269, 310, 361, 389, 425, 448, 405, 438, 431, 390, 345, 284, 311, 228, 214],
    "#316965",
    23,
  );
  path("#8bb5a8", "0 452 H1800 V720 H0");
  for (let i = 0; i < 220; i++) {
    const x = random() * 1800,
      y = 452 + random() * 270;
    path(
      x > 1120 && x < 1430 ? "#f3cd94" : "#b8cabc",
      x + " " + y + "h" + (random() * 100 + 25) + "l-50 2",
    );
  }
  ridge(
    [
      381, 430, 467, 518, 551, 746, 836, 805, 870, 822, 716, 643, 560, 478, 446,
      416, 392,
    ],
    "#194a43",
    82,
  );
  ridge(
    [
      435, 495, 584, 627, 651, 700, 805, 829, 847, 803, 800, 749, 726, 703, 659,
      598, 556, 514, 482,
    ],
    "#0d332e",
    176,
  );
  for (const [x, y] of [
    [445, 121],
    [508, 134],
    [480, 87],
    [1380, 75],
  ]) {
    svg +=
      '<path d="M' +
      x +
      " " +
      y +
      'q12 -2 20 8q8 -12 23 -11q-15 5 -23 17q-8 -11 -20 -14" fill="#163e35"/>';
  }
  const raw = await sharp(Buffer.from(svg + "</svg>"))
    .removeAlpha()
    .raw()
    .toBuffer();
  for (let i = 0; i < raw.length; i += 3) {
    if (raw[i] === 249 && raw[i + 1] === 245) continue;
    const n = (random() - 0.5) * 21;
    for (let j = 0; j < 3; j++)
      raw[i + j] = Math.max(0, Math.min(255, raw[i + j] + n));
  }
  return sharp(raw, { raw: { width: 1800, height: 720, channels: 3 } })
    .png()
    .toBuffer();
}
