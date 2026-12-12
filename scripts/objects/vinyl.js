(() => {
  'use strict';

  const { THREE: T, HulabObjects: objects } = window;
  const { box, mesh, print, fitText } = objects;
  const paper = map => new T.MeshStandardMaterial({ map, roughness: .85 });
  const darkInk = '#292924';
  const hole = 3.63;
  const labelRadius = 45;
  const mono = '"IBM Plex Mono", monospace';
  const sans = '"Space Grotesk", "Microsoft YaHei", sans-serif';

  function fibers(ctx, w, h) {
    // The same pressed-paper flecks should survive a re-open or GLB export.
    let seed = 31;
    const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
    ctx.fillStyle = 'rgba(76,65,49,.07)';
    for (let i = 0; i < w * h / 28; i++) ctx.fillRect(random() * w, random() * h, 1.6, .96);
  }

  function jacketBack(item, size) {
    return print(1024, 1024, (ctx, w, h) => {
      ctx.fillStyle = '#e9e6de';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = darkInk;
      ctx.font = `25px ${mono}`;
      ctx.fillText(`${size}″     /     LP`, 62, 84);
      ctx.textAlign = 'right';
      ctx.fillText(item.year || '', 962, 84);
      ctx.fillRect(62, 112, 900, 2);
      ctx.textAlign = 'left';
      ctx.font = `700 86px ${sans}`;
      fitText(ctx, item.title, 62, 244, 900);
      ctx.font = `700 44px ${sans}`;
      fitText(ctx, item.creator, 62, 316, 900);
      // A blind-emboss motif carried through from the front sleeve.
      for (let i = 0; i < 33; i++) {
        ctx.fillStyle = i % 6 ? '#a8a59b' : darkInk;
        ctx.fillRect(64 + 28 * i, 418, 3, 340);
      }
      ctx.fillStyle = darkInk;
      ctx.fillRect(62, 863, 900, 2);
      ctx.font = `26px ${sans}`;
      fitText(ctx, item.edition || item.title, 62, 929, 900);
      fibers(ctx, w, h);
    });
  }

  function coverGeometry(width, embossed) {
    if (!embossed) return new T.PlaneGeometry(width, width);
    // Sample the 33 raised parallel folds in the 500 × 500 cover's UV space.
    // The photographed insert sits at a slight angle inside the outer sleeve.
    const columns = [[0, 0]];
    for (let i = 0; i < 33; i++) {
      const center = 110 + i * 8.38;
      columns.push([center - 1.9, 0], [center, .42], [center + 1.9, 0]);
    }
    columns.push([500, 0]);
    const rows = [[0, 0], [136, 0], [137, 1], [374, 1], [375, 0], [500, 0]];
    const geo = new T.PlaneGeometry(width, width, columns.length - 1, rows.length - 1);
    const { position, uv } = geo.attributes;
    let index = 0;
    for (const [y, fade] of rows) {
      for (const [x, rise] of columns) {
        const u = (x === 0 || x === 500 ? x : x + (y - 137) * .052) / 500;
        const v = 1 - (y === 0 || y === 500 ? y : y - (x - 110) * .055) / 500;
        position.setXYZ(index, width * (u - .5), width * (v - .5), rise * fade);
        uv.setXY(index++, u, v);
      }
    }
    geo.computeVertexNormals();
    return geo;
  }

  function sleeve(parent, item, image, size, width) {
    const jacket = new T.Group();
    jacket.name = 'Paper sleeve';
    parent.add(jacket);
    const front = print(1024, 1024, (ctx, w, h) => {
      ctx.drawImage(image, 0, 0, w, h);
      fibers(ctx, w, h);
      const fold = ctx.createLinearGradient(0, 0, 15, 0);
      fold.addColorStop(0, '#35271930');
      fold.addColorStop(.43, '#ffffff45');
      fold.addColorStop(.73, '#20180425');
      fold.addColorStop(1, '#20180400');
      ctx.fillStyle = fold;
      ctx.fillRect(0, 0, 15, h);
    });
    const relief = item.cover?.endsWith('yao-xiangjianhenwan-24.jpg');
    const depth = 4.5;
    const card = new T.MeshStandardMaterial({ color: '#e3dfd7', roughness: .88 });
    // Two separate paper boards, folded and glued on three edges. The mouth faces +X.
    for (const side of [1, -1]) {
      box(jacket, width, width, .45, card, 0, 0, side * 2, .15);
      box(jacket, width - .5, .55, 3.55, card, .25, side * (width - .55) / 2, 0, .2);
      const surface = side === 1 ? front : jacketBack(item, size);
      const face = mesh(jacket, coverGeometry(width - .3, side === 1 && relief), paper(surface), 0, 0, side * (depth / 2));
      face.rotation.y = side === 1 ? 0 : Math.PI;
      face.name = side === 1 ? 'Front artwork' : 'Back insert';
    }
    box(jacket, .55, width, 3.55, card, -(width - .55) / 2, 0, 0, .2);
    const spine = print(1024, 24, (ctx, w, h) => {
      ctx.fillStyle = '#eeece5';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = darkInk;
      ctx.font = `bold 17px ${sans}`;
      fitText(ctx, `${item.creator}     /     ${item.title}`, 44, 18, 740);
      ctx.textAlign = 'right';
      ctx.fillText(item.year || '', 970, 18);
    });
    const printSpine = mesh(jacket, new T.PlaneGeometry(width, depth - .1), paper(spine), -width / 2 - .03);
    printSpine.rotation.set(0, -Math.PI / 2, -Math.PI / 2);
    return jacket;
  }

  function labelArt(item, side, size) {
    return print(768, 768, (ctx, w, h) => {
      const ink = side === 'A' ? '#ebe6dc' : darkInk;
      ctx.fillStyle = side === 'A' ? darkInk : '#ebe6dc';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = ctx.strokeStyle = ink;
      ctx.translate(w / 2, h / 2);
      ctx.textAlign = 'center';
      ctx.lineWidth = 2;
      for (const r of [360, 351, 62]) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, 2 * Math.PI);
        ctx.stroke();
      }
      ctx.font = `bold 42px ${sans}`;
      fitText(ctx, item.creator, 0, -218, 410);
      ctx.font = `bold 67px ${sans}`;
      fitText(ctx, item.title, 0, -116, 534);
      ctx.font = `32px ${mono}`;
      ctx.fillText(`${size}″ LP`, -185, 10);
      ctx.fillText(item.year || '', 185, 10);
      ctx.font = '142px Anton, sans-serif';
      ctx.fillText(side, 0, 255);
      for (let i = 0; i < 7; i++) {
        ctx.fillRect(-164 + i * 14, 159, 3, 60);
        ctx.fillRect(77 + i * 14, 159, 3, 60);
      }
      ctx.resetTransform();
      fibers(ctx, w, h);
    });
  }

  function cutSurface(radius, color, bands, light) {
    return print(1536, 1536, (ctx, w, h) => {
      const scale = w / (2 * radius);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w / 2, h / 2);
      ctx.scale(scale, scale);
      const stroke = (r, width, ink) => {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, 2 * Math.PI);
        ctx.lineWidth = width;
        ctx.strokeStyle = ink;
        ctx.stroke();
      };
      for (let r = labelRadius + 9, i = 0; r < radius - 3; r += .29, i++) {
        if (bands.some(mark => Math.abs(mark - r) < .67)) continue;
        const contrast = .2 + .075 * Math.sin(i * .47) + .03 * Math.cos(i * 2.6);
        stroke(r, .15, light ? `rgba(55,46,33,${contrast})` : `rgba(206,208,213,${contrast / 2})`);
      }
      for (const mark of [...bands, radius - 2.5, labelRadius + 8.5, labelRadius + 2]) {
        stroke(mark, .32, '#19140c99');
        stroke(mark - .35, .3, '#ffffffab');
      }
      // Soft fan-shaped striations supplement the reflection on the pressed groove field.
      const sheen = ctx.createConicGradient(.43, 0, 0);
      for (const offset of [0, .5]) {
        for (const [t, value] of [[0, '#ffffff00'], [.065, '#ffffff57'], [.14, '#ffffff00'],
          [.22, '#33271b12'], [.31, '#ffffff00'], [.34, '#ffffff23'], [.4, '#ffffff00']]) {
          sheen.addColorStop(t + offset, value);
        }
      }
      ctx.fillStyle = sheen;
      ctx.beginPath();
      ctx.arc(0, 0, radius - 1, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Turn a closed radial cross-section into a machined rim, recording field and spindle bore.
  function lathe(parent, section, radius, material) {
    const points = section.map(([r, z]) => new T.Vector2(r, z));
    const geo = new T.LatheGeometry(points, 192).rotateX(Math.PI / 2);
    const { position, uv } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, .5 + position.getX(i) / (2 * radius), .5 + position.getY(i) / (2 * radius));
    }
    return mesh(parent, geo, material);
  }

  function pressing(parent, item, format, size, radius) {
    const record = new T.Group();
    record.name = 'Vinyl pressing';
    parent.add(record);
    const white = format === 'white-vinyl';
    const color = white ? '#edeae2' : format === 'color-vinyl' ? item.vinylColor || item.color : '#141419';
    const bands = [.24, .47, .76].map(t => radius - 4 - (radius - labelRadius - 15) * t);
    const map = cutSurface(radius, color, bands, white);
    const layer = [[radius, .42], [radius - .32, .88], [radius - 1.05, .91], [radius - 2.32, .72]];
    for (const r of bands) layer.push([r + .6, .72], [r, .685], [r - .6, .72]);
    layer.push([labelRadius + 6, .72], [labelRadius + .6, .85], [labelRadius, .85], [hole + .05, .85], [hole, .78]);
    const reverse = layer.map(([r, z]) => [r, -z]).reverse();
    const vinyl = new T.MeshStandardMaterial({ map, roughness: .32, metalness: .08 });
    lathe(record, [...layer, ...reverse, layer[0]], radius, vinyl).name = 'Grooves and lead-in bevel';

    for (const side of ['A', 'B']) {
      const label = lathe(record, [[labelRadius, .85], [labelRadius - .2, .94], [34, .94], [33.7, .89],
        [33.4, .94], [7.2, .94], [7, .99], [hole, .99], [hole, .78]], labelRadius, paper(labelArt(item, side, size)));
      if (side === 'B') label.rotation.y = Math.PI;
      label.name = `Printed label ${side}`;
    }
    return record;
  }

  objects.vinyl = ({ item, image, format }) => {
    const root = new T.Group();
    root.name = item.title;
    const editionSize = item.edition?.match(/\b(7|10|12)\s*(?:寸|英寸|″|")/)?.[1];
    const size = Number(editionSize || 12);
    const diameter = size * 25.4;
    const jacket = sleeve(root, item, image, size, diameter + 7);
    const record = pressing(root, item, format, size, diameter / 2);
    function pose(t, center = true) {
      const travel = .78 * diameter * t;
      if (center) jacket.position.x = -Math.max(0, travel - 3.5) / 2;
      record.position.x = travel + jacket.position.x;
      record.rotation.z = .48 * (t - 1);
    }
    pose(1);
    return { root, pose, initial: 1, action: ['抽出唱片', '收回唱片'] };
  };
})();
