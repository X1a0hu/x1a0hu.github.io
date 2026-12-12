(() => {
  'use strict';
  const T = window.THREE;

  // Animate the same transforms used by the viewer. Only moving parts need tracks.
  function animate(model, pose) {
    const nodes = [];
    model.root.traverse(node => nodes.push({ node, positions: [], rotations: [] }));
    const times = [];
    // Start and finish at the saved pose. Keep the tray or sleeve fixed in world space.
    const phase = Math.acos(1 - 2 * pose);
    for (let i = 0; i <= 96; i++) {
      times.push(i / 30);
      model.pose(i === 0 || i === 96 ? pose : (1 - Math.cos(phase + i * Math.PI / 48)) / 2, false);
      for (const { node, positions, rotations } of nodes) {
        positions.push(...node.position.toArray());
        rotations.push(...node.quaternion.toArray());
      }
    }
    const changed = (values, stride) => values.some((value, i) => value !== values[i % stride]);
    const tracks = [];
    for (const { node, positions, rotations } of nodes) {
      if (changed(positions, 3)) tracks.push(new T.VectorKeyframeTrack(`${node.uuid}.position`, times, positions));
      if (changed(rotations, 4)) tracks.push(new T.QuaternionKeyframeTrack(`${node.uuid}.quaternion`, times, rotations));
    }
    return new T.AnimationClip(model.action.join(' / '), -1, tracks);
  }

  async function exportModel(model, pose) {
    let clip;
    try { clip = animate(model, pose); } finally { model.pose(pose); }
    // Clone the transforms so the live turntable can keep moving during export.
    const output = new T.Group();
    output.name = 'HULAB';
    output.scale.setScalar(.001);
    const copy = model.root.clone();
    const originals = [];
    model.root.traverse(node => originals.push(node.uuid));
    let i = 0;
    copy.traverse(node => { node.uuid = originals[i++]; });
    output.add(copy);
    const exporter = new T.GLTFExporter();
    return exporter.parseAsync(output, { binary: true, animations: [clip] });
  }
  window.HulabObjects.exportModel = exportModel;
})();
