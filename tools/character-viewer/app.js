import * as T from '/kaubamaja3d/vendor/three.module.min.js';
import {createPeople} from '/kaubamaja3d/atrium/mall-people.js';
import {createCleaningRobot} from '/kaubamaja3d/atrium/mall-cleaning-robot-view.js';
import {ensurePoeruumFont} from '/kaubamaja3d/atrium/poeruum-brand.js';
import {characters, actorFor, posesFor} from './characters.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const backgrounds = {light: '#eeefea', gray: '#b3b8b2', dark: '#303a36'};
const angles = {front: 0, left: Math.PI / 2, back: Math.PI, right: -Math.PI / 2};
const viewport = $('#viewport');
const workspace = $('.workspace');
const announcement = $('#announcement');

function main() {
  const renderer = new T.WebGLRenderer({antialias: true, alpha: true});
  const thumbnailRenderer = new T.WebGLRenderer({antialias: true, alpha: true});
  for (const engine of [renderer, thumbnailRenderer]) {
    engine.outputColorSpace = T.SRGBColorSpace;
    engine.toneMapping = T.ACESFilmicToneMapping;
    engine.toneMappingExposure = .95;
    engine.setClearColor(0, 0);
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  thumbnailRenderer.setSize(144, 164);
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown + - Home');
  canvas.title = 'Pööra lohistades · suurenda kerides · nihuta parema hiirenupuga';
  viewport.append(canvas);

  const scene = new T.Scene();
  const model = new T.Group();
  scene.add(model, new T.HemisphereLight('#ffffff', '#b5bcae', 1.8));
  const key = new T.DirectionalLight('#fff8eb', 2.4);
  key.position.set(-3, 5, 6);
  const fill = new T.DirectionalLight('#e7efff', .9);
  fill.position.set(4, 3, -5);
  scene.add(key, fill);
  const people = createPeople(model, 1);
  const robot = createCleaningRobot(model);
  const grid = new T.GridHelper(12, 24, '#8f9e89', '#a8b29f');
  grid.position.y = .063;
  grid.material.transparent = true;
  grid.material.opacity = .24;
  grid.material.depthWrite = false;
  grid.visible = false;
  scene.add(grid);
  const camera = new T.PerspectiveCamera(32, 1, .02, 100);
  const thumbnailCamera = new T.PerspectiveCamera(32, 144 / 164, .02, 100);
  const thumbnails = new Map();
  const target = new T.Vector3();
  const view = {yaw: .36, pitch: 1.43, distance: 7};
  let selected = characters[0], category = 'staff', page = 0, pose = 'still', framing = 'body';
  let time = 3, animate = false, autoRotate = false, background = 'light';
  let frame = 0, lastFrame = 0, linkTimer = 0, feedbackTimer = 0;
  let bounds = new T.Box3(), size = new T.Vector3(), center = new T.Vector3();
  let currentAngle = '', disposed = false, lost = false;
  let viewportWidth = 0, viewportHeight = 0;

  function drawCharacter(character = selected, currentPose = pose, currentTime = time) {
    const actor = actorFor(character, currentPose, currentTime);
    people.draw(character.kind === 'robot' ? [] : [actor], currentTime);
    robot.draw(character.kind === 'robot' ? actor : null);
    model.updateMatrixWorld(true);
  }

  function measure() {
    const result = new T.Box3();
    model.traverseVisible(object => {
      if (!object.isMesh || object.geometry.type === 'PlaneGeometry' || object.count === 0) return;
      if (object.isInstancedMesh) object.computeBoundingBox();
      else if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
      const box = object.isInstancedMesh ? object.boundingBox : object.geometry.boundingBox;
      result.union(box.clone().applyMatrix4(object.matrixWorld));
    });
    return result;
  }

  function updateBounds() {
    bounds = measure();
    size = bounds.getSize(new T.Vector3());
    center = bounds.getCenter(new T.Vector3());
  }

  function fitDistance(height, width, aspect = camera.aspect, margin = 1.32) {
    const tangent = Math.tan(T.MathUtils.degToRad(camera.fov) / 2);
    return Math.max(height, width / aspect) / (2 * tangent) * margin;
  }

  function updateCamera() {
    view.pitch = clamp(view.pitch, .025, Math.PI - .025);
    view.distance = clamp(view.distance, .45, 28);
    camera.position.setFromSphericalCoords(view.distance, view.pitch, view.yaw).add(target);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }

  function pressed(selector, value) {
    for (const button of $$(selector)) button.setAttribute('aria-pressed', String(value(button)));
  }

  function setAngle(name) {
    currentAngle = name;
    pressed('[data-angle]', button => button.dataset.angle === name);
  }

  function fit(resetAngle = false) {
    if (resetAngle) { view.yaw = .36; view.pitch = 1.43; setAngle(''); }
    if (framing === 'face') {
      const scale = selected.actor.scale || 1;
      const floor = .065 - .1075 * scale;
      const sittingDrop = pose === 'laptop' ? Math.max(0, floor + .72 * scale - .52 - .12) : 0;
      target.set(0, selected.kind === 'robot' ? .85 : floor + 1.65 * scale - sittingDrop, .015);
      view.distance = fitDistance(.85 * scale, .88 * scale, camera.aspect, 1.23);
    } else {
      target.copy(center);
      // Leave space for the controls above and below the model.
      view.distance = fitDistance(size.y, Math.max(size.x, size.z), camera.aspect, 1.47) + size.z * .35;
    }
    requestRender();
    scheduleLink();
  }

  function render(now) {
    frame = 0;
    if (disposed || lost || document.hidden) { lastFrame = 0; return; }
    const dt = lastFrame ? Math.min((now - lastFrame) / 1000, .05) : 0;
    lastFrame = now;
    if (animate) { time += dt; drawCharacter(); }
    if (autoRotate) { view.yaw += dt * .34; setAngle(''); }
    updateCamera();
    renderer.render(scene, camera);
    canvas.dataset.character = selected.id;
    canvas.dataset.pose = pose;
    if (animate || autoRotate) requestRender();
    else lastFrame = 0;
  }

  function requestRender() {
    if (!frame && !disposed && !lost && !document.hidden) frame = requestAnimationFrame(render);
  }

  function setBackground(value) {
    background = backgrounds[value] ? value : 'light';
    workspace.dataset.background = background;
    pressed('button[data-background]', button => button.dataset.background === background);
  }

  function saveLocation() {
    clearTimeout(linkTimer);
    const url = new URL(location.href);
    url.search = new URLSearchParams({tegelane: selected.id, poos: pose}).toString();
    url.hash = new URLSearchParams({
      v: [view.yaw, view.pitch, view.distance, ...target.toArray()].map(n => n.toFixed(4)).join(','),
      f: framing, t: time.toFixed(3), b: background, g: grid.visible ? '1' : '0',
    }).toString();
    history.replaceState(null, '', url);
  }

  function scheduleLink() {
    clearTimeout(linkTimer);
    linkTimer = setTimeout(saveLocation, 250);
  }

  function thumbnail(character) {
    if (thumbnails.has(character.id)) return thumbnails.get(character.id);
    drawCharacter(character, 'still', 3);
    const box = measure(), dimensions = box.getSize(new T.Vector3()), middle = box.getCenter(new T.Vector3());
    const distance = fitDistance(dimensions.y, Math.max(dimensions.x, dimensions.z), thumbnailCamera.aspect, 1.13) + dimensions.z * .6;
    thumbnailCamera.position.setFromSphericalCoords(distance, 1.43, .25).add(middle);
    thumbnailCamera.lookAt(middle);
    thumbnailRenderer.render(scene, thumbnailCamera);
    const url = thumbnailRenderer.domElement.toDataURL('image/png');
    thumbnails.set(character.id, url);
    return url;
  }

  function populateLibrary() {
    const visible = category === 'visitor' ? characters.filter(item => item.kind === 'visitor').slice(page * 12, (page + 1) * 12) : characters.filter(item => item.kind !== 'visitor');
    const fragment = document.createDocumentFragment(), showGrid = grid.visible;
    grid.visible = false;
    for (const character of visible) {
      const button = document.createElement('button');
      button.className = 'character-card';
      button.dataset.character = character.id;
      button.setAttribute('aria-label', `${character.name}, ${character.code}`);
      button.setAttribute('aria-pressed', String(selected.id === character.id));
      const image = new Image();
      image.alt = '';
      image.src = thumbnail(character);
      image.draggable = false;
      const code = document.createElement('span');
      code.className = 'card-code';
      code.textContent = character.code;
      const name = document.createElement('span');
      name.className = 'card-name';
      name.textContent = character.name;
      button.append(image, code, name);
      button.addEventListener('click', () => selectCharacter(character));
      fragment.append(button);
    }
    $('#character-list').replaceChildren(fragment);
    $('#pages').hidden = category !== 'visitor';
    $('#page-number').textContent = `${page + 1} / 10`;
    $('#previous-page').disabled = page === 0;
    $('#next-page').disabled = page === 9;
    pressed('[data-category]', button => button.dataset.category === category);
    grid.visible = showGrid;
    drawCharacter();
    requestRender();
  }

  function selectCharacter(character, keepPose = false) {
    selected = character;
    time = keepPose ? time : 3;
    const available = posesFor(character);
    if (!keepPose || !available.some(([id]) => id === pose)) pose = 'still';
    $('#pose').replaceChildren(...available.map(([id, name]) => {
      const option = document.createElement('option');
      option.value = id; option.textContent = name;
      return option;
    }));
    $('#pose').value = pose;
    $('#selected-name').textContent = character.name;
    $('#selected-code').textContent = character.code;
    document.title = `${character.code} · ${character.name} · Kaubamaja`;
    canvas.setAttribute('aria-label', `${character.name}, ${character.code}. Pööratav 3D-vaade.`);
    $('[data-framing="face"]').textContent = character.kind === 'robot' ? 'Lähivaade' : 'Nägu';
    pressed('.character-card', button => button.dataset.character === character.id);
    drawCharacter(); updateBounds(); fit();
    announcement.textContent = `${character.name}, ${character.code}`;
  }

  function restoreLocation() {
    const query = new URLSearchParams(location.search), hash = new URLSearchParams(location.hash.slice(1));
    selected = characters.find(item => item.id === query.get('tegelane')) || characters[0];
    pose = query.get('poos') || 'still';
    framing = hash.get('f') === 'face' ? 'face' : 'body';
    const savedTime = Number(hash.get('t'));
    time = hash.has('t') && Number.isFinite(savedTime) ? clamp(savedTime, 0, 86400) : 3;
    grid.visible = hash.get('g') === '1';
    $('#show-grid').setAttribute('aria-pressed', String(grid.visible));
    setBackground(hash.get('b'));
    category = selected.kind === 'visitor' ? 'visitor' : 'staff';
    page = selected.kind === 'visitor' ? Math.floor(selected.actor.seed / 12) : 0;
    pressed('[data-framing]', button => button.dataset.framing === framing);
    selectCharacter(selected, true);
    populateLibrary();
    const saved = (hash.get('v') || '').split(',').map(Number);
    if (saved.length === 6 && saved.every(Number.isFinite)) {
      view.yaw = saved[0] % (Math.PI * 2);
      view.pitch = clamp(saved[1], .025, Math.PI - .025);
      view.distance = clamp(saved[2], .45, 28);
      target.set(...saved.slice(3).map(n => clamp(n, -20, 20)));
      setAngle(Object.keys(angles).find(key => Math.abs(Math.atan2(Math.sin(view.yaw - angles[key]), Math.cos(view.yaw - angles[key]))) < .001 && Math.abs(view.pitch - Math.PI / 2) < .001) || '');
    }
    requestRender();
  }

  function zoom(factor) {
    view.distance = clamp(view.distance * factor, .45, 28);
    requestRender(); scheduleLink();
  }

  function pan(dx, dy) {
    updateCamera();
    const units = 2 * view.distance * Math.tan(T.MathUtils.degToRad(camera.fov) / 2) / Math.max(1, viewport.clientHeight);
    target.addScaledVector(new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), -dx * units);
    target.addScaledVector(new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), dy * units);
  }

  function stopRotation() {
    if (autoRotate) { autoRotate = false; $('#auto-rotate').setAttribute('aria-pressed', 'false'); }
  }

  const pointers = new Map();
  const gesture = () => {
    const [a, b] = [...pointers.values()];
    return b ? {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y)} : a;
  };
  canvas.addEventListener('pointerdown', event => {
    if (![0, 1, 2].includes(event.button)) return;
    event.preventDefault();
    canvas.focus({preventScroll: true});
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY, pan: event.button !== 0 || event.shiftKey});
    canvas.classList.add('dragging');
    stopRotation();
  });
  canvas.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    const before = gesture(), pointer = pointers.get(event.pointerId);
    pointers.set(event.pointerId, {...pointer, x: event.clientX, y: event.clientY});
    const after = gesture(), dx = after.x - before.x, dy = after.y - before.y;
    if (pointers.size > 1) {
      if (before.distance > 0 && after.distance > 0) view.distance = clamp(view.distance * before.distance / after.distance, .45, 28);
      pan(dx, dy);
    } else if (pointer.pan || event.shiftKey) pan(dx, dy);
    else { view.yaw -= dx * .008; view.pitch -= dy * .008; setAngle(''); }
    requestRender();
  });
  const endPointer = event => {
    pointers.delete(event.pointerId);
    if (!pointers.size) canvas.classList.remove('dragging');
    scheduleLink();
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('lostpointercapture', endPointer);
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1);
    zoom(Math.exp(clamp(delta * .0012, -.5, .5)));
  }, {passive: false});
  canvas.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', 'Home'].includes(event.key)) return;
    event.preventDefault(); stopRotation();
    if (event.key === 'Home') fit(true);
    else if (event.key === '+' || event.key === '=') zoom(.85);
    else if (event.key === '-') zoom(1.18);
    else {
      view.yaw += event.key === 'ArrowLeft' ? -.15 : event.key === 'ArrowRight' ? .15 : 0;
      view.pitch += event.key === 'ArrowUp' ? -.12 : event.key === 'ArrowDown' ? .12 : 0;
      setAngle('');
    }
    requestRender(); scheduleLink();
  });

  for (const button of $$('[data-category]')) button.addEventListener('click', () => {
    category = button.dataset.category;
    populateLibrary();
    $('#character-list').scrollTo(0, 0);
  });
  for (const [selector, delta] of [['#previous-page', -1], ['#next-page', 1]]) $(selector).addEventListener('click', () => {
    page = clamp(page + delta, 0, 9); populateLibrary(); $('#character-list').scrollTo(0, 0);
  });
  for (const button of $$('[data-angle]')) button.addEventListener('click', () => {
    stopRotation(); setAngle(button.dataset.angle);
    view.yaw = angles[currentAngle]; view.pitch = Math.PI / 2;
    requestRender(); scheduleLink();
  });
  for (const button of $$('[data-framing]')) button.addEventListener('click', () => {
    framing = button.dataset.framing;
    pressed('[data-framing]', item => item === button);
    fit();
  });
  for (const button of $$('button[data-background]')) button.addEventListener('click', () => {
    setBackground(button.dataset.background); scheduleLink();
  });
  $('#zoom-in').addEventListener('click', () => zoom(.84));
  $('#zoom-out').addEventListener('click', () => zoom(1 / .84));
  $('#reset-view').addEventListener('click', () => {
    stopRotation(); framing = 'body';
    pressed('[data-framing]', button => button.dataset.framing === framing);
    fit(true);
  });
  $('#show-grid').addEventListener('click', () => {
    grid.visible = !grid.visible;
    $('#show-grid').setAttribute('aria-pressed', String(grid.visible));
    requestRender(); scheduleLink();
  });
  $('#auto-rotate').addEventListener('click', () => {
    autoRotate = !autoRotate;
    $('#auto-rotate').setAttribute('aria-pressed', String(autoRotate));
    lastFrame = 0; requestRender(); scheduleLink();
  });
  $('#animate').addEventListener('click', () => {
    animate = !animate;
    const button = $('#animate'), label = animate ? 'Peata liikumine' : 'Esita liikumine';
    button.setAttribute('aria-pressed', String(animate));
    button.setAttribute('aria-label', label); button.title = label;
    button.querySelector('use').setAttribute('href', animate ? '#i-pause' : '#i-play');
    lastFrame = 0; requestRender(); scheduleLink();
  });
  $('#pose').addEventListener('change', event => {
    pose = event.target.value; time = 3;
    drawCharacter(); updateBounds(); fit();
  });

  $('#save-image').addEventListener('click', () => {
    updateCamera(); renderer.render(scene, camera);
    const image = document.createElement('canvas');
    image.width = canvas.width; image.height = canvas.height;
    const context = image.getContext('2d');
    context.fillStyle = backgrounds[background];
    context.fillRect(0, 0, image.width, image.height);
    context.drawImage(canvas, 0, 0);
    image.toBlob(blob => {
      if (!blob) { announcement.textContent = 'Pildi salvestamine ebaõnnestus.'; return; }
      const url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url;
      link.download = `${selected.code}-${selected.id}-${pose}-${currentAngle || 'vaade'}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }, 'image/png');
    saveLocation();
  });
  $('#copy-link').addEventListener('click', async () => {
    saveLocation();
    try {
      await navigator.clipboard.writeText(location.href);
      $('#copy-link use').setAttribute('href', '#i-check');
      announcement.textContent = 'Vaate link kopeeritud.';
      clearTimeout(feedbackTimer);
      feedbackTimer = setTimeout(() => $('#copy-link use').setAttribute('href', '#i-link'), 1800);
    } catch { window.prompt('Vaate link', location.href); }
  });

  function resize() {
    const width = Math.max(1, viewport.clientWidth), height = Math.max(1, viewport.clientHeight);
    if (width === viewportWidth && height === viewportHeight) return;
    viewportWidth = width; viewportHeight = height;
    const previousAspect = camera.aspect;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    if (camera.aspect < .7 || previousAspect < .7) fit();
    requestRender();
  }
  const observer = new ResizeObserver(resize);
  resize();
  restoreLocation();
  observer.observe(viewport);
  window.addEventListener('popstate', restoreLocation);
  document.addEventListener('visibilitychange', () => {
    lastFrame = 0;
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; saveLocation(); }
    else requestRender();
  });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault(); lost = true;
    cancelAnimationFrame(frame); frame = 0;
    showError('3D-vaade katkes.');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false; $('#load-state').hidden = true; drawCharacter(); requestRender();
  });
  window.addEventListener('pagehide', event => {
    saveLocation();
    if (event.persisted) return;
    disposed = true;
    cancelAnimationFrame(frame);
    clearTimeout(linkTimer); clearTimeout(feedbackTimer);
    observer.disconnect(); people.dispose(); robot.dispose();
    grid.geometry.dispose(); grid.material.dispose();
    renderer.dispose(); thumbnailRenderer.dispose();
  });
  $('#load-state').hidden = true;
  viewport.setAttribute('aria-busy', 'false');
  document.body.dataset.ready = 'true';
}

function showError(message) {
  const status = $('#load-state');
  status.hidden = false;
  status.removeAttribute('aria-label');
  const text = document.createElement('span'), reload = document.createElement('button');
  text.textContent = message;
  reload.textContent = 'Proovi uuesti'; reload.className = 'save-button';
  reload.addEventListener('click', () => location.reload());
  status.replaceChildren(text, reload);
  viewport.setAttribute('aria-busy', 'false');
}

try { await ensurePoeruumFont().catch(() => {}); main(); }
catch (error) { console.error(error); showError('3D-vaate avamine ebaõnnestus.'); }
