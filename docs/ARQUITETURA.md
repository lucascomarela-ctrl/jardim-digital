# Arquitetura

```
 Celular (PWA)                                   Cloudflare Worker            Serviços
 ┌─────────────────────────────┐   fotos (≤1024px) ┌──────────────────┐
 │ Telas: Hoje · Plantas ·     │ ────────────────▶ │ /identificar     │──▶ Pl@ntNet (espécie)
 │ Jardim 3D · Clima · Perfil  │                   │ /ficha           │──▶ Claude Haiku 5.5
 │                             │ ◀──────────────── │ /diagnostico     │──▶ Claude Haiku 5.5
 │ IndexedDB: plantas,         │     JSON          │ /adubo           │──▶ Claude Haiku 5.5
 │ ambientes, eventos, fotos   │                   │ /ambiente        │──▶ Claude Haiku 5.5
 │                             │                   └──────────────────┘
 │ clima.js ──────────────────────────────────────────────────────────────▶ Open-Meteo (direto)
 └─────────────────────────────┘
```

## Modelo de dados (IndexedDB `jardim-digital`)

| Store | Campos principais |
|---|---|
| `ambientes` | id, nome, tipo (sala, quarto, varanda, quintal…), interno, orientacao (N/S/L/O), luz (sombra/meia/indireta/sol), largura, profundidade, foto, analiseIA |
| `plantas` | id, apelido, especieId, nomeCientifico, ambienteId, pos {x,z}, vaso {diametroCm, material, drenagem}, foto, ficha, saude (0–100), criadoEm |
| `eventos` | id, plantaId, tipo (rega, adubo, poda, replantio, foto, diagnostico, mudanca), data, detalhe |
| `adubos` | id, nome, npk, tipo (químico/orgânico), dose, foto |
| `perfil` | xp, nivel, sequencia, conquistas, local {lat, lon, cidade}, workerUrl |
| `cacheFichas` | nomeCientifico → ficha da IA (evita pagar duas vezes) |

## Motor de rega (`js/rega.js`)

Intervalo base da espécie (dias) × fatores:

- **Clima:** ET0 média dos próximos 3 dias (Open-Meteo) vs referência 4 mm/dia → mais calor/vento, intervalo menor.
- **Chuva:** planta em ambiente externo e chuva prevista ≥ 5 mm → adia a rega.
- **Vaso:** barro seca mais rápido (×0,85), vaso pequeno < 15 cm (×0,8), sem drenagem gera alerta.
- **Ambiente:** interno reduz a demanda (×1,2 no intervalo); sol pleno aumenta (×0,85).
- **Estação:** adubação só na primavera/verão para a maioria das espécies (hemisfério pela latitude).

Resultado: próxima data de rega/adubo de cada planta, e a lista "Hoje" com as ações agrupadas.

## Mapa 3D (`js/jardim3d.js`)

- v0.1: cada ambiente é um "piso" com as dimensões informadas (ou estimadas pela IA a partir da foto),
  paredes baixas, uma seta do sol pela orientação. Cada planta é um vaso + copa, cor da copa pela saúde.
  Toque na planta abre a ficha; arrastar no modo edição muda a posição.
- Futuro: profundidade por foto (Depth Anything) ou varredura com LiDAR/WebXR para gerar o volume real.

## Gamificação (`js/gamificacao.js`)

XP por cuidado registrado (rega 10, adubo 20, replantio 40, foto de acompanhamento 15, diagnóstico 15),
níveis com nomes de jardinagem (Semente → Broto → Muda → … → Mestre Jardineiro), sequência de dias
cumprindo a agenda, e conquistas.
