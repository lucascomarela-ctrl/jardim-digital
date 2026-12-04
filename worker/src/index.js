// Jardim Digital — Worker de IA na Cloudflare (alternativa ao Supabase).
// A lógica fica em supabase/functions/_shared/nucleo.js, compartilhada com a Edge Function.
import Anthropic from "@anthropic-ai/sdk";
import { criarTratador } from "../../supabase/functions/_shared/nucleo.js";

const tratar = criarTratador(Anthropic);
export default { fetch: (request, env) => tratar(request, env) };
