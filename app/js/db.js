// Armazenamento local no aparelho (IndexedDB). Ao mudar estrutura, subir DB_VERSAO.
JD.db = (() => {
  const NOME = "jardim-digital";
  const DB_VERSAO = 1;
  const STORES = ["ambientes", "plantas", "eventos", "adubos", "cacheFichas", "kv"];
  let conexao;

  // O Safari do iPhone derruba a conexão quando o app vai para segundo plano (abrir a câmera já basta).
  // Por isso a conexão é descartada ao fechar e cada transação tenta reabrir uma vez antes de desistir.
  function abrir() {
    if (conexao) return conexao;
    conexao = new Promise((ok, erro) => {
      const req = indexedDB.open(NOME, DB_VERSAO);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: "id" });
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => { conexao = null; };
        db.onversionchange = () => { db.close(); conexao = null; };
        ok(db);
      };
      req.onerror = () => { conexao = null; erro(req.error); };
      req.onblocked = () => { conexao = null; erro(new Error("Banco local ocupado em outra aba. Feche as outras abas do app.")); };
    });
    return conexao;
  }

  function tx1(db, store, modo, fn) {
    return new Promise((ok, erro) => {
      const t = db.transaction(store, modo); // lança InvalidStateError se a conexão caiu
      const r = fn(t.objectStore(store));
      t.oncomplete = () => ok(r && "result" in r ? r.result : undefined);
      t.onerror = () => erro(t.error);
      t.onabort = () => erro(t.error || new Error("Gravação cancelada pelo navegador"));
    });
  }

  async function tx(store, modo, fn) {
    try {
      return await tx1(await abrir(), store, modo, fn);
    } catch (e) {
      if (e && e.name === "QuotaExceededError") throw new Error("Sem espaço no aparelho para guardar os dados.");
      // Conexão perdida: reabre e tenta mais uma vez
      try { (await conexao)?.close(); } catch {}
      conexao = null;
      return tx1(await abrir(), store, modo, fn);
    }
  }

  // Registros que vão para o servidor (ver js/sync.js). No "kv" só o perfil.
  const SINC = ["ambientes", "plantas", "eventos", "adubos"];
  const sincroniza = (store, id) => SINC.includes(store) || (store === "kv" && id === "perfil");

  async function marcarApagado(store, id) {
    const r = await tx("kv", "readonly", (s) => s.get("sync:apagados"));
    const lista = (r && r.valor) || [];
    lista.push({ store, id, t: Date.now() });
    await tx("kv", "readwrite", (s) => s.put({ id: "sync:apagados", valor: lista }));
  }
  const avisarSync = () => JD.sync && JD.sync.agendar();

  return {
    STORES_SINC: SINC,
    todos: (store) => tx(store, "readonly", (s) => s.getAll()),
    pegar: (store, id) => tx(store, "readonly", (s) => s.get(id)),
    // Salvar normal: carimba a hora da mudança (_t) para a sincronização saber o que é mais novo
    async salvar(store, obj) {
      if (sincroniza(store, obj.id)) obj._t = Date.now();
      await tx(store, "readwrite", (s) => s.put(obj));
      if (sincroniza(store, obj.id)) avisarSync();
      return obj;
    },
    async apagar(store, id) {
      await tx(store, "readwrite", (s) => s.delete(id));
      if (sincroniza(store, id)) { await marcarApagado(store, id); avisarSync(); }
    },
    // Sem carimbo e sem avisar: usado ao aplicar o que veio do servidor
    salvarBruto: (store, obj) => tx(store, "readwrite", (s) => s.put(obj)).then(() => obj),
    apagarBruto: (store, id) => tx(store, "readwrite", (s) => s.delete(id)),
    // chave-valor simples (perfil, ajustes)
    async ler(chave, padrao) { const r = await this.pegar("kv", chave); return r ? r.valor : padrao; },
    gravar(chave, valor) { return this.salvar("kv", { id: chave, valor }); },
    async exportar() {
      const out = {};
      for (const s of STORES) out[s] = await this.todos(s);
      out.kv = out.kv.filter((o) => o.id !== "conta" && !String(o.id).startsWith("sync:") && !String(o.id).startsWith("mini:")); // sessão fica fora do backup (e as miniaturas, refeitas no aparelho)
      return out;
    },
    async importar(dados) {
      for (const s of STORES) for (const o of dados[s] || []) await this.salvar(s, o);
    },
  };
})();
