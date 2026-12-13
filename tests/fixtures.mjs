// Eight static sites, combined into a multi-page archive by the integration test.
export const css =
  '*{box-sizing:border-box}body{margin:0;background:#faf9f7;font-family:Arial}h1{font-size:52px;line-height:1.1;color:#184136;margin:0}section{padding:32px;background:#eedbcc}p{margin:16px 0}.hero{display:flex;gap:24px;align-items:center}.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}img{width:96px;height:76px;border-radius:12px}button{border-radius:8px;border:1px solid black;background:#222;color:white;padding:10px}@media(max-width:600px){h1{font-size:30px}.hero{flex-direction:column}}'
export const doc = (body, head = '') =>
  `<!doctype html><html><head><title>Oak</title><link rel="stylesheet" href="app.css">${head}</head><body>${body}</body></html>`
export const simple = doc(
  '<section><h1>Oak North</h1><p>Design studio</p><a href="work.html">Projects</a></section><script src="app.js"></script>',
)
export const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="76"><rect width="96" height="76" fill="#a4c3ae"/></svg>'
export const model = {
  asset: { version: '2.0' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0 }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
  buffers: [
    {
      uri:
        'data:application/octet-stream;base64,' +
        Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer).toString('base64'),
      byteLength: 36,
    },
  ],
  bufferViews: [{ buffer: 0, byteLength: 36 }],
  accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
}
export const sites = {
  'index.html': simple,
  'work.html': doc('<h1>Work</h1><a href="index.html">Home</a>'),
  'mobile.html': doc('<section class="hero"><h1>Small</h1><img src="img/leaf.svg"></section>'),
  'animation.html': doc(
    '<button onclick="parent.postMessage(42,\'*\')">Animate</button><script src="app.js"></script>',
    '<style>button{animation:fade 1s ease}@keyframes fade{from{opacity:0}}</style>',
  ),
  'photos.html': doc(
    Array.from({ length: 80 }, (_, i) => `<img src="img/leaf.svg" alt="Photo ${i}">`).join(''),
  ),
  'model.html': doc(
    '<model-viewer src="scene.gltf" style="display:block;width:300px;height:300px"></model-viewer>',
  ),
  'layout.html': doc(
    '<section class="grid"><div class="hero"><p>Oak</p><button>Send</button></div><div>North</div></section>',
  ),
  'custom.html': doc(
    '<custom-panel>Content</custom-panel><canvas></canvas><iframe src="https://invalid.example/frame"></iframe>',
    '<script>parent.postMessage(42,"*")</script>',
  ),
  'app.css': css,
  'app.js': 'parent.postMessage(42,"*");document.body.animate([{opacity:0},{opacity:1}],500)',
  'scene.gltf': JSON.stringify(model),
  'extra.xyz': 'unused',
  'img/leaf.svg': svg,
}
