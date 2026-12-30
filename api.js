// Google Maps Platform (Places API New v1 + Routes API v2 + Geocoding)
// + OpenStreetMap Overpass Traffic Lights + Hong Kong Tunnels + HK CCTV + Voice Engine
window.ViceApi = (() => {
  const DEFAULT_API_KEY = 'AIzaSyCaK6hwssKF4B6UTx7um1Sl6yyXGcJUloc';

  const INDEX_TABS = [
    { id: 'MISSIONS', code: '01', en: 'MISSIONS', zh: '主線目標', blip: 'MAIN_STORY' },
    { id: 'ERRANDS', code: '02', en: 'ERRANDS', zh: '支線活動', blip: 'SIDE_ERRAND' },
    { id: 'SERVICES', code: '03', en: 'SERVICES', zh: '交通服務', blip: 'TRANSIT_CAB' },
    { id: 'VEHICLES', code: '04', en: 'VEHICLES', zh: '車房油站', blip: 'MOD_SHOP' },
    { id: 'RETAIL', code: '05', en: 'RETAIL', zh: '商店剪髮', blip: 'CLOTHING_RETAIL' },
    { id: 'TACTICAL', code: '06', en: 'TACTICAL', zh: '裝備警署', blip: 'AMMU_NATION' },
    { id: 'SAFEHOUSES', code: '07', en: 'SAFEHOUSES', zh: '安全屋', blip: 'SAFEHOUSE' },
    { id: 'COLLECTIBLES', code: '08', en: 'COLLECTIBLES', zh: '打卡收集', blip: 'COLLECTIBLE' },
    { id: 'WAYPOINTS', code: '09', en: 'WAYPOINTS', zh: '自訂路線', blip: 'CUSTOM_WAYPOINT' },
    { id: 'SINOPEC', code: '10', en: 'SINOPEC', zh: '中石化油站', blip: 'SINOPEC_STATION' }
  ];

  const HK_TUNNELS = [
    // Exact Google road-graph dual-tube coordinates: [dirA (SB or EB), dirB (NB or WB)], mode: 'NS' | 'EW'
    { id: 'CROSS_HARBOUR', short: '紅隧', full: '紅磡海底隧道', corridor: '過海三隧', lat: 22.2940, lng: 114.1816, mode: 'NS', axis: 175, a: { lat: 22.29396, lng: 114.18167 }, b: { lat: 22.29406, lng: 114.18158 } },
    { id: 'WESTERN_HARBOUR', short: '西隧', full: '西區海底隧道', corridor: '過海三隧', lat: 22.2962, lng: 114.1522, mode: 'NS', axis: 195, a: { lat: 22.29567, lng: 114.15172 }, b: { lat: 22.29686, lng: 114.15264 } },
    { id: 'EASTERN_HARBOUR', short: '東隧', full: '東區海底隧道', corridor: '過海三隧', lat: 22.2959, lng: 114.2242, mode: 'NS', axis: 190, a: { lat: 22.29615, lng: 114.22487 }, b: { lat: 22.29556, lng: 114.22348 } },
    { id: 'LION_ROCK', short: '獅隧', full: '獅子山隧道', corridor: '九龍 ↔ 新界', lat: 22.3564, lng: 114.1733, mode: 'NS', axis: 195, a: { lat: 22.35635, lng: 114.17361 }, b: { lat: 22.35637, lng: 114.17293 } },
    { id: 'TATES_CAIRN', short: '大老山', full: '大老山隧道', corridor: '九龍 ↔ 新界', lat: 22.3619, lng: 114.2112, mode: 'NS', axis: 170, a: { lat: 22.36188, lng: 114.21143 }, b: { lat: 22.36184, lng: 114.21103 } },
    { id: 'EAGLES_NEST', short: '尖山/青沙', full: '尖山隧道 (青沙公路)', corridor: '九龍 ↔ 新界', lat: 22.3564, lng: 114.1589, mode: 'NS', axis: 200, a: { lat: 22.35640, lng: 114.15893 }, b: { lat: 22.35640, lng: 114.15893 } },
    { id: 'SHING_MUN', short: '城門', full: '城門隧道', corridor: '九龍 ↔ 新界', lat: 22.3767, lng: 114.1521, mode: 'EW', axis: 90, a: { lat: 22.37691, lng: 114.15211 }, b: { lat: 22.37657, lng: 114.15203 } },
    { id: 'TKO_TUNNEL', short: '將軍澳', full: '將軍澳隧道', corridor: '將軍澳 / 港島南 / 大欖', lat: 22.3202, lng: 114.2480, mode: 'EW', axis: 105, a: { lat: 22.32040, lng: 114.24807 }, b: { lat: 22.32003, lng: 114.24797 } },
    { id: 'TKO_LAM_TIN', short: '將藍', full: '將軍澳－藍田隧道', corridor: '將軍澳 / 港島南 / 大欖', lat: 22.3017, lng: 114.2464, mode: 'EW', axis: 115, a: { lat: 22.30170, lng: 114.24650 }, b: { lat: 22.30163, lng: 114.24625 } },
    { id: 'ABERDEEN', short: '香港仔', full: '香港仔隧道', corridor: '將軍澳 / 港島南 / 大欖', lat: 22.2576, lng: 114.1801, mode: 'NS', axis: 185, a: { lat: 22.25775, lng: 114.18033 }, b: { lat: 22.25744, lng: 114.17992 } },
    { id: 'TAI_LAM', short: '大欖', full: '大欖隧道', corridor: '將軍澳 / 港島南 / 大欖', lat: 22.4041, lng: 114.0599, mode: 'NS', axis: 190, a: { lat: 22.40419, lng: 114.06008 }, b: { lat: 22.40398, lng: 114.05965 } }
  ];

  const HAZARD_META = {
    POLICE: { zh: '警察 / 路障', yue: '注意，前面有警察', en: 'Caution, police reported ahead' },
    TRAFFIC_JAM: { zh: '嚴重塞車', yue: '注意，前面有塞車', en: 'Caution, heavy traffic jam ahead' },
    ROADWORKS: { zh: '道路工程', yue: '注意，前面有道路工程', en: 'Caution, roadworks ahead' },
    ACCIDENT: { zh: '交通意外', yue: '注意，前面有交通意外', en: 'Caution, accident ahead' }
  };

  const MAP_STYLE_TACTICAL = [
    { elementType: 'geometry', stylers: [{ color: '#1B1F27' }] },
    { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
    { elementType: 'labels.text.fill', stylers: [{ color: '#8A93A5' }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: '#11141B' }, { weight: 2.5 }] },
    { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#D4DCE8' }] },
    { featureType: 'landscape.man_made', elementType: 'geometry.fill', stylers: [{ color: '#212630' }] },
    { featureType: 'poi', stylers: [{ visibility: 'off' }] },
    { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: '#192321' }] },
    { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: '#2C313C' }] },
    { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#161920' }] },
    { featureType: 'road.arterial', elementType: 'geometry.fill', stylers: [{ color: '#383F4D' }] },
    { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: '#4E5768' }] },
    { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#242A35' }] },
    { featureType: 'transit', stylers: [{ visibility: 'off' }] },
    { featureType: 'water', elementType: 'geometry.fill', stylers: [{ color: '#0B121C' }] }
  ];

  const MAP_STYLE_DUSK = [
    { elementType: 'geometry', stylers: [{ color: '#181523' }] },
    { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
    { elementType: 'labels.text.fill', stylers: [{ color: '#B3A6C9' }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: '#0F0C18' }, { weight: 2.5 }] },
    { featureType: 'poi', stylers: [{ visibility: 'off' }] },
    { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: '#172226' }] },
    { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: '#2B253D' }] },
    { featureType: 'road.arterial', elementType: 'geometry.fill', stylers: [{ color: '#3A3252' }] },
    { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: '#554673' }] },
    { featureType: 'transit', stylers: [{ visibility: 'off' }] },
    { featureType: 'water', elementType: 'geometry.fill', stylers: [{ color: '#0C1021' }] }
  ];

  function getApiKey() {
    return localStorage.getItem('gta6_api_key') || DEFAULT_API_KEY;
  }

  function isSinopecName(name = '') {
    return /中石化|中國石化|中国石化|sinopec/i.test(name);
  }

  function defaultTabForType(type) {
    const m = {
      MAIN_STORY: 'MISSIONS', OPTIONAL_STORY: 'MISSIONS', SIDE_ERRAND: 'ERRANDS',
      NIGHTLIFE_CLUB: 'ERRANDS', TRANSIT_CAB: 'SERVICES', HOSPITAL: 'SERVICES',
      MOD_SHOP: 'VEHICLES', GAS_STATION: 'VEHICLES', BARBERSHOP: 'RETAIL',
      CLOTHING_RETAIL: 'RETAIL', FOOD_DINER: 'RETAIL', AMMU_NATION: 'TACTICAL',
      POLICE_VCPD: 'TACTICAL', SAFEHOUSE: 'SAFEHOUSES', COLLECTIBLE: 'COLLECTIBLES',
      CUSTOM_WAYPOINT: 'WAYPOINTS', SINOPEC_STATION: 'SINOPEC'
    };
    return m[type] || 'WAYPOINTS';
  }

  function mapGoogleTypesToBlip(types = [], name = '') {
    if (isSinopecName(name)) return 'SINOPEC_STATION';
    const s = new Set(types);
    if (s.has('car_repair') || s.has('car_wash') || s.has('car_dealer')) return 'MOD_SHOP';
    if (s.has('gas_station') || s.has('electric_vehicle_charging_station')) return 'GAS_STATION';
    if (s.has('barber_shop') || s.has('hair_care') || s.has('hair_salon') || s.has('beauty_salon')) return 'BARBERSHOP';
    if (s.has('clothing_store') || s.has('shoe_store') || s.has('shopping_mall')) return 'CLOTHING_RETAIL';
    if (s.has('night_club') || s.has('bar') || s.has('casino')) return 'NIGHTLIFE_CLUB';
    if (s.has('restaurant') || s.has('cafe') || s.has('bakery') || s.has('fast_food_restaurant')) return 'FOOD_DINER';
    if (s.has('police')) return 'POLICE_VCPD';
    if (s.has('hospital') || s.has('pharmacy') || s.has('doctor')) return 'HOSPITAL';
    if (s.has('lodging') || s.has('hotel')) return 'SAFEHOUSE';
    if (s.has('transit_station') || s.has('subway_station') || s.has('bus_station') || s.has('taxi_stand')) return 'TRANSIT_CAB';
    if (s.has('hardware_store') || s.has('sporting_goods_store')) return 'AMMU_NATION';
    if (s.has('park') || s.has('museum')) return 'COLLECTIBLE';
    if (s.has('tourist_attraction') || s.has('amusement_park')) return 'SIDE_ERRAND';
    return 'OPTIONAL_STORY';
  }

  function distanceMeters(a, b) {
    const R = 6371000;
    const dLat = (b.lat - a.lat) * Math.PI / 180;
    const dLng = (b.lng - a.lng) * Math.PI / 180;
    const lat1 = a.lat * Math.PI / 180;
    const lat2 = b.lat * Math.PI / 180;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }

  function bearingDegrees(from, to) {
    const lat1 = from.lat * Math.PI / 180;
    const lat2 = to.lat * Math.PI / 180;
    const dLng = (to.lng - from.lng) * Math.PI / 180;
    const y = Math.sin(dLng) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
    return ((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;
  }

  function formatDistance(meters, unit = 'METRIC') {
    const m = Math.max(0, Math.round(meters));
    if (unit === 'IMPERIAL') {
      const ft = Math.round(m * 3.28084);
      return ft >= 1000 ? `${(m / 1609.344).toFixed(2)} MI` : `${ft} FT`;
    }
    if (m >= 1000) return `${(m / 1000).toFixed(2)} KM`;
    if (m >= 100) return `${Math.floor(m / 10) * 10} M`;
    return `${m} M`;
  }

  function formatDuration(sec) {
    const mins = Math.max(1, Math.round(sec / 60));
    return mins >= 60 ? `${Math.floor(mins / 60)}H ${mins % 60}M` : `${mins} MIN`;
  }

  function cardinal(deg) {
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const idx = Math.floor((((deg % 360) + 360) % 360 + 22.5) / 45) % 8;
    return `${dirs[idx]} ${Math.round(((deg % 360) + 360) % 360)}°`;
  }

  function decodePolyline(encoded) {
    const poly = [];
    let index = 0, lat = 0, lng = 0;
    while (index < encoded.length) {
      let b, shift = 0, result = 0;
      do { b = encoded.charCodeAt(index++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20 && index < encoded.length);
      lat += (result & 1) ? ~(result >> 1) : (result >> 1);
      shift = 0; result = 0;
      do { b = encoded.charCodeAt(index++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20 && index < encoded.length);
      lng += (result & 1) ? ~(result >> 1) : (result >> 1);
      poly.push({ lat: lat / 1e5, lng: lng / 1e5 });
    }
    return poly;
  }

  function parseManeuver(raw = '', instr = '') {
    const r = raw.toUpperCase();
    if (r === 'UTURN_LEFT') return 'UTURN_LEFT';
    if (r === 'UTURN_RIGHT') return 'UTURN_RIGHT';
    if (r.includes('ROUNDABOUT')) return 'ROUNDABOUT';
    if (r === 'TURN_SHARP_LEFT') return 'SHARP_LEFT';
    if (r === 'TURN_SHARP_RIGHT') return 'SHARP_RIGHT';
    if (r === 'TURN_SLIGHT_LEFT' || r === 'RAMP_LEFT' || r === 'FORK_LEFT') return 'SLIGHT_LEFT';
    if (r === 'TURN_SLIGHT_RIGHT' || r === 'RAMP_RIGHT' || r === 'FORK_RIGHT') return 'SLIGHT_RIGHT';
    if (r === 'TURN_LEFT') return 'LEFT';
    if (r === 'TURN_RIGHT') return 'RIGHT';
    if (/左轉|turn left/i.test(instr)) return 'LEFT';
    if (/右轉|turn right/i.test(instr)) return 'RIGHT';
    if (/迴旋處|roundabout/i.test(instr)) return 'ROUNDABOUT';
    return 'STRAIGHT';
  }

  function buildLanes(maneuver) {
    if (maneuver === 'LEFT' || maneuver === 'SHARP_LEFT' || maneuver === 'UTURN_LEFT')
      return [{ a: 'LEFT', r: true }, { a: 'STRAIGHT', r: false }, { a: 'STRAIGHT', r: false }, { a: 'RIGHT', r: false }];
    if (maneuver === 'SLIGHT_LEFT')
      return [{ a: 'SLIGHT_LEFT', r: true }, { a: 'SLIGHT_LEFT', r: true }, { a: 'STRAIGHT', r: false }];
    if (maneuver === 'RIGHT' || maneuver === 'SHARP_RIGHT' || maneuver === 'UTURN_RIGHT')
      return [{ a: 'LEFT', r: false }, { a: 'STRAIGHT', r: false }, { a: 'STRAIGHT', r: false }, { a: 'RIGHT', r: true }];
    if (maneuver === 'SLIGHT_RIGHT')
      return [{ a: 'STRAIGHT', r: false }, { a: 'SLIGHT_RIGHT', r: true }, { a: 'SLIGHT_RIGHT', r: true }];
    if (maneuver === 'ROUNDABOUT')
      return [{ a: 'STRAIGHT', r: false }, { a: 'ROUNDABOUT', r: true }, { a: 'RIGHT', r: false }];
    if (maneuver === 'ARRIVE') return [{ a: 'ARRIVE', r: true }];
    return [{ a: 'LEFT', r: false }, { a: 'STRAIGHT', r: true }, { a: 'STRAIGHT', r: true }, { a: 'RIGHT', r: false }];
  }

  function detectSuggestedTunnels(origin, dest) {
    const inHk = (p) => p.lat >= 22.14 && p.lat <= 22.57 && p.lng >= 113.82 && p.lng <= 114.44;
    if (!inHk(origin) && !inHk(dest)) return [];
    const out = [];
    const add = (id) => { const t = HK_TUNNELS.find(x => x.id === id); if (t && !out.includes(t)) out.push(t); };
    const isHki = (p) => p.lat < 22.292 && p.lng >= 114.11 && p.lng <= 114.27;
    if (isHki(origin) !== isHki(dest)) { add('CROSS_HARBOUR'); add('WESTERN_HARBOUR'); add('EASTERN_HARBOUR'); }
    if (Math.min(origin.lat, dest.lat) < 22.348 && Math.max(origin.lat, dest.lat) > 22.365) {
      add('LION_ROCK'); add('TATES_CAIRN'); add('EAGLES_NEST'); add('SHING_MUN');
    }
    const isTko = (p) => p.lng > 114.245 && p.lat >= 22.28 && p.lat <= 22.34;
    if (isTko(origin) !== isTko(dest)) { add('TKO_TUNNEL'); add('TKO_LAM_TIN'); }
    const isSouth = (p) => p.lat < 22.260 && p.lng >= 114.13 && p.lng <= 114.24;
    if (isSouth(origin) !== isSouth(dest)) add('ABERDEEN');
    const isNw = (p) => p.lat > 22.41 && p.lng < 114.10;
    if (isNw(origin) !== isNw(dest)) add('TAI_LAM');
    return out;
  }

  async function searchAutocomplete(query, near) {
    if (!query || query.trim().length < 2) return [];
    const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': getApiKey(),
        'X-Goog-FieldMask': 'suggestions.placePrediction.placeId,suggestions.placePrediction.text,suggestions.placePrediction.structuredFormat'
      },
      body: JSON.stringify({
        input: query.trim(),
        languageCode: 'zh-HK',
        locationBias: { circle: { center: { latitude: near.lat, longitude: near.lng }, radius: 15000.0 } }
      })
    });
    const data = await res.json();
    if (data.error) throw new Error(`Places API (New): ${data.error.message}`);
    return (data.suggestions || [])
      .map(s => s.placePrediction)
      .filter(Boolean)
      .map(p => ({
        placeId: p.placeId,
        primaryText: p.structuredFormat?.mainText?.text || p.text?.text || '',
        secondaryText: p.structuredFormat?.secondaryText?.text || ''
      }))
      .filter(p => p.placeId && p.primaryText);
  }

  async function fetchFullPlaceDetails(placeId) {
    const cleanId = placeId.replace(/^places\//, '');
    const mask = [
      'id', 'displayName', 'primaryTypeDisplayName', 'formattedAddress', 'shortFormattedAddress',
      'location', 'types', 'rating', 'userRatingCount', 'priceLevel', 'nationalPhoneNumber',
      'internationalPhoneNumber', 'websiteUri', 'googleMapsUri', 'editorialSummary',
      'regularOpeningHours.openNow', 'regularOpeningHours.weekdayDescriptions', 'photos.name', 'reviews'
    ].join(',');
    const res = await fetch(`https://places.googleapis.com/v1/places/${cleanId}?languageCode=zh-HK`, {
      headers: { 'X-Goog-Api-Key': getApiKey(), 'X-Goog-FieldMask': mask }
    });
    const d = await res.json();
    if (d.error) throw new Error(`Places API (New): ${d.error.message}`);
    const title = d.displayName?.text || 'TARGET LOCATION';
    const type = mapGoogleTypesToBlip(d.types || [], title);
    const priceMap = {
      PRICE_LEVEL_FREE: '免費', PRICE_LEVEL_INEXPENSIVE: '$', PRICE_LEVEL_MODERATE: '$$',
      PRICE_LEVEL_EXPENSIVE: '$$$', PRICE_LEVEL_VERY_EXPENSIVE: '$$$$'
    };
    const blip = {
      id: `place_${cleanId}`,
      title,
      subtitle: d.shortFormattedAddress || d.formattedAddress || 'VICE SECTOR',
      position: { lat: d.location.latitude, lng: d.location.longitude },
      type,
      tab: defaultTabForType(type),
      rating: d.rating ?? null,
      isOpenNow: d.regularOpeningHours?.openNow ?? null,
      placeId: cleanId
    };
    const detail = {
      placeId: cleanId,
      primaryCategory: d.primaryTypeDisplayName?.text || null,
      formattedAddress: d.formattedAddress || blip.subtitle,
      phoneNumber: d.nationalPhoneNumber || d.internationalPhoneNumber || null,
      websiteUri: d.websiteUri || null,
      googleMapsUri: d.googleMapsUri || null,
      rating: d.rating ?? null,
      userRatingCount: d.userRatingCount ?? null,
      priceLevelLabel: priceMap[d.priceLevel] || null,
      editorialSummary: d.editorialSummary?.text || null,
      isOpenNow: d.regularOpeningHours?.openNow ?? null,
      weekdayHours: d.regularOpeningHours?.weekdayDescriptions || [],
      photoUrls: (d.photos || []).slice(0, 6).map(p =>
        `https://places.googleapis.com/v1/${p.name}/media?maxWidthPx=720&key=${encodeURIComponent(getApiKey())}`
      ),
      reviews: (d.reviews || []).slice(0, 5).map(r => ({
        authorName: r.authorAttribution?.displayName || 'Local Guide',
        rating: r.rating || 5,
        relativeTime: r.relativePublishTimeDescription || '',
        text: r.text?.text || r.originalText?.text || ''
      })).filter(r => r.text)
    };
    return { blip, detail };
  }

  async function fetchNearbyAndSinopec(center, radiusMeters = 1800) {
    const key = getApiKey();
    const mask = 'places.id,places.displayName,places.shortFormattedAddress,places.formattedAddress,places.location,places.types,places.rating,places.regularOpeningHours.openNow';

    const nearbyPromise = fetch('https://places.googleapis.com/v1/places:searchNearby', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': mask },
      body: JSON.stringify({
        includedTypes: [
          'gas_station', 'car_repair', 'hair_care', 'barber_shop', 'clothing_store', 'shopping_mall',
          'restaurant', 'bar', 'night_club', 'police', 'hospital', 'transit_station', 'subway_station',
          'lodging', 'park', 'tourist_attraction', 'hardware_store'
        ],
        maxResultCount: 20,
        languageCode: 'zh-HK',
        rankPreference: 'POPULARITY',
        locationRestriction: { circle: { center: { latitude: center.lat, longitude: center.lng }, radius: radiusMeters } }
      })
    }).then(r => r.json()).catch(() => ({ places: [] }));

    const sinopecPromise = fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': mask },
      body: JSON.stringify({
        textQuery: '中石化油站 Sinopec',
        includedType: 'gas_station',
        maxResultCount: 20,
        languageCode: 'zh-HK',
        locationBias: { circle: { center: { latitude: center.lat, longitude: center.lng }, radius: 12000.0 } }
      })
    }).then(r => r.json()).catch(() => ({ places: [] }));

    const [nData, sData] = await Promise.all([nearbyPromise, sinopecPromise]);
    const seen = new Set();
    const out = [];

    (sData.places || []).forEach(p => {
      const title = p.displayName?.text || '中石化油站';
      if (!p.location || !isSinopecName(title)) return;
      seen.add(p.id);
      out.push({
        id: `sinopec_${p.id}`,
        title,
        subtitle: p.shortFormattedAddress || p.formattedAddress || '中石化油站',
        position: { lat: p.location.latitude, lng: p.location.longitude },
        type: 'SINOPEC_STATION',
        tab: 'SINOPEC',
        rating: p.rating ?? null,
        isOpenNow: p.regularOpeningHours?.openNow ?? null,
        placeId: p.id
      });
    });

    (nData.places || []).forEach((p, idx) => {
      if (!p.location || seen.has(p.id)) return;
      seen.add(p.id);
      const title = p.displayName?.text || 'VENUE';
      const type = mapGoogleTypesToBlip(p.types || [], title);
      out.push({
        id: `nearby_${p.id}`,
        title,
        subtitle: p.shortFormattedAddress || p.formattedAddress || 'LEONIDA SECTOR',
        position: { lat: p.location.latitude, lng: p.location.longitude },
        type,
        tab: defaultTabForType(type),
        letterBadge: type === 'SIDE_ERRAND' ? '?' : (type === 'MAIN_STORY' ? 'V' : null),
        isNew: idx < 3,
        isTimeSensitive: (type === 'SIDE_ERRAND' || type === 'NIGHTLIFE_CLUB') && idx % 2 === 1,
        zoneRadiusMeters: (type === 'SIDE_ERRAND' && idx < 6) ? 140 : null,
        rating: p.rating ?? null,
        isOpenNow: p.regularOpeningHours?.openNow ?? null,
        placeId: p.id
      });
    });
    return out;
  }

  function toPlainLatLng(p) {
    if (!p) return null;
    const lat = typeof p.lat === 'function' ? Number(p.lat()) : Number(p.lat ?? p.latitude);
    const lng = typeof p.lng === 'function' ? Number(p.lng()) : Number(p.lng ?? p.longitude);
    if (!isFinite(lat) || !isFinite(lng)) return null;
    return { lat, lng };
  }

  function resolveTunnelTube(tunnel, origin, dest) {
    // Pick exact one-way tube by NS/EW travel direction (100% immune to diagonal trips & U-turns!)
    const useA = tunnel.mode === 'EW' ? (origin.lng <= dest.lng) : (origin.lat >= dest.lat);
    const pt = useA ? (tunnel.a || { lat: tunnel.lat, lng: tunnel.lng }) : (tunnel.b || { lat: tunnel.lat, lng: tunnel.lng });
    const heading = useA ? (tunnel.axis ?? 180) : (((tunnel.axis ?? 180) + 180) % 360);
    return { lat: pt.lat, lng: pt.lng, heading };
  }

  async function callRoutesApiV2(origin, dest, mode, settings, viaTunnel, useOptimalTraffic) {
    const body = {
      origin: { location: { latLng: { latitude: origin.lat, longitude: origin.lng } } },
      destination: { location: { latLng: { latitude: dest.lat, longitude: dest.lng } } },
      travelMode: mode,
      polylineQuality: 'HIGH_QUALITY',
      languageCode: settings.voiceLanguage === 'ENGLISH' ? 'en' : 'zh-HK',
      units: settings.distanceUnit === 'IMPERIAL' ? 'IMPERIAL' : 'METRIC'
    };
    if (viaTunnel && mode !== 'WALK') {
      const tube = resolveTunnelTube(viaTunnel, origin, dest);
      body.intermediates = [{
        via: true,
        location: {
          latLng: { latitude: tube.lat, longitude: tube.lng },
          heading: tube.heading
        }
      }];
    }
    if (mode !== 'WALK') {
      body.routingPreference = useOptimalTraffic ? 'TRAFFIC_AWARE_OPTIMAL' : 'TRAFFIC_AWARE';
      if (useOptimalTraffic) {
        body.extraComputations = ['TRAFFIC_ON_POLYLINE'];
      }
      body.routeModifiers = {
        avoidTolls: viaTunnel ? false : !!settings.avoidTolls,
        avoidHighways: !!settings.avoidHighways,
        avoidFerries: !!settings.avoidFerries
      };
    }

    const mask = [
      'routes.distanceMeters', 'routes.duration', 'routes.description',
      'routes.polyline.encodedPolyline', 'routes.travelAdvisory.speedReadingIntervals',
      'routes.legs.steps.distanceMeters', 'routes.legs.steps.staticDuration',
      'routes.legs.steps.startLocation', 'routes.legs.steps.endLocation',
      'routes.legs.steps.navigationInstruction'
    ].join(',');

    // Pass key & fields in query string (avoids custom X-Goog-* headers that can trip iOS WebClip CORS preflight!)
    const url = `https://routes.googleapis.com/directions/v2:computeRoutes?key=${encodeURIComponent(getApiKey())}&fields=${encodeURIComponent(mask)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const text = await res.text();
    let data = {};
    try { data = JSON.parse(text); } catch { throw new Error(`Routes HTTP ${res.status}`); }
    if (data.error) throw new Error(`Routes API: ${data.error.message || res.status}`);
    const r = data.routes?.[0];
    if (!r) throw new Error('Routes API 搵唔到可行路線');
    return r;
  }

  async function callMapsJsRoutesLibrary(origin, dest, destName, mode, settings, viaTunnel) {
    if (!window.google?.maps?.importLibrary) {
      throw new Error('Maps JS importLibrary 未就緒');
    }
    const { Route } = await google.maps.importLibrary('routes');
    if (!Route || typeof Route.computeRoutes !== 'function') {
      throw new Error('Route.computeRoutes 不可用');
    }
    const gmMode = mode === 'WALK' ? 'WALKING' : (mode === 'TWO_WHEELER' ? 'TWO_WHEELER' : 'DRIVING');
    const req = {
      origin: { lat: origin.lat, lng: origin.lng },
      destination: { lat: dest.lat, lng: dest.lng },
      travelMode: gmMode,
      fields: ['path', 'distanceMeters', 'durationMillis', 'legs', 'speedPaths']
    };
    if (viaTunnel && mode !== 'WALK') {
      const tube = resolveTunnelTube(viaTunnel, origin, dest);
      req.intermediates = [{ location: { lat: tube.lat, lng: tube.lng }, via: true }];
    }
    const { routes } = await Route.computeRoutes(req);
    const r = routes?.[0];
    if (!r) throw new Error('Maps JS Routes 搵唔到可行路線');

    const polylinePoints = (r.path || []).map(p => toPlainLatLng(p)).filter(Boolean);
    const totalDistanceMeters = Number(r.distanceMeters || 0);
    const totalDurationSeconds = Math.round(Number(r.durationMillis || 0) / 1000);
    const summary = 'VICE EXPRESSWAY';
    const steps = [];
    for (const leg of (r.legs || [])) {
      for (const st of (leg.steps || [])) {
        const instr = String(st.instructions || st.navigationInstruction?.instructions || '沿路線繼續前行').replace(/<[^>]+>/g, ' ').trim();
        const man = parseManeuver(st.maneuver || st.navigationInstruction?.maneuver || '', instr);
        steps.push({
          instructionText: instr,
          roadName: summary,
          distanceMeters: Number(st.distanceMeters || 0),
          maneuver: man,
          startLocation: toPlainLatLng(st.startLocation) || origin,
          endLocation: toPlainLatLng(st.endLocation) || dest,
          lanes: buildLanes(man)
        });
      }
    }
    steps.push({
      instructionText: `到達目的地：${destName}`,
      roadName: destName.toUpperCase(),
      distanceMeters: 0,
      maneuver: 'ARRIVE',
      startLocation: dest,
      endLocation: dest,
      lanes: [{ a: 'ARRIVE', r: true }]
    });
    return {
      destinationName: destName,
      destinationPosition: dest,
      travelMode: mode,
      viaTunnel,
      totalDistanceMeters,
      totalDurationSeconds,
      summaryRoad: (viaTunnel ? `${viaTunnel.short} · ${summary}` : summary).toUpperCase(),
      polylinePoints: polylinePoints.length >= 2 ? polylinePoints : [origin, dest],
      trafficSegments: [],
      steps
    };
  }

  function callJsDirectionsFallback(origin, dest, destName, mode, settings, viaTunnel) {
    return new Promise((resolve, reject) => {
      if (!window.google?.maps?.DirectionsService) {
        reject(new Error('Google Maps DirectionsService 未就緒'));
        return;
      }
      const svc = new google.maps.DirectionsService();
      const gmMode = mode === 'WALK' ? google.maps.TravelMode.WALKING : google.maps.TravelMode.DRIVING;
      const req = {
        origin: new google.maps.LatLng(origin.lat, origin.lng),
        destination: new google.maps.LatLng(dest.lat, dest.lng),
        travelMode: gmMode,
        avoidTolls: viaTunnel ? false : !!settings.avoidTolls,
        avoidHighways: !!settings.avoidHighways,
        avoidFerries: !!settings.avoidFerries
      };
      if (viaTunnel && mode !== 'WALK') {
        const tube = resolveTunnelTube(viaTunnel, origin, dest);
        req.waypoints = [{ location: new google.maps.LatLng(tube.lat, tube.lng), stopover: false }];
      }
      svc.route(req, (result, status) => {
        if (status !== 'OK' || !result?.routes?.[0]) {
          reject(new Error(`DirectionsService (${status})`));
          return;
        }
        const r = result.routes[0];
        const leg = r.legs?.[0];
        const polylinePoints = (r.overview_path || []).map(p => ({ lat: p.lat(), lng: p.lng() }));
        const totalDistanceMeters = leg?.distance?.value || 0;
        const totalDurationSeconds = leg?.duration?.value || 0;
        const summary = r.summary || 'VICE EXPRESSWAY';
        const steps = (leg?.steps || []).map(st => {
          const instr = String(st.instructions || '沿路線繼續前行').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          const man = parseManeuver(st.maneuver || '', instr);
          const roadMatch = instr.match(/(?:into|onto|toward|往|入|沿)\s*([^·,，。\n]+)/i);
          return {
            instructionText: instr,
            roadName: (roadMatch?.[1]?.trim() || summary).slice(0, 32).toUpperCase(),
            distanceMeters: st.distance?.value || 0,
            maneuver: man,
            startLocation: st.start_location ? { lat: st.start_location.lat(), lng: st.start_location.lng() } : origin,
            endLocation: st.end_location ? { lat: st.end_location.lat(), lng: st.end_location.lng() } : dest,
            lanes: buildLanes(man)
          };
        });
        steps.push({
          instructionText: `到達目的地：${destName}`,
          roadName: destName.toUpperCase(),
          distanceMeters: 0,
          maneuver: 'ARRIVE',
          startLocation: dest,
          endLocation: dest,
          lanes: [{ a: 'ARRIVE', r: true }]
        });
        resolve({
          destinationName: destName,
          destinationPosition: dest,
          travelMode: mode,
          viaTunnel,
          totalDistanceMeters,
          totalDurationSeconds,
          summaryRoad: (viaTunnel ? `${viaTunnel.short} · ${summary}` : summary).toUpperCase(),
          polylinePoints: polylinePoints.length >= 2 ? polylinePoints : [origin, dest],
          trafficSegments: [],
          steps
        });
      });
    });
  }

  async function fetchDirections(rawOrigin, rawDest, destName, settings, modeOverride = null, viaTunnel = null) {
    const origin = toPlainLatLng(rawOrigin);
    const dest = toPlainLatLng(rawDest);
    if (!origin || !dest) throw new Error('起點或目的地座標無效');
    const mode = modeOverride || settings.travelMode || 'DRIVE';
    let r = null;
    const errs = [];

    // Tier 1: Routes API v2 via query params (zero custom CORS headers!) with TRAFFIC_AWARE_OPTIMAL + TRAFFIC_ON_POLYLINE
    try {
      r = await callRoutesApiV2(origin, dest, mode, settings, viaTunnel, true);
    } catch (e1) {
      errs.push(`R1:${e1?.message || e1}`);
      // Tier 2: Retry Routes API v2 with TRAFFIC_AWARE (DRIVE fallback & drop via if needed)
      try {
        const retryMode = mode === 'TWO_WHEELER' ? 'DRIVE' : mode;
        r = await callRoutesApiV2(origin, dest, retryMode, settings, null, false);
      } catch (e2) {
        errs.push(`R2:${e2?.message || e2}`);
        // Tier 3: Official Google Maps JS SDK Route.computeRoutes (100% native SDK transport, zero CORS!)
        try {
          return await callMapsJsRoutesLibrary(origin, dest, destName, mode, settings, viaTunnel);
        } catch (e3) {
          errs.push(`R3:${e3?.message || e3}`);
          // Tier 4: Legacy Google Maps JS SDK DirectionsService fallback
          try {
            return await callJsDirectionsFallback(origin, dest, destName, mode, settings, viaTunnel);
          } catch (e4) {
            errs.push(`R4:${e4?.message || e4}`);
            throw new Error(`路線規劃失敗 [${errs.join(' | ')}]`);
          }
        }
      }
    }

    const totalDistanceMeters = r.distanceMeters || 0;
    const totalDurationSeconds = Math.round(parseFloat(String(r.duration || '0s').replace('s', '')) || 0);
    const summary = r.description || 'VICE EXPRESSWAY';
    const polylinePoints = r.polyline?.encodedPolyline ? decodePolyline(r.polyline.encodedPolyline) : [origin, dest];

    const trafficSegments = (r.travelAdvisory?.speedReadingIntervals || [])
      .map(iv => ({
        startIndex: Math.max(0, Math.min(iv.startPolylinePointIndex || 0, polylinePoints.length - 1)),
        endIndex: Math.max(0, Math.min(iv.endPolylinePointIndex || polylinePoints.length - 1, polylinePoints.length - 1)),
        level: iv.speed === 'TRAFFIC_JAM' ? 'TRAFFIC_JAM' : (iv.speed === 'SLOW' ? 'SLOW' : 'NORMAL')
      }))
      .filter(seg => seg.endIndex > seg.startIndex && seg.level !== 'NORMAL');

    const steps = [];
    for (const leg of (r.legs || [])) {
      for (const st of (leg.steps || [])) {
        const instr = st.navigationInstruction?.instructions || '沿路線繼續前行';
        const man = parseManeuver(st.navigationInstruction?.maneuver || '', instr);
        const roadMatch = instr.match(/(?:into|onto|toward|往|入|沿)\s*([^·,，。\n]+)/i);
        steps.push({
          instructionText: instr,
          roadName: (roadMatch?.[1]?.trim() || summary).slice(0, 32).toUpperCase(),
          distanceMeters: st.distanceMeters || 0,
          maneuver: man,
          startLocation: st.startLocation?.latLng ? { lat: st.startLocation.latLng.latitude, lng: st.startLocation.latLng.longitude } : origin,
          endLocation: st.endLocation?.latLng ? { lat: st.endLocation.latLng.latitude, lng: st.endLocation.latLng.longitude } : dest,
          lanes: buildLanes(man)
        });
      }
    }
    steps.push({
      instructionText: `到達目的地：${destName}`,
      roadName: destName.toUpperCase(),
      distanceMeters: 0,
      maneuver: 'ARRIVE',
      startLocation: dest,
      endLocation: dest,
      lanes: [{ a: 'ARRIVE', r: true }]
    });

    return {
      destinationName: destName,
      destinationPosition: dest,
      travelMode: mode,
      viaTunnel,
      totalDistanceMeters,
      totalDurationSeconds,
      summaryRoad: (viaTunnel ? `${viaTunnel.short} · ${summary}` : summary).toUpperCase(),
      polylinePoints,
      trafficSegments,
      steps
    };
  }

  async function reverseGeocode(pos) {
    try {
      const res = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${pos.lat},${pos.lng}&language=zh-HK&key=${encodeURIComponent(getApiKey())}`);
      const d = await res.json();
      if (d.status !== 'OK' || !d.results?.length) return { district: 'ACTIVE GPS SECTOR', address: `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}` };
      const first = d.results[0];
      let nb = '', loc = '';
      for (const c of (first.address_components || [])) {
        const ts = c.types || [];
        if (!nb && (ts.includes('neighborhood') || ts.includes('sublocality'))) nb = c.short_name;
        if (!loc && (ts.includes('locality') || ts.includes('administrative_area_level_1'))) loc = c.short_name;
      }
      const district = nb && loc && nb !== loc ? `${nb.toUpperCase()} // ${loc.toUpperCase()}` : (nb || loc || 'ACTIVE GPS SECTOR').toUpperCase();
      return { district, address: first.formatted_address || `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}` };
    } catch {
      return { district: 'ACTIVE GPS SECTOR', address: `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}` };
    }
  }

  async function fetchTrafficLightsAlongRoute(polyline) {
    if (!polyline || polyline.length < 2) return [];
    try {
      let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
      polyline.forEach(p => {
        if (p.lat < minLat) minLat = p.lat; if (p.lat > maxLat) maxLat = p.lat;
        if (p.lng < minLng) minLng = p.lng; if (p.lng > maxLng) maxLng = p.lng;
      });
      if ((maxLat - minLat) > 0.45 || (maxLng - minLng) > 0.45) return [];
      const pad = 0.0012;
      const q = `[out:json][timeout:10];node["highway"="traffic_signals"](${minLat - pad},${minLng - pad},${maxLat + pad},${maxLng + pad});out body;`;
      const res = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(q)
      });
      const json = await res.json();
      const stride = Math.max(1, Math.floor(polyline.length / 240));
      const matched = [];
      for (const el of (json.elements || [])) {
        if (typeof el.lat !== 'number' || typeof el.lon !== 'number') continue;
        const pos = { lat: el.lat, lng: el.lon };
        let bestDist = Infinity, bestIdx = -1;
        for (let i = 0; i < polyline.length; i += stride) {
          const d = distanceMeters(pos, polyline[i]);
          if (d < bestDist) { bestDist = d; bestIdx = i; }
        }
        if (bestDist <= 28 && bestIdx >= 0) matched.push({ id: `tl_${el.id}`, position: pos, polylineIndex: bestIdx });
      }
      matched.sort((a, b) => a.polylineIndex - b.polylineIndex);
      const deduped = [];
      for (const s of matched) {
        if (!deduped.some(x => distanceMeters(x.position, s.position) < 55)) deduped.push(s);
      }
      return deduped;
    } catch {
      return [];
    }
  }

  function findNearestHkCameras(anchor, routePolyline = null, maxCount = 8) {
    const all = (window.HK_CCTV_CAMERAS || []).map(c => ({
      key: c.k, region: c.r, description: c.d, position: { lat: c.a, lng: c.o }, imageUrl: c.u
    }));
    if (!all.length) return [];
    if (routePolyline && routePolyline.length >= 2) {
      const stride = Math.max(1, Math.floor(routePolyline.length / 36));
      const sampled = routePolyline.filter((_, i) => i % stride === 0);
      const onRoute = all.filter(cam => sampled.some(pt => distanceMeters(cam.position, pt) <= 450))
        .map(cam => ({ cam, d: distanceMeters(anchor, cam.position) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, maxCount)
        .map(x => x.cam);
      if (onRoute.length) return onRoute;
    }
    return all.map(cam => ({ cam, d: distanceMeters(anchor, cam.position) }))
      .filter(x => x.d <= 4500)
      .sort((a, b) => a.d - b.d)
      .slice(0, maxCount)
      .map(x => x.cam);
  }

  let lastSpokenKey = '';
  function speak(text, settings, key = null) {
    if (!settings.voiceEnabled || !('speechSynthesis' in window)) return;
    if (key && key === lastSpokenKey) return;
    if (key) lastSpokenKey = key;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = settings.voiceLanguage === 'ENGLISH' ? 'en-US' : 'zh-HK';
      u.rate = settings.voiceSpeed || 1.0;
      window.speechSynthesis.speak(u);
    } catch {}
  }

  return {
    DEFAULT_API_KEY,
    INDEX_TABS,
    HK_TUNNELS,
    HAZARD_META,
    MAP_STYLE_TACTICAL,
    MAP_STYLE_DUSK,
    getApiKey,
    defaultTabForType,
    distanceMeters,
    bearingDegrees,
    formatDistance,
    formatDuration,
    cardinal,
    detectSuggestedTunnels,
    searchAutocomplete,
    fetchFullPlaceDetails,
    fetchNearbyAndSinopec,
    fetchDirections,
    reverseGeocode,
    fetchTrafficLightsAlongRoute,
    findNearestHkCameras,
    speak,
    resetVoice: () => { lastSpokenKey = ''; try { window.speechSynthesis.cancel(); } catch {} }
  };
})();
