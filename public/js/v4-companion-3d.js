/**
 * Личный помощник v4.0 — Ultra-Light 3D & 2.5D Companion Stage
 * Supports:
 *  - Built-in Teto / Ayaka / Hu Tao transparent 3D cel-shaded cutouts (0% GPU blur, subtle cursor parallax, instant pause on blur)
 *  - Real local Three.js + @pixiv/three-vrm 3D engine for custom .vrm / .glb models (30 FPS cap + 0% GPU pause when unfocused/hidden)
 */

const BUILTIN_COMPANIONS = {
  teto: { id: 'teto', name: 'Касане Тэто', img: '/companions/teto.png', accent: '#ef4444' },
  ayaka: { id: 'ayaka', name: 'Камисато Аяка', img: '/companions/ayaka.png', accent: '#60a5fa' },
  hutao: { id: 'hutao', name: 'Ху Тао', img: '/companions/hutao.png', accent: '#f97316' },
};

class CompanionStageController {
  constructor() {
    this.stageEl = document.getElementById('companionStage');
    this.figureWrap = document.getElementById('companionFigureWrap');
    this.figureImg = document.getElementById('companionFigure');
    this.canvas = document.getElementById('vrmCanvas');
    this.statusEl = document.getElementById('vrmStatus');

    this.mode = 'builtin'; // 'builtin' | 'vrm'
    this.currentId = 'teto';
    this.customUrl = '';
    this.eco30 = true;
    this.paused = false;

    // Mouse normalized coords [-1..1]
    this.mouseX = 0;
    this.mouseY = 0;
    this.rafId = 0;
    this.lastFrameMs = 0;

    // Lazy Three.js / VRM handles (allocated ONLY if user loads a .vrm/.glb)
    this.threeLoaded = false;
    this.THREE = null;
    this.GLTFLoader = null;
    this.VRMLoaderPlugin = null;
    this.VRMUtils = null;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.currentVrm = null;
    this.currentGltfRoot = null;
    this.blinkTimer = 0;
    this.clockStart = performance.now();

    this.bindLifecycle();
    this.bindDragAndDrop();
  }

  bindLifecycle() {
    let moveQueued = false;
    window.addEventListener('pointermove', (e) => {
      if (this.paused || document.body.classList.contains('companion-hidden')) return;
      this.mouseX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      this.mouseY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      if (this.mode === 'builtin' && !moveQueued) {
        moveQueued = true;
        requestAnimationFrame(() => {
          moveQueued = false;
          if (!this.figureWrap) return;
          const ry = (this.mouseX * 4.5).toFixed(2);
          const rx = (-this.mouseY * 2.5).toFixed(2);
          this.figureWrap.style.transform = `perspective(900px) rotateY(${ry}deg) rotateX(${rx}deg)`;
        });
      }
    }, { passive: true });

    const updatePause = () => {
      const shouldPause = document.hidden || !document.hasFocus() || document.body.classList.contains('companion-hidden');
      this.paused = shouldPause;
      document.body.classList.toggle('is-idle-window', shouldPause);
      if (this.mode === 'vrm') {
        if (shouldPause) this.stopVrmLoop();
        else this.startVrmLoop();
      }
    };

    document.addEventListener('visibilitychange', updatePause);
    window.addEventListener('blur', updatePause);
    window.addEventListener('focus', updatePause);
    window.addEventListener('resize', () => this.resizeRenderer());
  }

  bindDragAndDrop() {
    if (!this.stageEl) return;
    this.stageEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.stageEl.classList.add('drag-over');
    });
    this.stageEl.addEventListener('dragleave', () => {
      this.stageEl.classList.remove('drag-over');
    });
    this.stageEl.addEventListener('drop', async (e) => {
      e.preventDefault();
      this.stageEl.classList.remove('drag-over');
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      if (!/\.(vrm|glb)$/i.test(file.name)) {
        window.v4Toast?.('Поддерживаются 3D-модели .vrm и .glb');
        return;
      }
      await this.uploadAndActivateModel(file);
    });
  }

  setStatus(text) {
    if (!this.statusEl) return;
    if (!text) {
      this.statusEl.classList.remove('visible');
      this.statusEl.textContent = '';
    } else {
      this.statusEl.textContent = text;
      this.statusEl.classList.add('visible');
    }
  }

  async applyCompanion(companionId, customVrmUrl, eco30 = true) {
    this.eco30 = eco30;
    this.currentId = companionId || 'teto';
    this.customUrl = customVrmUrl || '';

    const preset = BUILTIN_COMPANIONS[this.currentId] || BUILTIN_COMPANIONS.teto;
    if (this.stageEl) {
      this.stageEl.style.setProperty('--companion-accent', preset.accent);
    }

    if (this.currentId === 'custom_vrm' && this.customUrl) {
      await this.loadVrmModel(this.customUrl);
      return;
    }

    // Switch back to ultra-light built-in 2.5D cutout (0% WebGL usage!)
    this.stopVrmLoop();
    this.mode = 'builtin';
    this.setStatus('');
    if (this.canvas) this.canvas.classList.remove('active');
    if (this.figureWrap) this.figureWrap.style.display = 'flex';
    if (this.figureImg && this.figureImg.getAttribute('src') !== preset.img) {
      this.figureImg.setAttribute('src', preset.img);
      this.figureImg.setAttribute('alt', preset.name);
    }
  }

  async ensureThreeEngine() {
    if (this.threeLoaded) return;
    this.setStatus('Загрузка 3D-движка…');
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
    this.camera = new THREE.PerspectiveCamera(28, 300 / 500, 0.1, 20);
    this.camera.position.set(0, 1.25, 2.35);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x3b4252, 1.35);
    this.scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xfff5eb, 1.15);
    dir.position.set(1.2, 2.2, 2.0);
    this.scene.add(dir);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'default',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.threeLoaded = true;
    this.resizeRenderer();
  }

  resizeRenderer() {
    if (!this.renderer || !this.canvas || !this.camera) return;
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    if (!rect || rect.width < 10 || rect.height < 10) return;
    this.camera.aspect = rect.width / rect.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(rect.width, rect.height, false);
  }

  async loadVrmModel(url) {
    try {
      await this.ensureThreeEngine();
      this.setStatus('Открываю 3D-модель…');

      // Cleanup previous model
      if (this.currentVrm) {
        this.scene.remove(this.currentVrm.scene);
        this.VRMUtils?.deepDispose?.(this.currentVrm.scene);
        this.currentVrm = null;
      }
      if (this.currentGltfRoot) {
        this.scene.remove(this.currentGltfRoot);
        this.currentGltfRoot = null;
      }

      const loader = new this.GLTFLoader();
      loader.register((parser) => new this.VRMLoaderPlugin(parser));

      const gltf = await loader.loadAsync(url);
      const vrm = gltf.userData?.vrm;

      if (vrm) {
        this.VRMUtils?.removeUnnecessaryVertices?.(gltf.scene);
        this.VRMUtils?.removeUnnecessaryJoints?.(gltf.scene);
        vrm.scene.rotation.y = Math.PI;
        // Relax arms gently from T-pose into natural stance
        const lArm = vrm.humanoid?.getNormalizedBoneNode('leftUpperArm');
        const rArm = vrm.humanoid?.getNormalizedBoneNode('rightUpperArm');
        if (lArm) lArm.rotation.z = 1.15;
        if (rArm) rArm.rotation.z = -1.15;
        this.scene.add(vrm.scene);
        this.currentVrm = vrm;
        this.camera.position.set(0, 1.28, 2.25);
        this.camera.lookAt(0, 1.15, 0);
      } else {
        // Generic GLB model auto-fit
        const root = gltf.scene;
        const box = new this.THREE.Box3().setFromObject(root);
        const size = box.getSize(new this.THREE.Vector3());
        const center = box.getCenter(new this.THREE.Vector3());
        const scale = size.y > 0 ? 1.65 / size.y : 1;
        root.scale.setScalar(scale);
        root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        this.scene.add(root);
        this.currentGltfRoot = root;
        this.camera.position.set(0, 1.15, 2.5);
        this.camera.lookAt(0, 0.95, 0);
      }

      this.mode = 'vrm';
      if (this.figureWrap) this.figureWrap.style.display = 'none';
      if (this.canvas) this.canvas.classList.add('active');
      this.resizeRenderer();
      this.setStatus('');
      this.startVrmLoop();
    } catch (err) {
      console.error('[3D model error]', err);
      this.setStatus('Не удалось открыть 3D-файл');
      window.v4Toast?.('Ошибка загрузки 3D-модели: ' + err.message);
    }
  }

  startVrmLoop() {
    if (this.rafId || this.paused || this.mode !== 'vrm') return;
    const minInterval = this.eco30 ? 33.3 : 16.6;
    const tick = (now) => {
      if (this.paused || this.mode !== 'vrm') {
        this.rafId = 0;
        return;
      }
      this.rafId = requestAnimationFrame(tick);
      const dtMs = now - this.lastFrameMs;
      if (dtMs < minInterval) return;
      const dt = Math.min(0.1, dtMs / 1000);
      this.lastFrameMs = now;

      const t = (now - this.clockStart) / 1000;
      if (this.currentVrm) {
        // Gentle breathing + head follow + periodic blink
        const chest = this.currentVrm.humanoid?.getNormalizedBoneNode('chest') || this.currentVrm.humanoid?.getNormalizedBoneNode('spine');
        if (chest) chest.rotation.x = Math.sin(t * 1.6) * 0.025;
        const head = this.currentVrm.humanoid?.getNormalizedBoneNode('head');
        if (head) {
          head.rotation.y = this.mouseX * 0.28;
          head.rotation.x = -this.mouseY * 0.14;
        }
        this.blinkTimer += dt;
        const blinkCycle = this.blinkTimer % 4.4;
        const blinkVal = blinkCycle > 4.2 ? Math.sin(((blinkCycle - 4.2) / 0.2) * Math.PI) : 0;
        this.currentVrm.expressionManager?.setValue('blink', blinkVal);
        this.currentVrm.update(dt);
      } else if (this.currentGltfRoot) {
        this.currentGltfRoot.rotation.y = this.mouseX * 0.35 + Math.sin(t * 0.7) * 0.08;
      }

      this.renderer?.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stopVrmLoop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  async uploadAndActivateModel(file) {
    try {
      this.setStatus('Сохраняю 3D-модель…');
      const resp = await fetch(`/api/models/upload?name=${encodeURIComponent(file.name)}`, {
        method: 'POST',
        body: file,
      });
      const data = await resp.json();
      if (!data.ok) throw new Error(data.error || 'Ошибка загрузки');
      window.v4Toast?.(`3D-модель «${data.name}» загружена`);
      await this.applyCompanion('custom_vrm', data.url, this.eco30);
      window.v4RefreshDashboard?.();
    } catch (err) {
      this.setStatus('');
      window.v4Toast?.(err.message);
    }
  }
}

window.v4CompanionStage = new CompanionStageController();
