// Armazenamento local no aparelho (IndexedDB). Ao mudar estrutura, subir DB_VERSAO.
JD.db = (() => {
  const NOME = "jardim-digital";
  const DB_VERSAO = 1;
  const STORES = ["ambientes", "plantas", "eventos", "adubos", "cacheFichas", "kv"];
  let conexao;

  function abrir() {
    if (conexao) return conexao;
    conexao = new Promise((ok, erro) => {
      const req = indexedDB.open(NOME, DB_VERSAO);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: "id" });
      };
      req.onsuccess = () => ok(req.result);
      req.onerror = () => erro(req.error);
    });
    return conexao;
  }

  async function tx(store, modo, fn) {
    const db = await abrir();
    return new Promise((ok, erro) => {
      const t = db.transaction(store, modo);
      const r = fn(t.objectStore(store));
      t.oncomplete = () => ok(r && "result" in r ? r.result : undefined);
      t.onerror = () => erro(t.error);
    });
  }

  return {
    todos: (store) => tx(store, "readonly", (s) => s.getAll()),
    pegar: (store, id) => tx(store, "readonly", (s) => s.get(id)),
    salvar: (store, obj) => tx(store, "readwrite", (s) => s.put(obj)).then(() => obj),
    apagar: (store, id) => tx(store, "readwrite", (s) => s.delete(id)),
    // chave-valor simples (perfil, ajustes)
    async ler(chave, padrao) { const r = await this.pegar("kv", chave); return r ? r.valor : padrao; },
    gravar(chave, valor) { return this.salvar("kv", { id: chave, valor }); },
    async exportar() {
      const out = {};
      for (const s of STORES) out[s] = await this.todos(s);
      return out;
    },
    async importar(dados) {
      for (const s of STORES) for (const o of dados[s] || []) await this.salvar(s, o);
    },
  };
})();
