// Jardim Digital: servidor de IA e de dados como Edge Function do Supabase.
// Endereço: https://SEU-PROJETO.supabase.co/functions/v1/ia  (rotas /identificar, /ficha, ..., /conta/*, /dados/*, /fotos/*)
// Chaves como secrets do projeto: ANTHROPIC_API_KEY e PLANTNET_API_KEY (nunca no código).
// URL e chaves do próprio Supabase (para login e Storage) já vêm no ambiente da função.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { criarTratador } from "../_shared/nucleo.js";
import { criarRotasDados } from "../_shared/dados.js";

const tratar = criarTratador(Anthropic, criarRotasDados(createClient, webpush));
Deno.serve((request) => tratar(request, Deno.env.toObject()));
