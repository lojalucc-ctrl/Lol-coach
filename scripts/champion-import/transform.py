#!/usr/bin/env python3
"""
Transforma a planilha Campeoes_LoL_Guia_Completo.xlsx num JSON limpo,
pronto pra importar no Supabase — ver scripts/import-champion-reference.js
(reescrito pra ler este JSON em vez de CSV, que quebrava com o texto
multi-linha da planilha real).
"""
import sys
import json
import re
import openpyxl

NOME_PARA_ID = {
    "Aurelion Sol": "AurelionSol", "Bel'Veth": "Belveth", "Cho'Gath": "Chogath",
    "Dr. Mundo": "DrMundo", "Jarvan IV": "JarvanIV", "K'Sante": "KSante",
    "Kai'Sa": "Kaisa", "Kha'Zix": "Khazix", "Kog'Maw": "KogMaw", "Lee Sin": "LeeSin",
    "Master Yi": "MasterYi", "Miss Fortune": "MissFortune", "Nunu & Willump": "Nunu",
    "Rek'Sai": "RekSai", "Renata Glasc": "Renata", "Tahm Kench": "TahmKench",
    "Twisted Fate": "TwistedFate", "Vel'Koz": "Velkoz", "Wukong": "MonkeyKing",
    "Xin Zhao": "XinZhao",
}
INCERTOS = ["Locke", "Zaahen", "Mel", "Yunara"]

def nome_para_id(nome):
    if nome in NOME_PARA_ID:
        return NOME_PARA_ID[nome]
    return re.sub(r"[\s'\.]", "", nome)

def lista_de_bullets(texto):
    """Campos tipo 'Itens Core' vêm como texto com '• item\\nitem2' —
    quebra em lista de strings limpas."""
    if not texto:
        return None
    linhas = [l.strip().lstrip("•").strip() for l in str(texto).split("\n")]
    return [l for l in linhas if l]

def main():
    path = sys.argv[1] if len(sys.argv) > 1 else "Campeoes_LoL_Guia_Completo.xlsx"
    wb = openpyxl.load_workbook(path, data_only=True)

    ws = wb["Campeões"]
    header = [c.value for c in ws[1]]
    idx = {h: i for i, h in enumerate(header)}

    campeoes = []
    incertos_encontrados = []
    for row in ws.iter_rows(min_row=2, values_only=True):
        if not row[0]:
            continue
        nome_exibicao = row[0]
        campeao_id = nome_para_id(nome_exibicao)
        if nome_exibicao in INCERTOS:
            incertos_encontrados.append(nome_exibicao)

        campeoes.append({
            "campeao": campeao_id,
            "nome_exibicao": nome_exibicao,
            "titulo": row[idx["Título"]],
            "rotas": [r.strip() for r in str(row[idx["Rota(s)"]] or "").split(";") if r.strip()],
            "dificuldade": row[idx["Dificuldade"]],
            "tipo_dano": row[idx["Tipo de Dano"]],
            "classe": row[idx["Classe"]],
            "itens_iniciais": lista_de_bullets(row[idx["Itens Iniciais"]]),
            "itens_core": lista_de_bullets(row[idx["Itens Core (ordem)"]]),
            "botas": row[idx["Botas"]],
            "itens_situacionais": lista_de_bullets(row[idx["Itens Situacionais"]]),
            "arvore_principal": row[idx["Árvore Principal"]],
            "runa_keystone": row[idx["Runa Keystone"]],
            "runas_principais_restantes": lista_de_bullets(row[idx["Demais Runas Principais"]]),
            "arvore_secundaria": row[idx["Árvore Secundária"]],
            "runas_secundarias": lista_de_bullets(row[idx["Runas Secundárias"]]),
            "fragmentos": [f.strip() for f in str(row[idx["Fragmentos"]] or "").split(";") if f.strip()],
            "pontos_fortes": lista_de_bullets(row[idx["Pontos Fortes"]]),
            "pontos_fracos": lista_de_bullets(row[idx["Pontos Fracos"]]),
            "notas_playstyle": row[idx["Notas de Playstyle"]],
        })

    ws2 = wb["Matchups Detalhados"]
    matchups = []
    for row in ws2.iter_rows(min_row=2, values_only=True):
        if not row[0] or not row[1]:
            continue
        matchups.append({
            "campeao": nome_para_id(row[0]),
            "adversario": nome_para_id(row[1]),
            "quem_leva_vantagem": nome_para_id(row[2]) if row[2] else None,
            "resultado": row[3],
            "notas": row[4],
        })

    with open("champion_reference.json", "w", encoding="utf-8") as f:
        json.dump(campeoes, f, ensure_ascii=False, indent=2)
    with open("champion_matchups.json", "w", encoding="utf-8") as f:
        json.dump(matchups, f, ensure_ascii=False, indent=2)

    print(f"{len(campeoes)} campeões escritos em champion_reference.json")
    print(f"{len(matchups)} matchups escritos em champion_matchups.json")
    if incertos_encontrados:
        print(f"\n⚠️  ATENÇÃO — nomes que não reconheço com confiança (verificar manualmente):")
        for n in incertos_encontrados:
            print(f"   - {n} -> id usado: {nome_para_id(n)} (regra genérica, não confirmado)")

if __name__ == "__main__":
    main()
