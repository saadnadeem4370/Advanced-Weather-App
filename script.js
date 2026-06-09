// ─── CONFIG ─────────────────────────────────────────────────────────────────
const API_KEY = 'bd5e378503939ddaee76f12ad7a97608'; // free OpenWeatherMap key
// Using Open-Meteo (free, no key needed) for forecast + hourly
// OpenWeatherMap for current conditions

let currentUnit = 'C';
let currentData = null;
let currentLat = null, currentLon = null;

// ─── WEATHER CODE → ICON + DESCRIPTION ─────────────────────────────────────
function wmoIcon(code, isDay = true) {
  const m = {
    0: [isDay?'☀️':'🌙','Clear sky'], 1: [isDay?'🌤':'🌙','Mostly clear'],
    2: ['⛅','Partly cloudy'], 3: ['☁️','Overcast'],
    45: ['🌫','Foggy'], 48: ['🌫','Icy fog'],
    51: ['🌦','Light drizzle'], 53: ['🌧','Drizzle'], 55: ['🌧','Heavy drizzle'],
    61: ['🌦','Light rain'], 63: ['🌧','Rain'], 65: ['🌧','Heavy rain'],
    71: ['🌨','Light snow'], 73: ['❄️','Snow'], 75: ['❄️','Heavy snow'],
    80: ['🌦','Rain showers'], 81: ['🌧','Heavy showers'], 82: ['⛈','Violent showers'],
    95: ['⛈','Thunderstorm'], 96: ['⛈','Thunderstorm + hail'], 99: ['⛈','Severe thunderstorm'],
  };
  return m[code] || ['🌡','Unknown'];
}

function windDegToDir(deg) {
  const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
  return dirs[Math.round(deg / 22.5) % 16];
}

function uvDescription(uv) {
  if (uv < 3) return ['Low','#22c55e'];
  if (uv < 6) return ['Moderate','#eab308'];
  if (uv < 8) return ['High','#f97316'];
  if (uv < 11) return ['Very High','#ef4444'];
  return ['Extreme','#7c3aed'];
}

function toF(c) { return (c * 9/5 + 32).toFixed(0); }
function dispTemp(c) {
  if (currentUnit === 'F') return Math.round(c * 9/5 + 32);
  return Math.round(c);
}

// ─── THEME ───────────────────────────────────────────────────────────────────
function applyTheme(code, isDay) {
  const themes = {
    clear_day: 'theme-clear-day', clear_night: 'theme-clear-night',
    cloudy: 'theme-cloudy', rain: 'theme-rain', storm: 'theme-storm', snow: 'theme-snow',
  };
  let key = 'clear_day';
  if (!isDay) key = 'clear_night';
  if ([2,3,45,48].includes(code)) key = 'cloudy';
  if ([51,53,55,61,63,65,80,81,82].includes(code)) key = 'rain';
  if ([95,96,99].includes(code)) key = 'storm';
  if ([71,73,75,77,85,86].includes(code)) key = 'snow';
  const body = document.body;
  Object.values(themes).forEach(t => body.classList.remove(t));
  body.classList.add(themes[key]);
}

// ─── RAIN/SNOW PARTICLES ─────────────────────────────────────────────────────
function spawnRain() {
  const c = document.getElementById('rain-container');
  c.innerHTML = '';
  for (let i = 0; i < 80; i++) {
    const d = document.createElement('div');
    d.className = 'raindrop';
    d.style.left = Math.random() * 100 + 'vw';
    d.style.animationDuration = (0.6 + Math.random() * 0.8) + 's';
    d.style.animationDelay = (-Math.random() * 2) + 's';
    d.style.opacity = 0.3 + Math.random() * 0.4;
    c.appendChild(d);
  }
}
function spawnSnow() {
  const c = document.getElementById('snow-container');
  c.innerHTML = '';
  for (let i = 0; i < 60; i++) {
    const d = document.createElement('div');
    d.className = 'snowflake';
    d.style.left = Math.random() * 100 + 'vw';
    d.style.width = d.style.height = (3 + Math.random() * 5) + 'px';
    d.style.animationDuration = (4 + Math.random() * 6) + 's';
    d.style.animationDelay = (-Math.random() * 8) + 's';
    c.appendChild(d);
  }
}

// ─── TIME ─────────────────────────────────────────────────────────────────────
function formatTime(isoStr) {
  const d = new Date(isoStr);
  return d.toLocaleTimeString('en-US', {hour:'2-digit', minute:'2-digit', hour12:true});
}
function formatDay(isoDate, idx) {
  if (idx === 0) return 'Today';
  if (idx === 1) return 'Tomorrow';
  return new Date(isoDate).toLocaleDateString('en-US', {weekday:'short'});
}
function updateClock(tz) {
  const now = new Date(new Date().toLocaleString('en-US', {timeZone: tz || 'UTC'}));
  const s = now.toLocaleString('en-US', {weekday:'short', month:'short', day:'numeric', hour:'2-digit', minute:'2-digit', hour12:true});
  document.getElementById('local-time').textContent = s;
}

// ─── FETCH & RENDER ───────────────────────────────────────────────────────────
async function loadWeather(lat, lon, cityLabel = null) {
  showLoading(true);
  hideError();

  try {
    // Geocode reverse for city name if not provided
    let cityName = cityLabel, countryName = '';

    if (!cityName) {
      const geoRes = await fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`,
        { headers: { 'Accept-Language': 'en' } }
      );
      const geo = await geoRes.json();
      cityName = geo.address.city || geo.address.town || geo.address.village || geo.address.county || 'Unknown';
      countryName = geo.address.country_code?.toUpperCase() || '';
    }

    // Open-Meteo API (free, no key)
    const meteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
      + `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,`
      + `cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility`
      + `&hourly=temperature_2m,weather_code,precipitation_probability,is_day`
      + `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max`
      + `&timezone=auto&forecast_days=7`;

    const meteoRes = await fetch(meteoUrl);
    if (!meteoRes.ok) throw new Error('Meteo fetch failed');
    const d = await meteoRes.json();

    currentLat = lat; currentLon = lon;
    currentData = d;

    renderAll(d, cityName, countryName);
    applyTheme(d.current.weather_code, d.current.is_day === 1);

    const isRain = [51,53,55,61,63,65,80,81,82,95,96,99].includes(d.current.weather_code);
    const isSnow = [71,73,75].includes(d.current.weather_code);
    if (isRain) spawnRain();
    if (isSnow) spawnSnow();

    updateClock(d.timezone);
    setInterval(() => updateClock(d.timezone), 30000);

  } catch (err) {
    showError('Unable to load weather data. Check your connection.');
    console.error(err);
  }
  showLoading(false);
}

function renderAll(d, cityName, countryName) {
  const c = d.current;
  const isDay = c.is_day === 1;
  const [icon, desc] = wmoIcon(c.weather_code, isDay);

  // Hero
  document.getElementById('city-name').textContent = cityName;
  document.getElementById('country-name').textContent = countryName;
  document.getElementById('temp-main').textContent = dispTemp(c.temperature_2m);
  document.getElementById('temp-unit').textContent = '°' + currentUnit;
  document.getElementById('weather-desc').textContent = desc;
  document.getElementById('feels-like').textContent = `Feels like ${dispTemp(c.apparent_temperature)}°`;
  document.getElementById('main-icon').textContent = icon;

  // Quick stats
  document.getElementById('stat-humidity').textContent = c.relative_humidity_2m + '%';
  document.getElementById('stat-humidity-sub').textContent = c.relative_humidity_2m > 70 ? 'High' : c.relative_humidity_2m > 40 ? 'Comfortable' : 'Dry';
  document.getElementById('stat-wind').textContent = Math.round(c.wind_speed_10m) + ' km/h';
  document.getElementById('stat-wind-dir').textContent = windDegToDir(c.wind_direction_10m);
  const vis = c.visibility !== null ? (c.visibility / 1000).toFixed(1) : '—';
  document.getElementById('stat-vis').textContent = vis;
  document.getElementById('stat-pressure').textContent = Math.round(c.pressure_msl);
  document.getElementById('stat-precip').textContent = (d.daily.precipitation_probability_max[0] || 0) + '%';
  document.getElementById('stat-cloud').textContent = c.cloud_cover + '%';

  // Hourly
  renderHourly(d.hourly, d.timezone);

  // 7-day
  renderForecast(d.daily);

  // UV
  const uv = d.daily.uv_index_max[0] || 0;
  const [uvL, uvC] = uvDescription(uv);
  document.getElementById('uv-value').textContent = uv.toFixed(1);
  document.getElementById('uv-value').style.color = uvC;
  document.getElementById('uv-label').textContent = uvL;
  document.getElementById('uv-marker').style.left = Math.min(uv / 12 * 100, 100) + '%';

  // Sunrise/sunset
  const sr = d.daily.sunrise[0];
  const ss = d.daily.sunset[0];
  document.getElementById('sunrise-time').textContent = formatTime(sr);
  document.getElementById('sunset-time').textContent = formatTime(ss);
  const srD = new Date(sr), ssD = new Date(ss);
  const dayLen = ((ssD - srD) / 3600000).toFixed(1);
  document.getElementById('day-length').textContent = `${dayLen}h of daylight`;
  animateSunArc(srD, ssD);

  // Wind compass
  document.getElementById('wind-speed-big').textContent = Math.round(c.wind_speed_10m);
  document.getElementById('wind-dir-label').textContent = windDegToDir(c.wind_direction_10m) + ' wind';
  document.getElementById('wind-gust').textContent = `Gusts: ${Math.round(c.wind_gusts_10m)} km/h`;
  const arrow = document.getElementById('compass-arrow');
  arrow.style.transform = `translate(-50%, -100%) rotate(${c.wind_direction_10m}deg)`;

  // Visibility card
  const visKm = c.visibility !== null ? c.visibility / 1000 : 0;
  document.getElementById('vis-val').textContent = visKm.toFixed(1);
  document.getElementById('vis-label').textContent = visKm > 10 ? 'Excellent' : visKm > 5 ? 'Good' : visKm > 2 ? 'Moderate' : 'Poor';
  document.getElementById('vis-bar').style.width = Math.min(visKm / 20 * 100, 100) + '%';
}

function renderHourly(hourly, tz) {
  const wrap = document.getElementById('hourly-scroll');
  wrap.innerHTML = '';
  const now = new Date();
  let shown = 0;
  for (let i = 0; i < hourly.time.length && shown < 24; i++) {
    const t = new Date(hourly.time[i]);
    if (t < now - 3600000) continue;
    const isCur = shown === 0;
    const [icon] = wmoIcon(hourly.weather_code[i], hourly.is_day[i]);
    const card = document.createElement('div');
    card.className = 'hour-card' + (isCur ? ' current' : '');
    const h = t.toLocaleTimeString('en-US', {hour:'2-digit', minute:'2-digit', hour12:true, timeZone: tz || undefined});
    const rain = hourly.precipitation_probability[i] || 0;
    card.innerHTML = `
      <div class="hour-time">${isCur ? 'Now' : h}</div>
      <div class="hour-icon">${icon}</div>
      <div class="hour-temp">${dispTemp(hourly.temperature_2m[i])}°</div>
      ${rain > 20 ? `<div class="hour-rain">💧${rain}%</div>` : ''}
    `;
    wrap.appendChild(card);
    shown++;
  }
}

function renderForecast(daily) {
  const wrap = document.getElementById('forecast-rows');
  wrap.innerHTML = '';
  const allMaxes = daily.temperature_2m_max;
  const globalMax = Math.max(...allMaxes);
  const globalMin = Math.min(...daily.temperature_2m_min);
  for (let i = 0; i < daily.time.length; i++) {
    const [icon] = wmoIcon(daily.weather_code[i], true);
    const hi = dispTemp(daily.temperature_2m_max[i]);
    const lo = dispTemp(daily.temperature_2m_min[i]);
    const barLeft = ((dispTemp(daily.temperature_2m_min[i]) - dispTemp(globalMin)) / (dispTemp(globalMax) - dispTemp(globalMin))) * 100;
    const barWidth = ((dispTemp(daily.temperature_2m_max[i]) - dispTemp(daily.temperature_2m_min[i])) / (dispTemp(globalMax) - dispTemp(globalMin))) * 100;
    const row = document.createElement('div');
    row.className = 'forecast-row';
    row.innerHTML = `
      <div class="fc-day">${formatDay(daily.time[i], i)}</div>
      <div class="fc-icon">${icon}</div>
      <div class="fc-bar-wrap">
        <div class="fc-bar-bg">
          <div class="fc-bar-fill" style="margin-left:${barLeft}%; width:${Math.max(barWidth,8)}%"></div>
        </div>
      </div>
      <div class="fc-lo">${lo}°</div>
      <div class="fc-hi">${hi}°</div>
    `;
    wrap.appendChild(row);
  }
}

function animateSunArc(sr, ss) {
  const now = new Date();
  const total = ss - sr;
  const elapsed = now - sr;
  const pct = Math.max(0, Math.min(1, elapsed / total));
  const pathLen = 300;
  const offset = pathLen * (1 - pct);
  const el = document.getElementById('sun-path-filled');
  const dot = document.getElementById('sun-dot');
  if (el) {
    el.style.strokeDashoffset = offset;
    // Move sun dot along path
    const cx = 10 + pct * 180;
    const t = pct;
    const cy = 70 + ((-10 - 70) * 4 * t * (1 - t)); // quadratic bezier approximation
    dot.setAttribute('cx', cx);
    dot.setAttribute('cy', Math.round(cy));
  }
}

// ─── UNIT TOGGLE ──────────────────────────────────────────────────────────────
function setUnit(u) {
  currentUnit = u;
  document.getElementById('btn-c').classList.toggle('active', u === 'C');
  document.getElementById('btn-f').classList.toggle('active', u === 'F');
  if (currentData) renderAll(currentData,
    document.getElementById('city-name').textContent,
    document.getElementById('country-name').textContent);
}

// ─── SEARCH ───────────────────────────────────────────────────────────────────
async function doSearch() {
  const q = document.getElementById('search-input').value.trim();
  if (!q) return;
  showLoading(true);
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1&addressdetails=1`,
      { headers: { 'Accept-Language': 'en' } });
    const data = await res.json();
    if (!data.length) { showError(`"${q}" not found. Try a different city name.`); showLoading(false); return; }
    const { lat, lon, address } = data[0];
    const city = address.city || address.town || address.village || address.county || q;
    const country = address.country_code?.toUpperCase() || '';
    document.getElementById('search-input').value = '';
    await loadWeather(parseFloat(lat), parseFloat(lon), city + (country ? '' : ''));
    document.getElementById('country-name').textContent = country;
  } catch (e) {
    showError('Search failed. Please try again.');
    showLoading(false);
  }
}

// ─── GEO LOCATE ──────────────────────────────────────────────────────────────
function geoLocate() {
  if (!navigator.geolocation) { showError('Geolocation not supported by your browser.'); return; }
  showLoading(true);
  navigator.geolocation.getCurrentPosition(
    pos => loadWeather(pos.coords.latitude, pos.coords.longitude),
    err => {
      showLoading(false);
      showError('Location access denied. Search for a city instead.');
    }
  );
}

// ─── UI HELPERS ───────────────────────────────────────────────────────────────
function showLoading(v) {
  document.getElementById('loading').classList.toggle('hidden', !v);
}
function showError(msg) {
  const el = document.getElementById('error-card');
  document.getElementById('error-text').textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 5000);
}
function hideError() {
  document.getElementById('error-card').classList.remove('show');
}

// ─── KEYBOARD ─────────────────────────────────────────────────────────────────
document.getElementById('search-input').addEventListener('keydown', e => {
  if (e.key === 'Enter') doSearch();
});

// ─── INIT ─────────────────────────────────────────────────────────────────────
(function init() {
  // Try geolocation first, fall back to London
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      pos => loadWeather(pos.coords.latitude, pos.coords.longitude),
      () => loadWeather(51.5074, -0.1278, 'London')
    );
  } else {
    loadWeather(51.5074, -0.1278, 'London');
  }
})();