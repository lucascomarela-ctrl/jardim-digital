// Miniaturas das fotos para a lista de plantas e as galerias. As fotos guardadas têm até 1024 px e pesam
// de 150 a 300 KB cada; mostrar dezenas delas em quadradinhos de 56 px obriga o iPhone a decodificar tudo em
// tamanho cheio (dezenas de MB de memória), o que deixa a rolagem e a abertura das janelas pesadas.
// Aqui cada foto ganha uma cópia de 300 px (nítida na galeria de 3 colunas do iPhone), feita em segundo plano, guardada no "kv" do aparelho
// (chave "mini:<assinatura>", não vai para o servidor) e lembrada em memória.
JD.mini = (() => {
  const LADO = 300, PREFIXO = "mini:";
  const prontas = new Map(); // assinatura -> data URL pequena
  const fila = []; const naFila = new Set();
  let carregou = null, rodando = false;

  // Assinatura barata de uma data URL: tamanho + amostra de caracteres espalhados (não percorre a string toda)
  function chave(src) {
    if (!src || src.length < 20000) return null; // já é pequena (ou não é foto): usa como está
    let h = 0;
    for (let i = 23; i < src.length; i += Math.max(1, (src.length / 96) | 0)) h = (h * 31 + src.charCodeAt(i)) | 0;
    for (let i = src.length - 64; i < src.length; i++) h = (h * 31 + src.charCodeAt(i)) | 0;
    return src.length.toString(36) + "_" + (h >>> 0).toString(36);
  }

  function carregar() {
    if (!carregou) carregou = JD.db.todos("kv").then((l) => {
      for (const o of l) if (String(o.id).startsWith(PREFIXO)) prontas.set(o.id.slice(PREFIXO.length), o.valor);
    }).catch(() => {});
    return carregou;
  }

  async function reduzir(src) {
    const blob = await (await fetch(src)).blob();
    let bmp;
    try { bmp = await createImageBitmap(blob); } catch { bmp = null; }
    const img = bmp || await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = src; });
    const k = Math.min(1, LADO / Math.min(img.width, img.height)); // o lado menor fica com 300 px (recorte quadrado na tela)
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    bmp?.close?.();
    return c.toDataURL("image/jpeg", 0.75);
  }

  const ocioso = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 400 }) : setTimeout(fn, 30));

  async function processar() {
    if (rodando) return; rodando = true;
    await carregar();
    while (fila.length) {
      const { k, src } = fila.shift(); naFila.delete(k);
      if (prontas.has(k)) { trocar(k); continue; }
      await new Promise((ok) => ocioso(ok));
      try {
        const peq = await reduzir(src);
        prontas.set(k, peq); trocar(k);
        JD.db.salvarBruto("kv", { id: PREFIXO + k, valor: peq }).catch(() => {});
      } catch { /* foto ilegível: fica a original */ }
    }
    rodando = false;
  }

  // Troca na tela as imagens que ainda mostram a foto grande
  function trocar(k) {
    const peq = prontas.get(k);
    if (peq) document.querySelectorAll(`img[data-mini="${k}"]`).forEach((im) => { im.src = peq; im.removeAttribute("data-mini"); });
  }

  return {
    LADO,
    carregar,
    // Atributos para uma <img>: miniatura pronta, ou a foto original (decodificada sem travar) até a miniatura ficar pronta
    attrs(src) {
      const k = chave(src);
      if (!k) return `src="${src}" decoding="async"`;
      const peq = prontas.get(k);
      if (peq) return `src="${peq}" decoding="async"`;
      if (!naFila.has(k)) { naFila.add(k); fila.push({ k, src }); setTimeout(processar, 0); }
      return `src="${src}" decoding="async" loading="lazy" data-mini="${k}"`;
    },
    // Prepara em segundo plano as miniaturas de uma lista de fotos (data URLs) e apaga as que sobraram
    async preparar(srcs) {
      await carregar();
      const usadas = new Set();
      for (const s of srcs) { const k = chave(s); if (!k) continue; usadas.add(k); if (!prontas.has(k) && !naFila.has(k)) { naFila.add(k); fila.push({ k, src: s }); } }
      processar();
      for (const k of [...prontas.keys()]) if (!usadas.has(k)) { prontas.delete(k); JD.db.apagarBruto("kv", PREFIXO + k).catch(() => {}); }
    },
  };
})();
