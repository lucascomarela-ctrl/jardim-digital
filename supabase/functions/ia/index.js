// Jardim Digital — servidor de IA como Edge Function do Supabase.
// Endereço: https://SEU-PROJETO.supabase.co/functions/v1/ia  (rotas /identificar, /ficha, ...)
// Chaves como secrets do projeto: ANTHROPIC_API_KEY e PLANTNET_API_KEY (nunca no código).
import Anthropic from "npm:@anthropic-ai/sdk";
import { criarTratador } from "../_shared/nucleo.js";

const tratar = criarTratador(Anthropic);
Deno.serve((request) => tratar(request, Deno.env.toObject()));
