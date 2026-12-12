(() => {
  'use strict';

  const { mesh, print } = window.HulabObjects;
  const { BufferGeometry, Float32BufferAttribute, Group, MeshStandardMaterial } = window.THREE;
  const W = 170, H = 68, seam = 141, thickness = 0.46;
  const radius = 3, notch = 3.3, punch = 0.35, holes = 23;

  // Cross-sections run from the bottom edge to the top. Each perforation
  // splits a strip into two, with the vertices meeting again at either tip.
  function section(x) {
    const cornerX = Math.max(0, radius - Math.min(x, W - x));
    const corner = radius - Math.sqrt(Math.max(0, radius ** 2 - cornerX ** 2));
    const cut = Math.sqrt(Math.max(0, notch ** 2 - (x - seam) ** 2));
    const edge = Math.max(corner, cut);
    const gap = x > seam - punch && x < seam + punch
      ? 0.92 * Math.sqrt(1 - ((x - seam) / punch) ** 2) : 0;
    const profile = [edge];
    for (let i = 0; i < holes; i++) {
      const center = H / 2 + (i - (holes - 1) / 2) * 2.55;
      profile.push(center - gap, center + gap);
    }
    profile.push(H - edge);
    return { x, profile };
  }

  function cardstock(root, face, back) {
    const xs = [0, W, radius, W - radius, seam - notch, seam + notch, seam - punch, seam + punch];
    for (let x = 5; x < W; x += 5) xs.push(x);
    for (let i = 1; i < 10; i++) {
      const s = Math.sin(i * Math.PI / 20);
      xs.push(radius * (1 - s), W - radius * (1 - s), seam - notch * s, seam + notch * s);
      if (i % 2 === 0) xs.push(seam - punch * s, seam + punch * s);
    }
    xs.push(seam);
    const sections = [...new Set(xs)].sort((a, b) => a - b).map(section);
    const geometry = (positions, indices, uvs) => {
      const geo = new BufferGeometry();
      geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
      if (uvs) geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    };
    // A shallow arch across the long axis and a slight lift at the stub.
    function point(x, y, side) {
      const u = (x - W / 2) / (W / 2);
      const z = 1.25 - 2.9 * u * u + 2.3 * Math.max(0, (x - seam) / (W - seam)) ** 2;
      return [x - W / 2, y - H / 2, z + side * thickness / 2];
    }
    const walls = [], edges = [];
    function wall(a, b, row, next = row) {
      const k = walls.length / 3;
      for (const side of [-1, 1]) {
        walls.push(...point(a.x, a.profile[row], side), ...point(b.x, b.profile[next], side));
      }
      edges.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    for (const side of [1, -1]) {
      const vertices = [], uv = [], triangles = [];
      let last;
      sections.forEach(({ x, profile }, i) => {
        const col = profile.map(y => {
          vertices.push(...point(x, y, side));
          uv.push(side > 0 ? x / W : 1 - x / W, y / H);
          return vertices.length / 3 - 1;
        });
        if (last) {
          const a = sections[i - 1], b = sections[i];
          for (let j = 0; j < col.length; j += 2) {
            const quad = [last[j], col[j], last[j + 1], col[j], col[j + 1], last[j + 1]];
            triangles.push(...(side > 0 ? quad : quad.reverse()));
            if (side < 0) continue;
            if (j === 0 || (a.x >= seam - punch && b.x <= seam + punch)) wall(a, b, j);
            if (j === holes * 2 || (a.x >= seam - punch && b.x <= seam + punch)) wall(b, a, j + 1);
            if (i === 1) wall(a, a, j + 1, j);
            if (i === sections.length - 1) wall(b, b, j, j + 1);
          }
        }
        last = col;
      });
      const panel = mesh(root, geometry(vertices, triangles, uv), side > 0 ? face : back);
      panel.name = side > 0 ? 'Ticket print' : 'Concert memory';
    }
    mesh(root, geometry(walls, edges), new MeshStandardMaterial({ color: 0xded5bc, roughness: .95 })).name = 'Paper edges';
  }

  const mono = '"IBM Plex Mono", monospace';
  const sans = '"Space Grotesk", "PingFang SC", "Microsoft YaHei", sans-serif';
  const serif = '"Songti SC", "SimSun", serif';
  const display = 'Anton, Impact, sans-serif';
  const colors = {
    ocean: { base: '#082544', text: '#f3f6f9', accent: '#8cd8fc', stub: '#cae9f7', ink: '#051d33' },
    prism: { base: '#2b2b43', text: '#fff7ed', accent: '#efc8b4', stub: '#e7d5e8', ink: '#29283e' },
    mint: { base: '#82f8d8', text: '#091510', accent: '#0e251d', stub: '#081713', ink: '#82f8d8' },
    woodblock: { base: '#a22529', text: '#fff0c7', accent: '#ffdb9d', stub: '#123a32', ink: '#ffdfad' },
  };

  // Coordinates for the print design use tenths of a millimetre.
  function lettering(ctx, text, x, y, width, font, color, align = 'left') {
    if (!text) return;
    ctx.font = font;
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, width);
  }

  function line(ctx, x, y, width, color, weight = 2) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, weight);
  }

  function foil(ctx, theme) {
    const gradient = ctx.createLinearGradient(0, 0, 0, H * 10);
    const inks = theme === 'prism' ? ['#87adce', '#f7ccc3', '#b9ffd9', '#efcbff', '#95c4ff', '#f9dfc8']
      : ['#917c59', '#ffdca2', '#ffeecc', '#af8867', '#fbeac5'];
    inks.forEach((color, i) => gradient.addColorStop(i / (inks.length - 1), color));
    return gradient;
  }

  function artwork(ctx, image, theme, palette) {
    if (image?.width && image?.height) {
      const w = image.naturalWidth || image.width, h = image.naturalHeight || image.height;
      // The wide woodcut has tour dates above the illustrated mountain range.
      const crop = theme === 'woodblock' ? h * .44 : Math.min(h, w * 680 / 480);
      const sw = crop * 480 / 680;
      const sx = (w - sw) * (theme === 'woodblock' ? .7 : .5);
      const sy = theme === 'woodblock' ? h * .113 : (h - crop) / 2;
      ctx.drawImage(image, sx, sy, sw, crop, 0, 0, 480, 680);
    }
    if (theme === 'mint') {
      line(ctx, 480, 0, 6, palette.text, 680);
      return;
    }
    line(ctx, 480, 0, 9, foil(ctx, theme), 680);
    // Fine engraved stock pattern beneath the overprinted title.
    ctx.save();
    ctx.beginPath();
    ctx.rect(490, 0, 920, 680);
    ctx.clip();
    ctx.strokeStyle = palette.accent;
    ctx.globalAlpha = theme === 'woodblock' ? .16 : .095;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 60; i++) {
      ctx.beginPath();
      if (theme === 'prism') {
        ctx.arc(1295 + i * 1.45, 132 + i * .62, 94 + i * 5, 0, 2 * Math.PI);
      } else {
        ctx.moveTo(490, 670 - 11 * i);
        ctx.bezierCurveTo(825, 740 - 12 * i, 972, 130 + i * 3, 1420, 180 - 7 * i);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function front(ctx, item, image, palette) {
    const { base, text, accent, ink, stub } = palette;
    const theme = item.ticketTheme;
    line(ctx, 0, 0, 1700, base, 680);
    artwork(ctx, image, theme, palette);
    const left = 540, width = 812;
    const label = (content, y, font, color = text, max = width) => lettering(ctx, content, left, y, max, font, color);
    label(item.subtitle || item.city, 83, `29px ${mono}`, accent);
    line(ctx, left, 113, width, accent, 2);
    if (theme === 'mint') {
      label(item.title, 250, `bold 104px ${sans}`);
      label(item.creator, 334, `bold 41px ${sans}`);
      label(item.schedule?.map(row => `${row.k}  ${row.v}`).join('     /     '), 400, `bold 29px ${sans}`);
    } else {
      label(item.creator, 196, `bold 44px ${sans}`, accent, 560);
      if (item.seal) {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 3;
        ctx.strokeRect(1225, 148, 126, 58);
        lettering(ctx, item.seal, 1288, 190, 108, `bold 32px ${serif}`, accent, 'center');
      }
      label(item.displayTitle || item.title, 335, `bold 114px ${theme === 'woodblock' ? serif : sans}`,
        theme === 'prism' ? foil(ctx, theme) : text);
      label(item.displaySub || item.seat || item.city, 401, `34px ${sans}`, text);
    }
    line(ctx, left, 448, width, accent, 2);
    label(item.date || item.year, 541, `70px ${display}`, text, 440);
    lettering(ctx, item.time, 1352, 537, 343, `bold 47px ${sans}`, text, 'right');
    label(item.venue, 614, `bold 39px ${sans}`);

    line(ctx, seam * 10, 0, 290, stub, 680);
    const center = 1555;
    const tag = (value, y, font) => lettering(ctx, value, center, y, 209, font, ink, 'center');
    tag(item.cityCode || item.city, 127, `90px ${display}`);
    tag(item.stubDate || item.date, 186, `bold 43px ${sans}`);
    // A decorative stripe pattern, independent of the personal ticket number.
    for (let y = 233, i = 1; y < 515; i++) {
      const weight = (i * 7 % 11) + 2;
      line(ctx, 1468, y, 174, ink, weight);
      y += weight + 3 + i % 4;
    }
    tag(item.serial, 581, `29px ${mono}`);
    tag(item.stubDay || item.year, 630, `25px ${mono}`);
  }

  function reverse(ctx, item, palette) {
    const { base, text, stub, ink } = palette;
    const dark = '#121513';
    line(ctx, 0, 0, 1700, '#eee9dc', 680);
    line(ctx, 0, 0, 290, base, 680);
    ctx.save();
    ctx.translate(146, 340);
    ctx.rotate(-Math.PI / 2);
    lettering(ctx, 'HULAB', 0, 20, 535, `170px ${display}`, text, 'center');
    lettering(ctx, item.serial || item.date, 0, 93, 500, `37px ${mono}`, text, 'center');
    ctx.restore();
    lettering(ctx, 'LIVE ARCHIVE', 367, 105, 520, `56px ${display}`, dark);
    lettering(ctx, item.date, 1624, 103, 480, `44px ${mono}`, dark, 'right');
    line(ctx, 367, 136, 1257, dark, 4);
    lettering(ctx, item.title, 367, 227, 1257, `bold 61px ${sans}`, dark);
    lettering(ctx, [item.city, item.venue].filter(Boolean).join('   /   '), 367, 295, 1257, `35px ${sans}`, dark);
    ctx.font = `bold 45px ${sans}`;
    const note = item.note || '';
    const lineCount = Math.max(1, Math.ceil(ctx.measureText(note).width / 1220));
    const lines = [''];
    const target = ctx.measureText(note).width / lineCount;
    for (const char of note) {
      if (lines.length < lineCount && ctx.measureText(lines.at(-1)).width >= target && !'，。！？、'.includes(char)) lines.push('');
      lines[lines.length - 1] += char;
    }
    const size = Math.min(45, 150 / Math.max(1, lines.length - 1) / 1.5);
    lines.forEach((note, i) => lettering(ctx, note, 367, 383 + i * size * 1.5, 1257, `bold ${size}px ${sans}`, dark));
    line(ctx, 367, 552, 1257, dark);
    lettering(ctx, item.creator, 367, 623, 890, `bold 36px ${sans}`, dark);
    line(ctx, 1326, 575, 298, ink, 64);
    lettering(ctx, '演出纪念票', 1475, 620, 240, `bold 31px ${sans}`, stub, 'center');
  }

  function paper(item, image, isFront) {
    const theme = item.ticketTheme;
    const palette = colors[theme] || colors.ocean;
    const map = print(W * 12, H * 12, ctx => {
      ctx.scale(1.2, 1.2);
      if (isFront) front(ctx, item, image, palette);
      else reverse(ctx, item, palette);
    });
    // Rough paper with a narrow foil accent beside the artwork. The two
    // channels share a single linear texture for the exported glTF material.
    const stock = print(850, 340, (ctx, width, height) => {
      const pixels = ctx.createImageData(width, height);
      const data = pixels.data;
      let seed = 9125;
      for (let i = 0; i < data.length; i += 4) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        const x = (i / 4) % width;
        const foil = isFront && theme !== 'mint' && x >= 240 && x < 245;
        data[i] = 255;
        data[i + 1] = foil ? 52 : 157 + (seed >>> 26);
        data[i + 2] = foil ? 205 : 0;
        data[i + 3] = 255;
      }
      ctx.putImageData(pixels, 0, 0);
    });
    stock.colorSpace = window.THREE.NoColorSpace;
    return new MeshStandardMaterial({
      map, color: isFront ? 0xffffff : 0xdddddd,
      roughnessMap: stock, metalnessMap: stock, metalness: 1,
    });
  }

  window.HulabObjects.ticket = ({ item, image }) => {
    const root = new Group();
    root.name = item.title;
    cardstock(root, paper(item, image, true), paper(item, image, false));
    const pose = t => { root.rotation.y = t * Math.PI; };
    return { root, pose, initial: 0, action: ['查看背面', '查看正面'] };
  };
})();
