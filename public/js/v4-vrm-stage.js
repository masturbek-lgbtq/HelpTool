/**
 * Личный помощник 4.0 — Real 3D Anime Companion Stage (Three.js + @pixiv/three-vrm)
 * - 100% transparent floating corner viewport (zero boxes/borders breaking video minimalism)
 * - Real VRM humanoid rig: natural arm stance, gentle breathing, blinking, cursor head-tracking, spring-bone hair/cloth physics
 * - Drag horizontally to rotate 360°, drop any .vrm / .glb file straight onto her
 * - Weak-laptop tuned: 30 FPS eco cap, <=1.25 pixelRatio, 0% GPU instant pause when blurred/hidden
 */

class VrmFloatingStage {
  constructor() {
    this.rootEl = document.getElementById('vrmFloatStage');
    this.canvas = document.getElementById('vrmFloatCanvas');
    this.statusEl = document.getElementById('vrmFloatStatus');
    this.captionEl = document.getElementById('vrmFloatCaption');

    this.enabled = false;
    this.eco30 = true;
    this.activeCharId = 'shenhe';
    this.currentUrl = '';
    this.paused = false;

    this.mouseX = 0;
    this.mouseY = 0;
    this.userYaw = 0;
    this.dragging = false;
    this.dragStartX = 0;
    this.dragStartYaw = 0;

    this.rafId = 0;
    this.lastFrameMs = 0;
    this.blinkClock = 0;
    this.startMs = performance.now();

    this.ready = false;
    this.loading = false;
    this.THREE = null;
    this.GLTFLoader = null;
    this.VRMLoaderPlugin = null;
    this.VRMUtils = null;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.hemiLight = null;
    this.rimLight = null;
    this.vrm = null;
    this.genericRoot = null;
    this.resizeObserver = null;

    this.bindEvents();
  }

  bindEvents() {
    window.addEventListener('pointermove', (e) => {
      if (!this.enabled || this.paused) return;
      this.mouseX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      this.mouseY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      if (this.dragging) {
        const dx = e.clientX - this.dragStartX;
        this.userYaw = this.dragStartYaw + dx * 0.01;
      }
    }, { passive: true });

    window.addEventListener('pointerup', () => {
      this.dragging = false;
    });

    if (this.canvas) {
      this.canvas.addEventListener('pointerdown', (e) => {
        this.dragging = true;
        this.dragStartX = e.clientX;
        this.dragStartYaw = this.userYaw;
      });
    }

    if (this.rootEl) {
      this.rootEl.addEventListener('dragover', (e) => {
        e.preventDefault();
        this.rootEl.classList.add('drag-over');
      });
      this.rootEl.addEventListener('dragleave', () => {
        this.rootEl.classList.remove('drag-over');
      });
      this.rootEl.addEventListener('drop', async (e) => {
        e.preventDefault();
        this.rootEl.classList.remove('drag-over');
        const file = e.dataTransfer?.files?.[0];
        if (!file) return;
        if (!/\.(vrm|glb)$/i.test(file.name)) {
          window.v4Toast?.('Поддерживаются 3D-модели .vrm и .glb');
          return;
        }
        await this.uploadModelFile(file);
      });
    }

    const syncPause = () => {
      const shouldPause = document.hidden || !document.hasFocus() || !this.enabled;
      this.paused = shouldPause;
      if (shouldPause) this.stopLoop();
      else this.startLoop();
    };
    document.addEventListener('visibilitychange', syncPause);
    window.addEventListener('blur', syncPause);
    window.addEventListener('focus', syncPause);
    window.addEventListener('resize', () => this.resize());
    if (window.ResizeObserver && this.canvas?.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas.parentElement);
    }
  }

  setStatus(txt) {
    if (!this.statusEl) return;
    if (!txt) {
      this.statusEl.textContent = '';
      this.statusEl.classList.remove('visible');
    } else {
      this.statusEl.textContent = txt;
      this.statusEl.classList.add('visible');
    }
  }

  setCaption(txt) {
    if (!this.captionEl) return;
    this.captionEl.textContent = txt || '';
  }

  setAmbientHex(ambientHex, rimHex) {
    if (!this.THREE) return;
    try {
      if (this.rimLight && (rimHex || ambientHex)) {
        this.rimLight.color.set(rimHex || ambientHex);
      }
      if (this.hemiLight && ambientHex) {
        this.hemiLight.groundColor.set(ambientHex);
      }
    } catch {}
  }

  resetView() {
    this.userYaw = 0;
  }

  async ensureEngine() {
    if (this.ready) return;
    this.setStatus('Загрузка 3D…');
    const [THREE, gltfMod, vrmMod] = await Promise.all([
      import('three'),
      import('/vendor/GLTFLoader.js'),
      import('/vendor/three-vrm.module.min.js'),
    ]);
    this.THREE = THREE;
    this.GLTFLoader = gltfMod.GLTFLoader;
    this.VRMLoaderPlugin = vrmMod.VRMLoaderPlugin;
    this.VRMUtils = vrmMod.VRMUtils;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(27, 270 / 410, 0.1, 20);
    this.camera.position.set(0, 1.24, 2.28);
    this.camera.lookAt(0, 1.12, 0);

    this.hemiLight = new THREE.HemisphereLight(0xf6f6f2, 0x3a252a, 1.35);
    this.scene.add(this.hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff9f0, 1.08);
    keyLight.position.set(1.3, 2.2, 2.4);
    this.scene.add(keyLight);

    this.rimLight = new THREE.DirectionalLight(0xf26d85, 0.85);
    this.rimLight.position.set(-1.6, 1.6, -1.4);
    this.scene.add(this.rimLight);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'default',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.ready = true;
    this.resize();
  }

  resize() {
    if (!this.renderer || !this.canvas || !this.camera) return;
    const host = this.canvas.parentElement;
    const w = host?.clientWidth || this.canvas.clientWidth || 300;
    const h = host?.clientHeight || this.canvas.clientHeight || 560;
    if (w < 10 || h < 10) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  async configure({ enabled, url, characterId, eco30 = true, accentHex = '', rimHex = '' }) {
    this.eco30 = eco30;
    if (characterId) this.activeCharId = characterId;
    this.enabled = Boolean(enabled);

    if (!this.enabled) {
      this.stopLoop();
      return;
    }

    const targetUrl = url || '/vrm/AvatarSample_A.vrm';
    if (targetUrl !== this.currentUrl) {
      await this.loadModel(targetUrl);
    } else if (!this.paused) {
      this.resize();
      this.startLoop();
    }
    if (accentHex || rimHex) this.setAmbientHex(accentHex, rimHex);
  }

  async loadModel(url) {
    if (this.loading) return;
    this.loading = true;
    try {
      await this.ensureEngine();
      this.setStatus('Загружаю 3D-модель…');

      if (this.vrm) {
        this.scene.remove(this.vrm.scene);
        this.VRMUtils?.deepDispose?.(this.vrm.scene);
        this.vrm = null;
      }
      if (this.genericRoot) {
        this.scene.remove(this.genericRoot);
        this.genericRoot = null;
      }

      const loader = new this.GLTFLoader();
      loader.register((parser) => new this.VRMLoaderPlugin(parser));
      const gltf = await loader.loadAsync(url);
      const vrm = gltf.userData?.vrm;

      if (vrm) {
        this.VRMUtils?.removeUnnecessaryVertices?.(gltf.scene);
        this.VRMUtils?.removeUnnecessaryJoints?.(gltf.scene);
        vrm.scene.traverse((obj) => {
          obj.frustumCulled = false;
        });

        // VRM 0.x faces -Z by default; VRM 1.0 faces +Z. Normalize to face camera (+Z)
        const isVrm0 = String(vrm.meta?.metaVersion || '0') === '0';
        vrm.scene.rotation.y = isVrm0 ? Math.PI : 0;

        // Relax arms naturally downward out of T-pose into a clean, natural posture
        const lUp = vrm.humanoid?.getNormalizedBoneNode('leftUpperArm');
        const rUp = vrm.humanoid?.getNormalizedBoneNode('rightUpperArm');
        const lLo = vrm.humanoid?.getNormalizedBoneNode('leftLowerArm');
        const rLo = vrm.humanoid?.getNormalizedBoneNode('rightLowerArm');
        if (lUp) { lUp.rotation.z = 1.28; lUp.rotation.x = 0.06; }
        if (rUp) { rUp.rotation.z = -1.28; rUp.rotation.x = 0.06; }
        if (lLo) { lLo.rotation.z = 0.12; lLo.rotation.y = -0.15; }
        if (rLo) { rLo.rotation.z = -0.12; rLo.rotation.y = 0.15; }

        vrm.update(0.016);
        vrm.scene.updateMatrixWorld(true);

        // Compute exact head world height and frame upper 70% with generous top headroom above hair
        const box = new this.THREE.Box3().setFromObject(vrm.scene);
        const totalH = Math.max(1.0, box.max.y - box.min.y);
        const headBone = vrm.humanoid?.getNormalizedBoneNode('head') || vrm.humanoid?.getRawBoneNode('head');
        let topY = box.max.y;
        if (headBone) {
          const hp = new this.THREE.Vector3();
          headBone.getWorldPosition(hp);
          topY = Math.max(topY, hp.y + totalH * 0.16);
        }
        const focusY = topY - totalH * 0.42;
        const dist = totalH * 1.62;
        this.camera.fov = 27;
        this.camera.position.set(0, focusY + totalH * 0.04, dist);
        this.camera.lookAt(0, focusY, 0);
        this.camera.updateProjectionMatrix();

        this.scene.add(vrm.scene);
        this.vrm = vrm;
        this.vrmBaseRotY = vrm.scene.rotation.y;
      } else {
        const root = gltf.scene;
        const box = new this.THREE.Box3().setFromObject(root);
        const size = box.getSize(new this.THREE.Vector3());
        const center = box.getCenter(new this.THREE.Vector3());
        const scale = size.y > 0 ? 1.55 / size.y : 1;
        root.scale.setScalar(scale);
        root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        this.camera.position.set(0, 1.1, 2.35);
        this.camera.lookAt(0, 0.92, 0);
        this.scene.add(root);
        this.genericRoot = root;
      }

      this.currentUrl = url;
      this.userYaw = 0;
      this.setStatus('');
      this.resize();
      // Render 1 initial frame immediately so model is visible even before focus
      this.renderer?.render(this.scene, this.camera);
      this.paused = document.hidden;
      if (!this.paused) this.startLoop();
    } catch (err) {
      console.error('[3D VRM load]', err);
      this.setStatus('Не удалось открыть 3D');
    } finally {
      this.loading = false;
    }
  }

  startLoop() {
    if (this.rafId || this.paused || !this.enabled || !this.ready) return;
    const minInterval = this.eco30 ? 33.3 : 16.6;
    const tick = (now) => {
      if (this.paused || !this.enabled) {
        this.rafId = 0;
        return;
      }
      this.rafId = requestAnimationFrame(tick);
      const dtMs = now - this.lastFrameMs;
      if (dtMs < minInterval) return;
      const dt = Math.min(0.08, dtMs / 1000);
      this.lastFrameMs = now;

      const t = (now - this.startMs) / 1000;
      if (this.vrm) {
        // Gentle breathing + idle sway
        const spine = this.vrm.humanoid?.getNormalizedBoneNode('chest') || this.vrm.humanoid?.getNormalizedBoneNode('spine');
        if (spine) {
          spine.rotation.x = Math.sin(t * 1.55) * 0.022;
          spine.rotation.z = Math.sin(t * 0.85) * 0.015;
        }
        // Subtle natural head tracking toward pointer
        const head = this.vrm.humanoid?.getNormalizedBoneNode('head');
        if (head) {
          const targetY = Math.max(-0.35, Math.min(0.35, this.mouseX * 0.28));
          const targetX = Math.max(-0.18, Math.min(0.18, -this.mouseY * 0.14));
          head.rotation.y += (targetY - head.rotation.y) * 0.09;
          head.rotation.x += (targetX - head.rotation.x) * 0.09;
        }
        // Gentle periodic eye blink
        this.blinkClock += dt;
        const cycle = this.blinkClock % 4.3;
        const blink = cycle > 4.12 ? Math.sin(((cycle - 4.12) / 0.18) * Math.PI) : 0;
        this.vrm.expressionManager?.setValue('blink', blink);

        this.vrm.scene.rotation.y = (this.vrmBaseRotY || 0) + this.userYaw;
        this.vrm.update(dt);
      } else if (this.genericRoot) {
        this.genericRoot.rotation.y = this.userYaw + Math.sin(t * 0.7) * 0.08;
      }

      this.renderer?.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stopLoop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  async uploadModelFile(file, characterId) {
    try {
      const targetChar = characterId || this.activeCharId || 'shenhe';
      this.setStatus('Сохраняю 3D-модель…');
      const r = await fetch(`/api/models/upload?character=${encodeURIComponent(targetChar)}&name=${encodeURIComponent(file.name)}`, {
        method: 'POST',
        body: file,
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || 'Ошибка загрузки');
      window.v4Toast?.(`3D-модель «${j.name}» привязана`);
      this.currentUrl = '';
      this.activeCharId = targetChar;
      await this.configure({ enabled: true, url: j.url, characterId: targetChar, eco30: this.eco30 });
      window.v4RefreshDashboard?.();
    } catch (err) {
      this.setStatus('');
      window.v4Toast?.(err.message);
    }
  }
}

window.v4VrmStage = new VrmFloatingStage();
