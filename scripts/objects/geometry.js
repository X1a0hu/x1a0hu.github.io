(() => {
  'use strict';
  const T = window.THREE;

  function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
    const node = new T.Mesh(geometry, material);
    node.position.set(x, y, z);
    parent.add(node);
    return node;
  }

  function box(parent, w, h, d, material, x, y, z, radius = 0) {
    const shape = radius ? new T.RoundedBoxGeometry(w, h, d, 2, radius) : new T.BoxGeometry(w, h, d);
    return mesh(parent, shape, material, x, y, z);
  }

  function texture(image) {
    const map = new T.Texture(image);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    map.needsUpdate = true;
    return map;
  }

  function print(w, h, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d'), w, h);
    return texture(canvas);
  }

  function fitText(ctx, text, x, y, maxWidth) {
    ctx.fillText(text ?? '', x, y, maxWidth);
  }

  // RingGeometry maps the full printed face in Cartesian UVs. The inward wall
  // needs reversed winding so the centre hole stays open from either side.
  function disc(parent, outer, inner, depth, front, back, edge) {
    const disc = new T.Group();
    parent.add(disc);
    const ring = new T.RingGeometry(inner, outer, 192);
    mesh(disc, ring, front, 0, 0, depth / 2).name = 'Side A';
    const reverse = mesh(disc, ring, back, 0, 0, -depth / 2);
    reverse.rotation.y = Math.PI;
    reverse.name = 'Side B';
    for (const r of [outer, inner]) {
      const wall = new T.CylinderGeometry(r, r, depth, 192, 1, true);
      if (r === inner) {
        const indices = wall.index.array;
        for (let i = 0; i < indices.length; i += 3) [indices[i], indices[i+1]] = [indices[i+1], indices[i]];
        wall.attributes.normal.array.forEach((n, i, a) => { a[i] = -n; });
      }
      const rim = mesh(disc, wall, edge);
      rim.rotation.x = Math.PI / 2;
      rim.name = r === inner ? 'Centre bore' : 'Rim';
    }
    return disc;
  }

  function dispose(root) {
    const resources = new Set();
    root.traverse(node => {
      if (!node.isMesh) return;
      resources.add(node.geometry);
      for (const mat of [node.material].flat()) {
        if (resources.has(mat)) continue;
        resources.add(mat);
        for (const value of Object.values(mat)) if (value?.isTexture) resources.add(value);
      }
    });
    for (const resource of resources) resource.dispose();
  }
  window.HulabObjects = { mesh, box, texture, print, fitText, disc, dispose };
})();
