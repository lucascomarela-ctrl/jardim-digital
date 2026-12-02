// Clima e localização — Open-Meteo (gratuito, sem chave) + geolocalização do navegador
JD.clima = {
  async localAtual() {
    return new Promise((ok, erro) => {
      if (!navigator.geolocation) return erro(new Error("Geolocalização indisponível"));
      navigator.geolocation.getCurrentPosition(
        (p) => ok({ lat: +p.coords.latitude.toFixed(4), lon: +p.coords.longitude.toFixed(4) }),
        (e) => erro(e), { timeout: 10000, maximumAge: 3600000 });
    });
  },

  async buscarCidade(nome) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(nome)}&count=5&language=pt&format=json`;
    const d = await (await fetch(url)).json();
    return (d.results || []).map((r) => ({ lat: r.latitude, lon: r.longitude, cidade: `${r.name}${r.admin1 ? " - " + r.admin1 : ""}` }));
  },

  async nomeDoLocal(lat, lon) {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&zoom=10&lat=${lat}&lon=${lon}&accept-language=pt-BR`;
      const d = await (await fetch(url)).json();
      const a = d.address || {};
      return [a.city || a.town || a.village || a.municipality, a.state].filter(Boolean).join(" - ") || "Meu local";
    } catch { return "Meu local"; }
  },

  // Previsão de 7 dias com ET0 (evapotranspiração), chuva, temperatura e UV. Cache de 1 h.
  async previsao(local) {
    if (!local) return null;
    const chave = `clima:${local.lat},${local.lon}`;
    const cache = JSON.parse(localStorage.getItem(chave) || "null");
    if (cache && Date.now() - cache.t < 3600000) return cache.d;
    const p = new URLSearchParams({
      latitude: local.lat, longitude: local.lon, timezone: "auto", forecast_days: 7,
      current: "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,is_day",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,et0_fao_evapotranspiration,uv_index_max,sunrise,sunset",
    });
    try {
      const d = await (await fetch(`https://api.open-meteo.com/v1/forecast?${p}`)).json();
      localStorage.setItem(chave, JSON.stringify({ t: Date.now(), d }));
      return d;
    } catch {
      return cache ? cache.d : null; // offline: usa o último
    }
  },

  // Resumo usado pelo motor de rega
  resumo(d) {
    if (!d || !d.daily) return { et0: 4, chuva3d: 0, tMax: 28, tMin: 18, umidade: 60, ok: false };
    const dd = d.daily, n = 3;
    const media = (a) => a.slice(0, n).reduce((s, x) => s + (x || 0), 0) / n;
    return {
      ok: true, et0: media(dd.et0_fao_evapotranspiration), chuva3d: dd.precipitation_sum.slice(0, n).reduce((s, x) => s + (x || 0), 0),
      chuvaHoje: dd.precipitation_sum[0] || 0, tMax: Math.max(...dd.temperature_2m_max.slice(0, n)), tMin: Math.min(...dd.temperature_2m_min.slice(0, n)),
      umidade: d.current?.relative_humidity_2m ?? 60, uv: dd.uv_index_max[0],
    };
  },

  icone(code) {
    if (code === 0) return "☀️"; if (code <= 2) return "🌤️"; if (code === 3) return "☁️";
    if (code <= 48) return "🌫️"; if (code <= 67) return "🌧️"; if (code <= 77) return "🌨️";
    if (code <= 82) return "🌦️"; return "⛈️";
  },
};
