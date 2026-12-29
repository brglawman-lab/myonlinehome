/* A camera that shows the last photo faintly over the live picture, so the new
 * one is taken from the same place. Resolves to a file, or null if closed. */
export async function openCamera({ ghost, title }) {
  const d = document.createElement('dialog'); d.className = 'cam';
  d.innerHTML = `<div class="cam-v"><video playsinline muted></video>${ghost ? `<img src="${ghost}" alt="">` : ''}<output></output></div>
    <div class="cam-b"><b></b>${ghost ? '<label>Last photo <input type="range" min="0" max="80" value="35" aria-label="How strongly to show the last photo"></label>' : ''}
    <label>Timer <select><option value="0">off</option><option value="5">5 seconds</option><option value="10">10 seconds</option></select></label>
    <span><button type="button" class="btn secondary" data-c="flip">Switch camera</button> <button type="button" class="btn" data-c="shoot">Take photo</button> <button type="button" class="btn secondary" data-c="close">Close</button></span></div>`;
  d.querySelector('b').textContent = title; document.body.append(d); d.showModal();
  const v = d.querySelector('video'), img = d.querySelector('img'), out = d.querySelector('output'), sel = d.querySelector('select'); let stream = null, facing = 'environment', closed = false;
  if (img) { img.style.opacity = 0.35; d.querySelector('input[type=range]').oninput = (e) => { img.style.opacity = e.target.value / 100; }; }
  const stop = () => { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; };
  async function start() {
    stop();
    try {
      if (!navigator.mediaDevices) throw new Error();
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 3840 }, height: { ideal: 2160 } } });
      if (closed) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s; v.srcObject = s; await v.play(); out.textContent = '';
    } catch { out.textContent = 'The camera isn’t available. Allow it in your browser’s settings, or close this and use “Choose photos”.'; out.className = 'msg'; }
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  return new Promise((done) => {
    const finish = (f) => { if (closed) return; closed = true; stop(); d.close(); d.remove(); done(f); };
    d.addEventListener('cancel', (e) => { e.preventDefault(); finish(null); });
    d.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      if (b.dataset.c === 'close') return finish(null);
      if (b.dataset.c === 'flip') { facing = facing === 'user' ? 'environment' : 'user'; return start(); }
      if (!stream) return; b.disabled = true;
      for (let i = +sel.value; i > 0 && !closed; i--) { out.className = 'count'; out.textContent = i; await wait(1000); }
      out.textContent = ''; if (closed) return;
      let blob = null;                                     // a full still where the browser can take one, else the video frame
      try { if (window.ImageCapture) blob = await Promise.race([new ImageCapture(stream.getVideoTracks()[0]).takePhoto(), wait(4000)]); } catch { /* use the frame */ }
      if (!blob) { const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95)); }
      finish(blob ? new File([blob], 'camera.jpg', { type: blob.type || 'image/jpeg' }) : null);
    });
    start();
  });
}
