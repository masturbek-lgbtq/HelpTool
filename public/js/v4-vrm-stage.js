/**
 * Личный помощник 4.0 — Real 3D Anime Companion Stage (Three.js + @pixiv/three-vrm)
 * - 100% transparent floating corner viewport with full-body studio auto-framing
 * - Full 54-bone humanoid rig animation: weight shift, anatomical knee/arm/finger pose, breathing, blinking, gestures
 * - Screen-relative eye/head/neck/chest cursor tracking + gentle idle workspace glances
 * - Character-specific stances & personalities (shenhe, ayaka, hutao) + click-to-wave
 * - Drag horizontally to rotate 360°, drop any .vrm / .glb file straight onto her
 * - Weak-laptop tuned: 30 FPS eco cap, <=1.25 pixelRatio, 0% GPU instant pause when blurred/hidden
 */

const CHAR_STANCE = {
  shenhe: {
    lUpZ: 1.24, lUpX: 0.06, lLoY: -0.22, lLoZ: -0.04,
    rUpZ: -1.19, rUpX: 0.12, rLoY: 0.36, rLoZ: 0.04,
    relaxed: 0.12,
    breathRate: 1.28,
    breathAmp: 0.90,
    swayAmp: 0.88,
    bounce: false,
    idleGestures: ['serene_poise', 'gentle_nod'],
    waveHappy: 0.55,
    winkOnWave: false,
  },
  ayaka: {
    lUpZ: 1.21, lUpX: 0.11, lLoY: -0.34, lLoZ: -0.05,
    rUpZ: -1.21, rUpX: 0.11, rLoY: 0.34, rLoZ: 0.05,
    relaxed: 0.16,
    breathRate: 1.42,
    breathAmp: 0.98,
    swayAmp: 0.96,
    bounce: false,
    idleGestures: ['graceful_bow', 'serene_poise'],
    waveHappy: 0.65,
    winkOnWave: false,
  },
  hutao: {
    lUpZ: 1.19, lUpX: 0.10, lLoY: -0.28, lLoZ: -0.04,
    rUpZ: -1.14, rUpX: 0.18, rLoY: 0.44, rLoZ: 0.06,
    relaxed: 0.20,
    breathRate: 1.72,
    breathAmp: 1.15,
    swayAmp: 1.14,
    bounce: true,
    idleGestures: ['playful_wave', 'cheeky_hop'],
    waveHappy: 0.72,
    winkOnWave: true,
  },
};

const GESTURE_SPEC = {
  wave_greet: { duration: 2.6, attack: 0.38, release: 0.48 },
  playful_wave: { duration: 2.5, attack: 0.34, release: 0.44 },
  serene_poise: { duration: 3.4, attack: 0.70, release: 0.85 },
  gentle_nod: { duration: 2.1, attack: 0.32, release: 0.40 },
  graceful_bow: { duration: 2.9, attack: 0.60, release: 0.70 },
  cheeky_hop: { duration: 1.7, attack: 0.22, release: 0.32 },
};

function smoothstep01(x) {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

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
    this.loadingUrl = '';
    this.pendingConfig = null;
    this.paused = false;

    this.targetMouseX = 0;
    this.targetMouseY = 0;
    this.mouseX = 0;
    this.mouseY = 0;
    this.smoothX = 0;
    this.smoothY = 0;
    this.lastPointerMoveMs = performance.now();

    this.userYaw = 0;
    this.dragging = false;
    this.dragFromCanvas = false;
    this.dragMoved = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.dragStartMs = 0;
    this.dragStartYaw = 0;

    this.rafId = 0;
    this.lastFrameMs = 0;
    this.startMs = performance.now();
    this.frameCount = 0;

    this.blinkState = {
      phase: 'idle',
      elapsed: 0,
      nextIn: 2.2 + Math.random() * 3.2,
      doublePending: false,
    };

    this.gesture = null;
    this.nextGestureMs = performance.now() + 7500 + Math.random() * 4000;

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
    this.lookTarget = null;
    this.vrm = null;
    this.vrmBaseRotY = 0;
    this.isVrm0 = true;
    this.bones = {};
    this.hipsBasePos = null;
    this.frameMetrics = null;
    this.genericRoot = null;
    this.resizeObserver = null;

    this.bindEvents();
  }

  getPreset() {
    return CHAR_STANCE[this.activeCharId] || CHAR_STANCE.shenhe;
  }

  bindEvents() {
    window.addEventListener('pointermove', (e) => {
      const rect = this.canvas?.getBoundingClientRect();
      if (rect && rect.width > 10 && rect.height > 10) {
        const headScreenX = rect.left + rect.width * 0.5;
        const headScreenY = rect.top + rect.height * 0.21;
        const dx = e.clientX - headScreenX;
        const dy = e.clientY - headScreenY;
        // Asymmetric normalization so looking right (narrow margin) feels as responsive as looking left (dashboard)
        const spanX = dx < 0
          ? Math.max(280, headScreenX * 0.70)
          : Math.max(110, (window.innerWidth - headScreenX) * 0.85);
        const spanY = dy < 0
          ? Math.max(110, headScreenY * 0.85)
          : Math.max(240, (window.innerHeight - headScreenY) * 0.68);
        this.targetMouseX = Math.tanh((dx / spanX) * 1.15);
        this.targetMouseY = Math.tanh((dy / spanY) * 1.10);
      } else {
        this.targetMouseX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
        this.targetMouseY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      }
      this.mouseX = this.targetMouseX;
      this.mouseY = this.targetMouseY;
      this.lastPointerMoveMs = performance.now();

      if (this.dragging) {
        const dx = e.clientX - this.dragStartX;
        const dy = e.clientY - this.dragStartY;
        if (Math.hypot(dx, dy) > 10) this.dragMoved = true;
        if (this.dragMoved) this.userYaw = this.dragStartYaw + dx * 0.01;
      }

      if (this.enabled && !document.hidden && document.hasFocus() && this.ready && !this.rafId) {
        this.paused = false;
        this.startLoop();
      }
    }, { passive: true });

    window.addEventListener('pointerup', () => {
      if (
        this.dragging &&
        this.dragFromCanvas &&
        !this.dragMoved &&
        performance.now() - this.dragStartMs < 480
      ) {
        this.triggerGesture('wave_greet');
      }
      this.dragging = false;
      this.dragFromCanvas = false;
      this.dragMoved = false;
    });

    if (this.canvas) {
      this.canvas.addEventListener('pointerdown', (e) => {
        this.dragging = true;
        this.dragFromCanvas = true;
        this.dragMoved = false;
        this.dragStartX = e.clientX;
        this.dragStartY = e.clientY;
        this.dragStartMs = performance.now();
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
    const next = txt || '';
    const changed = next !== this.captionEl.textContent;
    this.captionEl.textContent = next;
    if (changed && next) {
      this.captionEl.classList.remove('speech-pop');
      void this.captionEl.offsetWidth;
      this.captionEl.classList.add('speech-pop');
    } else if (!next) {
      this.captionEl.classList.remove('speech-pop');
    }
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

  triggerGesture(type) {
    const spec = GESTURE_SPEC[type];
    if (!spec || !this.vrm) return;
    this.gesture = {
      type,
      elapsed: 0,
      duration: spec.duration,
      attack: spec.attack,
      release: spec.release,
    };
    this.nextGestureMs = performance.now() + 7500 + Math.random() * 4000;
  }

  getDebugState() {
    const head = this.bones?.head;
    const lp = this.lookTarget?.position;
    return {
      characterId: this.activeCharId,
      isVrm0: Boolean(this.isVrm0),
      currentUrl: this.currentUrl,
      headRot: {
        x: head ? Number(head.rotation.x.toFixed(4)) : 0,
        y: head ? Number(head.rotation.y.toFixed(4)) : 0,
        z: head ? Number(head.rotation.z.toFixed(4)) : 0,
      },
      lookAt: {
        x: lp ? Number(lp.x.toFixed(4)) : 0,
        y: lp ? Number(lp.y.toFixed(4)) : 0,
        z: lp ? Number(lp.z.toFixed(4)) : 0,
      },
      gesture: this.gesture?.type || null,
      frameCount: this.frameCount,
      paused: this.paused,
    };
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
    this.camera = new THREE.PerspectiveCamera(26, 270 / 480, 0.1, 20);
    this.camera.position.set(0, 1.0, 3.2);
    this.camera.lookAt(0, 0.9, 0);

    this.lookTarget = new THREE.Object3D();
    this.lookTarget.position.set(0, 1.38, 3.7);
    this.scene.add(this.lookTarget);

    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x2a3b42, 0.95);
    this.scene.add(this.hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(0.6, 1.9, 2.6);
    this.scene.add(keyLight);

    this.rimLight = new THREE.DirectionalLight(0x7ee2d1, 0.72);
    this.rimLight.position.set(-1.5, 1.7, -1.6);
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

  getHostSize() {
    const host = this.canvas?.parentElement;
    const w = host?.clientWidth || this.canvas?.clientWidth || 300;
    const h = host?.clientHeight || this.canvas?.clientHeight || 560;
    return { w, h };
  }

  applyCameraFrame(wOverride, hOverride) {
    if (!this.camera || !this.frameMetrics || !this.THREE) return;
    const size = (wOverride && hOverride) ? { w: wOverride, h: hOverride } : this.getHostSize();
    const w = size.w;
    const h = size.h;
    if (w < 10 || h < 10) return;

    const { focusY, frameH, totalH, totalW } = this.frameMetrics;
    const fov = 26;
    const tanHalf = Math.tan(this.THREE.MathUtils.degToRad(fov / 2));
    const aspect = Math.max(0.38, w / h);
    const distV = frameH / (2 * tanHalf);
    const distH = (Math.max(totalW, totalH * 0.44) * 1.15) / (2 * tanHalf * aspect);
    const dist = Math.max(distV, distH);

    this.camera.fov = fov;
    this.camera.aspect = w / h;
    this.camera.position.set(0, focusY + totalH * 0.015, dist);
    this.camera.lookAt(0, focusY, 0);
    this.camera.updateProjectionMatrix();
  }

  resize() {
    if (!this.renderer || !this.canvas || !this.camera) return;
    const { w, h } = this.getHostSize();
    if (w < 10 || h < 10) return;
    this.renderer.setSize(w, h, false);
    if (this.frameMetrics) {
      this.applyCameraFrame(w, h);
    } else {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
  }

  cacheBones(vrm) {
    const h = vrm.humanoid;
    const get = (name) => h?.getNormalizedBoneNode?.(name) || null;
    const fingerSide = (side) => {
      const names = ['Index', 'Middle', 'Ring', 'Little'];
      const baseCurls = { Index: 0.22, Middle: 0.30, Ring: 0.38, Little: 0.46 };
      const list = [];
      for (const n of names) {
        const proximal = get(`${side}${n}Proximal`);
        const intermediate = get(`${side}${n}Intermediate`);
        if (proximal || intermediate) {
          list.push({ name: n, baseCurl: baseCurls[n], proximal, intermediate });
        }
      }
      return {
        list,
        thumbProximal: get(`${side}ThumbProximal`),
        thumbDistal: get(`${side}ThumbDistal`),
      };
    };

    this.bones = {
      hips: get('hips'),
      spine: get('spine'),
      chest: get('chest'),
      neck: get('neck'),
      head: get('head'),
      leftShoulder: get('leftShoulder'),
      rightShoulder: get('rightShoulder'),
      leftUpperArm: get('leftUpperArm'),
      rightUpperArm: get('rightUpperArm'),
      leftLowerArm: get('leftLowerArm'),
      rightLowerArm: get('rightLowerArm'),
      leftHand: get('leftHand'),
      rightHand: get('rightHand'),
      leftUpperLeg: get('leftUpperLeg'),
      rightUpperLeg: get('rightUpperLeg'),
      leftLowerLeg: get('leftLowerLeg'),
      rightLowerLeg: get('rightLowerLeg'),
      leftFoot: get('leftFoot'),
      rightFoot: get('rightFoot'),
      leftFingers: fingerSide('left'),
      rightFingers: fingerSide('right'),
    };
  }

  async configure(cfg = {}) {
    const { enabled, url, characterId, eco30 = true, accentHex = '', rimHex = '' } = cfg;
    this.eco30 = eco30;
    if (characterId) this.activeCharId = characterId;
    this.enabled = Boolean(enabled);

    if (accentHex || rimHex) this.setAmbientHex(accentHex, rimHex);

    if (!this.enabled) {
      this.pendingConfig = null;
      this.stopLoop();
      return;
    }

    const targetUrl = url || '/vrm/AvatarSample_A.vrm';

    if (this.loading && targetUrl !== this.loadingUrl) {
      this.pendingConfig = {
        ...cfg,
        enabled: true,
        url: targetUrl,
        characterId: this.activeCharId,
        eco30: this.eco30,
      };
      return;
    }

    if (targetUrl === this.currentUrl || targetUrl === this.loadingUrl) {
      this.pendingConfig = null;
      if (targetUrl === this.currentUrl && this.ready && !this.paused) {
        this.resize();
        this.startLoop();
      }
      return;
    }

    await this.loadModel(targetUrl);
  }

  async loadModel(url) {
    if (this.loading) {
      if (url !== this.loadingUrl) {
        this.pendingConfig = {
          enabled: this.enabled,
          url,
          characterId: this.activeCharId,
          eco30: this.eco30,
        };
      }
      return;
    }

    this.loading = true;
    this.loadingUrl = url;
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
      this.bones = {};
      this.hipsBasePos = null;
      this.frameMetrics = null;
      this.gesture = null;
      this.smoothX = 0;
      this.smoothY = 0;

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

        // VRM 0.x faces -Z by default; VRM 1.0 faces +Z. Normalize to face camera (+Z).
        const isVrm0 = String(vrm.meta?.metaVersion || '0') === '0';
        this.isVrm0 = isVrm0;
        vrm.scene.rotation.y = isVrm0 ? Math.PI : 0;
        this.vrmBaseRotY = vrm.scene.rotation.y;

        this.vrm = vrm;
        this.cacheBones(vrm);
        this.hipsBasePos = this.bones.hips
          ? this.bones.hips.position.clone()
          : new this.THREE.Vector3(0, 0.9, 0);

        if (vrm.lookAt && this.lookTarget) {
          vrm.lookAt.target = this.lookTarget;
          vrm.lookAt.autoUpdate = true;
        }

        // Apply initial relaxed standing pose before computing bounding box so framing matches natural width.
        this.applyPose(0, 0, 0, 0, 0);
        vrm.update(0.016);
        vrm.scene.updateMatrixWorld(true);

        const box = new this.THREE.Box3().setFromObject(vrm.scene);
        const totalH = Math.max(1.0, box.max.y - box.min.y);
        const totalW = Math.max(0.45, box.max.x - box.min.x);
        const headBone = this.bones.head || vrm.humanoid?.getRawBoneNode?.('head');
        let headWorldY = box.min.y + totalH * 0.85;
        if (headBone) {
          const hp = new this.THREE.Vector3();
          headBone.getWorldPosition(hp);
          headWorldY = hp.y;
        }

        const topY = Math.max(box.max.y + totalH * 0.045, headWorldY + totalH * 0.24);
        const bottomY = box.min.y - totalH * 0.03;
        const frameH = (topY - bottomY) * 1.04;
        const focusY = (topY + bottomY) * 0.5;

        this.frameMetrics = { focusY, frameH, totalH, totalW, headWorldY };
        this.applyCameraFrame();

        if (this.lookTarget) {
          this.lookTarget.position.set(0, headWorldY, this.camera.position.z + 0.5);
          this.lookTarget.updateMatrixWorld(true);
        }

        this.scene.add(vrm.scene);
      } else {
        const root = gltf.scene;
        const box = new this.THREE.Box3().setFromObject(root);
        const size = box.getSize(new this.THREE.Vector3());
        const center = box.getCenter(new this.THREE.Vector3());
        const scale = size.y > 0 ? 1.55 / size.y : 1;
        root.scale.setScalar(scale);
        root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        this.camera.fov = 26;
        this.camera.position.set(0, 1.05, 3.2);
        this.camera.lookAt(0, 0.85, 0);
        this.camera.updateProjectionMatrix();
        this.scene.add(root);
        this.genericRoot = root;
      }

      this.currentUrl = url;
      this.userYaw = 0;
      this.nextGestureMs = performance.now() + 7500 + Math.random() * 4000;
      this.setStatus('');
      this.resize();

      // Render 1 initial frame immediately so model is visible even before focus.
      this.renderer?.render(this.scene, this.camera);
      this.frameCount += 1;
      this.lastFrameMs = performance.now();
      this.paused = document.hidden;
      if (!this.paused) this.startLoop();
    } catch (err) {
      console.error('[3D VRM load]', err);
      this.setStatus('Не удалось открыть 3D');
    } finally {
      this.loading = false;
      this.loadingUrl = '';
      if (this.pendingConfig) {
        const nextCfg = this.pendingConfig;
        this.pendingConfig = null;
        queueMicrotask(() => {
          this.configure(nextCfg);
        });
      }
    }
  }

  stepBlink(dt) {
    const st = this.blinkState;
    st.elapsed += dt;
    if (st.phase === 'idle') {
      st.nextIn -= dt;
      if (st.nextIn <= 0) {
        st.phase = 'closing';
        st.elapsed = 0;
        if (!st.doublePending) {
          st.doublePending = Math.random() < 0.2;
        }
      }
      return 0;
    }
    if (st.phase === 'closing') {
      const p = st.elapsed / 0.065;
      if (p >= 1) {
        st.phase = 'hold';
        st.elapsed = 0;
        return 1;
      }
      return smoothstep01(p);
    }
    if (st.phase === 'hold') {
      if (st.elapsed >= 0.025) {
        st.phase = 'opening';
        st.elapsed = 0;
      }
      return 1;
    }
    if (st.phase === 'opening') {
      const p = st.elapsed / 0.105;
      if (p >= 1) {
        st.phase = 'idle';
        st.elapsed = 0;
        if (st.doublePending) {
          st.doublePending = false;
          st.nextIn = 0.14;
        } else {
          st.nextIn = 2.2 + Math.random() * 3.2;
        }
        return 0;
      }
      return 1 - smoothstep01(p);
    }
    return 0;
  }

  applyFingerCurl(fingerRig, sideSign, s, flex, openFactor) {
    if (!fingerRig) return;
    for (const f of fingerRig.list) {
      const curl = (f.baseCurl + flex) * openFactor;
      if (f.proximal) f.proximal.rotation.z = sideSign * curl * s;
      if (f.intermediate) f.intermediate.rotation.z = sideSign * (f.baseCurl * 1.18 + flex) * openFactor * s;
    }
    if (fingerRig.thumbProximal) {
      fingerRig.thumbProximal.rotation.z = sideSign * (0.24 + flex * 0.5) * openFactor * s;
    }
    if (fingerRig.thumbDistal) {
      fingerRig.thumbDistal.rotation.z = sideSign * (0.18 + flex * 0.4) * openFactor * s;
    }
  }

  applyPose(t, dt, now, aimX, aimY) {
    const vrm = this.vrm;
    const b = this.bones;
    if (!vrm || !b) return;

    const s = this.isVrm0 ? 1 : -1;
    const preset = this.getPreset();
    const isInitial = dt <= 0;

    // Smooth cursor gaze tracking
    if (isInitial) {
      this.smoothX = aimX;
      this.smoothY = aimY;
    } else {
      const k = 1 - Math.exp(-8.5 * dt);
      this.smoothX += (aimX - this.smoothX) * k;
      this.smoothY += (aimY - this.smoothY) * k;
    }

    const frontFactor = Math.max(0, Math.cos(this.userYaw));
    const lookYaw = this.smoothX * 0.46 * frontFactor;
    const lookPitch = -this.smoothY * 0.25 * s * frontFactor;

    // Active gesture envelope & offsets
    let waveEnv = 0;
    let poiseEnv = 0;
    let hopY = 0;
    let hopKnee = 0;
    let spinePitchOffset = 0;
    let chestPitchOffset = 0;
    let headPitchOffset = 0;
    let headRollOffset = 0;
    let lUpXOffset = 0;
    let lUpZOffset = 0;
    let lLoYOffset = 0;
    let rUpXOffset = 0;
    let rUpZOffset = 0;
    let rLoYOffset = 0;
    let rHandWaveZ = 0;
    let rHandWaveX = 0;
    let shoulderWaveBoost = 0;
    let happyTarget = 0;
    let relaxedTarget = preset.relaxed;
    let winkLeft = 0;

    if (this.gesture && !isInitial) {
      const g = this.gesture;
      g.elapsed += dt;
      if (g.elapsed >= g.duration) {
        this.gesture = null;
        this.nextGestureMs = (now || performance.now()) + 7500 + Math.random() * 4000;
      } else {
        const ge = g.elapsed;
        const att = smoothstep01(ge / g.attack);
        const rel = smoothstep01((g.duration - ge) / g.release);
        const env = Math.min(att, rel);

        if (g.type === 'wave_greet' || g.type === 'playful_wave') {
          const isPlayful = g.type === 'playful_wave';
          waveEnv = env;
          const waveSpeed = isPlayful ? 11.2 : 9.5;
          rHandWaveZ = Math.sin(ge * waveSpeed) * (isPlayful ? 0.29 : 0.26) * env * s;
          rHandWaveX = Math.cos(ge * waveSpeed) * 0.05 * env * s;
          headRollOffset += (isPlayful ? 0.12 : 0.095) * s * env;
          headPitchOffset += 0.05 * s * env;
          shoulderWaveBoost = 0.06 * env;
          happyTarget = (isPlayful ? Math.max(0.65, preset.waveHappy) : preset.waveHappy) * env;
          relaxedTarget = lerp(preset.relaxed, preset.relaxed * 0.5, env);
          if (ge < 0.58) {
            const hop = Math.sin((ge / 0.58) * Math.PI);
            hopY += hop * (isPlayful ? 0.032 : 0.022);
            hopKnee += hop * 0.04;
          }
          if (preset.winkOnWave) {
            const winkWindow = ge < 1.15 ? Math.sin((ge / 1.15) * Math.PI) : 0;
            winkLeft = winkWindow * env * 0.92;
          }
        } else if (g.type === 'serene_poise') {
          poiseEnv = env;
          headPitchOffset += 0.045 * s * env;
          headRollOffset -= 0.065 * s * env;
          chestPitchOffset += 0.035 * s * env;
          rUpXOffset += 0.08 * s * env;
          rLoYOffset += 0.22 * s * env;
          happyTarget = 0.24 * env;
          relaxedTarget = Math.min(0.32, preset.relaxed + 0.08 * env);
        } else if (g.type === 'gentle_nod') {
          headPitchOffset -= Math.abs(Math.sin(ge * 3.1)) * 0.10 * s * env;
          happyTarget = 0.22 * env;
        } else if (g.type === 'graceful_bow') {
          spinePitchOffset -= 0.12 * s * env;
          chestPitchOffset -= 0.08 * s * env;
          headPitchOffset -= 0.08 * s * env;
          lUpXOffset += 0.08 * s * env;
          rUpXOffset += 0.08 * s * env;
          lLoYOffset -= 0.18 * s * env;
          rLoYOffset += 0.18 * s * env;
          happyTarget = 0.34 * env;
        } else if (g.type === 'cheeky_hop') {
          const h = Math.max(0, Math.sin((ge / g.duration) * Math.PI * 2));
          hopY += h * 0.038 * env;
          hopKnee += h * 0.055 * env;
          lUpZOffset -= 0.12 * s * env;
          rUpZOffset += 0.16 * s * env;
          rLoYOffset += 0.28 * s * env;
          headRollOffset += 0.11 * s * env;
          happyTarget = 0.72 * env;
          if (preset.winkOnWave) {
            const winkWindow = ge < 0.9 ? Math.sin((ge / 0.9) * Math.PI) : 0;
            winkLeft = winkWindow * env * 0.9;
          }
        }
      }
    }

    // Organic breathing & weight shift
    const breath = isInitial ? 0 : Math.sin(t * preset.breathRate) * preset.breathAmp;
    const rawW = isInitial ? 0 : (Math.sin(t * 0.58) + Math.sin(t * 1.16 + 0.7) * 0.14) * preset.swayAmp;
    const w = Math.max(-1.1, Math.min(1.1, rawW));

    // Hips & Legs (verified knee flexion: upperLeg.x +, lowerLeg.x -, foot.x + multiplied by s)
    if (b.hips && this.hipsBasePos) {
      b.hips.position.x = this.hipsBasePos.x - w * 0.020 * s;
      b.hips.position.y = this.hipsBasePos.y - Math.abs(w) * 0.008 + breath * 0.003 + hopY;
      b.hips.rotation.z = w * 0.032 * s;
      b.hips.rotation.y = w * 0.045 + (isInitial ? 0 : Math.sin(t * 0.37) * 0.018);
    }

    const legBounce = (!isInitial && preset.bounce ? (0.5 + 0.5 * Math.sin(t * 2.25)) * 0.026 : 0) + hopKnee;
    const leftBend = Math.max(0, w) * 0.115 + 0.028 + legBounce;
    const rightBend = Math.max(0, -w) * 0.115 + 0.028 + legBounce;

    if (b.leftUpperLeg) {
      b.leftUpperLeg.rotation.z = (-0.026 - w * 0.022) * s;
      b.leftUpperLeg.rotation.x = leftBend * 0.58 * s;
    }
    if (b.leftLowerLeg) {
      b.leftLowerLeg.rotation.x = -leftBend * 1.16 * s;
    }
    if (b.leftFoot) {
      b.leftFoot.rotation.x = leftBend * 0.56 * s;
      b.leftFoot.rotation.y = -0.06;
    }

    if (b.rightUpperLeg) {
      b.rightUpperLeg.rotation.z = (0.026 - w * 0.022) * s;
      b.rightUpperLeg.rotation.x = rightBend * 0.58 * s;
    }
    if (b.rightLowerLeg) {
      b.rightLowerLeg.rotation.x = -rightBend * 1.16 * s;
    }
    if (b.rightFoot) {
      b.rightFoot.rotation.x = rightBend * 0.56 * s;
      b.rightFoot.rotation.y = 0.06;
    }

    // Spine, Chest & Shoulders
    if (b.spine) {
      b.spine.rotation.z = -w * 0.026 * s;
      b.spine.rotation.x = (0.015 + breath * 0.014) * s + spinePitchOffset;
    }
    if (b.chest) {
      b.chest.rotation.x = breath * 0.022 * s + lookPitch * 0.10 + chestPitchOffset;
      b.chest.rotation.y = -w * 0.028 + lookYaw * 0.14;
      b.chest.rotation.z = -w * 0.018 * s;
    }
    if (b.leftShoulder) {
      b.leftShoulder.rotation.z = (0.032 + breath * 0.024) * s;
    }
    if (b.rightShoulder) {
      b.rightShoulder.rotation.z = (-0.032 - breath * 0.024 - shoulderWaveBoost) * s;
    }

    // Neck & Head
    if (b.neck) {
      b.neck.rotation.y = lookYaw * 0.38;
      b.neck.rotation.x = lookPitch * 0.35;
    }
    if (b.head) {
      b.head.rotation.y = lookYaw * 0.62;
      b.head.rotation.x = lookPitch * 0.65 + headPitchOffset;
      b.head.rotation.z = -this.smoothX * 0.055 * s * frontFactor + headRollOffset;
    }

    // Update lookAt target for eye tracking
    if (this.lookTarget && this.camera) {
      const headWorldY = this.frameMetrics?.headWorldY ?? 1.38;
      this.lookTarget.position.set(
        this.smoothX * 1.65 * frontFactor,
        headWorldY - this.smoothY * 1.0 * frontFactor,
        this.camera.position.z + 0.5
      );
      this.lookTarget.updateMatrixWorld(true);
    }

    // Left Arm, Forearm & Wrist
    if (b.leftUpperArm) {
      b.leftUpperArm.rotation.z = (preset.lUpZ + (isInitial ? 0 : Math.sin(t * 0.73 + 0.4) * 0.024) + breath * 0.016) * s + lUpZOffset;
      b.leftUpperArm.rotation.x = (preset.lUpX + (isInitial ? 0 : Math.sin(t * 0.51 + 1.2) * 0.022)) * s + lUpXOffset;
    }
    if (b.leftLowerArm) {
      b.leftLowerArm.rotation.y = (preset.lLoY - (isInitial ? 0 : Math.sin(t * 0.67 + 0.8) * 0.035)) * s + lLoYOffset;
      b.leftLowerArm.rotation.z = (preset.lLoZ + (isInitial ? 0 : Math.sin(t * 0.45) * 0.018)) * s;
    }
    if (b.leftHand) {
      b.leftHand.rotation.z = isInitial ? 0 : Math.sin(t * 0.82 + 0.6) * 0.045 * s;
      b.leftHand.rotation.x = isInitial ? 0 : Math.sin(t * 0.61 + 1.9) * 0.030 * s;
    }

    // Right Arm, Forearm & Wrist (blended smoothly into wave gesture)
    const baseRUpZ = (preset.rUpZ - (isInitial ? 0 : Math.sin(t * 0.69 + 1.5) * 0.024) - breath * 0.016) * s + rUpZOffset;
    const baseRUpX = (preset.rUpX + (isInitial ? 0 : Math.sin(t * 0.56 + 0.3) * 0.022)) * s + rUpXOffset;
    const baseRLoY = (preset.rLoY + (isInitial ? 0 : Math.sin(t * 0.78 + 2.1) * 0.035)) * s + rLoYOffset;
    const baseRLoZ = (preset.rLoZ - (isInitial ? 0 : Math.sin(t * 0.49 + 0.5) * 0.018)) * s;

    if (b.rightUpperArm) {
      // Lift upper arm slightly out/up and bring forearm VERTICALLY upward via rotation.z (classic anime wave!)
      b.rightUpperArm.rotation.z = lerp(baseRUpZ, 0.04 * s, waveEnv);
      b.rightUpperArm.rotation.x = lerp(baseRUpX, 0.24 * s, waveEnv);
    }
    if (b.rightLowerArm) {
      b.rightLowerArm.rotation.y = lerp(baseRLoY, 0.26 * s, waveEnv);
      b.rightLowerArm.rotation.z = lerp(baseRLoZ, 1.32 * s, waveEnv);
    }
    if (b.rightHand) {
      const idleRHandZ = isInitial ? 0 : -Math.sin(t * 0.88 + 1.1) * 0.045 * s;
      b.rightHand.rotation.z = idleRHandZ * (1 - waveEnv * 0.8) + rHandWaveZ;
      b.rightHand.rotation.x = (isInitial ? 0 : Math.sin(t * 0.64 + 0.4) * 0.030 * s) + rHandWaveX;
    }

    // Progressive curled fingers (open right hand during wave)
    const fingerFlex = breath * 0.032;
    this.applyFingerCurl(b.leftFingers, 1, s, fingerFlex, 1 - poiseEnv * 0.12);
    this.applyFingerCurl(b.rightFingers, -1, s, fingerFlex, 1 - waveEnv * 0.92);

    // Safe VRM0 Expressions: happy=0 at rest, gentle relaxed, proportional blink suppression
    const rawBlink = isInitial ? 0 : this.stepBlink(dt);
    const happy = Math.max(0, Math.min(1, happyTarget));
    const relaxed = Math.max(0, Math.min(1, relaxedTarget));
    const safeBlink = Math.max(0, Math.min(1, rawBlink * Math.max(0, 1 - happy * 1.4)));
    const em = vrm.expressionManager;

    em?.setValue?.('happy', happy);
    em?.setValue?.('relaxed', relaxed);
    if (winkLeft > 0.01) {
      em?.setValue?.('blink', 0);
      em?.setValue?.('blinkLeft', Math.max(0, Math.min(1, Math.max(safeBlink, winkLeft))));
      em?.setValue?.('blinkRight', safeBlink);
    } else {
      em?.setValue?.('blink', safeBlink);
      em?.setValue?.('blinkLeft', 0);
      em?.setValue?.('blinkRight', 0);
    }

    vrm.scene.rotation.y = (this.vrmBaseRotY || 0) + this.userYaw;
  }

  startLoop() {
    if (this.rafId || this.paused || !this.enabled || !this.ready) return;
    const tick = (now) => {
      if (this.paused || !this.enabled) {
        this.rafId = 0;
        return;
      }
      this.rafId = requestAnimationFrame(tick);
      const minInterval = this.eco30 ? 33.3 : 16.6;
      const dtMs = now - this.lastFrameMs;
      if (dtMs < minInterval) return;
      const dt = Math.min(0.08, Math.max(0.001, dtMs / 1000));
      this.lastFrameMs = now;

      const t = (now - this.startMs) / 1000;
      if (this.vrm) {
        // Trigger character-appropriate autonomous idle gesture
        if (!this.gesture && now >= this.nextGestureMs) {
          const preset = this.getPreset();
          const choices = preset.idleGestures;
          const pick = choices[Math.floor(Math.random() * choices.length)];
          this.triggerGesture(pick);
        }

        // Blend toward gentle autonomous glances when pointer has been idle > 5s
        const idleMs = now - this.lastPointerMoveMs;
        let aimX = this.targetMouseX;
        let aimY = this.targetMouseY;
        if (idleMs > 5000) {
          const idleBlend = Math.min(1, (idleMs - 5000) / 1500);
          const glanceWave = Math.sin(t * 0.42);
          const workspaceBias = glanceWave < -0.25 ? -0.34 : 0.04 * Math.sin(t * 0.9);
          const microX = Math.sin(t * 2.13) * 0.03 + Math.sin(t * 3.71) * 0.015;
          const microY = Math.sin(t * 1.67) * 0.025 + Math.cos(t * 2.89) * 0.012;
          const idleX = workspaceBias + microX;
          const idleY = -0.04 + Math.sin(t * 0.55) * 0.06 + microY;
          aimX = lerp(aimX, idleX, idleBlend);
          aimY = lerp(aimY, idleY, idleBlend);
        }

        this.applyPose(t, dt, now, aimX, aimY);
        this.vrm.update(dt);
      } else if (this.genericRoot) {
        this.genericRoot.rotation.y = this.userYaw + Math.sin(t * 0.7) * 0.08;
      }

      this.renderer?.render(this.scene, this.camera);
      this.frameCount += 1;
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
