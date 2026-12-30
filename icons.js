// Authentic GTA 6 Custom SVG Map Marker & UI Icon Factory
window.Gta6Icons = (() => {
  const iconCache = new Map();

  function svgDataUrl(svg) {
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  function blipGlyphSvg(type, color, letter = 'V') {
    switch (type) {
      case 'MAIN_STORY':
      case 'OPTIONAL_STORY':
        return `<text x="20" y="25" text-anchor="middle" fill="${color}" font-family="-apple-system,sans-serif" font-weight="900" font-size="15">${(letter || 'V').slice(0, 1).toUpperCase()}</text>`;
      case 'SIDE_ERRAND':
        return `<text x="20" y="25" text-anchor="middle" fill="${color}" font-family="-apple-system,sans-serif" font-weight="900" font-size="16">?</text>`;
      case 'SINOPEC_STATION':
      case 'GAS_STATION':
        // Authentic GTA 6 crisp white fuel pump silhouette for ALL gas stations (including Sinopec)
        return `<rect x="13.5" y="11.8" width="9.8" height="16.2" rx="1.8" fill="${color}"/><rect x="15.2" y="13.8" width="6.4" height="5.2" rx="1" fill="#171C26"/><path d="M23.3 16.5h3.6v7.2h-2.2" fill="none" stroke="${color}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`;
      case 'MOD_SHOP':
        return `<circle cx="20" cy="20" r="8" fill="none" stroke="${color}" stroke-width="1.8" stroke-dasharray="3 2"/><rect x="14.5" y="18.5" width="11" height="4.5" rx="1.2" fill="${color}"/><path d="M16 18.5l1.5-3h5l1.5 3z" fill="${color}"/>`;
      case 'BARBERSHOP':
        return `<path d="M14 14l11 10M26 14L15 24" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/><circle cx="15" cy="25.5" r="2.4" fill="none" stroke="${color}" stroke-width="1.6"/><circle cx="25" cy="25.5" r="2.4" fill="none" stroke="${color}" stroke-width="1.6"/>`;
      case 'CLOTHING_RETAIL':
        return `<path d="M16 13h8l4 3.5-2 3-1.8-1.4V27h-8.4v-8.9L14 19.5l-2-3z" fill="${color}"/>`;
      case 'FOOD_DINER':
        return `<path d="M13 19a7 5 0 0 1 14 0z" fill="${color}"/><line x1="12.5" y1="21.5" x2="27.5" y2="21.5" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/><rect x="13.5" y="23.5" width="13" height="3.2" rx="1.5" fill="${color}"/>`;
      case 'NIGHTLIFE_CLUB':
        return `<path d="M13 14h14l-7 7.5z" fill="${color}"/><path d="M20 21v5.5M16 26.5h8" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`;
      case 'HOSPITAL':
        return `<rect x="18" y="13" width="4" height="14" fill="${color}"/><rect x="13" y="18" width="14" height="4" fill="${color}"/>`;
      case 'POLICE_VCPD':
        return `<path d="M20 12l6.5 3.2-1 6.5L20 27.5l-5.5-5.8-1-6.5z" fill="${color}"/>`;
      case 'AMMU_NATION':
        return `<path d="M12 16h16v3.5h-9l-2.5 7h-3.6l2-7H12z" fill="${color}"/>`;
      case 'SAFEHOUSE':
        return `<path d="M20 12l8 7h-2.5v7.5h-11V19H12z" fill="${color}"/>`;
      case 'TRANSIT_CAB':
        return `<rect x="13.5" y="16" width="13" height="9" rx="2" fill="${color}"/><rect x="17" y="13.2" width="6" height="2.8" fill="${color}"/>`;
      case 'COLLECTIBLE':
        return `<path d="M20 12l6.5 8-6.5 8-6.5-8z" fill="${color}"/>`;
      case 'CUSTOM_WAYPOINT':
        return `<circle cx="20" cy="20" r="6" fill="none" stroke="${color}" stroke-width="2"/><path d="M20 10.5v4.5M20 25v4.5M10.5 20h4.5M25 20h4.5" stroke="${color}" stroke-width="2" stroke-linecap="round"/><circle cx="20" cy="20" r="2.2" fill="${color}"/>`;
      default:
        return `<circle cx="20" cy="20" r="5" fill="${color}"/>`;
    }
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
      case 'CUSTOM_WAYPOINT': return { bg: '#0A0C10', rim: '#FF3B9A', glyph: '#FF3B9A' };
      default: return { bg: '#171C26', rim: '#D9E0EC', glyph: '#F5F8FC' };
    }
  }

  function getBlipMarkerUrl(blip, isMicro) {
    const effMicro = isMicro && blip.type !== 'MAIN_STORY' && blip.type !== 'CUSTOM_WAYPOINT' && blip.type !== 'SINOPEC_STATION';
    const key = `${blip.type}_${blip.letterBadge || ''}_${!!blip.isNew}_${!!blip.isTimeSensitive}_${effMicro}`;
    if (iconCache.has(key)) return iconCache.get(key);

    let url;
    const pal = getBlipPalette(blip.type);
    if (effMicro) {
      const dot = pal.bg === '#171C26' ? '#E5E9F0' : (pal.rim === '#0B0D12' ? pal.bg : pal.rim);
      url = svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="#0A0D12"/><circle cx="8" cy="8" r="4" fill="${dot}"/></svg>`);
    } else {
      const newBadge = blip.isNew ? `<path d="M31 4l4 4-4 4-4-4z" fill="#FF7A1A" stroke="#0A0C10" stroke-width="1.4"/>` : '';
      const timerBadge = blip.isTimeSensitive ? `<circle cx="31" cy="31" r="5" fill="#0E1117" stroke="#FACC15" stroke-width="1.2"/><path d="M29 29h4l-2 2 2 2h-4l2-2z" fill="#FACC15"/>` : '';
      url = svgDataUrl(
        `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">` +
        `<circle cx="20" cy="21" r="15" fill="rgba(0,0,0,0.5)"/>` +
        `<circle cx="20" cy="20" r="14" fill="${pal.bg}" stroke="${pal.rim}" stroke-width="2.2"/>` +
        blipGlyphSvg(blip.type, pal.glyph, blip.letterBadge) +
        newBadge + timerBadge +
        `</svg>`
      );
    }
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
    // Quantize to 2-degree buckets for instant cached smooth rotation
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
    if (iconCache.has('CCTV')) return iconCache.get('CCTV');
    const url = svgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">` +
      `<circle cx="14" cy="14" r="11" fill="#0F172A" stroke="#38BDF8" stroke-width="1.8"/>` +
      `<rect x="7.5" y="10.2" width="8.5" height="7.6" rx="1.6" fill="#38BDF8"/>` +
      `<path d="M16 12.2l5-2.6v8.8l-5-2.6z" fill="#38BDF8"/>` +
      `</svg>`
    );
    iconCache.set('CCTV', url);
    return url;
  }

  function getHazardUrl(type) {
    const key = `HAZ_${type}`;
    if (iconCache.has(key)) return iconCache.get(key);
    const map = {
      POLICE: { bg: '#13203A', rim: '#3B82F6', txt: 'P', siren: true },
      TRAFFIC_JAM: { bg: '#332408', rim: '#FFB800', txt: '!', siren: false },
      ROADWORKS: { bg: '#331D0B', rim: '#FF7A1A', txt: '▲', siren: false },
      ACCIDENT: { bg: '#3A1016', rim: '#EF4444', txt: '✕', siren: false }
    };
    const cfg = map[type] || map.TRAFFIC_JAM;
    const siren = cfg.siren ? `<circle cx="15.5" cy="7" r="3" fill="#FF2A42"/><circle cx="24.5" cy="7" r="3" fill="#3B82F6"/>` : '';
    const url = svgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">` +
      `<circle cx="20" cy="20" r="17" fill="${cfg.rim}" fill-opacity="0.28"/>` +
      `<circle cx="20" cy="20" r="13.5" fill="${cfg.bg}" stroke="${cfg.rim}" stroke-width="2.4"/>` +
      siren +
      `<text x="20" y="25" text-anchor="middle" fill="#FFFFFF" font-family="-apple-system,sans-serif" font-weight="900" font-size="14">${cfg.txt}</text>` +
      `</svg>`
    );
    iconCache.set(key, url);
    return url;
  }

  function uiGlyphHtml(type, color = '#F3F6FA', size = 18) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 40 40" style="display:block">${blipGlyphSvg(type, color)}</svg>`;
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
