// VICE NAV VI — GTA 6 iOS Fullscreen PWA Engine (v2.0)
// Feature-parity with Android v2.0: 60fps smooth GPS/compass follow, pinch-zoom-safe Navigation Mode,
// 360° Street View, Places API (New), Routes API v2, pulsing congestion glow, HK Tunnels, 1,015 HK CCTVs,
// OSM Traffic Lights, soft blurred Red/Blue strobe & steady Amber Jam glow, custom-named Waypoint favorites!

(() => {
  const APP_VERSION = '2.5';
  const Api = window.ViceApi;
  const Icons = window.Gta6Icons;

  const DEFAULT_SETTINGS = {
    voiceEnabled: true,
    voiceLanguage: 'CANTONESE',
    voiceSpeed: 1.0,
    travelMode: 'DRIVE',
    avoidTolls: false,
    avoidHighways: false,
    avoidFerries: false,
    showTrafficLayer: false,
    showCongestionGlow: true,
    showTrafficLights: true,
    showCctvCameras: true,
    showPoiBlips: true,
    show3dBuildings: true,
    microBlipsEnabled: true,
    keepScreenOn: true,
    distanceUnit: 'METRIC',
    nearbyRadiusMeters: 1800,
    mapStyle: 'TACTICAL_2D',
    headingUpNavigation: true,
    pursuitFxEnabled: false
  };

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  }

  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }

  const state = {
    userLocation: { lat: 22.2819, lng: 114.1588 },
    displayLocation: { lat: 22.2819, lng: 114.1588 },
    hasGpsLock: false,
    userBearing: 0,
    displayBearing: 0,
    speedKmh: 0,
    currentDistrict: 'LEONIDA // SCANNING GPS',
    hudMode: 'PAUSE_MAP', // PAUSE_MAP | DRIVE_HUD
    is3dView: false,
    compassFollowMap: false,
    isCameraFollowingUser: true,
    preservedZoom: 15.8,
    currentZoom: 15.8,
    settings: Object.assign({}, DEFAULT_SETTINGS, loadJson('gta6_settings_v2', {})),
    isIndexOpen: false,
    selectedTab: null,
    blips: [],
    selectedBlip: null,
    selectedDetail: null,
    detailExpanded: false,
    showHoursExpanded: false,
    isLoadingDetail: false,
    activeRoute: null,
    isRoutePreviewMode: false,
    isFullRouteOverview: false,
    selectedTunnel: null,
    suggestedTunnels: [],
    routeTrafficLights: [],
    nextTrafficLightDist: null,
    remainingTrafficLights: 0,
    nearbyCctv: [],
    activeCctv: null,
    roadHazards: loadJson('gta6_hazards_v2', []).filter(h => (Date.now() - h.createdAtMs) < 90 * 60 * 1000),
    activeProximityHazard: null,
    proximityHazardDist: null,
    currentStepIndex: 0,
    distToNextTurn: 0,
    remainingDist: 0,
    remainingDur: 0,
    traversedPolyIdx: 0,
    searchQuery: '',
    searchPredictions: [],
    isRouting: false,
    isSimulating: false,
    pendingSaveBlip: null,
    streetViewTarget: null,
    compassPermissionGranted: false,
    availableUpdate: null,
    isCheckingUpdate: false,
    isApplyingUpdate: false,
    updateStatusText: null
  };

  // Google Maps runtime handles
  let map = null;
  let trafficLayer = null;
  let playerMarker = null;
  let selectedPinMarker = null;
  let blipMarkers = [];
  let zoneCircles = [];
  let routePolylines = [];
  let congestionPolylines = [];
  let signalMarkers = [];
  let cctvMarkers = [];
  let hazardMarkers = [];
  let svPanorama = null;
  let wakeLock = null;
  let simTimer = null;
  let searchTimer = null;
  let toastTimer = null;
  let isUserDragging = false;
  let lastDistrictPos = null;
  let hasInitialNearby = false;
  let congestionPulsePhase = 0;

  // ---------------------------------------------------------------------------
  // Toast & Persistence Helpers
  // ---------------------------------------------------------------------------
  function showToast(msg, durationMs = 3400) {
    const el = document.getElementById('toast-banner');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), durationMs);
  }

  function persistSettings() {
    saveJson('gta6_settings_v2', state.settings);
    applyMapVisualSettings();
    manageWakeLock();
  }

  function persistSavedPlaces() {
    saveJson('gta6_saved_v2', state.blips.filter(b => b.id.startsWith('saved_')));
  }

  function persistHazards() {
    saveJson('gta6_hazards_v2', state.roadHazards.filter(h => !h.isAutoFromTraffic));
  }

  async function manageWakeLock() {
    const wantWake = state.settings.keepScreenOn && (state.hudMode === 'DRIVE_HUD' || !!state.activeRoute);
    try {
      if (wantWake && 'wakeLock' in navigator && !wakeLock) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      } else if (!wantWake && wakeLock) {
        await wakeLock.release();
        wakeLock = null;
      }
    } catch {}
  }

  // ---------------------------------------------------------------------------
  // Load Google Maps JavaScript API Dynamically
  // ---------------------------------------------------------------------------
  window.gm_authFailure = () => {
    showToast('Google Maps JS API 授權失敗：請確認 Google Cloud Key 已開啟「Maps JavaScript API」');
  };

  window.initViceMap = () => {
    const mapEl = document.getElementById('map');
    const mapOpts = {
      center: state.userLocation,
      zoom: state.preservedZoom,
      disableDefaultUI: true,
      gestureHandling: 'greedy',
      tilt: 0,
      heading: 0,
      tiltInteractionEnabled: true,
      headingInteractionEnabled: true,
      isFractionalZoomEnabled: true,
      backgroundColor: '#101319'
    };
    if (google.maps.RenderingType?.VECTOR) {
      mapOpts.renderingType = google.maps.RenderingType.VECTOR;
    }
    if (google.maps.ColorScheme?.DARK) {
      mapOpts.colorScheme = google.maps.ColorScheme.DARK;
    } else {
      // Only use legacy raster styles if ColorScheme is unavailable
      mapOpts.styles = Api.MAP_STYLE_TACTICAL;
    }
    map = new google.maps.Map(mapEl, mapOpts);

    map.addListener('renderingtype_changed', () => {
      if (state.is3dView) applyCameraPerspective(true);
    });

    trafficLayer = new google.maps.TrafficLayer();
    applyMapVisualSettings();

    // Player White Directional Chevron Marker (enlarged 58x58 crisp for iPhone!)
    playerMarker = new google.maps.Marker({
      map,
      position: state.displayLocation,
      icon: {
        url: Icons.getPlayerChevronUrl(0),
        scaledSize: new google.maps.Size(58, 58),
        anchor: new google.maps.Point(29, 29)
      },
      zIndex: 200,
      clickable: false
    });

    // Gesture-safe Drag & Pinch-Zoom listeners (NEVER snaps user zoom back out!)
    map.addListener('dragstart', () => {
      isUserDragging = true;
      state.isCameraFollowingUser = false;
      renderRightRail();
      renderBottomDock();
    });
    map.addListener('dragend', () => {
      isUserDragging = false;
      state.preservedZoom = map.getZoom();
    });
    map.addListener('zoom_changed', () => {
      const z = map.getZoom();
      if (typeof z === 'number') {
        state.preservedZoom = z;
        const oldMicro = state.currentZoom < 13.8;
        state.currentZoom = z;
        if (oldMicro !== (z < 13.8)) syncBlipMarkers();
      }
    });

    // Tap native Google Map POIs (e.g., IFC!) -> drop Big Pink Push-Pin & load full details!
    map.addListener('click', (e) => {
      if (e.placeId && !isDedicatedNav()) {
        e.stop();
        onMapPoiClick(e.placeId, { lat: e.latLng.lat(), lng: e.latLng.lng() });
        return;
      }
      if (state.selectedBlip) selectBlip(null);
      if (state.isIndexOpen) { state.isIndexOpen = false; renderIndexRail(); renderTopHud(); }
    });

    // Long-press on map (desktop rightclick + mobile 550ms touch hold)
    map.addListener('rightclick', (e) => {
      if (!isDedicatedNav()) onMapLongPress({ lat: e.latLng.lat(), lng: e.latLng.lng() });
    });
    let pressTimer = null;
    map.addListener('mousedown', (e) => {
      if (isDedicatedNav()) return;
      clearTimeout(pressTimer);
      const pos = { lat: e.latLng.lat(), lng: e.latLng.lng() };
      pressTimer = setTimeout(() => onMapLongPress(pos), 600);
    });
    ['mouseup', 'dragstart', 'mousemove'].forEach(ev => map.addListener(ev, () => clearTimeout(pressTimer)));

    // Load saved places + starter markers + initial HK CCTV
    const saved = loadJson('gta6_saved_v2', []);
    state.blips = [...saved];
    seedStarterMarkers(state.userLocation);
    state.nearbyCctv = Api.findNearestHkCameras(state.userLocation);
    syncAllMapLayers();

    // Start real GPS + Compass + 60fps Smooth Loop
    startGeolocation();
    attachCompassListener();
    requestAnimationFrame(smoothLoop);

    renderAllUi();
    refreshNearbyPlaces(state.userLocation);
    updateDistrict(state.userLocation);
    checkForIosUpdate(true);
  };

  function isNewerSemver(remoteRaw, currentRaw) {
    const parse = (v) => String(v || '').trim().replace(/^v/i, '').split('.').map(x => parseInt(x.replace(/\D/g, ''), 10) || 0);
    const r = parse(remoteRaw), c = parse(currentRaw);
    const n = Math.max(r.length, c.length, 3);
    for (let i = 0; i < n; i++) {
      const rv = r[i] || 0, cv = c[i] || 0;
      if (rv !== cv) return rv > cv;
    }
    return false;
  }

  async function checkForIosUpdate(silent = false) {
    if (state.isCheckingUpdate || state.isApplyingUpdate) return;
    state.isCheckingUpdate = true;
    if (!silent) {
      state.updateStatusText = '正在連線伺服器檢查最新版本...';
      if (document.getElementById('modal-settings')?.classList.contains('open')) openSettingsModal();
    }
    try {
      const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const info = await res.json();
      const latest = String(info.version || '').trim();
      if (latest && isNewerSemver(latest, APP_VERSION)) {
        state.availableUpdate = { version: latest, notes: info.notes || '' };
        state.updateStatusText = `發現新版本 v${latest}（目前 v${APP_VERSION}）`;
        if (!silent) showToast(`發現新版本 v${latest}，可直接喺設定撳「立即更新」`);
      } else {
        state.availableUpdate = null;
        if (!silent) {
          state.updateStatusText = `已經係最新版本 v${APP_VERSION}`;
          showToast(`已經係最新版本 v${APP_VERSION}`);
        }
      }
    } catch (e) {
      if (!silent) {
        state.updateStatusText = `檢查失敗：${e.message || '網絡錯誤'}`;
      }
    } finally {
      state.isCheckingUpdate = false;
      const badge = document.getElementById('settings-update-dot');
      if (badge) badge.style.display = state.availableUpdate ? 'block' : 'none';
      if (document.getElementById('modal-settings')?.classList.contains('open')) openSettingsModal();
    }
  }

  async function applyIosInAppUpdate() {
    if (state.isApplyingUpdate) return;
    state.isApplyingUpdate = true;
    state.updateStatusText = '正在下載最新版本並清理舊快取...';
    if (document.getElementById('modal-settings')?.classList.contains('open')) openSettingsModal();
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.update().catch(() => {})));
        await Promise.all(regs.map(r => r.unregister().catch(() => {})));
      }
    } catch {}
    const targetVer = state.availableUpdate?.version || String(Date.now());
    const url = new URL(window.location.href);
    url.searchParams.set('v', targetVer);
    url.searchParams.set('t', String(Date.now()));
    window.location.replace(url.toString());
  }

  function bootGoogleMaps() {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(Api.getApiKey())}&language=zh-HK&callback=initViceMap`;
    script.async = true;
    script.defer = true;
    script.onerror = () => showToast('無法載入 Google Maps JS，請檢查網絡或 Maps JavaScript API 設定');
    document.head.appendChild(script);
  }

  // ---------------------------------------------------------------------------
  // 60 FPS Velocity Dead-Reckoning + Route-Aligned Glide Loop (ZERO Stepping!)
  // Continuously glides at real road velocity between 1-sec GPS pings!
  // ---------------------------------------------------------------------------
  let lastFrameMs = 0;
  let lastMarkerBearing = -999;
  let lastGpsFixPos = { ...state.userLocation };
  let lastGpsFixMs = 0;
  let gpsVelLat = 0;
  let gpsVelLng = 0;
  let offRouteStrikeCount = 0;
  let lastRerouteMs = 0;
  let lastSyncedPolyIdx = 0;

  function distanceToSegmentMeters(p, a, b) {
    const cosLat = Math.cos(((a.lat + b.lat) * 0.5) * Math.PI / 180);
    const dx = (b.lng - a.lng) * cosLat;
    const dy = b.lat - a.lat;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq > 1e-14 ? Math.max(0, Math.min(1, (((p.lng - a.lng) * cosLat * dx + (p.lat - a.lat) * dy) / lenSq))) : 0;
    const proj = { lat: a.lat + t * (b.lat - a.lat), lng: a.lng + t * (b.lng - a.lng) };
    return { dist: Api.distanceMeters(p, proj), proj };
  }

  function smoothLoop(nowMs) {
    const dt = lastFrameMs ? Math.min(0.1, Math.max(0.001, (nowMs - lastFrameMs) / 1000)) : 0.016;
    lastFrameMs = nowMs;

    // 1. Track GPS fix velocity for dead-reckoning glide between 1s GPS pings
    const rawFix = state.userLocation;
    if (rawFix.lat !== lastGpsFixPos.lat || rawFix.lng !== lastGpsFixPos.lng) {
      const jump = Api.distanceMeters(lastGpsFixPos, rawFix);
      const dtFix = lastGpsFixMs ? Math.max(0.2, Math.min(3.0, (nowMs - lastGpsFixMs) / 1000)) : 1.0;
      if (jump >= 0.4 && jump <= 250) {
        const newVLat = (rawFix.lat - lastGpsFixPos.lat) / dtFix;
        const newVLng = (rawFix.lng - lastGpsFixPos.lng) / dtFix;
        gpsVelLat = gpsVelLat * 0.35 + newVLat * 0.65;
        gpsVelLng = gpsVelLng * 0.35 + newVLng * 0.65;
      } else if (jump > 250) {
        gpsVelLat = 0;
        gpsVelLng = 0;
        state.displayLocation = { ...rawFix };
      } else {
        gpsVelLat *= 0.3;
        gpsVelLng *= 0.3;
      }
      lastGpsFixPos = { ...rawFix };
      lastGpsFixMs = nowMs;
    }

    const sinceFix = lastGpsFixMs ? Math.max(0, Math.min(2.2, (nowMs - lastGpsFixMs) / 1000)) : 0;
    const spdMs = (state.speedKmh || 0) / 3.6;
    let desiredPos = { ...lastGpsFixPos };
    if (sinceFix <= 2.0 && (spdMs >= 1.1 || Math.hypot(gpsVelLat, gpsVelLng) > 4e-6)) {
      const decay = sinceFix > 1.3 ? Math.max(0, 1 - (sinceFix - 1.3) / 0.9) : 1.0;
      desiredPos = {
        lat: lastGpsFixPos.lat + gpsVelLat * sinceFix * decay,
        lng: lastGpsFixPos.lng + gpsVelLng * sinceFix * decay
      };
    }

    // Gentle route-alignment during navigation so chevron glides smoothly along pink highway
    const poly = state.activeRoute?.polylinePoints;
    if (poly && poly.length >= 2) {
      const baseIdx = Math.max(0, Math.min(state.traversedPolyIdx, poly.length - 2));
      const winStart = Math.max(0, baseIdx - 2);
      const winEnd = Math.min(poly.length - 2, baseIdx + 8);
      let bestD = Infinity, bestProj = desiredPos;
      for (let i = winStart; i <= winEnd; i++) {
        const res = distanceToSegmentMeters(desiredPos, poly[i], poly[i + 1]);
        if (res.dist < bestD) { bestD = res.dist; bestProj = res.proj; }
      }
      if (bestD <= 22) desiredPos = bestProj;
    }

    const distErr = Api.distanceMeters(state.displayLocation, desiredPos);
    if (distErr > 350) {
      state.displayLocation = { ...desiredPos };
    } else if (distErr > 0.02) {
      const a = Math.min(1, 1 - Math.exp(-3.4 * dt));
      state.displayLocation = {
        lat: state.displayLocation.lat + (desiredPos.lat - state.displayLocation.lat) * a,
        lng: state.displayLocation.lng + (desiredPos.lng - state.displayLocation.lng) * a
      };
    }

    // 2. Smoothly interpolate bearing across 0/360 wraparound
    let diff = state.userBearing - state.displayBearing;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    if (Math.abs(diff) > 0.05) {
      const ab = Math.min(1, 1 - Math.exp(-7.5 * dt));
      state.displayBearing = (state.displayBearing + diff * ab + 360) % 360;
    }

    // 3. Update native marker & camera smoothly without fighting user pinch/drag
    if (map && playerMarker) {
      playerMarker.setPosition(state.displayLocation);
      if (Math.abs(state.displayBearing - lastMarkerBearing) >= 1.5) {
        lastMarkerBearing = state.displayBearing;
        playerMarker.setIcon({
          url: Icons.getPlayerChevronUrl(state.displayBearing),
          scaledSize: new google.maps.Size(58, 58),
          anchor: new google.maps.Point(29, 29)
        });
        // Update live compass needle smoothly
        const needle = document.getElementById('compass-needle-svg');
        const cLabel = document.getElementById('compass-dir-label');
        if (needle) needle.style.transform = `rotate(${-state.displayBearing}deg)`;
        if (cLabel) cLabel.textContent = Api.cardinal(state.displayBearing).split(' ')[0];
      }

      const canAutoFollow = state.isCameraFollowingUser && !isUserDragging &&
        !state.isRoutePreviewMode && !state.isFullRouteOverview && !state.selectedBlip;
      if (canAutoFollow) {
        const rotateWithCompass = (isDedicatedNav() && state.settings.headingUpNavigation) || state.compassFollowMap;
        if (typeof map.moveCamera === 'function') {
          const cam = { center: state.displayLocation };
          if (rotateWithCompass) cam.heading = state.displayBearing;
          map.moveCamera(cam);
        } else {
          map.setCenter(state.displayLocation);
          if (rotateWithCompass && typeof map.setHeading === 'function') {
            map.setHeading(state.displayBearing);
          }
        }
      }
    }

    // 4. Gentle breathing "著燈" pulse on congested route segments ONLY
    if (congestionPolylines.length > 0 && state.settings.showCongestionGlow) {
      congestionPulsePhase += dt * 3.8;
      const pulse = 0.42 + 0.50 * (0.5 + 0.5 * Math.sin(congestionPulsePhase));
      congestionPolylines.forEach(item => {
        item.halo.setOptions({ strokeOpacity: pulse * 0.62 });
        item.core.setOptions({ strokeOpacity: Math.min(1, 0.74 + pulse * 0.26) });
      });
    }

    requestAnimationFrame(smoothLoop);
  }

  // ---------------------------------------------------------------------------
  // Real iPhone Geolocation + iOS Compass
  // ---------------------------------------------------------------------------
  function startGeolocation() {
    if (!('geolocation' in navigator)) {
      showToast('瀏覽器唔支援 GPS 定位');
      return;
    }
    navigator.geolocation.watchPosition(
      (pos) => {
        if (state.isSimulating) return;
        const latLng = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const spdKmh = pos.coords.speed && pos.coords.speed > 0 ? Math.round(pos.coords.speed * 3.6) : 0;
        const firstFix = !state.hasGpsLock;

        state.userLocation = latLng;
        state.hasGpsLock = true;
        state.speedKmh = spdKmh;
        if (typeof pos.coords.heading === 'number' && !isNaN(pos.coords.heading) && spdKmh >= 10 && state.activeRoute?.travelMode !== 'WALK') {
          state.userBearing = pos.coords.heading;
        }

        if (firstFix || !hasInitialNearby) {
          hasInitialNearby = true;
          seedStarterMarkers(latLng);
          refreshNearbyPlaces(latLng);
          updateDistrict(latLng);
          state.nearbyCctv = Api.findNearestHkCameras(latLng, state.activeRoute?.polylinePoints);
          syncCctvMarkers();
        } else if (!lastDistrictPos || Api.distanceMeters(lastDistrictPos, latLng) > 350) {
          updateDistrict(latLng);
        }

        updateNavigationProgress(latLng);
        updateProximityHazardCheck(latLng);
        renderTopHud();
        if (isDedicatedNav()) renderBottomDock();
      },
      (err) => {
        if (!state.hasGpsLock) showToast('請容許定位權限以啟用 iPhone 實時 GPS');
      },
      { enableHighAccuracy: true, maximumAge: 500, timeout: 10000 }
    );
  }

  let compassPermissionAsked = false;
  async function requestIosCompassPermissionIfNeeded(force = false) {
    if (state.compassPermissionGranted || (compassPermissionAsked && !force)) return;
    compassPermissionAsked = true;
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const res = await Promise.race([
          DeviceOrientationEvent.requestPermission(),
          new Promise(resolve => setTimeout(() => resolve('timeout'), 1500))
        ]);
        if (res === 'granted') {
          state.compassPermissionGranted = true;
          attachCompassListener();
        }
      } catch {}
    }
  }

  let compassAttached = false;
  function attachCompassListener() {
    if (compassAttached) return;
    compassAttached = true;
    const handler = (e) => {
      if (state.isSimulating) return;
      let heading = null;
      if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)) {
        heading = e.webkitCompassHeading; // Native accurate iOS Safari compass!
      } else if (typeof e.alpha === 'number' && e.absolute) {
        heading = (360 - e.alpha) % 360;
      }
      if (heading !== null) {
        const isWalk = state.activeRoute?.travelMode === 'WALK' || state.settings.travelMode === 'WALK';
        if (isWalk || state.speedKmh < 10) {
          state.userBearing = heading;
        }
      }
    };
    window.addEventListener('deviceorientation', handler, true);
    window.addEventListener('deviceorientationabsolute', handler, true);
  }

  // ---------------------------------------------------------------------------
  // Map Styling & Layer Sync
  // ---------------------------------------------------------------------------
  function isVectorMapActive() {
    if (!map) return false;
    const rt = typeof map.getRenderingType === 'function' ? map.getRenderingType() : null;
    if (rt && google.maps.RenderingType) {
      return rt === google.maps.RenderingType.VECTOR;
    }
    return typeof map.moveCamera === 'function';
  }

  function applyCameraPerspective(is3d, targetZoom = null) {
    const mapEl = document.getElementById('map');
    if (!map) return;
    const curZoom = typeof map.getZoom === 'function' ? map.getZoom() : state.preservedZoom;
    const rotateWithCompass = (isDedicatedNav() && state.settings.headingUpNavigation) || state.compassFollowMap;

    if (is3d) {
      const z = Math.max(targetZoom ?? curZoom ?? 16, 17.2);
      state.preservedZoom = z;
      if (typeof map.moveCamera === 'function') {
        map.moveCamera({
          center: map.getCenter() || state.displayLocation,
          zoom: z,
          tilt: 60,
          heading: rotateWithCompass ? state.displayBearing : (typeof map.getHeading === 'function' ? map.getHeading() || 0 : 0)
        });
      } else {
        map.setZoom(z);
        if (typeof map.setTilt === 'function') map.setTilt(60);
      }
      // Graceful fallback ONLY if device WebGL fell back to RASTER
      if (mapEl) mapEl.classList.toggle('map-3d-fallback', !isVectorMapActive());
    } else {
      if (mapEl) mapEl.classList.remove('map-3d-fallback');
      const z = targetZoom ?? curZoom ?? state.preservedZoom;
      if (typeof map.moveCamera === 'function') {
        map.moveCamera({
          center: map.getCenter() || state.displayLocation,
          zoom: z,
          tilt: 0,
          heading: rotateWithCompass ? state.displayBearing : 0
        });
      } else {
        if (typeof map.setTilt === 'function') map.setTilt(0);
        if (!rotateWithCompass && typeof map.setHeading === 'function') map.setHeading(0);
      }
    }
  }

  function applyMapVisualSettings() {
    if (!map) return;
    const s = state.settings;
    const mapEl = document.getElementById('map');
    if (s.mapStyle === 'SATELLITE_HYBRID') {
      map.setMapTypeId('hybrid');
    } else {
      map.setMapTypeId('roadmap');
      // Only apply legacy JSON styles if map is NOT running WebGL Vector mode
      if (!isVectorMapActive() && !google.maps.ColorScheme?.DARK) {
        map.setOptions({ styles: s.mapStyle === 'VICE_DUSK' ? Api.MAP_STYLE_DUSK : Api.MAP_STYLE_TACTICAL });
      }
    }
    if (mapEl) {
      mapEl.classList.toggle('map-style-dusk', s.mapStyle === 'VICE_DUSK');
      mapEl.classList.toggle('map-style-tactical', s.mapStyle === 'TACTICAL_2D');
    }
    if (trafficLayer) {
      trafficLayer.setMap(s.showTrafficLayer ? map : null);
    }
    syncAllMapLayers();
  }

  function isDedicatedNav() {
    return state.hudMode === 'DRIVE_HUD' && !!state.activeRoute;
  }

  function clearMarkerList(list) {
    list.forEach(m => m.setMap(null));
    list.length = 0;
  }

  function syncAllMapLayers() {
    syncBlipMarkers();
    syncSelectedPin();
    syncRoutePolylines();
    syncSignalMarkers();
    syncCctvMarkers();
    syncHazardMarkers();
  }

  function syncBlipMarkers() {
    if (!map) return;
    clearMarkerList(blipMarkers);
    clearMarkerList(zoneCircles);

    const navMode = isDedicatedNav();
    const isMicro = state.settings.microBlipsEnabled && state.currentZoom < 13.8;
    const filtered = state.blips.filter(b => {
      if (state.selectedBlip && b.id === state.selectedBlip.id) return false;
      if (navMode) return b.id.startsWith('saved_') || b.type === 'SINOPEC_STATION';
      if (!state.settings.showPoiBlips) return b.type === 'CUSTOM_WAYPOINT' || b.id.startsWith('saved_');
      if (state.selectedTab) return b.tab === state.selectedTab || b.type === 'CUSTOM_WAYPOINT';
      return true;
    });

    filtered.forEach(b => {
      if (!navMode && b.zoneRadiusMeters) {
        zoneCircles.push(new google.maps.Circle({
          map,
          center: b.position,
          radius: b.zoneRadiusMeters,
          fillColor: '#A855F7',
          fillOpacity: 0.18,
          strokeColor: '#A855F7',
          strokeOpacity: 0.78,
          strokeWeight: 2,
          clickable: false
        }));
      }
      const effMicro = isMicro && b.type !== 'MAIN_STORY' && b.type !== 'CUSTOM_WAYPOINT' && b.type !== 'SINOPEC_STATION';
      const sz = effMicro ? 22 : (b.type === 'CUSTOM_WAYPOINT' ? 50 : 46);
      const anchorY = (!effMicro && b.type === 'CUSTOM_WAYPOINT') ? Math.round(sz * 0.94) : (sz / 2);
      const m = new google.maps.Marker({
        map,
        position: b.position,
        icon: {
          url: Icons.getBlipMarkerUrl(b, isMicro),
          scaledSize: new google.maps.Size(sz, sz),
          anchor: new google.maps.Point(sz / 2, anchorY)
        },
        zIndex: b.type === 'CUSTOM_WAYPOINT' ? 40 : 20
      });
      m.addListener('click', () => { if (!isDedicatedNav()) selectBlip(b); });
      blipMarkers.push(m);
    });
  }

  function syncSelectedPin() {
    if (!map) return;
    if (selectedPinMarker) { selectedPinMarker.setMap(null); selectedPinMarker = null; }
    const target = state.selectedBlip?.position || state.activeRoute?.destinationPosition;
    if (!target) return;
    selectedPinMarker = new google.maps.Marker({
      map,
      position: target,
      icon: {
        url: Icons.getSelectedPinUrl(),
        scaledSize: new google.maps.Size(56, 70),
        anchor: new google.maps.Point(28, 70)
      },
      zIndex: 250
    });
  }

  function syncRoutePolylines() {
    if (!map) return;
    clearMarkerList(routePolylines);
    congestionPolylines.forEach(c => { c.halo.setMap(null); c.core.setMap(null); });
    congestionPolylines.length = 0;

    const route = state.activeRoute;
    if (!route || route.polylinePoints.length < 2) return;
    const pts = route.polylinePoints;
    const split = Math.max(0, Math.min(state.traversedPolyIdx, pts.length - 2));

    if (split > 0) {
      routePolylines.push(new google.maps.Polyline({
        map, path: pts.slice(0, split + 1), strokeColor: '#FF3B9A', strokeOpacity: 0.28, strokeWeight: 6, zIndex: 10
      }));
    }
    const activePts = pts.slice(split);
    routePolylines.push(new google.maps.Polyline({
      map, path: activePts, strokeColor: '#FF2E93', strokeOpacity: 0.40, strokeWeight: 19, zIndex: 11
    }));
    routePolylines.push(new google.maps.Polyline({
      map, path: activePts, strokeColor: '#0A0C10', strokeOpacity: 0.90, strokeWeight: 12.5, zIndex: 11.5
    }));
    routePolylines.push(new google.maps.Polyline({
      map, path: activePts, strokeColor: '#FF3B9A', strokeOpacity: 1.0, strokeWeight: 9, zIndex: 12
    }));

    // Pulsing "著燈" highlights ONLY on SLOW / TRAFFIC_JAM segments (NO green when smooth!)
    if (state.settings.showCongestionGlow) {
      (route.trafficSegments || []).forEach(seg => {
        const s = Math.max(seg.startIndex, split);
        const e = Math.min(seg.endIndex, pts.length - 1);
        if (e > s) {
          const segPts = pts.slice(s, e + 1);
          const col = seg.level === 'TRAFFIC_JAM' ? '#FF2A42' : '#FFB020';
          const halo = new google.maps.Polyline({ map, path: segPts, strokeColor: col, strokeOpacity: 0.55, strokeWeight: 21, zIndex: 13 });
          const core = new google.maps.Polyline({ map, path: segPts, strokeColor: col, strokeOpacity: 0.95, strokeWeight: 9.5, zIndex: 14 });
          congestionPolylines.push({ halo, core });
        }
      });
    }
  }

  function syncSignalMarkers() {
    if (!map) return;
    clearMarkerList(signalMarkers);
    if (!state.settings.showTrafficLights || !state.routeTrafficLights.length) return;
    state.routeTrafficLights.filter(s => s.polylineIndex >= state.traversedPolyIdx).forEach(sig => {
      signalMarkers.push(new google.maps.Marker({
        map,
        position: sig.position,
        icon: { url: Icons.getTrafficLightUrl(), scaledSize: new google.maps.Size(28, 32), anchor: new google.maps.Point(14, 16) },
        zIndex: 30,
        clickable: false
      }));
    });
  }

  function syncCctvMarkers() {
    if (!map) return;
    clearMarkerList(cctvMarkers);
    if (!state.settings.showCctvCameras || !state.nearbyCctv.length) return;
    state.nearbyCctv.forEach(cam => {
      const m = new google.maps.Marker({
        map,
        position: cam.position,
        icon: { url: Icons.getCctvUrl(), scaledSize: new google.maps.Size(36, 36), anchor: new google.maps.Point(18, 18) },
        zIndex: 35
      });
      m.addListener('click', () => openCctvModal(cam));
      cctvMarkers.push(m);
    });
  }

  function syncHazardMarkers() {
    if (!map) return;
    clearMarkerList(hazardMarkers);
    state.roadHazards.forEach(h => {
      const m = new google.maps.Marker({
        map,
        position: h.position,
        icon: { url: Icons.getHazardUrl(h.type), scaledSize: new google.maps.Size(46, 46), anchor: new google.maps.Point(23, 23) },
        zIndex: 60
      });
      m.addListener('click', () => {
        if (!h.isAutoFromTraffic) {
          state.roadHazards = state.roadHazards.filter(x => x.id !== h.id);
          persistHazards();
          syncHazardMarkers();
          updateProximityHazardCheck(state.userLocation);
          showToast(`已移除「${h.label}」警示`);
        }
      });
      hazardMarkers.push(m);
    });
  }

  // ---------------------------------------------------------------------------
  // Core Actions & State Logic
  // ---------------------------------------------------------------------------
  function matchesSameLocation(a, b) {
    if (a.id === b.id) return true;
    if (a.placeId && b.placeId && a.placeId === b.placeId) return true;
    return Api.distanceMeters(a.position, b.position) < 25;
  }

  function isBlipSaved(blip) {
    if (!blip) return false;
    if (blip.id.startsWith('saved_') || blip.id === 'starter_safehouse') return true;
    return state.blips.some(x => x.id.startsWith('saved_') && matchesSameLocation(x, blip));
  }

  function seedStarterMarkers(anchor) {
    const nonStarter = state.blips.filter(b => !b.id.startsWith('starter_'));
    const starters = [
      { id: 'starter_story_j', title: 'JASON // MEETUP POINT', subtitle: '主線目標 · 長按地圖可設目的地', position: { lat: anchor.lat + 0.0042, lng: anchor.lng + 0.0036 }, type: 'MAIN_STORY', tab: 'MISSIONS', letterBadge: 'J', isNew: true },
      { id: 'starter_story_l', title: 'LUCIA // RECON BRIEF', subtitle: '支線任務 · Vice Sector', position: { lat: anchor.lat - 0.0035, lng: anchor.lng + 0.0052 }, type: 'OPTIONAL_STORY', tab: 'MISSIONS', letterBadge: 'L', isTimeSensitive: true },
      { id: 'starter_errand', title: 'SPONTANEOUS DROP', subtitle: '限時紫色探索區域', position: { lat: anchor.lat + 0.0028, lng: anchor.lng - 0.0045 }, type: 'SIDE_ERRAND', tab: 'ERRANDS', letterBadge: '?', isTimeSensitive: true, zoneRadiusMeters: 160 }
    ];
    state.blips = [...nonStarter, ...starters];
    syncBlipMarkers();
  }

  async function refreshNearbyPlaces(center = state.userLocation) {
    try {
      const fetched = await Api.fetchNearbyAndSinopec(center, state.settings.nearbyRadiusMeters);
      if (fetched.length) {
        const keep = state.blips.filter(b => b.id.startsWith('starter_') || b.id.startsWith('wp_') || b.id.startsWith('saved_'));
        const savedOnly = keep.filter(b => b.id.startsWith('saved_'));
        const nonDup = fetched.filter(f => !savedOnly.some(s => matchesSameLocation(s, f)));
        state.blips = [...keep, ...nonDup];
        syncBlipMarkers();
        if (state.isIndexOpen) renderIndexRail();
      }
    } catch (e) {
      showToast(e.message || '掃描附近地點失敗');
    }
  }

  async function updateDistrict(pos) {
    lastDistrictPos = pos;
    const { district } = await Api.reverseGeocode(pos);
    state.currentDistrict = district;
    renderTopHud();
  }

  async function selectBlip(blip) {
    state.selectedBlip = blip;
    state.selectedDetail = null;
    state.detailExpanded = false;
    state.showHoursExpanded = false;
    state.isIndexOpen = false;
    if (!blip) {
      syncAllMapLayers();
      renderAllUi();
      return;
    }
    state.isCameraFollowingUser = false;
    state.suggestedTunnels = Api.detectSuggestedTunnels(state.userLocation, blip.position);
    state.selectedTunnel = null;
    state.isLoadingDetail = !!blip.placeId;
    syncAllMapLayers();
    if (map) {
      map.panTo(blip.position);
      if (map.getZoom() < 16) { map.setZoom(16.2); state.preservedZoom = 16.2; }
    }
    renderAllUi();

    if (blip.placeId) {
      try {
        const { detail } = await Api.fetchFullPlaceDetails(blip.placeId);
        if (state.selectedBlip?.id === blip.id) {
          state.selectedDetail = detail;
          state.isLoadingDetail = false;
          renderBottomDock();
        }
      } catch {
        state.isLoadingDetail = false;
        renderBottomDock();
      }
    } else {
      const { address } = await Api.reverseGeocode(blip.position);
      if (state.selectedBlip?.id === blip.id) {
        state.selectedDetail = { placeId: blip.id, formattedAddress: address, photoUrls: [], weekdayHours: [], reviews: [] };
        state.isLoadingDetail = false;
        renderBottomDock();
      }
    }
  }

  async function onMapPoiClick(placeId, pos) {
    const existingSaved = state.blips.find(b => b.id.startsWith('saved_') && (b.placeId === placeId || Api.distanceMeters(b.position, pos) < 25));
    if (existingSaved) {
      selectBlip(existingSaved);
      return;
    }
    const temp = { id: `place_${placeId}`, title: '正在讀取地點...', subtitle: `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}`, position: pos, type: 'CUSTOM_WAYPOINT', tab: 'WAYPOINTS', placeId };
    state.selectedBlip = temp;
    state.isLoadingDetail = true;
    state.isCameraFollowingUser = false;
    syncSelectedPin();
    renderBottomDock();
    try {
      const { blip, detail } = await Api.fetchFullPlaceDetails(placeId);
      state.selectedBlip = blip;
      state.selectedDetail = detail;
      state.suggestedTunnels = Api.detectSuggestedTunnels(state.userLocation, blip.position);
      state.selectedTunnel = null;
      state.isLoadingDetail = false;
      if (map && blip.position) {
        map.panTo(blip.position);
        if ((map.getZoom() || 15) < 15.6) map.setZoom(16.0);
      }
      syncAllMapLayers();
      renderBottomDock();
    } catch (err) {
      state.isLoadingDetail = false;
      showToast(err?.message || '無法載入地點詳情');
      renderBottomDock();
    }
  }

  function onMapLongPress(pos) {
    const wp = {
      id: 'wp_custom_active',
      title: 'CUSTOM WAYPOINT',
      subtitle: `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}`,
      position: pos,
      type: 'CUSTOM_WAYPOINT',
      tab: 'WAYPOINTS'
    };
    state.blips = state.blips.filter(b => b.id !== 'wp_custom_active').concat(wp);
    selectBlip(wp);
  }

  async function computeRoute(destBlip, mode, viaTunnel, previewOnly) {
    if (!destBlip || !destBlip.position) {
      showToast('請先選擇目的地');
      return;
    }
    stopSim();
    // NEVER await compass permission before routing (can hang in iOS standalone WebClip!)
    requestIosCompassPermissionIfNeeded().catch(() => {});
    state.isRouting = true;
    state.suggestedTunnels = Api.detectSuggestedTunnels(state.userLocation, destBlip.position);
    renderBottomDock();
    try {
      const origin = state.userLocation || state.displayLocation;
      const route = await Api.fetchDirections(origin, destBlip.position, destBlip.title || 'DESTINATION', state.settings, mode, mode === 'WALK' ? null : viaTunnel);
      const autoJams = route.trafficSegments
        .filter(s => s.level === 'TRAFFIC_JAM')
        .map((s, idx) => ({
          id: `auto_jam_${idx}`,
          type: 'TRAFFIC_JAM',
          position: route.polylinePoints[s.startIndex],
          label: '前方嚴重塞車',
          createdAtMs: Date.now(),
          isAutoFromTraffic: true
        }));

      state.activeRoute = route;
      state.selectedTunnel = route.viaTunnel || null;
      state.isRoutePreviewMode = previewOnly;
      state.isFullRouteOverview = previewOnly;
      state.roadHazards = state.roadHazards.filter(h => !h.isAutoFromTraffic).concat(autoJams);
      state.currentStepIndex = 0;
      state.distToNextTurn = route.steps[0]?.distanceMeters || route.totalDistanceMeters;
      state.remainingDist = route.totalDistanceMeters;
      state.remainingDur = route.totalDurationSeconds;
      state.traversedPolyIdx = 0;
      state.routeTrafficLights = [];
      state.nextTrafficLightDist = null;
      state.remainingTrafficLights = 0;
      state.selectedBlip = null;
      state.selectedDetail = null;
      state.isIndexOpen = false;
      state.isRouting = false;

      if (previewOnly) {
        state.hudMode = 'PAUSE_MAP';
        state.is3dView = false;
        state.isCameraFollowingUser = false;
        try { fitRouteBounds(route.polylinePoints); } catch {}
      } else {
        try { enterDedicatedNavCamera(route); } catch {}
        if (route.steps[0]) {
          try { Api.resetVoice(); speakTurn(route.steps[0], route.steps[0].distanceMeters); } catch {}
        }
      }

      try { syncAllMapLayers(); } catch {}
      try { updateProximityHazardCheck(state.userLocation); } catch {}
      try { manageWakeLock(); } catch {}
      renderAllUi();

      // Background load real OSM traffic lights + route HK CCTVs
      try {
        state.nearbyCctv = Api.findNearestHkCameras(state.userLocation, route.polylinePoints);
        syncCctvMarkers();
        const signals = await Api.fetchTrafficLightsAlongRoute(route.polylinePoints);
        if (state.activeRoute === route) {
          state.routeTrafficLights = signals;
          updateTrafficLightStatus(state.userLocation);
          syncSignalMarkers();
          renderTopHud();
          if (state.isRoutePreviewMode) renderBottomDock();
        }
      } catch {}
    } catch (e) {
      state.isRouting = false;
      showToast(e?.message || '路線規劃失敗', 6500);
      renderBottomDock();
    }
  }

  function enterDedicatedNavCamera(route) {
    state.isRoutePreviewMode = false;
    state.isFullRouteOverview = false;
    state.hudMode = 'DRIVE_HUD';
    state.is3dView = true;
    state.isCameraFollowingUser = true;
    state.preservedZoom = route.travelMode === 'WALK' ? 18.5 : 18.2;
    if (map) {
      try {
        if (typeof map.moveCamera === 'function') {
          map.moveCamera({
            center: state.displayLocation,
            zoom: state.preservedZoom,
            tilt: 60,
            heading: state.settings.headingUpNavigation ? state.displayBearing : 0
          });
        } else {
          map.setCenter(state.displayLocation);
          map.setZoom(state.preservedZoom);
          if (typeof map.setTilt === 'function') map.setTilt(60);
          if (state.settings.headingUpNavigation && typeof map.setHeading === 'function') map.setHeading(state.displayBearing);
        }
      } catch {
        map.setCenter(state.displayLocation);
        map.setZoom(state.preservedZoom);
      }
      const mapEl = document.getElementById('map');
      if (mapEl) mapEl.classList.toggle('map-3d-fallback', !isVectorMapActive());
    }
  }

  function fitRouteBounds(pts) {
    if (!map || !pts || pts.length < 2) return;
    document.getElementById('map')?.classList.remove('map-3d-fallback');
    const bounds = new google.maps.LatLngBounds();
    bounds.extend(state.displayLocation);
    pts.forEach(p => bounds.extend(p));
    try {
      if (typeof map.moveCamera === 'function') {
        map.moveCamera({ center: map.getCenter() || state.displayLocation, tilt: 0, heading: 0 });
      } else {
        if (typeof map.setTilt === 'function') map.setTilt(0);
        if (typeof map.setHeading === 'function') map.setHeading(0);
      }
    } catch {}
    map.fitBounds(bounds, { top: 90, bottom: 280, left: 40, right: 40 });
  }

  function endActiveRoute() {
    stopSim();
    Api.resetVoice();
    state.activeRoute = null;
    state.isRoutePreviewMode = false;
    state.isFullRouteOverview = false;
    state.selectedTunnel = null;
    state.routeTrafficLights = [];
    state.nextTrafficLightDist = null;
    state.remainingTrafficLights = 0;
    state.roadHazards = state.roadHazards.filter(h => !h.isAutoFromTraffic);
    state.hudMode = 'PAUSE_MAP';
    state.is3dView = false;
    state.isCameraFollowingUser = true;
    state.preservedZoom = 15.8;
    applyCameraPerspective(false, 15.8);
    syncAllMapLayers();
    updateProximityHazardCheck(state.userLocation);
    manageWakeLock();
    renderAllUi();
  }

  function speakTurn(step, distM) {
    const dStr = Api.formatDistance(distM, state.settings.distanceUnit);
    const txt = state.settings.voiceLanguage === 'ENGLISH'
      ? (step.maneuver === 'ARRIVE' ? `You have arrived at ${step.roadName}` : `In ${dStr}, ${step.instructionText}`)
      : (step.maneuver === 'ARRIVE' ? `你已經到達目的地 ${step.roadName}` : `前面 ${dStr}，${step.instructionText}`);
    Api.speak(txt, state.settings, `turn_${step.instructionText}_${Math.floor(distM / 60)}`);
  }

  function updateNavigationProgress(pos) {
    const route = state.activeRoute;
    if (!route || !route.steps.length) return;
    let idx = Math.min(state.currentStepIndex, route.steps.length - 1);
    let step = route.steps[idx];
    let distEnd = Math.round(Api.distanceMeters(pos, step.endLocation));
    if (distEnd < 28 && idx < route.steps.length - 1) {
      idx++;
      step = route.steps[idx];
      distEnd = Math.round(Api.distanceMeters(pos, step.endLocation));
      speakTurn(step, distEnd);
    } else if (distEnd >= 35 && distEnd <= 160 && idx < route.steps.length - 1) {
      speakTurn(step, distEnd);
    }
    let rem = distEnd;
    for (let i = idx + 1; i < route.steps.length; i++) rem += route.steps[i].distanceMeters;
    const eta = route.totalDistanceMeters > 0 ? Math.round((rem / route.totalDistanceMeters) * route.totalDurationSeconds) : 0;

    let closest = Math.max(0, Math.min(state.traversedPolyIdx, Math.max(0, route.polylinePoints.length - 1)));
    let minD = Infinity;
    if (route.polylinePoints.length >= 2) {
      const winStart = Math.max(0, closest - 6);
      const winEnd = Math.min(route.polylinePoints.length - 2, closest + 32);
      for (let i = winStart; i <= winEnd; i++) {
        const res = distanceToSegmentMeters(pos, route.polylinePoints[i], route.polylinePoints[i + 1]);
        if (res.dist < minD) { minD = res.dist; closest = i; }
      }
      // Scan full polyline before declaring off-route
      if (minD > 40) {
        for (let i = 0; i < route.polylinePoints.length - 1; i++) {
          const res = distanceToSegmentMeters(pos, route.polylinePoints[i], route.polylinePoints[i + 1]);
          if (res.dist < minD) { minD = res.dist; closest = i; }
        }
      }
    }

    // Auto Off-Route Rerouting: > 48m driving / > 35m walking for 2 consecutive GPS ticks (8s cooldown)
    const canAutoReroute = !state.isSimulating && !state.isRouting && !state.isRoutePreviewMode && isDedicatedNav() && route.polylinePoints.length >= 2;
    if (canAutoReroute) {
      const offThreshold = route.travelMode === 'WALK' ? 35 : 48;
      const nowMs = Date.now();
      if (minD > offThreshold) {
        offRouteStrikeCount++;
        if (offRouteStrikeCount >= 2 && (nowMs - lastRerouteMs) >= 8000) {
          offRouteStrikeCount = 0;
          lastRerouteMs = nowMs;
          const phrase = state.settings.voiceLanguage === 'ENGLISH' ? 'Off route, recalculating.' : '已偏離航道，正在為你重新規劃路線。';
          Api.speak(phrase, state.settings, `reroute_${nowMs}`);
          showToast('已偏離航道 · 自動重新規劃路線中...');
          const keepTunnel = (route.viaTunnel && Api.distanceMeters(pos, { lat: route.viaTunnel.lat, lng: route.viaTunnel.lng }) > 420) ? route.viaTunnel : null;
          computeRoute(
            { title: route.destinationName, position: route.destinationPosition },
            route.travelMode,
            keepTunnel,
            false
          );
          return;
        }
      } else {
        offRouteStrikeCount = 0;
      }
    }

    state.currentStepIndex = idx;
    state.distToNextTurn = distEnd;
    state.remainingDist = rem;
    state.remainingDur = eta;
    state.traversedPolyIdx = closest;

    // Throttle polyline recreation to every >= 3 vertices (~25m) to keep 60fps silky on iPhone!
    if (Math.abs(closest - lastSyncedPolyIdx) >= 3) {
      lastSyncedPolyIdx = closest;
      syncRoutePolylines();
      syncSignalMarkers();
    }
    updateTrafficLightStatus(pos);
  }

  function updateTrafficLightStatus(pos) {
    if (!state.settings.showTrafficLights || !state.routeTrafficLights.length) {
      state.nextTrafficLightDist = null;
      state.remainingTrafficLights = 0;
      return;
    }
    const ahead = state.routeTrafficLights.filter(s => s.polylineIndex >= state.traversedPolyIdx);
    const next = ahead[0];
    const d = next ? Math.round(Api.distanceMeters(pos, next.position)) : null;
    state.nextTrafficLightDist = (d !== null && d <= 550) ? d : null;
    state.remainingTrafficLights = ahead.length;
  }

  function updateProximityHazardCheck(pos) {
    let best = null, bestD = Infinity;
    for (const h of state.roadHazards) {
      const d = Math.round(Api.distanceMeters(pos, h.position));
      if (d <= 360 && d < bestD) { best = h; bestD = d; }
    }
    const isNew = best && state.activeProximityHazard?.id !== best.id;
    state.activeProximityHazard = best;
    state.proximityHazardDist = best ? bestD : null;
    if (isNew && best) {
      const meta = Api.HAZARD_META[best.type] || Api.HAZARD_META.TRAFFIC_JAM;
      const dStr = Api.formatDistance(bestD, state.settings.distanceUnit);
      const phrase = state.settings.voiceLanguage === 'ENGLISH' ? `${meta.en} in ${dStr}` : `${meta.yue}，距離 ${dStr}`;
      Api.speak(phrase, state.settings, `haz_${best.id}`);
    }
    syncEdgeGlowLayer();
  }

  function syncEdgeGlowLayer() {
    const el = document.getElementById('edge-glow-layer');
    if (!el) return;
    el.classList.remove('active-strobe', 'active-amber');
    const haz = state.activeProximityHazard;
    if (state.settings.pursuitFxEnabled || (haz && haz.type !== 'TRAFFIC_JAM')) {
      el.classList.add('active-strobe');
    } else if (haz && haz.type === 'TRAFFIC_JAM') {
      el.classList.add('active-amber');
    }
  }

  function toggleSimDrive() {
    if (state.isSimulating) { stopSim(); renderBottomDock(); return; }
    const route = state.activeRoute;
    if (!route || route.polylinePoints.length < 2) return;
    state.isSimulating = true;
    state.isCameraFollowingUser = true;
    const pts = route.polylinePoints;
    let idx = Math.max(0, Math.min(state.traversedPolyIdx, pts.length - 2));
    let sub = 0;
    const isWalk = route.travelMode === 'WALK';

    simTimer = setInterval(() => {
      if (idx >= pts.length - 1) {
        stopSim();
        state.userLocation = pts[pts.length - 1];
        state.speedKmh = 0;
        state.remainingDist = 0;
        state.remainingDur = 0;
        state.distToNextTurn = 0;
        state.currentStepIndex = route.steps.length - 1;
        speakTurn(route.steps[route.steps.length - 1], 0);
        showToast(`已到達目的地：${route.destinationName}`);
        renderAllUi();
        return;
      }
      const p1 = pts[idx], p2 = pts[idx + 1];
      const segD = Api.distanceMeters(p1, p2);
      const steps = Math.max(2, Math.min(24, Math.round(segD / (isWalk ? 2.2 : 4.5))));
      const t = sub / steps;
      const pos = { lat: p1.lat + (p2.lat - p1.lat) * t, lng: p1.lng + (p2.lng - p1.lng) * t };
      state.userLocation = pos;
      state.userBearing = Api.bearingDegrees(p1, p2);
      state.speedKmh = isWalk ? 5 : (54 + (idx % 19));
      updateNavigationProgress(pos);
      updateProximityHazardCheck(pos);
      renderTopHud();
      renderBottomDock();
      sub++;
      if (sub >= steps) { sub = 0; idx++; }
    }, 120);
    renderBottomDock();
  }

  function stopSim() {
    clearInterval(simTimer);
    simTimer = null;
    state.isSimulating = false;
    state.speedKmh = 0;
  }

  function reportHazard(type, placeAhead) {
    let targetPos = { ...state.userLocation };
    if (placeAhead) {
      const route = state.activeRoute;
      if (route && route.polylinePoints.length >= 2) {
        let acc = 0;
        const pts = route.polylinePoints;
        targetPos = pts[pts.length - 1];
        for (let i = state.traversedPolyIdx; i < pts.length - 1; i++) {
          acc += Api.distanceMeters(pts[i], pts[i + 1]);
          if (acc >= 220) { targetPos = pts[i + 1]; break; }
        }
      } else {
        const rad = state.userBearing * Math.PI / 180;
        targetPos = {
          lat: state.userLocation.lat + (220 * Math.cos(rad)) / 111320,
          lng: state.userLocation.lng + (220 * Math.sin(rad)) / (111320 * Math.cos(state.userLocation.lat * Math.PI / 180))
        };
      }
    }
    const meta = Api.HAZARD_META[type];
    state.roadHazards.push({
      id: `haz_${Date.now()}`,
      type,
      position: targetPos,
      label: meta.zh,
      createdAtMs: Date.now(),
      isAutoFromTraffic: false
    });
    persistHazards();
    syncHazardMarkers();
    updateProximityHazardCheck(state.userLocation);
    renderTopHud();
    showToast(`已標記「${meta.zh}」路面警示`);
  }

  // ---------------------------------------------------------------------------
  // UI Renderers
  // ---------------------------------------------------------------------------
  function renderAllUi() {
    syncEdgeGlowLayer();
    renderTopHud();
    renderIndexRail();
    renderRightRail();
    renderBottomDock();
  }

  function renderTopHud() {
    const el = document.getElementById('top-hud');
    if (isDedicatedNav()) {
      el.dataset.mode = 'nav';
      const route = state.activeRoute;
      const step = route.steps[state.currentStepIndex] || route.steps[route.steps.length - 1];
      const next = route.steps[state.currentStepIndex + 1];
      const haz = state.activeProximityHazard;
      const isJam = haz?.type === 'TRAFFIC_JAM';
      const isEmergency = state.settings.pursuitFxEnabled || (haz && !isJam);
      const borderCls = isEmergency ? 'strobe-border' : (isJam ? 'amber-border' : '');

      const hasJamSeg = route.trafficSegments.some(s => s.level === 'TRAFFIC_JAM');
      const hasSlowSeg = route.trafficSegments.some(s => s.level === 'SLOW');

      el.innerHTML = `
        <div class="nav-banner glass ${borderCls}">
          <div class="nav-banner-main">
            <div class="maneuver-box">${Icons.maneuverSvg(step.maneuver, '#FF5CB0', 34)}</div>
            <div style="flex:1;min-width:0">
              <div class="row-gap" style="align-items:baseline">
                <div style="font-size:24px;font-weight:900;letter-spacing:1.2px">${Api.formatDistance(state.distToNextTurn, state.settings.distanceUnit)}</div>
                <div class="label-xs pink">${route.travelMode} · iFRUIT GPS</div>
              </div>
              <div class="title-md pink" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(step.roadName)}</div>
              <div class="muted" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${escapeHtml(step.instructionText)}</div>
            </div>
          </div>
          <div class="lanes-strip">
            <div class="row-gap">
              <span class="label-xs" style="color:var(--text-muted)">LANES</span>
              ${(step.lanes || []).map(l => `
                <div class="lane-cell ${l.r ? 'rec' : ''}">
                  ${Icons.maneuverSvg(l.a, l.r ? '#FF5CB0' : '#687285', 16)}
                  <div class="lane-bar"></div>
                </div>`).join('')}
            </div>
            ${next ? `<div class="row-gap"><span class="label-xs" style="color:var(--text-muted)">THEN</span>${Icons.maneuverSvg(next.maneuver, '#9AA4B5', 15)}</div>` : ''}
          </div>
        </div>
        ${haz && state.proximityHazardDist !== null ? `
          <div class="hazard-alert-bar ${isJam ? 'jam' : 'emergency'}">
            <div style="width:26px;height:26px;border-radius:7px;background:${isJam ? '#FFB800' : '#EF4444'};color:${isJam ? '#0A0C10' : '#FFF'};display:flex;align-items:center;justify-content:center;font-weight:900">!</div>
            <div>
              <div class="title-md" style="color:${isJam ? '#FFD866' : '#FFF'}">前方 ${Api.formatDistance(state.proximityHazardDist, state.settings.distanceUnit)} · ${escapeHtml(haz.label)}</div>
              <div class="label-xs" style="color:${isJam ? '#FFB800' : '#FF5CB0'}">${isJam ? 'TRAFFIC JAM // 長亮黃燈警示' : 'PROXIMITY ALERT // 請留意路面情況'}</div>
            </div>
          </div>` : ''}
        ${(state.nextTrafficLightDist !== null || hasJamSeg || hasSlowSeg) ? `
          <div class="signal-strip">
            ${state.nextTrafficLightDist !== null ? `
              <div class="signal-pill glass">
                <img src="${Icons.getTrafficLightUrl()}" width="13" height="16"/>
                <span>前方 ${Api.formatDistance(state.nextTrafficLightDist, state.settings.distanceUnit)} 交通燈</span>
                ${state.remainingTrafficLights > 1 ? `<span class="muted">· 餘 ${state.remainingTrafficLights} 個</span>` : ''}
              </div>` : ''}
            ${(hasJamSeg || hasSlowSeg) ? `
              <div class="signal-pill" style="background:${hasJamSeg ? 'rgba(239,68,68,0.2)' : 'rgba(255,122,26,0.2)'};border:1px solid ${hasJamSeg ? '#EF4444' : '#FF7A1A'};color:${hasJamSeg ? '#EF4444' : '#FF7A1A'}">
                ${hasJamSeg ? '● 前方塞車著燈' : '● 前方車多緩慢'}
              </div>` : ''}
          </div>` : ''}
      `;
      return;
    }

    // Browse Mode Top Search Bar — PERSISTENT <input> DOM!
    // Never destroys <input id="search-input"> on GPS ticks or keystrokes (fixes iOS keyboard/IME drop!)
    if (el.dataset.mode !== 'browse') {
      el.dataset.mode = 'browse';
      el.innerHTML = `
        <div class="search-row">
          <div id="btn-index" class="icon-btn glass-soft">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="4" cy="6" r="1.4" fill="currentColor"/><line x1="9" y1="6" x2="21" y2="6"/><circle cx="4" cy="12" r="1.4" fill="currentColor"/><line x1="9" y1="12" x2="21" y2="12"/><circle cx="4" cy="18" r="1.4" fill="currentColor"/><line x1="9" y1="18" x2="21" y2="18"/></svg>
          </div>
          <form id="search-form" class="search-pill glass-soft" action="javascript:void(0)" autocomplete="off">
            <img src="./icons/blips/search.png" width="22" height="22" alt="" style="display:block;width:22px;height:22px;object-fit:contain;flex-shrink:0" />
            <input id="search-input" type="text" inputmode="search" enterkeyhint="search" placeholder="搜尋地點（例：IFC、油站、停車場）..." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" />
            <div id="btn-clear-search" class="clear-mini" style="display:none">✕</div>
          </form>
          <div id="btn-settings" class="icon-btn glass-soft" style="position:relative">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#F3F6FA" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="3.4"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>
            <span id="settings-update-dot" style="display:${state.availableUpdate ? 'block' : 'none'};position:absolute;top:6px;right:6px;width:8px;height:8px;border-radius:99px;background:#FF3B9A;box-shadow:0 0 8px #FF3B9A"></span>
          </div>
        </div>
        <div class="district-pill glass">
          <span id="district-gps-dot" class="gps-dot"></span>
          <span id="district-label" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span>
        </div>
        <div id="predictions-container"></div>
        <div id="browse-hazard-container"></div>
      `;

      document.getElementById('btn-index')?.addEventListener('click', () => {
        state.isIndexOpen = !state.isIndexOpen;
        renderIndexRail();
        renderTopHud();
        renderRightRail();
      });
      document.getElementById('btn-settings')?.addEventListener('click', openSettingsModal);

      const form = document.getElementById('search-form');
      const inp = document.getElementById('search-input');
      const clearBtn = document.getElementById('btn-clear-search');

      form?.addEventListener('click', (e) => {
        if (e.target !== clearBtn && !clearBtn?.contains(e.target)) {
          inp?.focus();
        }
      });

      clearBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        state.searchQuery = '';
        state.searchPredictions = [];
        if (inp) inp.value = '';
        clearBtn.style.display = 'none';
        renderPredictionsOnly();
        inp?.focus();
      });

      let isComposing = false;
      const runAutocomplete = () => {
        clearTimeout(searchTimer);
        const q = state.searchQuery.trim();
        if (clearBtn) clearBtn.style.display = state.searchQuery ? 'flex' : 'none';
        if (q.length < 1) {
          state.searchPredictions = [];
          renderPredictionsOnly();
          return;
        }
        searchTimer = setTimeout(async () => {
          try {
            state.searchPredictions = await Api.searchAutocomplete(q, state.userLocation);
            renderPredictionsOnly();
          } catch (err) {
            showToast(err.message);
          }
        }, 260);
      };

      inp?.addEventListener('compositionstart', () => { isComposing = true; });
      inp?.addEventListener('compositionend', (e) => {
        isComposing = false;
        state.searchQuery = e.target.value;
        runAutocomplete();
      });
      inp?.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        if (clearBtn) clearBtn.style.display = state.searchQuery ? 'flex' : 'none';
        if (!isComposing) runAutocomplete();
      });

      form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const q = (inp?.value || '').trim();
        if (!q) return;
        inp?.blur();
        try {
          const list = state.searchPredictions.length
            ? state.searchPredictions
            : await Api.searchAutocomplete(q, state.userLocation);
          if (list.length) {
            const first = list[0];
            state.searchQuery = '';
            state.searchPredictions = [];
            if (inp) inp.value = '';
            if (clearBtn) clearBtn.style.display = 'none';
            renderPredictionsOnly();
            await onMapPoiClick(first.placeId, state.userLocation);
          } else {
            showToast(`搵唔到「${q}」`);
          }
        } catch (err) {
          showToast(err.message);
        }
      });
    }

    // Update dynamic browse-mode bits IN PLACE (never touches <input>!)
    document.getElementById('btn-index')?.classList.toggle('active', state.isIndexOpen);
    document.getElementById('district-gps-dot')?.classList.toggle('locked', state.hasGpsLock);
    const distLabel = document.getElementById('district-label');
    if (distLabel) distLabel.textContent = state.currentDistrict;

    const inp = document.getElementById('search-input');
    const clearBtn = document.getElementById('btn-clear-search');
    if (inp && document.activeElement !== inp && inp.value !== state.searchQuery) {
      inp.value = state.searchQuery;
    }
    if (clearBtn) clearBtn.style.display = state.searchQuery ? 'flex' : 'none';

    renderPredictionsOnly();

    const hazBox = document.getElementById('browse-hazard-container');
    if (hazBox) {
      const haz = state.activeProximityHazard;
      const isJam = haz?.type === 'TRAFFIC_JAM';
      hazBox.innerHTML = (haz && state.proximityHazardDist !== null) ? `
        <div class="hazard-alert-bar ${isJam ? 'jam' : 'emergency'}">
          <div class="title-md" style="color:${isJam ? '#FFD866' : '#FFF'}">⚠ 前方 ${Api.formatDistance(state.proximityHazardDist, state.settings.distanceUnit)} · ${escapeHtml(haz.label)}</div>
        </div>` : '';
    }
  }

  function renderPredictionsOnly() {
    const box = document.getElementById('predictions-container');
    if (!box) return;
    if (!state.searchPredictions.length) {
      box.innerHTML = '';
      return;
    }
    box.innerHTML = `
      <div class="predictions-box glass">
        ${state.searchPredictions.slice(0, 5).map((p, i) => `
          <div class="pred-row" data-pred-idx="${i}">
            ${Icons.uiGlyphHtml('CUSTOM_WAYPOINT', '#FF3B9A', 20)}
            <div style="min-width:0;flex:1">
              <div class="pred-main">${escapeHtml(p.primaryText)}</div>
              ${p.secondaryText ? `<div class="pred-sub">${escapeHtml(p.secondaryText)}</div>` : ''}
            </div>
          </div>`).join('')}
      </div>
    `;
    box.querySelectorAll('[data-pred-idx]').forEach(row => {
      row.addEventListener('click', async () => {
        const pred = state.searchPredictions[Number(row.dataset.predIdx)];
        if (!pred) return;
        const inp = document.getElementById('search-input');
        const clearBtn = document.getElementById('btn-clear-search');
        state.searchQuery = '';
        state.searchPredictions = [];
        if (inp) { inp.value = ''; inp.blur(); }
        if (clearBtn) clearBtn.style.display = 'none';
        renderPredictionsOnly();
        await onMapPoiClick(pred.placeId, state.userLocation);
      });
    });
  }

  function renderIndexRail() {
    const el = document.getElementById('index-rail');
    if (isDedicatedNav()) { el.classList.remove('open'); return; }
    el.classList.toggle('open', state.isIndexOpen);
    if (!state.isIndexOpen) return;

    const list = (state.selectedTab ? state.blips.filter(b => b.tab === state.selectedTab) : state.blips)
      .slice()
      .sort((a, b) => (b.id.startsWith('saved_') ? 1 : 0) - (a.id.startsWith('saved_') ? 1 : 0));

    const activeTabObj = Api.INDEX_TABS.find(t => t.id === state.selectedTab);

    el.innerHTML = `
      <div class="index-tabs">
        <div class="index-tab-btn ${!state.selectedTab ? 'all-active' : ''}" data-tab="">ALL</div>
        ${Api.INDEX_TABS.map(t => {
          const isAct = state.selectedTab === t.id;
          const hasNew = state.blips.some(b => b.tab === t.id && b.isNew);
          const cnt = state.blips.filter(b => b.tab === t.id).length;
          const col = isAct ? '#FF5CB0' : (t.id === 'SINOPEC' ? '#FFFFFF' : (cnt > 0 ? '#F3F6FA' : '#687285'));
          return `<div class="index-tab-btn ${isAct ? 'active' : ''}" data-tab="${t.id}">
            ${Icons.uiGlyphHtml(t.blip, col, 30)}
            ${hasNew ? '<span class="orange-dia"></span>' : ''}
          </div>`;
        }).join('')}
      </div>
      <div class="index-list-pane">
        <div class="index-head">
          <div>
            <div class="label-xs pink">${activeTabObj ? `${activeTabObj.code} // ${activeTabObj.en}` : 'MAP INDEX // 10 TABS'}</div>
            <div class="title-md">${activeTabObj ? activeTabObj.zh : `全部地點標記 (${list.length})`}</div>
          </div>
          <div id="btn-close-index" class="clear-mini">✕</div>
        </div>
        <div class="index-scroll">
          ${list.length ? list.map((b, i) => {
            const dist = Api.formatDistance(Api.distanceMeters(state.displayLocation, b.position), state.settings.distanceUnit);
            const pal = Icons.getBlipPalette(b.type);
            const canEdit = b.id.startsWith('saved_');
            return `<div class="index-row" data-blip-idx="${i}">
              ${Icons.uiGlyphHtml(b.type, pal.glyph, 34)}
              <div style="flex:1;min-width:0">
                <div class="title-md" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(b.title)}</div>
                <div class="row-between">
                  <span class="muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(b.subtitle)}</span>
                  <span class="label-xs pink" style="flex-shrink:0">${dist}</span>
                </div>
              </div>
              ${canEdit ? `
                <div class="index-mini-btn" data-rename-idx="${i}" style="background:rgba(250,204,21,0.16);border:1px solid rgba(250,204,21,0.6);color:#FACC15">✎</div>
                <div class="index-mini-btn" data-del-idx="${i}" style="background:rgba(239,68,68,0.18);border:1px solid rgba(239,68,68,0.6);color:#EF4444">✕</div>
              ` : ''}
            </div>`;
          }).join('') : `<div class="muted" style="margin:auto;text-align:center">此分類暫時未有標記<br/>長按地圖可建立粉紅 Waypoint</div>`}
        </div>
      </div>
    `;

    el.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.selectedTab = btn.dataset.tab || null;
        syncBlipMarkers();
        renderIndexRail();
      });
    });
    document.getElementById('btn-close-index')?.addEventListener('click', () => {
      state.isIndexOpen = false; renderIndexRail(); renderTopHud(); renderRightRail();
    });
    el.querySelectorAll('[data-rename-idx]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openSaveModal(list[Number(btn.dataset.renameIdx)]);
      });
    });
    el.querySelectorAll('[data-del-idx]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const b = list[Number(btn.dataset.delIdx)];
        state.blips = state.blips.filter(x => x.id !== b.id);
        persistSavedPlaces();
        syncBlipMarkers();
        renderIndexRail();
        showToast(`已取消收藏「${b.title}」`);
      });
    });
    el.querySelectorAll('[data-blip-idx]').forEach(row => {
      row.addEventListener('click', () => selectBlip(list[Number(row.dataset.blipIdx)]));
    });
  }

  function renderRightRail() {
    const el = document.getElementById('right-rail');
    if (state.isIndexOpen) { el.innerHTML = ''; return; }
    const navMode = isDedicatedNav();
    const compassActive = state.compassFollowMap || (navMode && state.settings.headingUpNavigation);

    el.innerHTML = `
      <div id="rail-layers" class="rail-btn glass-soft">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"><polygon points="12 3 21 8 12 13 3 8 12 3"/><polyline points="3 13 12 18 21 13"/></svg>
      </div>
      <div id="rail-recenter" class="rail-btn glass-soft ${state.isCameraFollowingUser ? 'pink-active' : ''}">
        <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="#FF5CB0" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2" fill="#FF5CB0"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>
      </div>
      ${!navMode ? `
        <div id="rail-sv" class="rail-btn glass-soft" style="border-color:rgba(255,59,154,0.6)">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="6" r="2.8" fill="#FACC15"/><path d="M8.5 10.5h7l-1.2 6h-4.6z" fill="#FACC15"/><ellipse cx="12" cy="18.5" rx="7.5" ry="2.6" stroke="#FACC15" stroke-width="1.8"/></svg>
        </div>` : ''}
      <div id="rail-hazard" class="rail-btn hazard-btn">!</div>
      <div id="rail-compass" class="rail-btn glass-soft compass-btn ${compassActive ? 'pink-active' : ''}">
        <svg id="compass-needle-svg" width="24" height="24" viewBox="0 0 24 24" style="transform:rotate(${-state.displayBearing}deg)">
          <circle cx="12" cy="12" r="10" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.6"/>
          <polygon points="12,3 15,12 9,12" fill="#FF3B4F"/>
          <polygon points="12,21 15,12 9,12" fill="#D8E0EC"/>
        </svg>
        <span id="compass-dir-label">${Api.cardinal(state.displayBearing).split(' ')[0]}</span>
      </div>
      <div id="rail-3d" class="rail-btn glass-soft ${state.is3dView ? 'solid-pink' : ''}" style="height:38px;color:${state.is3dView ? '#0A0C10' : '#FF5CB0'}">${state.is3dView ? '3D' : '2D'}</div>
    `;

    document.getElementById('rail-layers')?.addEventListener('click', openLayersModal);
    document.getElementById('rail-recenter')?.addEventListener('click', () => {
      state.isCameraFollowingUser = true;
      if (map) {
        map.panTo(state.displayLocation);
        map.setZoom(state.preservedZoom);
      }
      renderRightRail();
      renderBottomDock();
    });
    document.getElementById('rail-sv')?.addEventListener('click', () => {
      const target = state.selectedBlip?.position || (map ? { lat: map.getCenter().lat(), lng: map.getCenter().lng() } : state.displayLocation);
      const name = state.selectedBlip?.title || state.currentDistrict;
      openStreetView(target, name);
    });
    document.getElementById('rail-hazard')?.addEventListener('click', openHazardModal);
    document.getElementById('rail-compass')?.addEventListener('click', async () => {
      await requestIosCompassPermissionIfNeeded();
      if (navMode) {
        state.settings.headingUpNavigation = !state.settings.headingUpNavigation;
        persistSettings();
        if (!state.settings.headingUpNavigation && map && typeof map.setHeading === 'function') map.setHeading(0);
        showToast(state.settings.headingUpNavigation ? '導航地圖：跟隨指南針方向' : '導航地圖：固定正北');
      } else {
        state.compassFollowMap = !state.compassFollowMap;
        state.isCameraFollowingUser = true;
        if (!state.compassFollowMap && map && typeof map.setHeading === 'function') map.setHeading(0);
        showToast(state.compassFollowMap ? '指南針方向鎖定：地圖跟隨旋轉' : '已解除指南針鎖定');
      }
      renderRightRail();
    });
    document.getElementById('rail-3d')?.addEventListener('click', () => {
      state.is3dView = !state.is3dView;
      applyCameraPerspective(state.is3dView);
      showToast(state.is3dView ? '已切換至 3D 建築物立體視角' : '已切換至 2D 平面視角');
      renderRightRail();
    });
  }

  function renderBottomDock() {
    const el = document.getElementById('bottom-dock');
    const navMode = isDedicatedNav();
    let html = '';

    // Detached "返回跟隨定位" pill during Navigation Mode
    if (navMode && !state.isCameraFollowingUser && !state.isFullRouteOverview) {
      html += `<div id="btn-nav-recenter" class="recenter-pill">◎ 返回跟隨定位</div>`;
    }

    if (state.selectedBlip && !navMode) {
      html += buildPlaceDetailHtml(state.selectedBlip);
    } else if (state.isRoutePreviewMode && state.activeRoute) {
      html += buildRoutePreviewHtml(state.activeRoute);
    } else if (navMode) {
      html += buildDriveHudHtml(state.activeRoute);
    }

    el.innerHTML = html;

    document.getElementById('btn-nav-recenter')?.addEventListener('click', () => {
      state.isCameraFollowingUser = true;
      if (map) { map.panTo(state.displayLocation); map.setZoom(state.preservedZoom); }
      renderBottomDock();
      renderRightRail();
    });

    wireBottomDockEvents();
  }

  function buildPlaceDetailHtml(b) {
    const d = state.selectedDetail;
    const saved = isBlipSaved(b);
    const dist = Api.distanceMeters(state.displayLocation, b.position);
    const mode = state.settings.travelMode;
    const estMins = Math.max(1, Math.round(dist / (mode === 'WALK' ? 75 : (mode === 'TWO_WHEELER' ? 580 : 500))));
    const pal = Icons.getBlipPalette(b.type);
    const rating = d?.rating ?? b.rating;
    const openNow = d?.isOpenNow ?? b.isOpenNow;
    const addr = d?.formattedAddress || b.subtitle;
    const svThumb = `https://maps.googleapis.com/maps/api/streetview?size=360x220&location=${b.position.lat},${b.position.lng}&fov=85&return_error_code=true&key=${encodeURIComponent(Api.getApiKey())}`;

    return `
      <div class="detail-sheet glass ${state.detailExpanded ? 'expanded' : ''}">
        <div id="btn-toggle-expand" class="sheet-handle">
          <div class="handle-bar"></div>
          <span class="label-xs pink">${state.detailExpanded ? '收起詳情 ▼' : '展開完整詳情 ▲'}</span>
        </div>
        <div class="sheet-body">
          <div class="row-gap">
            <div class="index-badge" style="width:42px;height:42px;background:${pal.bg};border:1.8px solid #FF3B9A">
              ${Icons.uiGlyphHtml(b.type, pal.glyph, 22)}
            </div>
            <div style="flex:1;min-width:0">
              <div class="label-xs pink">${escapeHtml(d?.primaryCategory || b.tab)}</div>
              <div class="title-lg" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(b.title)}</div>
              <div class="row-gap" style="flex-wrap:wrap;font-size:11px;font-weight:700">
                ${rating ? `<span class="gold">★ ${Number(rating).toFixed(1)}${d?.userRatingCount ? ` (${d.userRatingCount})` : ''}</span>` : ''}
                ${d?.priceLevelLabel ? `<span class="muted">${d.priceLevelLabel}</span>` : ''}
                ${openNow !== null && openNow !== undefined ? `<span class="${openNow ? 'green' : 'red'}">${openNow ? '● 營業中' : '● 已打烊'}</span>` : ''}
                <span class="cyan">${Api.formatDistance(dist, state.settings.distanceUnit)} · ~${estMins} MIN</span>
              </div>
            </div>
            <div id="btn-dismiss-detail" class="clear-mini">✕</div>
          </div>

          <!-- Travel Mode -->
          <div class="row-gap">
            ${[['DRIVE', '揸車'], ['WALK', '步行'], ['TWO_WHEELER', '電單車']].map(([m, lbl]) =>
              `<div class="chip ${mode === m ? 'active' : ''}" data-mode="${m}" style="flex:1">${lbl}</div>`
            ).join('')}
          </div>

          <!-- Route Preview + Start GPS -->
          <div class="row-gap">
            <button type="button" id="btn-preview-route" class="cta-outline" style="flex:0.92">${state.isRouting ? '計算中...' : '整條路線預覽'}</button>
            <button type="button" id="btn-start-gps" class="cta-pink" style="flex:1.08">${state.isRouting ? '規劃中...' : '▲ 開始導航'}</button>
          </div>

          <!-- Smart Tunnel Picker -->
          ${mode !== 'WALK' && (state.suggestedTunnels.length || state.selectedTunnel) ? `
            <div>
              <div class="label-xs gold" style="margin-bottom:5px">偵測到需過隧道 · 可指定隧道：</div>
              <div class="scroll-x">
                <div class="chip ${!state.selectedTunnel ? 'active' : ''}" data-pick-tunnel="">自動最快</div>
                ${state.suggestedTunnels.map(t => `<div class="chip gold ${state.selectedTunnel?.id === t.id ? 'active' : ''}" data-pick-tunnel="${t.id}">${t.short}</div>`).join('')}
                <div id="btn-all-tunnels" class="chip">全部隧道...</div>
              </div>
            </div>` : ''}

          <!-- Google Maps Quick Action Row -->
          <div class="row-gap">
            <div id="act-sv" class="quick-action-btn" style="border-color:rgba(255,59,154,0.45)"><span class="pink">360°</span><span>街景</span></div>
            <div id="act-call" class="quick-action-btn ${d?.phoneNumber ? '' : 'disabled'}"><span class="green">✆</span><span>致電</span></div>
            <div id="act-web" class="quick-action-btn ${d?.websiteUri ? '' : 'disabled'}"><span class="cyan">🌐</span><span>網站</span></div>
            <div id="act-share" class="quick-action-btn"><span>↗</span><span>分享</span></div>
            ${saved ? `<div id="act-rename" class="quick-action-btn" style="border-color:rgba(250,204,21,0.5)"><span class="gold">✎</span><span>改名</span></div>` : ''}
            <div id="act-save" class="quick-action-btn" style="border-color:${saved ? 'rgba(239,68,68,0.6)' : 'rgba(255,59,154,0.55)'}">
              <span class="${saved ? 'red' : 'pink'}">${saved ? '✕' : '◎'}</span>
              <span>${saved ? '取消收藏' : '收藏'}</span>
            </div>
          </div>

          <!-- Horizontal Photo Gallery + Street View Card -->
          <div class="scroll-x">
            <div id="card-open-sv" class="photo-card" style="border-color:rgba(255,59,154,0.7)">
              <img src="${svThumb}" onerror="this.style.display='none'" alt="Street View"/>
              <div class="photo-sv-label">開啟 360° 街景</div>
            </div>
            ${(d?.photoUrls || []).map(url => `<div class="photo-card"><img src="${url}" loading="lazy" alt="Photo"/></div>`).join('')}
          </div>

          ${state.isLoadingDetail ? `<div class="muted">正在載入相片、營業時間、電話及 Google 評價...</div>` : ''}
          ${d?.editorialSummary ? `<div style="font-size:12.5px;line-height:1.45">${escapeHtml(d.editorialSummary)}</div>` : ''}

          <div class="info-box">
            <div><span class="muted">地址：</span>${escapeHtml(addr)}</div>
            ${d?.phoneNumber ? `<div><span class="muted">電話：</span>${escapeHtml(d.phoneNumber)}</div>` : ''}
            ${d?.websiteUri ? `<div><span class="muted">網站：</span>${escapeHtml(d.websiteUri.replace(/^https?:\/\//, ''))}</div>` : ''}
            ${d?.weekdayHours?.length ? `
              <div id="btn-toggle-hours" class="row-between" style="padding-top:4px;border-top:1px solid var(--hud-divider);cursor:pointer">
                <span class="label-xs pink">營業時間 (${d.weekdayHours.length} 天)</span>
                <span class="muted">${(state.showHoursExpanded || state.detailExpanded) ? '收起 ▲' : '展開 ▼'}</span>
              </div>
              ${(state.showHoursExpanded || state.detailExpanded) ? d.weekdayHours.map(h => `<div class="muted">${escapeHtml(h)}</div>`).join('') : ''}
            ` : ''}
          </div>

          ${d?.reviews?.length ? `
            <div class="label-xs pink">GOOGLE 用戶評價 (${d.reviews.length})</div>
            ${d.reviews.map(r => `
              <div class="review-card">
                <div class="row-between" style="margin-bottom:4px">
                  <span style="font-weight:700;color:var(--text-primary)">${escapeHtml(r.authorName)}</span>
                  <span class="gold">${'★'.repeat(Math.min(5, Math.max(1, r.rating)))} ${escapeHtml(r.relativeTime)}</span>
                </div>
                <div>${escapeHtml(r.text)}</div>
              </div>`).join('')}
          ` : ''}
        </div>
      </div>
    `;
  }

  function buildRoutePreviewHtml(route) {
    const jams = route.trafficSegments.filter(s => s.level === 'TRAFFIC_JAM').length;
    const slows = route.trafficSegments.filter(s => s.level === 'SLOW').length;
    const tLabel = jams > 0 ? `● ${jams} 段塞車著燈` : (slows > 0 ? `● ${slows} 段車多` : '● 沿途暢順');
    const tCol = jams > 0 ? 'red' : (slows > 0 ? 'gold' : 'green');

    return `
      <div class="detail-sheet glass" style="padding:14px;gap:10px">
        <div class="row-between">
          <div style="min-width:0;flex:1">
            <div class="label-xs pink">ROUTE OVERVIEW // 整條路線預覽</div>
            <div class="title-lg" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(route.destinationName)}</div>
          </div>
          <div id="btn-close-preview" class="clear-mini">✕</div>
        </div>
        <div class="row-between">
          <div class="row-gap" style="align-items:baseline">
            <span class="green" style="font-size:26px;font-weight:900">${Api.formatDuration(route.totalDurationSeconds)}</span>
            <span class="title-md">${Api.formatDistance(route.totalDistanceMeters, state.settings.distanceUnit)}</span>
          </div>
          <span class="label-xs ${tCol}">${tLabel}</span>
        </div>
        <div class="muted">經 ${escapeHtml(route.summaryRoad)}${state.routeTrafficLights.length ? ` · 沿途 ${state.routeTrafficLights.length} 個交通燈` : ''}</div>
        <div class="row-gap">
          ${[['DRIVE', '揸車'], ['WALK', '步行'], ['TWO_WHEELER', '電單車']].map(([m, lbl]) =>
            `<div class="chip ${route.travelMode === m ? 'active' : ''}" data-preview-mode="${m}" style="flex:1">${lbl}</div>`
          ).join('')}
        </div>
        ${route.travelMode !== 'WALK' ? `
          <div class="scroll-x">
            <div class="chip ${!state.selectedTunnel ? 'active' : ''}" data-preview-tunnel="">自動隧道</div>
            ${state.suggestedTunnels.map(t => `<div class="chip gold ${state.selectedTunnel?.id === t.id ? 'active' : ''}" data-preview-tunnel="${t.id}">${t.short}</div>`).join('')}
            <div id="btn-preview-all-tunnels" class="chip">全部隧道...</div>
          </div>` : ''}
        <button id="btn-start-from-preview" class="cta-pink" style="width:100%">▲ 開始 3D 實時導航</button>
      </div>
    `;
  }

  function buildDriveHudHtml(route) {
    const unit = state.settings.distanceUnit;
    const spd = unit === 'IMPERIAL' ? Math.round(state.speedKmh * 0.621371) : state.speedKmh;
    const spdUnit = unit === 'IMPERIAL' ? 'MPH' : 'KM/H';
    const progress = route.totalDistanceMeters > 0 ? Math.max(5, Math.min(100, (1 - state.remainingDist / route.totalDistanceMeters) * 100)) : 100;

    return `
      <div class="drive-hud-wrap">
        <div class="scroll-x">
          <div id="hud-overview" class="chip ${state.isFullRouteOverview ? 'active' : ''}">${state.isFullRouteOverview ? '返回導航' : '全覽路線'}</div>
          <div id="hud-report" class="chip red active">回報路況</div>
          <div id="hud-tunnel" class="chip gold ${state.selectedTunnel ? 'active' : ''}">${state.selectedTunnel ? `隧道:${state.selectedTunnel.short}` : '揀選隧道'}</div>
          <div id="hud-cctv" class="chip cyan ${state.nearbyCctv.length ? 'active' : ''}">前方 CCTV</div>
          <div id="hud-compass" class="chip ${state.settings.headingUpNavigation ? 'active' : ''}">${state.settings.headingUpNavigation ? '指南針:跟隨' : '方向:正北'}</div>
          <div id="hud-voice" class="chip green ${state.settings.voiceEnabled ? 'active' : ''}">${state.settings.voiceEnabled ? '人聲:開' : '人聲:靜音'}</div>
          <div id="hud-sim" class="chip ${state.isSimulating ? 'active' : ''}">${state.isSimulating ? 'STOP SIM' : 'SIM 模擬'}</div>
          <div id="hud-settings" class="chip">設定</div>
        </div>
        <div class="telemetry-card glass">
          <div class="row-between">
            <div class="row-gap" style="align-items:baseline">
              <span class="speed-num">${String(spd).padStart(2, '0')}</span>
              <span class="label-xs pink">${spdUnit}</span>
            </div>
            <div style="text-align:center">
              <div class="title-lg green">${Api.formatDuration(state.remainingDur)}</div>
              <div class="label-xs muted">${Api.formatDistance(state.remainingDist, unit)} · ${Api.cardinal(state.displayBearing)}</div>
            </div>
            <div id="hud-exit" class="chip red active" style="height:34px;padding:0 12px">✕ EXIT</div>
          </div>
          <div class="label-xs muted" style="margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
            DEST // ${escapeHtml(route.destinationName.toUpperCase())}${route.viaTunnel ? ` · 經 ${route.viaTunnel.short}` : ''}
          </div>
          <div class="seg-bars">
            <div class="seg-track" style="flex:1.2"><div class="seg-fill" style="width:100%;background:var(--health)"></div></div>
            <div class="seg-track" style="flex:1.4"><div class="seg-fill" style="width:${progress}%;background:var(--cyan)"></div></div>
            <div class="seg-track" style="flex:0.9"><div class="seg-fill" style="width:${Math.max(12, Math.min(100, state.speedKmh))}%;background:var(--vice-pink)"></div></div>
          </div>
        </div>
      </div>
    `;
  }

  function wireBottomDockEvents() {
    const b = state.selectedBlip;
    if (b && !isDedicatedNav()) {
      document.getElementById('btn-toggle-expand')?.addEventListener('click', () => { state.detailExpanded = !state.detailExpanded; renderBottomDock(); });
      document.getElementById('btn-dismiss-detail')?.addEventListener('click', () => selectBlip(null));
      document.getElementById('btn-toggle-hours')?.addEventListener('click', () => { state.showHoursExpanded = !state.showHoursExpanded; renderBottomDock(); });
      document.querySelectorAll('[data-mode]').forEach(el => el.addEventListener('click', () => {
        state.settings.travelMode = el.dataset.mode; persistSettings(); renderBottomDock();
      }));
      document.querySelectorAll('[data-pick-tunnel]').forEach(el => el.addEventListener('click', () => {
        state.selectedTunnel = Api.HK_TUNNELS.find(t => t.id === el.dataset.pickTunnel) || null; renderBottomDock();
      }));
      document.getElementById('btn-all-tunnels')?.addEventListener('click', openTunnelModal);
      document.getElementById('btn-preview-route')?.addEventListener('click', () => computeRoute(b, state.settings.travelMode, state.selectedTunnel, true));
      document.getElementById('btn-start-gps')?.addEventListener('click', () => computeRoute(b, state.settings.travelMode, state.selectedTunnel, false));
      document.getElementById('act-sv')?.addEventListener('click', () => openStreetView(b.position, b.title));
      document.getElementById('card-open-sv')?.addEventListener('click', () => openStreetView(b.position, b.title));
      document.getElementById('act-call')?.addEventListener('click', () => { if (state.selectedDetail?.phoneNumber) window.location.href = `tel:${state.selectedDetail.phoneNumber}`; });
      document.getElementById('act-web')?.addEventListener('click', () => { if (state.selectedDetail?.websiteUri) window.open(state.selectedDetail.websiteUri, '_blank'); });
      document.getElementById('act-share')?.addEventListener('click', () => {
        const url = state.selectedDetail?.googleMapsUri || `https://maps.google.com/?q=${b.position.lat},${b.position.lng}`;
        if (navigator.share) navigator.share({ title: b.title, text: state.selectedDetail?.formattedAddress || b.subtitle, url }).catch(() => {});
        else { navigator.clipboard?.writeText(`${b.title} ${url}`); showToast('已複製地點連結'); }
      });
      document.getElementById('act-rename')?.addEventListener('click', () => openSaveModal(b));
      document.getElementById('act-save')?.addEventListener('click', () => {
        if (isBlipSaved(b)) {
          state.blips = state.blips.filter(x => !(x.id.startsWith('saved_') && matchesSameLocation(x, b)));
          persistSavedPlaces();
          syncBlipMarkers();
          showToast(`已取消收藏「${b.title}」`);
          if (b.id.startsWith('saved_')) selectBlip(null); else renderBottomDock();
        } else {
          openSaveModal(b);
        }
      });
    }

    if (state.isRoutePreviewMode && state.activeRoute) {
      const r = state.activeRoute;
      document.getElementById('btn-close-preview')?.addEventListener('click', endActiveRoute);
      document.getElementById('btn-start-from-preview')?.addEventListener('click', () => {
        enterDedicatedNavCamera(r);
        syncAllMapLayers();
        renderAllUi();
        if (r.steps[0]) { Api.resetVoice(); speakTurn(r.steps[0], r.steps[0].distanceMeters); }
      });
      document.getElementById('btn-preview-all-tunnels')?.addEventListener('click', openTunnelModal);
      document.querySelectorAll('[data-preview-mode]').forEach(el => el.addEventListener('click', () => {
        state.settings.travelMode = el.dataset.previewMode;
        persistSettings();
        computeRoute({ title: r.destinationName, position: r.destinationPosition }, el.dataset.previewMode, state.selectedTunnel, true);
      }));
      document.querySelectorAll('[data-preview-tunnel]').forEach(el => el.addEventListener('click', () => {
        const t = Api.HK_TUNNELS.find(x => x.id === el.dataset.previewTunnel) || null;
        state.selectedTunnel = t;
        computeRoute({ title: r.destinationName, position: r.destinationPosition }, r.travelMode, t, true);
      }));
    }

    if (isDedicatedNav()) {
      document.getElementById('hud-overview')?.addEventListener('click', () => {
        state.isFullRouteOverview = !state.isFullRouteOverview;
        if (state.isFullRouteOverview) {
          state.isCameraFollowingUser = false;
          fitRouteBounds(state.activeRoute.polylinePoints);
        } else {
          state.isCameraFollowingUser = true;
          if (map) {
            map.panTo(state.displayLocation);
            applyCameraPerspective(state.is3dView, state.preservedZoom);
          }
        }
        renderBottomDock();
      });
      document.getElementById('hud-report')?.addEventListener('click', openHazardModal);
      document.getElementById('hud-tunnel')?.addEventListener('click', openTunnelModal);
      document.getElementById('hud-cctv')?.addEventListener('click', () => openCctvModal());
      document.getElementById('hud-compass')?.addEventListener('click', async () => {
        await requestIosCompassPermissionIfNeeded();
        state.settings.headingUpNavigation = !state.settings.headingUpNavigation;
        persistSettings();
        if (!state.settings.headingUpNavigation && map && typeof map.setHeading === 'function') map.setHeading(0);
        renderBottomDock();
        renderRightRail();
      });
      document.getElementById('hud-voice')?.addEventListener('click', () => {
        state.settings.voiceEnabled = !state.settings.voiceEnabled;
        if (!state.settings.voiceEnabled) Api.resetVoice();
        persistSettings();
        renderBottomDock();
      });
      document.getElementById('hud-sim')?.addEventListener('click', toggleSimDrive);
      document.getElementById('hud-settings')?.addEventListener('click', openSettingsModal);
      document.getElementById('hud-exit')?.addEventListener('click', endActiveRoute);
    }
  }

  // ---------------------------------------------------------------------------
  // Modals: Layers, Settings, Tunnels, CCTV, Report Hazard, Save Name, Street View
  // ---------------------------------------------------------------------------
  function openModal(id, innerHtml) {
    const m = document.getElementById(id);
    m.innerHTML = innerHtml;
    m.classList.add('open');
    m.onclick = (e) => { if (e.target === m) closeModal(id); };
  }
  function closeModal(id) {
    const m = document.getElementById(id);
    m.classList.remove('open');
    m.innerHTML = '';
  }

  function openLayersModal() {
    const s = state.settings;
    const row = (key, title, sub) => `
      <div class="toggle-row" data-layer-key="${key}">
        <div><div class="title-md">${title}</div><div class="muted">${sub}</div></div>
        <div class="toggle-switch ${s[key] ? 'on' : ''}"></div>
      </div>`;
    openModal('modal-layers', `
      <div class="modal-card glass">
        <div class="row-between">
          <div><div class="label-xs pink">MAP LAYERS // 圖層開關</div><div class="title-lg">底圖與路況圖層控制</div></div>
          <div class="clear-mini" id="close-layers">✕</div>
        </div>
        <div class="row-gap">
          ${[['TACTICAL_2D', 'TACTICAL'], ['VICE_DUSK', 'VICE DUSK'], ['SATELLITE_HYBRID', 'SATELLITE']].map(([v, l]) =>
            `<div class="chip ${s.mapStyle === v ? 'active' : ''}" data-layer-style="${v}" style="flex:1">${l}</div>`
          ).join('')}
        </div>
        <div class="modal-scroll">
          ${row('showCongestionGlow', '路徑塞車著燈提示', '暢順維持粉紅，只喺塞車路段亮起閃燈警告')}
          ${row('showTrafficLayer', '全圖即時交通線 (Google Traffic)', '顯示全港所有道路車流色線（關閉較清爽）')}
          ${row('showTrafficLights', '沿途真實交通燈位置', '導航時標記前方燈位及顯示距離提示')}
          ${row('showCctvCameras', '香港實時交通 CCTV 鏡頭', '顯示 1,015 個運輸署鏡頭並隨時睇即時畫面')}
          ${row('showPoiBlips', 'GTA 6 地點標記 (POIs)', '關閉可專心睇路線與路況')}
        </div>
      </div>
    `);
    document.getElementById('close-layers')?.addEventListener('click', () => closeModal('modal-layers'));
    document.querySelectorAll('[data-layer-style]').forEach(el => el.addEventListener('click', () => {
      state.settings.mapStyle = el.dataset.layerStyle; persistSettings(); openLayersModal();
    }));
    document.querySelectorAll('[data-layer-key]').forEach(el => el.addEventListener('click', () => {
      const k = el.dataset.layerKey; state.settings[k] = !state.settings[k]; persistSettings(); openLayersModal();
    }));
  }

  function openSettingsModal() {
    const s = state.settings;
    const tog = (key, title, sub) => `
      <div class="toggle-row" data-set-key="${key}">
        <div><div class="title-md">${title}</div><div class="muted">${sub}</div></div>
        <div class="toggle-switch ${s[key] ? 'on' : ''}"></div>
      </div>`;
    openModal('modal-settings', `
      <div class="modal-card glass">
        <div class="row-between">
          <div><div class="label-xs pink">VICE NAV VI // v${APP_VERSION} SETTINGS</div><div class="title-lg">導航、語音與地圖設定</div></div>
          <div class="clear-mini" id="close-settings">✕</div>
        </div>
        <div class="modal-scroll">
          <div class="label-xs pink">00 // 軟件更新 (IN-APP UPDATE)</div>
          <div class="info-box" style="border:1px solid ${state.availableUpdate ? 'var(--vice-pink)' : 'var(--hud-border)'};gap:8px">
            <div>
              <div class="title-md ${state.availableUpdate ? 'pink' : ''}">${state.availableUpdate ? `發現新版本 v${escapeHtml(state.availableUpdate.version)}！` : `目前版本：v${APP_VERSION}`}</div>
              <div class="muted">${escapeHtml(state.updateStatusText || '來源：twsvin.github.io/vice-nav-gta6（免重裝直接熱更新）')}</div>
              ${state.availableUpdate?.notes ? `<div style="font-size:12px;margin-top:4px;color:var(--text-primary)">${escapeHtml(state.availableUpdate.notes)}</div>` : ''}
            </div>
            <div class="row-gap">
              <button type="button" id="btn-check-update" class="cta-outline" style="flex:${state.availableUpdate ? '0.85' : '1'};height:38px">${state.isCheckingUpdate ? '檢查中...' : '檢查更新'}</button>
              <button type="button" id="btn-apply-update" class="cta-pink" style="flex:${state.availableUpdate ? '1.35' : '0.95'};height:38px">${state.isApplyingUpdate ? '更新中...' : (state.availableUpdate ? `立即更新 v${escapeHtml(state.availableUpdate.version)}` : '強制重載最新')}</button>
            </div>
          </div>

          <div class="label-xs pink">01 // 語音導航 (VOICE)</div>
          ${tog('voiceEnabled', '開啟人聲語音提示', s.voiceEnabled ? '導航轉彎與路面警示會人聲播報' : '已靜音')}
          ${s.voiceEnabled ? `
            <div class="row-gap">
              <div class="chip ${s.voiceLanguage === 'CANTONESE' ? 'active' : ''}" data-set-vlang="CANTONESE" style="flex:1">廣東話</div>
              <div class="chip ${s.voiceLanguage === 'ENGLISH' ? 'active' : ''}" data-set-vlang="ENGLISH" style="flex:1">ENGLISH</div>
              <div id="btn-test-voice" class="chip cyan active" style="flex:1">試聽人聲</div>
            </div>
            <div class="row-gap">
              ${[[0.85, '慢 0.85x'], [1.0, '正常 1.0x'], [1.2, '快 1.2x']].map(([r, l]) =>
                `<div class="chip ${s.voiceSpeed === r ? 'active' : ''}" data-set-vspd="${r}" style="flex:1">${l}</div>`
              ).join('')}
            </div>` : ''}

          <div class="label-xs pink" style="margin-top:6px">02 // 導航與路線偏好</div>
          ${tog('headingUpNavigation', '導航跟隨指南針方向 (Heading-Up)', '地圖跟隨 iPhone 指南針與行駛方向旋轉')}
          ${tog('avoidTolls', '避開收費路 / 隧道', '優先免費道路')}
          ${tog('avoidHighways', '避開高速公路', '優先普通幹道')}
          ${tog('avoidFerries', '避開渡輪', '唔經跨海渡輪')}

          <div class="label-xs pink" style="margin-top:6px">03 // 顯示與特效</div>
          ${tog('showCongestionGlow', '路徑塞車著燈提示', '暢順粉紅、塞車著燈')}
          ${tog('showTrafficLights', '沿途真實交通燈', '顯示前方燈位距離')}
          ${tog('showCctvCameras', '香港運輸署實時 CCTV', '顯示路面鏡頭並可隨時查看')}
          ${tog('keepScreenOn', '導航保持螢幕長亮', '支援 iOS Wake Lock 防鎖屏')}
          ${tog('pursuitFxEnabled', 'Pursuit 柔和紅藍閃燈測試', '長開柔和模糊兩側紅藍光暈')}

          <div class="label-xs pink" style="margin-top:6px">04 // 單位與附近掃描</div>
          <div class="row-gap">
            <div class="chip ${s.distanceUnit === 'METRIC' ? 'active' : ''}" data-set-unit="METRIC" style="flex:1">公里 (KM)</div>
            <div class="chip ${s.distanceUnit === 'IMPERIAL' ? 'active' : ''}" data-set-unit="IMPERIAL" style="flex:1">英里 (MI)</div>
          </div>
          <button id="btn-rescan-nearby" class="cta-outline" style="width:100%;margin-top:4px">立即重新掃描附近地點與中石化油站</button>
        </div>
      </div>
    `);
    document.getElementById('close-settings')?.addEventListener('click', () => closeModal('modal-settings'));
    document.getElementById('btn-check-update')?.addEventListener('click', () => checkForIosUpdate(false));
    document.getElementById('btn-apply-update')?.addEventListener('click', applyIosInAppUpdate);
    document.querySelectorAll('[data-set-key]').forEach(el => el.addEventListener('click', () => {
      const k = el.dataset.setKey;
      state.settings[k] = !state.settings[k];
      persistSettings();
      syncEdgeGlowLayer();
      openSettingsModal();
    }));
    document.querySelectorAll('[data-set-vlang]').forEach(el => el.addEventListener('click', () => {
      state.settings.voiceLanguage = el.dataset.setVlang; persistSettings(); openSettingsModal();
    }));
    document.querySelectorAll('[data-set-vspd]').forEach(el => el.addEventListener('click', () => {
      state.settings.voiceSpeed = Number(el.dataset.setVspd); persistSettings(); openSettingsModal();
    }));
    document.querySelectorAll('[data-set-unit]').forEach(el => el.addEventListener('click', () => {
      state.settings.distanceUnit = el.dataset.setUnit; persistSettings(); renderAllUi(); openSettingsModal();
    }));
    document.getElementById('btn-test-voice')?.addEventListener('click', () => {
      Api.speak(state.settings.voiceLanguage === 'ENGLISH' ? 'Vice Nav GPS voice guidance online.' : 'Vice Nav 語音導航測試正常，祝你行車愉快。', state.settings);
    });
    document.getElementById('btn-rescan-nearby')?.addEventListener('click', () => {
      refreshNearbyPlaces(); closeModal('modal-settings'); showToast('正在重新掃描附近地點...');
    });
  }

  function openTunnelModal() {
    const groups = ['過海三隧', '九龍 ↔ 新界', '將軍澳 / 港島南 / 大欖'];
    openModal('modal-tunnels', `
      <div class="modal-card glass">
        <div class="row-between">
          <div><div class="label-xs pink">TUNNEL ROUTING // 揀選指定隧道</div><div class="title-lg">選擇過海或跨區隧道</div></div>
          <div class="clear-mini" id="close-tunnels">✕</div>
        </div>
        <div class="modal-scroll">
          <div class="toggle-row" data-choose-tunnel="" style="border:1px solid ${!state.selectedTunnel ? 'var(--vice-pink)' : 'var(--hud-border)'}">
            <div><div class="title-md ${!state.selectedTunnel ? 'pink' : ''}">自動最快路線 (AUTO)</div><div class="muted">由 Routes API 按即時路況自動揀隧道</div></div>
          </div>
          ${groups.map(g => `
            <div class="label-xs muted" style="margin-top:4px">${g}</div>
            <div class="wrap-row">
              ${Api.HK_TUNNELS.filter(t => t.corridor === g).map(t => `
                <div class="chip ${state.selectedTunnel?.id === t.id ? 'active' : ''}" data-choose-tunnel="${t.id}" style="flex-direction:column;align-items:flex-start;padding:8px 11px">
                  <span style="font-size:13px;font-weight:900">${t.short}</span>
                  <span class="muted" style="font-size:10px">${t.full}</span>
                </div>`).join('')}
            </div>`).join('')}
        </div>
      </div>
    `);
    document.getElementById('close-tunnels')?.addEventListener('click', () => closeModal('modal-tunnels'));
    document.querySelectorAll('[data-choose-tunnel]').forEach(el => el.addEventListener('click', () => {
      const t = Api.HK_TUNNELS.find(x => x.id === el.dataset.chooseTunnel) || null;
      state.selectedTunnel = t;
      closeModal('modal-tunnels');
      if (state.activeRoute) {
        computeRoute({ title: state.activeRoute.destinationName, position: state.activeRoute.destinationPosition }, state.activeRoute.travelMode, t, state.isRoutePreviewMode);
        showToast(t ? `已切換路線經「${t.short}」` : '已切換自動最快路線');
      } else {
        renderBottomDock();
      }
    }));
  }

  function openCctvModal(cam = null) {
    const cams = state.nearbyCctv;
    const active = cam || state.activeCctv || cams[0] || null;
    state.activeCctv = active;
    const bust = Date.now();
    const imgUrl = active ? `${active.imageUrl}${active.imageUrl.includes('?') ? '&' : '?'}t=${bust}` : '';
    const dist = active ? Api.formatDistance(Api.distanceMeters(state.displayLocation, active.position), state.settings.distanceUnit) : '';

    openModal('modal-cctv', `
      <div class="modal-card glass" style="border-color:rgba(56,189,248,0.85)">
        <div class="row-between">
          <div style="min-width:0;flex:1">
            <div class="label-xs cyan">● HK TD LIVE CCTV // ${active ? active.key : 'NO FEED'}</div>
            <div class="title-md" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${active ? escapeHtml(active.description) : '附近暫無運輸署鏡頭'}</div>
          </div>
          <div class="clear-mini" id="close-cctv">✕</div>
        </div>
        <div class="cctv-viewport">
          ${active ? `<img id="cctv-img" src="${imgUrl}" alt="CCTV"/>` : `<div class="muted">附近 4.5KM 未搵到運輸署鏡頭</div>`}
          ${active ? `
            <div style="position:absolute;left:8px;bottom:8px;background:rgba(10,13,20,0.82);padding:4px 8px;border-radius:6px;font-size:10px;font-weight:700">${escapeHtml(active.region)} · 距離 ${dist}</div>
            <div id="btn-refresh-cctv" style="position:absolute;right:8px;bottom:8px;background:var(--cyan);color:#0a0c10;padding:5px 10px;border-radius:6px;font-size:10px;font-weight:900;cursor:pointer">即時更新</div>
          ` : ''}
        </div>
        ${cams.length > 1 ? `
          <div class="label-xs muted">沿途 / 附近鏡頭 (${cams.length})</div>
          <div class="scroll-x">
            ${cams.map((c, idx) => `
              <div class="chip cyan ${c.key === active?.key ? 'active' : ''}" data-cctv-idx="${idx}" style="flex-direction:column;align-items:flex-start;max-width:155px">
                <span class="label-xs">${c.key} · ${Api.formatDistance(Api.distanceMeters(state.displayLocation, c.position), state.settings.distanceUnit)}</span>
                <span style="font-size:11px;overflow:hidden;text-overflow:ellipsis;max-width:135px">${escapeHtml(c.description)}</span>
              </div>`).join('')}
          </div>` : ''}
      </div>
    `);
    document.getElementById('close-cctv')?.addEventListener('click', () => closeModal('modal-cctv'));
    document.getElementById('btn-refresh-cctv')?.addEventListener('click', () => openCctvModal(active));
    document.querySelectorAll('[data-cctv-idx]').forEach(el => el.addEventListener('click', () => openCctvModal(cams[Number(el.dataset.cctvIdx)])));
  }

  function openHazardModal() {
    let placeAhead = !!state.activeRoute;
    const renderBody = () => {
      openModal('modal-hazard', `
        <div class="modal-card glass" style="border-color:rgba(239,68,68,0.85)">
          <div class="row-between">
            <div><div class="label-xs red">ROAD ALERT // 回報路面狀況</div><div class="title-lg">前面有塞車、警察或工程？</div></div>
            <div class="clear-mini" id="close-hazard">✕</div>
          </div>
          <div class="row-gap">
            <div id="haz-here" class="chip ${!placeAhead ? 'active' : ''}" style="flex:1">標記目前位置</div>
            <div id="haz-ahead" class="chip ${placeAhead ? 'active' : ''}" style="flex:1.35">標記前方 220M（即試閃燈）</div>
          </div>
          <div class="grid-2">
            <div class="toggle-row" data-haz-type="POLICE" style="border:1px solid var(--blue);background:rgba(59,130,246,0.16)">
              <div><div class="title-md">警察 / 路障</div><div class="muted">柔和紅藍閃燈</div></div>
            </div>
            <div class="toggle-row" data-haz-type="TRAFFIC_JAM" style="border:1px solid #FFB800;background:rgba(255,184,0,0.16)">
              <div><div class="title-md">前面塞車</div><div class="muted">兩側長著黃燈</div></div>
            </div>
            <div class="toggle-row" data-haz-type="ROADWORKS" style="border:1px solid var(--orange);background:rgba(255,122,26,0.16)">
              <div><div class="title-md">道路工程</div><div class="muted">柔和紅藍閃燈</div></div>
            </div>
            <div class="toggle-row" data-haz-type="ACCIDENT" style="border:1px solid var(--red);background:rgba(239,68,68,0.16)">
              <div><div class="title-md">交通意外</div><div class="muted">柔和紅藍閃燈</div></div>
            </div>
          </div>
          <div id="btn-clear-haz" class="chip" style="width:100%;height:36px">清除我回報過嘅路面警示</div>
        </div>
      `);
      document.getElementById('close-hazard')?.addEventListener('click', () => closeModal('modal-hazard'));
      document.getElementById('haz-here')?.addEventListener('click', () => { placeAhead = false; renderBody(); });
      document.getElementById('haz-ahead')?.addEventListener('click', () => { placeAhead = true; renderBody(); });
      document.querySelectorAll('[data-haz-type]').forEach(el => el.addEventListener('click', () => {
        reportHazard(el.dataset.hazType, placeAhead);
        closeModal('modal-hazard');
      }));
      document.getElementById('btn-clear-haz')?.addEventListener('click', () => {
        state.roadHazards = state.roadHazards.filter(h => h.isAutoFromTraffic);
        persistHazards();
        syncHazardMarkers();
        updateProximityHazardCheck(state.userLocation);
        renderTopHud();
        closeModal('modal-hazard');
        showToast('已清除全部自訂路面警示');
      });
    };
    renderBody();
  }

  function openSaveModal(blip) {
    const existingSaved = state.blips.find(x => x.id.startsWith('saved_') && matchesSameLocation(x, blip));
    const target = existingSaved || blip;
    let chosenType = existingSaved ? target.type : 'CUSTOM_WAYPOINT';
    let currentText = target.title;

    const iconChoices = [
      { type: 'CUSTOM_WAYPOINT', label: 'Waypoint', col: '#FF5CB0' },
      { type: 'SAFEHOUSE', label: '屋企/安全屋', col: '#34D399' },
      { type: 'MAIN_STORY', label: '常用目標', col: '#FF3B9A' },
      { type: 'MOD_SHOP', label: '停車場/車房', col: '#38BDF8' },
      { type: 'SINOPEC_STATION', label: '中石化油站', col: '#FFFFFF' },
      { type: 'FOOD_DINER', label: '美食/餐廳', col: '#FACC15' },
      { type: 'COLLECTIBLE', label: '打卡收藏', col: '#A855F7' }
    ];
    const presets = [
      ['常用地點', 'CUSTOM_WAYPOINT'], ['公司', 'CUSTOM_WAYPOINT'], ['屋企', 'SAFEHOUSE'],
      ['屋企停車場', 'MOD_SHOP'], ['常去油站', 'SINOPEC_STATION'], ['Gym', 'CUSTOM_WAYPOINT']
    ];

    const renderSave = () => {
      openModal('modal-save', `
        <div class="modal-card glass">
          <div class="row-between">
            <div>
              <div class="label-xs pink">${existingSaved ? 'RENAME // 更改名稱與圖標' : 'SAVE WAYPOINT // 收藏自訂地點'}</div>
              <div class="muted">${escapeHtml(target.subtitle || target.title)}</div>
            </div>
            <div class="clear-mini" id="close-save">✕</div>
          </div>
          <input id="save-name-input" class="gta-input" type="text" value="${escapeAttr(currentText)}" placeholder="輸入自訂名稱（例如：公司、屋企...）" />
          <div class="label-xs muted">選擇分類與圖標（預設：Waypoint）</div>
          <div class="scroll-x">
            ${iconChoices.map(c => `
              <div class="chip ${chosenType === c.type ? 'active' : ''}" data-save-icon="${c.type}" style="border-color:${chosenType === c.type ? c.col : 'var(--hud-border)'};color:${chosenType === c.type ? c.col : 'var(--text-primary)'}">
                ${Icons.uiGlyphHtml(c.type, c.col, 22)}<span>${c.label}</span>
              </div>`).join('')}
          </div>
          <div class="label-xs muted">快速名稱</div>
          <div class="wrap-row">
            ${presets.map(([n, t]) => `<div class="chip ${currentText === n ? 'active' : ''}" data-preset-name="${n}" data-preset-type="${t}">${n}</div>`).join('')}
          </div>
          <div class="row-gap" style="margin-top:4px">
            <button id="btn-save-cancel" class="cta-outline" style="flex:0.8">取消</button>
            <button id="btn-save-confirm" class="cta-pink" style="flex:1.2">${existingSaved ? '儲存修改' : '確認收藏'}</button>
          </div>
        </div>
      `);
      const inp = document.getElementById('save-name-input');
      inp?.addEventListener('input', (e) => { currentText = e.target.value; });
      document.getElementById('close-save')?.addEventListener('click', () => closeModal('modal-save'));
      document.getElementById('btn-save-cancel')?.addEventListener('click', () => closeModal('modal-save'));
      document.querySelectorAll('[data-save-icon]').forEach(el => el.addEventListener('click', () => {
        chosenType = el.dataset.saveIcon; renderSave();
      }));
      document.querySelectorAll('[data-preset-name]').forEach(el => el.addEventListener('click', () => {
        currentText = el.dataset.presetName; chosenType = el.dataset.presetType; renderSave();
      }));
      document.getElementById('btn-save-confirm')?.addEventListener('click', () => {
        const clean = currentText.trim();
        if (!clean) return;
        const savedObj = {
          id: existingSaved ? existingSaved.id : `saved_${Date.now()}`,
          title: clean,
          subtitle: target.subtitle || target.title,
          position: target.position,
          type: chosenType,
          tab: Api.defaultTabForType(chosenType),
          letterBadge: chosenType === 'MAIN_STORY' ? clean.slice(0, 1).toUpperCase() : null,
          placeId: target.placeId || null
        };
        const filtered = state.blips.filter(x => !matchesSameLocation(x, savedObj));
        state.blips = [savedObj, ...filtered];
        if (state.selectedBlip && matchesSameLocation(state.selectedBlip, savedObj)) {
          state.selectedBlip = savedObj;
        }
        persistSavedPlaces();
        syncBlipMarkers();
        closeModal('modal-save');
        renderAllUi();
        const tabMeta = Api.INDEX_TABS.find(t => t.id === savedObj.tab);
        showToast(`已收藏「${clean}」至 ${tabMeta?.zh || '自訂路線'}`);
      });
    };
    renderSave();
  }

  // ---------------------------------------------------------------------------
  // Interactive 360° Google Street View Overlay
  // ---------------------------------------------------------------------------
  function openStreetView(position, title) {
    const overlay = document.getElementById('streetview-overlay');
    const uiEl = document.getElementById('streetview-ui');
    overlay.classList.add('open');

    let currentPanoPos = position;
    const svService = new google.maps.StreetViewService();

    const renderSvUi = (statusText, ok) => {
      uiEl.innerHTML = `
        <div class="top-hud">
          <div class="glass" style="border-radius:13px;border-color:rgba(255,59,154,0.8);padding:10px 12px;display:flex;align-items:center;gap:10px">
            <div style="flex:1;min-width:0">
              <div class="title-md" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">STREET VIEW 360° // ${escapeHtml(title.toUpperCase())}</div>
              <div class="label-xs ${ok ? 'green' : 'gold'}">${escapeHtml(statusText)}</div>
            </div>
            <div id="sv-close-top" class="clear-mini">✕</div>
          </div>
        </div>
        <div class="bottom-dock">
          <div class="row-gap" style="width:100%">
            <button id="sv-nav-btn" class="cta-pink" style="flex:1">▲ 導航去呢個街景位置</button>
            <button id="sv-back-btn" class="cta-outline" style="padding:0 16px">返回地圖</button>
          </div>
        </div>
      `;
      document.getElementById('sv-close-top')?.addEventListener('click', closeStreetView);
      document.getElementById('sv-back-btn')?.addEventListener('click', closeStreetView);
      document.getElementById('sv-nav-btn')?.addEventListener('click', () => {
        closeStreetView();
        computeRoute({ title, position: currentPanoPos }, state.settings.travelMode, state.selectedTunnel, false);
      });
    };

    renderSvUi('正在連線 Google Street View 360°...', true);
    svService.getPanorama({ location: position, radius: 200 }, (data, status) => {
      if (status === 'OK' && data?.location?.latLng) {
        currentPanoPos = { lat: data.location.latLng.lat(), lng: data.location.latLng.lng() };
        svPanorama = new google.maps.StreetViewPanorama(document.getElementById('streetview-pano'), {
          pano: data.location.pano,
          disableDefaultUI: true,
          linksControl: true,
          panControl: false,
          enableCloseButton: false,
          motionTracking: false
        });
        svPanorama.addListener('position_changed', () => {
          const p = svPanorama.getPosition();
          if (p) {
            currentPanoPos = { lat: p.lat(), lng: p.lng() };
            renderSvUi(`LIVE 360° // ${p.lat().toFixed(5)}, ${p.lng().toFixed(5)}`, true);
          }
        });
        renderSvUi(`LIVE 360° // ${currentPanoPos.lat.toFixed(5)}, ${currentPanoPos.lng.toFixed(5)}`, true);
      } else {
        document.getElementById('streetview-pano').innerHTML = '';
        renderSvUi('此座標附近 200M 暫無 Google 街景覆蓋', false);
      }
    });
  }

  function closeStreetView() {
    document.getElementById('streetview-overlay').classList.remove('open');
    document.getElementById('streetview-ui').innerHTML = '';
  }

  function escapeHtml(str = '') {
    return String(str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function escapeAttr(str = '') { return escapeHtml(str); }

  // Register Service Worker for iPhone PWA support
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  bootGoogleMaps();
})();
