#!/usr/bin/env node
/**
 * Importa a referência de campeões pro Supabase — lê JSON (gerado por
 * scripts/champion-import/transform.py a partir da planilha .xlsx real),
 * não mais CSV — o parser de CSV simples que este script tinha antes
 * quebrava com o texto multi-linha da planilha de verdade (itens com
 * "\n" dentro da célula, texto com vírgula em português etc.).
 *
 * ============================================================================
 * COMO USAR
 * ============================================================================
 * 1. Rode o transformador primeiro (gera os dois .json a partir do .xlsx):
 *      cd scripts/champion-import
 *      python3 transform.py /caminho/pra/sua/planilha.xlsx
 *
 * 2. Depois importe pro Supabase:
 *      node scripts/import-champion-reference.js \
 *        scripts/champion-import/champion_reference.json \
 *        scripts/champion-import/champion_matchups.json
 *
 * Precisa de SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local.
 */
const fs = require("fs");
const path = require("path");
const { createClient } = require("@supabase/supabase-js");

function loadEnvLocal() {
  const envPath = path.join(__dirname, "..", ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    if (!(key in process.env)) process.env[key] = value;
  }
}
loadEnvLocal();

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Faltam SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY no .env.local");
  process.exit(1);
}
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function importChampions(filePath) {
  const rows = JSON.parse(fs.readFileSync(filePath, "utf8"));
  console.log(`Lidos ${rows.length} campeões de ${filePath}`);

  let ok = 0, falhas = 0;
  for (const row of rows) {
    const { error } = await supabase.from("champion_reference").upsert(
      {
        campeao: row.campeao,
        nome_exibicao: row.nome_exibicao,
        titulo: row.titulo,
        rotas: row.rotas,
        dificuldade: row.dificuldade,
        tipo_dano: row.tipo_dano,
        classe: row.classe,
        itens_iniciais: row.itens_iniciais,
        itens_core: row.itens_core,
        botas: row.botas,
        itens_situacionais: row.itens_situacionais,
        arvore_principal: row.arvore_principal,
        runa_keystone: row.runa_keystone,
        runas_principais_restantes: row.runas_principais_restantes,
        arvore_secundaria: row.arvore_secundaria,
        runas_secundarias: row.runas_secundarias,
        fragmentos: row.fragmentos,
        pontos_fortes: row.pontos_fortes,
        pontos_fracos: row.pontos_fracos,
        notas_playstyle: row.notas_playstyle,
        atualizado_em: new Date().toISOString(),
      },
      { onConflict: "campeao" }
    );
    if (error) {
      console.error(`  Falha em "${row.campeao}":`, error.message);
      falhas++;
    } else {
      ok++;
    }
  }
  console.log(`champion_reference: ${ok} importados, ${falhas} falharam.`);
}

async function importMatchups(filePath) {
  const rows = JSON.parse(fs.readFileSync(filePath, "utf8"));
  console.log(`Lidos ${rows.length} matchups de ${filePath}`);

  let ok = 0, falhas = 0;
  const BATCH_SIZE = 200; // upsert em lote — 1990 linhas uma por uma seria lento à toa
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE).map((row) => ({
      campeao: row.campeao,
      adversario: row.adversario,
      rota: null,
      quem_leva_vantagem: row.quem_leva_vantagem,
      resultado: row.resultado,
      notas: row.notas,
      atualizado_em: new Date().toISOString(),
    }));
    const { error } = await supabase.from("champion_matchup_notes").upsert(batch, { onConflict: "campeao,adversario,rota" });
    if (error) {
      console.error(`  Falha no lote ${i}-${i + batch.length}:`, error.message);
      falhas += batch.length;
    } else {
      ok += batch.length;
    }
  }
  console.log(`champion_matchup_notes: ${ok} importados, ${falhas} falharam.`);
}

async function main() {
  const [, , champFile, matchupFile] = process.argv;
  if (!champFile) {
    console.error("Uso: node scripts/import-champion-reference.js champion_reference.json [champion_matchups.json]");
    process.exit(1);
  }
  await importChampions(champFile);
  if (matchupFile) await importMatchups(matchupFile);
}

main();
