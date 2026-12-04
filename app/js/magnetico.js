// Declinação magnética (diferença entre o norte da bússola e o norte verdadeiro).
// A bússola do celular aponta para o norte magnético; para calcular sol precisamos do norte verdadeiro.
// Modelo WMM2025 (NOAA/BGS, domínio público), válido de 2025 a 2030. Coeficientes copiados da
// tabela oficial (via pacote "geomagnetism", Apache-2.0). Índice do coeficiente (n, m) = n(n+1)/2 + m.
JD.magnetico = (() => {
  const EPOCA = 2025, N = 12, A_REF = 6371.2;
  const G = [0,-29351.8,-1410.8,-2556.6,2951.1,1649.3,1361,-2404.1,1243.8,453.6,895,799.5,55.7,-281.1,12.1,-233.2,368.9,187.2,-138.7,-142,20.9,64.4,63.8,76.9,-115.7,-40.9,14.9,-60.7,79.5,-77,-8.8,59.3,15.8,2.5,-11.1,14.2,23.2,10.8,-17.5,2,-21.7,16.9,15,-16.8,0.9,4.6,7.8,3,-0.2,-2.5,-13.1,2.4,8.6,-8.7,-12.9,-1.3,-6.4,0.2,2,-1,-0.6,-0.9,1.5,0.9,-2.7,-3.9,2.9,-1.5,-2.5,2.4,-0.6,-0.1,-0.6,-0.1,1.1,-1,-0.2,2.6,-2,-0.2,0.3,1.2,-1.3,0.6,0.6,0.5,-0.1,-0.4,-0.2,-1.3,-0.7];
  const H = [0,0,4545.4,0,-3133.6,-815.1,0,-56.6,237.5,-549.5,0,278.6,-133.9,212,-375.6,0,45.4,220.2,-122.9,43,106.1,0,-18.4,16.8,48.8,-59.8,10.9,72.7,0,-48.9,-14.4,-1,23.4,-7.4,-25.1,-2.3,0,7.1,-12.6,11.4,-9.7,12.7,0.7,-5.2,3.9,0,-24.8,12.2,8.3,-3.3,-5.2,7.2,-0.6,0.8,10,0,3.3,0,2.4,5.3,-9.1,0.4,-4.2,-3.8,0.9,-9.1,0,0,2.9,-0.6,0.2,0.5,-0.3,-1.2,-1.7,-2.9,-1.8,-2.3,0,-1.3,0.7,1,-1.4,0,0.6,-0.1,0.8,0.1,-1,0.1,0.2];
  const GV = [0,12,9.7,-11.6,-5.2,-8,-1.3,-4.2,0.4,-15.6,-1.6,-2.4,-6,5.6,-7,0.6,1.4,0,0.6,2.2,0.9,-0.2,-0.4,0.9,1.2,-0.9,0.3,0.9,0,-0.1,-0.1,0.5,-0.1,-0.8,-0.8,0.8,-0.1,0.2,0,0.5,-0.1,0.3,0.2,0,0.2,0,-0.1,0.1,0.3,-0.3,0,0.3,-0.1,0.1,-0.1,0.1,0,0.1,0.1,0,-0.3,0,-0.1,-0.1,0,0,0,0,0,0,0,-0.1,0,0,-0.1,-0.1,-0.1,-0.1,0,0,0,0,0,0,0.1,0,0,0,-0.1,0,-0.1];
  const HV = [0,0,-21.5,0,-27.7,-12.1,0,4,-0.3,-4.1,0,-1.1,4.1,1.6,-4.4,0,-0.5,2.2,0.4,1.7,1.9,0,0.3,-1.6,-0.4,0.9,0.7,0.9,0,0.6,0.5,-0.8,0,-1,0.6,-0.2,0,-0.2,0.5,-0.4,0.4,-0.5,-0.6,0.3,0.2,0,-0.3,0.3,-0.3,0.3,0.2,-0.1,-0.2,0.4,0.1,0,0,0,-0.2,0.1,-0.1,0.1,0,-0.1,0.2,0,0,0,0.1,0,0.1,0,0,0.1,0,0,0,0,0,0,0,-0.1,0.1,0,0,0,0,0,0,0,-0.1];

  function anoDecimal(d) {
    const ini = Date.UTC(d.getUTCFullYear(), 0, 1), fim = Date.UTC(d.getUTCFullYear() + 1, 0, 1);
    return d.getUTCFullYear() + (d.getTime() - ini) / (fim - ini);
  }

  // Devolve a declinação em graus (positiva = norte magnético a leste do verdadeiro)
  function declinacao(lat, lon, data = new Date()) {
    const r = Math.PI / 180, dt = anoDecimal(data) - EPOCA;
    // Coordenada geodésica (WGS84) → geocêntrica, ao nível do mar
    const a = 6378.137, f = 1 / 298.257223563, e2 = f * (2 - f);
    const sf = Math.sin(lat * r), cf = Math.cos(lat * r);
    const rc = a / Math.sqrt(1 - e2 * sf * sf);
    const p = rc * cf, z = rc * (1 - e2) * sf;
    const raio = Math.hypot(p, z), latGc = Math.asin(z / raio);
    const cosT = Math.sin(latGc), senT = Math.max(Math.cos(latGc), 1e-9); // θ = colatitude
    const lam = lon * r;

    // Polinômios de Legendre semi-normalizados de Schmidt e derivadas em θ
    const P = [], dP = [], idx = (n, m) => (n * (n + 1)) / 2 + m;
    P[0] = 1; dP[0] = 0;
    for (let n = 1; n <= N; n++) {
      for (let m = 0; m <= n; m++) {
        const k = idx(n, m);
        if (n === m) {
          const q = n === 1 ? 1 : Math.sqrt((2 * n - 1) / (2 * n)), pa = P[idx(n - 1, n - 1)], da = dP[idx(n - 1, n - 1)];
          P[k] = q * senT * pa; dP[k] = q * (cosT * pa + senT * da);
        } else {
          const p1 = P[idx(n - 1, m)], d1 = dP[idx(n - 1, m)];
          const p2 = n - 2 >= m ? P[idx(n - 2, m)] : 0, d2 = n - 2 >= m ? dP[idx(n - 2, m)] : 0;
          const c2 = Math.sqrt((n - 1) * (n - 1) - m * m), div = Math.sqrt(n * n - m * m);
          P[k] = ((2 * n - 1) * cosT * p1 - c2 * p2) / div;
          dP[k] = ((2 * n - 1) * (cosT * d1 - senT * p1) - c2 * d2) / div;
        }
      }
    }

    let X = 0, Y = 0, Z = 0;
    for (let n = 1; n <= N; n++) {
      const fr = Math.pow(A_REF / raio, n + 2);
      for (let m = 0; m <= n; m++) {
        const k = idx(n, m), g = G[k] + dt * GV[k], h = H[k] + dt * HV[k];
        const cm = Math.cos(m * lam), sm = Math.sin(m * lam);
        X += fr * (g * cm + h * sm) * dP[k];
        Y += fr * m * (g * sm - h * cm) * P[k] / senT;
        Z -= fr * (n + 1) * (g * cm + h * sm) * P[k];
      }
    }
    // Volta do referencial geocêntrico para o geodésico
    const psi = latGc - lat * r;
    const Xg = X * Math.cos(psi) - Z * Math.sin(psi);
    return Math.atan2(Y, Xg) / r;
  }

  return { declinacao };
})();
