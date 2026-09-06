import json

# Nível 1 = Fundamentos | 2 = Leitura de jogo | 3 = Estratégia | 4 = Avançado
# (mesma definição do documento rota-coach-lol.docx)
NIVEL = {
    # macro.json
    "macro_gerenciamento_onda_freeze": 3,
    "macro_gerenciamento_onda_slow_push": 3,
    "macro_visao_pre_objetivo": 2,
    "macro_prioridade_de_rotacao": 3,
    "macro_objetivos_trocados": 3,
    "macro_power_spikes_itens": 1,
    "macro_comportamento_pos_morte": 2,
    "macro_split_push": 4,
    "macro_tilt_sequencia_derrotas": 1,  # jogo mental, relevante desde o dia 1
    "macro_vencer_antes_do_time_perder": 3,
    # micro.json
    "micro_last_hit": 1,
    "micro_trade_stance": 1,
    "micro_cooldown_tracking": 2,
    "micro_kiting": 1,
    "micro_dodge_skillshot": 1,
    # roles/top.json
    "top_isolamento": 1,
    "top_teleport_timing": 3,
    "top_matchup_conhecimento": 2,
    "top_split_push_juice": 4,
    "top_janela_de_troca_nivel_1_3": 1,
    # roles/jungle.json
    "jungle_pathing_eficiente": 1,
    "jungle_leitura_de_prioridade": 2,
    "jungle_controle_de_objetivos": 1,
    "jungle_invasao_contra_invasao": 4,
    # roles/mid.json
    "mid_roaming": 3,
    "mid_pressao_de_visao_rio": 2,
    "mid_1v9_potencial": 1,
    # roles/adc.json
    "adc_dependencia_de_itens": 1,
    "adc_posicionamento_teamfight": 2,
    "adc_dependencia_de_suporte": 1,
    "adc_rastreio_feiticos_janela_all_in": 2,
    # roles/support.json
    "support_visao_responsabilidade": 2,
    "support_protecao_vs_engajo": 1,
    "support_pressao_de_lane_sem_cs": 1,
}

FILES = [
    "lib/knowledge/macro.json",
    "lib/knowledge/micro.json",
    "lib/knowledge/roles/top.json",
    "lib/knowledge/roles/jungle.json",
    "lib/knowledge/roles/mid.json",
    "lib/knowledge/roles/adc.json",
    "lib/knowledge/roles/support.json",
]

faltando = []
for f in FILES:
    with open(f) as fh:
        data = json.load(fh)
    for c in data["conceitos"]:
        if c["id"] not in NIVEL:
            faltando.append(c["id"])
            continue
        c["nivel"] = NIVEL[c["id"]]
    with open(f, "w") as fh:
        json.dump(data, fh, indent=2, ensure_ascii=False)
        fh.write("\n")
    print(f, "-> atualizado,", len(data["conceitos"]), "conceitos")

if faltando:
    print("\n⚠ CONCEITOS SEM NÍVEL CLASSIFICADO:", faltando)
else:
    print("\nTodos os conceitos classificados com sucesso.")
