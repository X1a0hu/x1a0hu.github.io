(() => {
  'use strict';

  const T = window.THREE;
  const { box, mesh, texture, print, fitText, disc } = window.HulabObjects;
  const tau = Math.PI * 2;
  const surface = options => new T.MeshStandardMaterial(options);

  // These inserts are typeset from the collection metadata, including the owner's note.
  function inserts(item, image, count) {
    const paper = item.color || '#272726';
    const ink = new T.Color(paper).getHSL({}).l > .35 ? '#141414' : '#f5f3ee';
    const edition = `${item.year}   /   ${count} CD`;
    const spine = print(1536, 96, (ctx, w, h) => {
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = ink;
      ctx.font = 'bold 46px "Space Grotesk", sans-serif';
      ctx.textBaseline = 'middle';
      fitText(ctx, item.title, 30, 49, 840);
      ctx.textAlign = 'right';
      ctx.font = '36px sans-serif';
      fitText(ctx, item.creator, 1200, 49, 296);
      ctx.fillRect(1230, 20, 3, 56);
      ctx.font = '32px "IBM Plex Mono", monospace';
      fitText(ctx, edition, 1500, 49, 230);
    });
    const back = print(1400, 1220, (ctx, w, h) => {
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = ink;
      ctx.font = '30px "IBM Plex Mono", monospace';
      ctx.fillText('HULAB    /    COMPACT DISC', 80, 104);
      ctx.textAlign = 'right';
      ctx.fillText(edition, w - 80, 104);
      ctx.textAlign = 'left';
      ctx.fillRect(80, 146, w - 160, 3);
      ctx.drawImage(image, 80, 230, 550, 550);
      ctx.font = '700 62px "Space Grotesk", sans-serif';
      fitText(ctx, item.title, 700, 306, 620);
      ctx.font = '36px sans-serif';
      fitText(ctx, item.creator, 700, 379, 620);
      ctx.fillRect(700, 440, 620, 2);
      ctx.font = '32px sans-serif';
      let line = '', y = 525;
      for (const ch of item.note || '') {
        if (ctx.measureText(line + ch).width > 616) {
          ctx.fillText(line, 700, y);
          line = '';
          y += 56;
          if (y > 920) break;
        }
        line += ch;
      }
      ctx.fillText(line, 700, y);
      ctx.fillRect(80, 1026, w - 160, 3);
      ctx.font = '36px "Space Grotesk", sans-serif';
      fitText(ctx, item.edition || edition, 80, 1120, w - 160);
    });
    const stock = map => surface({ map, roughness: .65 });
    return { spine: stock(spine), back: stock(back), cover: stock(texture(image)) };
  }

  // Bake a restrained spectrum into the aluminium layer so it survives GLB export.
  function foil(item, number) {
    const map = print(1024, 1024, (ctx, w, h) => {
      ctx.translate(w / 2, h / 2);
      const glow = ctx.createConicGradient(.27 + number * .31, 0, 0);
      const ramp = ['#abb4bd', '#f7ffff', '#c2ddff', '#bfb0f2', '#f4c4e2', '#ffe7bc',
        '#c1f8ef', '#d8feff', '#ffffff', '#b7c2d0', '#89949f', '#e3e9ec', '#bac7d3', '#abb4bd'];
      for (const offset of [0, .5]) {
        ramp.forEach((color, i) => glow.addColorStop(offset + .5 * i / (ramp.length - 1), color));
      }
      ctx.fillStyle = glow;
      ctx.fillRect(-512, -512, 1024, 1024);
      function ring(radius, lineWidth, color) {
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, tau);
        ctx.stroke();
      }
      ring(495, 16, '#ffffff5c');
      ring(502, 3, '#3b435e99');
      ring(470, 2, '#101c4040');
      ring(168, 35, '#17263652');
      ring(187, 3, '#ffffffbb');
      ring(145, 4, '#2e314a');
      ring(142, 3, '#f2f5fa');
      for (let r = 206; r < 470; r += 3) ring(r, .9, '#19233312');
      if (!number) return;
      ctx.fillStyle = '#161a21';
      ctx.textAlign = 'center';
      ctx.font = 'bold 56px "Space Grotesk", sans-serif';
      fitText(ctx, item.title, 0, -277, 604);
      ctx.font = '28px sans-serif';
      fitText(ctx, item.creator, 0, -221, 514);
      ctx.font = 'bold 40px "IBM Plex Mono", monospace';
      ctx.fillText(`CD ${String(number).padStart(2, '0')}`, -317, 15);
      ctx.fillText(String(item.year), 312, 15);
      ctx.fillStyle = item.color || '#222';
      ctx.fillRect(-44, 240, 88, 14);
      ctx.fillStyle = '#15181d';
      ctx.font = 'bold 33px "Space Grotesk", sans-serif';
      ctx.fillText('COMPACT DISC', 0, 314);
      ctx.font = '22px "IBM Plex Mono", monospace';
      ctx.fillText('D I G I T A L   A U D I O', 0, 351);
    });
    return surface({ map, metalness: .39, roughness: .29 });
  }

  function jewelCase({ item, image }) {
    const count = T.MathUtils.clamp(Math.round(item.discCount || 1), 1, 3);
    const root = new T.Group();
    root.name = item.title;
    const assembly = new T.Group();
    root.add(assembly);
    const { spine, cover, back } = inserts(item, image, count);
    const tray = surface({ color: '#202123', roughness: .42 });
    const black = surface({ color: '#0c0c0d', roughness: .3 });
    const acrylic = surface({ color: '#dbe6eb', roughness: .14, metalness: .21, transparent: true, opacity: .42, depthWrite: false });
    const rim = surface({ color: '#b3bcc2', roughness: .22, metalness: .6 });
    const clear = surface({ color: '#edf4ff', roughness: .11, transparent: true, opacity: .065, depthWrite: false });
    const rosette = surface({ color: '#27282a', roughness: .26 });

    // Dimensions in mm. Stack thickness is added behind the lid in multi-disc cases.
    const floor = -3.6 - 1.5 * (count - 1);
    const depth = 1.5 - floor;
    const discX = 6.4;
    const hingeX = -64.2;
    function face(parent, w, h, material, x, y, z, rotation = 0) {
      const sheet = mesh(parent, new T.PlaneGeometry(w, h), material, x, y, z);
      sheet.rotation.y = rotation;
      return sheet;
    }
    const base = new T.Group();
    base.name = 'Tray';
    assembly.add(base);
    box(base, 141.8, 124.8, 1.4, clear, 0, 0, floor - .88, .46);
    face(base, 139, 122.2, back, 0, 0, floor - .3, Math.PI);
    box(base, 139.2, 122.4, 1.05, black, 0, 0, floor + .4, .32);
    for (const sign of [-1, 1]) {
      box(base, 141.8, 1.18, depth + .9, acrylic, 0, 61.84 * sign, floor + depth / 2 - .2, .25);
      box(base, 1.16, 122.5, depth + .95, acrylic, 70.23 * sign, 0, floor + depth / 2 - .2, .24);
      const end = face(base, 120, depth, spine, sign * 69.77, 0, floor + depth / 2);
      end.rotation.set(0, sign * Math.PI / 2, -sign * Math.PI / 2, 'YXZ');
      box(base, 138, .37, .4, rim, 0, sign * 62.08, floor - 1.2);
    }

    // Circular recess in the injection-moulded tray and a sprung retaining hub.
    const shape = new T.Shape();
    shape.moveTo(-56.6, -61.1);
    shape.lineTo(69, -61.1);
    shape.lineTo(69, 61.1);
    shape.lineTo(-56.6, 61.1);
    shape.closePath();
    const cutout = new T.Path();
    cutout.absarc(discX, 0, 60.6, 0, tau, true);
    shape.holes.push(cutout);
    mesh(base, new T.ExtrudeGeometry(shape, {
      depth: depth - 1.45, curveSegments: 64, bevelSize: .12, bevelThickness: .12, bevelSegments: 2,
    }), tray, 0, 0, floor + .93);
    box(base, 12.7, 122, depth + 2.6, black, -63.2, 0, floor + depth / 2 + 1.45, .26);
    for (let i = 0; i < 15; i++) box(base, .38, 120, .35, tray, -68.7 + i * .78, 0, 4.31, .12);
    for (let i = 0; i < 14; i++) {
      const angle = tau * i / 14;
      const tooth = box(base, 2.56, 4.2, depth - .3, rosette,
        discX + Math.sin(angle) * 5.15, Math.cos(angle) * 5.15, floor + depth / 2 + .75, .38);
      tooth.rotation.z = -angle;
    }
    mesh(base, new T.CylinderGeometry(3.05, 3.4, depth - .3, 36), black,
      discX, 0, floor + depth / 2 + .55).rotation.x = Math.PI / 2;

    const lid = new T.Group();
    lid.name = 'Hinged lid';
    lid.position.set(hingeX, 0, 2.55);
    assembly.add(lid);
    const cx = discX - hingeX;
    box(lid, 126.6, 124.7, .94, clear, cx, 0, 2.08, .44);
    box(lid, 120.2, 120.2, .86, tray, cx, 0, .94, .12);
    face(lid, 120, 120, cover, cx, 0, 1.4);
    face(lid, 120, 120, cover, cx, 0, .48, Math.PI);
    for (const side of [-1, 1]) {
      box(lid, 133.8, 1.38, 3.12, acrylic, 67.4, side * 61.75, .88, .45);
      box(lid, 1.35, 121.8, 2.86, acrylic, cx + 62.8 * side, 0, 1.04, .42);
      box(lid, .45, 121.8, .4, rim, cx + 62.8 * side, 0, 2.3);
      box(lid, 126, .42, .45, rim, cx, side * 61.94, 2.26);
      mesh(lid, new T.CylinderGeometry(2.35, 2.35, 3.35, 32), rim, 0, side * 61.1, 0);
      mesh(lid, new T.CylinderGeometry(1.58, 1.58, 3.66, 32), black, 0, side * 61.11, 0);
      for (const offset of [-44, 44]) box(lid, 13, 5.4, .78, acrylic, cx + offset, side * 58.8, .02, .3);
      for (const offset of [-24, 24]) box(lid, 3.3, 7.5, .92, acrylic, cx + side * 60.5, offset, -.04, .36);
    }

    const underside = foil(item, 0);
    const plates = Array.from({ length: count }, (_, i) => {
      const plate = disc(assembly, 59.78, 16.45, 1.15, foil(item, i + 1), underside, rim);
      plate.name = `CD ${i + 1}`;
      disc(plate, 16.43, 7.5, 1.2, acrylic, acrylic, rim);
      disc(plate, 60, 59.8, 1.13, acrylic, acrylic, acrylic);
      for (const r of [9.2, 13.3]) mesh(plate, new T.TorusGeometry(r, .19, 8, 80), rim, 0, 0, .61);
      return plate;
    });

    function pose(t, center = true) {
      const angle = t * Math.PI * .913;
      lid.rotation.y = -angle;
      // Lift the other discs off the hub before fanning them out to the right.
      const lift = T.MathUtils.smoothstep(t, .34, .62);
      const spread = T.MathUtils.smoothstep(t, .54, 1);
      const pitch = count === 3 ? 67 : 83;
      plates.forEach((plate, i) => {
        plate.position.set(discX + pitch * i * spread, (i === 1 ? 10 : -8) * Math.min(i, 1) * spread,
          floor + 1.92 + i * (1.5 + 15 * lift));
        plate.rotation.z = -i * .095 * spread;
        plate.rotation.y = -i * .072 * spread;
      });
      if (!center) return;
      const left = Math.min(-71, hingeX + 134 * Math.cos(angle));
      const right = Math.max(71, discX + 60 + pitch * (count - 1) * spread);
      const front = Math.max(5.1, 2.55 + 134 * Math.sin(angle), plates.at(-1).position.z + 1);
      assembly.position.set(-(left + right) / 2, count > 1 ? -4 * spread : 0, -(floor - 1.58 + front) / 2);
    }
    pose(1);
    return { root, pose, initial: 1, action: ['打开盒盖', '合上盒盖'] };
  }

  window.HulabObjects.cd = jewelCase;
})();
