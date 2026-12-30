// Authentic GTA 6 Official Sprite Map Marker & UI Icon Factory (v2.2)
window.Gta6Icons = (() => {
  const iconCache = new Map();

  const BLIP_SPRITES = {
    MAIN_STORY: './icons/blips/main_story.png',
    OPTIONAL_STORY: './icons/blips/optional_story.png',
    SIDE_ERRAND: './icons/blips/side_errand.png',
    TRANSIT_CAB: './icons/blips/transit_cab.png',
    HOSPITAL: './icons/blips/hospital.png',
    MOD_SHOP: './icons/blips/mod_shop.png',
    GAS_STATION: './icons/blips/gas_station.png',
    SINOPEC_STATION: './icons/blips/sinopec_station.png',
    BARBERSHOP: './icons/blips/barbershop.png',
    CLOTHING_RETAIL: './icons/blips/clothing_retail.png',
    FOOD_DINER: './icons/blips/food_diner.png',
    NIGHTLIFE_CLUB: './icons/blips/nightlife_club.png',
    AMMU_NATION: './icons/blips/ammu_nation.png',
    POLICE_VCPD: './icons/blips/police_vcpd.png',
    SAFEHOUSE: './icons/blips/safehouse.png',
    COLLECTIBLE: './icons/blips/collectible.png',
    CUSTOM_WAYPOINT: './icons/blips/custom_waypoint.png?v=2.5.6'
  };

  const HAZARD_SPRITES = {
    POLICE: './icons/blips/haz_police.png',
    TRAFFIC_JAM: './icons/blips/haz_jam.png',
    ROADWORKS: './icons/blips/haz_roadworks.png',
    ACCIDENT: './icons/blips/haz_accident.png'
  };

  function svgDataUrl(svg) {
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  function getSpriteUrl(type) {
    return BLIP_SPRITES[type] || BLIP_SPRITES.CUSTOM_WAYPOINT;
  }

  function getBlipPalette(type) {
    switch (type) {
      case 'MAIN_STORY': return { bg: '#FF3B9A', rim: '#0B0D12', glyph: '#0A0C10' };
      case 'OPTIONAL_STORY': return { bg: '#11141B', rim: '#FF3B9A', glyph: '#FF3B9A' };
      case 'SIDE_ERRAND': return { bg: '#9333EA', rim: '#0B0D12', glyph: '#FFFFFF' };
      case 'SAFEHOUSE': return { bg: '#141922', rim: '#34D399', glyph: '#34D399' };
      case 'POLICE_VCPD': return { bg: '#121826', rim: '#3B82F6', glyph: '#60A5FA' };
      case 'HOSPITAL': return { bg: '#1A1419', rim: '#F87171', glyph: '#F87171' };
      case 'NIGHTLIFE_CLUB': return { bg: '#191326', rim: '#C084FC', glyph: '#F472B6' };
      case 'SINOPEC_STATION':
      case 'GAS_STATION':
        return { bg: '#171C26', rim: '#FFFFFF', glyph: '#FFFFFF' };
      case 'CUSTOM_WAYPOINT': return { bg: '#0A0C10', rim: '#3AE0D6', glyph: '#3AE0D6' };
      default: return { bg: '#171C26', rim: '#D9E0EC', glyph: '#F5F8FC' };
    }
  }

  function getBlipMarkerUrl(blip, isMicro) {
    const effMicro = isMicro && blip.type !== 'MAIN_STORY' && blip.type !== 'CUSTOM_WAYPOINT' && blip.type !== 'SINOPEC_STATION';
    if (!effMicro) {
      return getSpriteUrl(blip.type);
    }
    const key = `MICRO_${blip.type}`;
    if (iconCache.has(key)) return iconCache.get(key);
    const pal = getBlipPalette(blip.type);
    const dot = pal.bg === '#171C26' ? '#E5E9F0' : (pal.rim === '#0B0D12' ? pal.bg : pal.rim);
    const url = svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="#0A0D12"/><circle cx="8" cy="8" r="4" fill="${dot}"/></svg>`);
    iconCache.set(key, url);
    return url;
  }

  function getSelectedPinUrl() {
    if (iconCache.has('BIG_PIN')) return iconCache.get('BIG_PIN');
    const url = svgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="60" viewBox="0 0 48 60">` +
      `<ellipse cx="24" cy="55" rx="10" ry="3.2" fill="rgba(0,0,0,0.45)"/>` +
      `<circle cx="24" cy="21" r="19" fill="rgba(255,59,154,0.32)"/>` +
      `<path d="M24 55 C16 42 9 32 9 21 A15 15 0 1 1 39 21 C39 32 32 42 24 55 Z" fill="#FF3B9A" stroke="#0A0C10" stroke-width="3" stroke-linejoin="round"/>` +
      `<circle cx="24" cy="21" r="6.8" fill="#11141B"/>` +
      `<circle cx="24" cy="21" r="3" fill="#FFFFFF"/>` +
      `</svg>`
    );
    iconCache.set('BIG_PIN', url);
    return url;
  }

  function getPlayerChevronUrl(bearingDeg) {
    const bucket = Math.round((((bearingDeg % 360) + 360) % 360) / 2) * 2;
    const key = `CHEV_${bucket}`;
    if (iconCache.has(key)) return iconCache.get(key);
    const url = svgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 56 56">` +
      `<g transform="rotate(${bucket} 28 28)">` +
      `<path d="M28 28 L14 6 A25 25 0 0 1 42 6 Z" fill="rgba(255,255,255,0.20)"/>` +
      `<circle cx="28" cy="28" r="12" fill="rgba(255,59,154,0.28)"/>` +
      `<path d="M28 14 L38 38 L28 32.5 L18 38 Z" fill="#FFFFFF" stroke="#0A0C10" stroke-width="3" stroke-linejoin="round"/>` +
      `</g></svg>`
    );
    iconCache.set(key, url);
    return url;
  }

  function getTrafficLightUrl() {
    if (iconCache.has('TL')) return iconCache.get('TL');
    const url = svgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="26" viewBox="0 0 22 26">` +
      `<rect x="4" y="2" width="14" height="22" rx="4" fill="#11151D" stroke="#E2E8F0" stroke-width="1.6"/>` +
      `<circle cx="11" cy="7.5" r="2.3" fill="#FF3B4F"/><circle cx="11" cy="13" r="2.3" fill="#FBBF24"/><circle cx="11" cy="18.5" r="2.3" fill="#34D399"/>` +
      `</svg>`
    );
    iconCache.set('TL', url);
    return url;
  }

  function getCctvUrl() {
    return './icons/blips/cctv.png';
  }

  function getHazardUrl(type) {
    return HAZARD_SPRITES[type] || HAZARD_SPRITES.TRAFFIC_JAM;
  }

  function uiGlyphHtml(type, _color = '#F3F6FA', size = 24) {
    const src = getSpriteUrl(type);
    return `<img src="${src}" width="${size}" height="${size}" alt="" style="display:block;width:${size}px;height:${size}px;object-fit:contain;flex-shrink:0" />`;
  }

  function maneuverSvg(type, color = '#FF5CB0', size = 30) {
    const stroke = `stroke="${color}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
    let inner = `<path d="M20 34V8M12 16l8-8 8 8" ${stroke}/>`;
    if (type === 'LEFT' || type === 'SHARP_LEFT') {
      inner = `<path d="M27 34V15H9M16 8l-7 7 7 7" ${stroke}/>`;
    } else if (type === 'RIGHT' || type === 'SHARP_RIGHT') {
      inner = `<path d="M13 34V15h18M24 8l7 7-7 7" ${stroke}/>`;
    } else if (type === 'SLIGHT_LEFT') {
      inner = `<path d="M25 34V21L11 9M11 19V9h10" ${stroke}/>`;
    } else if (type === 'SLIGHT_RIGHT') {
      inner = `<path d="M15 34V21L29 9M29 19V9H19" ${stroke}/>`;
    } else if (type === 'UTURN_LEFT' || type === 'UTURN_RIGHT') {
      inner = `<path d="M28 34V15a8 8 0 0 0-16 0v12M6 21l6 6 6-6" ${stroke}/>`;
    } else if (type === 'ROUNDABOUT') {
      inner = `<circle cx="20" cy="20" r="7" ${stroke}/><path d="M20 35v-8M27 20h8M30 15l5 5-5 5" ${stroke}/>`;
    } else if (type === 'ARRIVE') {
      inner = `<circle cx="20" cy="20" r="9" ${stroke}/><circle cx="20" cy="20" r="3.2" fill="${color}"/><path d="M20 4v5M20 31v5M4 20h5M31 20h5" ${stroke}/>`;
    }
    return `<svg width="${size}" height="${size}" viewBox="0 0 40 40" style="display:block">${inner}</svg>`;
  }

  return {
    getSpriteUrl,
    getBlipPalette,
    getBlipMarkerUrl,
    getSelectedPinUrl,
    getPlayerChevronUrl,
    getTrafficLightUrl,
    getCctvUrl,
    getHazardUrl,
    uiGlyphHtml,
    maneuverSvg
  };
})();
