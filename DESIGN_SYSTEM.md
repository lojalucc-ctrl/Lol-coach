# Sistema de Design — LoL Coach

> **Para quem for mexer no projeto depois (inclusive uma IA numa conversa
> nova, que não tem memória desta conversa):** leia este arquivo ANTES de
> tomar qualquer decisão visual em uma tela nova. Ele existe exatamente
> para isso — não depender de memória de conversa, e sim do próprio
> projeto.

## De onde isso veio

Em vez de escolher cores/fontes "no olho", analisamos o **código-fonte
real** de três referências do mercado (Mobalytics, U.GG, Blitz — os três
concorrentes diretos do produto):
- Duas capturas de tela reais da Mobalytics (home + tela de login)
- O CSS de produção da Mobalytics, extraído e analisado (cores hex reais,
  nomes de fonte via `@font-face`, escala de variáveis)
- O HTML de produção do U.GG, mostrando a config do Tailwind deles
  (paleta nomeada customizada, tamanhos de fonte customizados)

As cores e fontes abaixo marcadas como **CONFIRMADO** vieram direto desse
código-fonte real — não são "inspiradas", são os valores de verdade.

## Paleta de cores

```js
bg: "#14121f"           // fundo principal — roxo bem escuro
panel: "#1a1a29"          // CONFIRMADO (CSS da Mobalytics) — fundo de card
"panel-2": "#242236"       // nível aninhado, um pouco mais claro que panel
line: "#332f4d"              // bordas sutis, tom roxo
gold: "#f2bf43"                // CONFIRMADO — cor de destaque primária (CTA, links, títulos)
"gold-bright": "#f6d481"         // CONFIRMADO — variante mais clara do dourado
teal: "#2fd9c7"                    // acento secundário (based no cyan que aparece no hover do logo do U.GG)
text: "#e8e6f0"                      // texto principal
"text-dim": "#9a95b8"                 // texto secundário/legenda
good: "#45c390"                         // CONFIRMADO — positivo (vitória, melhoria)
bad: "#aa3028"                            // CONFIRMADO — negativo (derrota, erro)
warn: "#f6d481"                             // alerta (reaproveita gold-bright)
```

**Regra de uso:** dourado é SEMPRE a cor de ação/destaque principal (CTA,
título em duas cores, ícone ativo). Verde/vermelho são reservados pra
resultado (vitória/derrota, positivo/negativo) — nunca usar verde/vermelho
só por estética, sempre que representar um resultado real.

## Tipografia

```js
display: ["Oswald", "system-ui", "sans-serif"]   // CONFIRMADO (Mobalytics) — títulos grandes, condensada, alto impacto
body: ["Inter", "system-ui", "sans-serif"]         // texto corrido — mesma fonte que o U.GG usa
mono: ["JetBrains Mono", "monospace"]                 // números, estatísticas, qualquer dado tabular
```

**Regra de uso:** Oswald é só pra **títulos de destaque** (o padrão
"hero-title" abaixo) — não usar em texto corrido nem em botões pequenos.
Números sempre em `mono` (LP, winrate, CS/min) — nunca em Inter ou Oswald,
números precisam de largura fixa pra não "pular" quando mudam.

## Padrões de componente (classes prontas em `globals.css`)

| Classe | Quando usar |
|---|---|
| `.hero-title` + `<span className="accent">` | Título grande de destaque, duas cores (branco + dourado), Oswald. Ex.: "Conecte sua conta **e veja sua Trilha de Elo**". ⚠️ Nunca usar a tag `<h2>` dentro de `.card` com essa classe — existe um conflito de especificidade CSS com a regra `.card h2`; use `<div>` nesse caso. |
| `.field-icon-wrap` + `.field-icon` | Input com ícone prefixado (envelope, cadeado) — padrão visto no login da Mobalytics. Ícone é um SVG inline simples, sem biblioteca externa. |
| `.tabs-underline` | Alternador de aba com sublinhado (Entrar/Criar conta) — mais discreto que um toggle de pílula preenchida. |
| `.icon-btn` | Botão de ação só com ícone (engrenagem, sair) — usado na barra de utilidades do topo, no lugar de link de texto simples. Padrão da barra de utilidades da Mobalytics (sino, engrenagem, avatar). |
| `.auth-split` / `.auth-split-visual` / `.auth-split-form` | Layout dividido pra telas de autenticação: metade com arte (splash art de campeão via Data Dragon + gradiente escuro), metade formulário. Usado em `pages/login.tsx`. Em telas estreitas (mobile), o painel visual se esconde (`hidden lg:flex`) e só o formulário aparece. |
| `.card` | Container padrão de seção — fundo `panel`→`panel-2` em gradiente, borda `line`, cantos arredondados. |
| `.btn-primary` | Botão de ação principal — fundo dourado, texto escuro, sempre `w-full` dentro de formulários. |

## Princípios gerais (não é só sobre cor)

1. **Modo escuro é o padrão, não um extra.** Nenhuma tela deveria ter uma
   versão "clara" — confirmado que é assim no U.GG (prefixo `dark:` em
   quase toda classe deles).
2. **Densidade de informação é aceitável e esperada.** U.GG usa até
   `text-xxxs` (menor que o padrão do Tailwind) na navegação — esse
   público não se importa com UI compacta, prefere ver mais dado por tela.
3. **Splash art de campeão como elemento decorativo é permitido.** A Riot
   libera isso de propósito via Data Dragon pra uso de terceiros — já
   usamos em `pages/login.tsx` (`AUTH_SPLASH_URL`). Ao trocar de campeão
   ali, prefira campeões visualmente icônicos (cores vibrantes, silhueta
   reconhecível) — Jinx, Yasuo, Ahri são boas escolhas recorrentes do
   mercado.
4. **Títulos grandes de destaque usam DUAS cores**, nunca uma cor só —
   sempre branco + dourado (ou variação), nunca um bloco de texto
   monocromático quando é um título de impacto (ver `.hero-title`).
5. **Nunca fabricar prova social falsa.** A Mobalytics usa depoimentos
   reais de jogadores conhecidos (TF Blade, etc.) — nós NÃO temos isso
   ainda. Não copiar esse padrão com depoimentos inventados; só adicionar
   quando existirem depoimentos reais de verdade.
6. **Nunca adicionar botões de login social (Discord/Google/Twitch) que
   não funcionam de verdade.** O login da Mobalytics tem esses botões
   porque o OAuth realmente está integrado — copiar só o visual sem a
   função por trás seria enganoso. Só adicionar esse padrão visual quando
   o OAuth de fato existir.

## Checklist ao criar uma tela nova

Antes de estilizar qualquer tela nova, se pergunte:
- [ ] Tem um título de destaque? → usa `.hero-title` (tag `<div>` se
      estiver dentro de `.card`, `<h2>` se não estiver)
- [ ] Tem input de e-mail/senha? → usa `.field-icon-wrap` com o ícone certo
- [ ] Tem alternância entre 2 modos (aba)? → usa `.tabs-underline`, não um
      toggle de pílula preenchida
- [ ] Tem ação de utilidade no topo (configuração, sair, notificação)? →
      usa `.icon-btn`, não link de texto
- [ ] É uma tela de autenticação (login-like)? → considera o padrão
      `.auth-split` (arte + formulário)
- [ ] Tem número/estatística? → sempre fonte `mono`, nunca `body`/`display`

## Como esse documento nasceu (histórico, pra contexto)

Análise feita a partir de: duas capturas de tela da Mobalytics (home +
sign in) fornecidas pelo usuário, um arquivo de código-fonte real
(`css.txt`) contendo o CSS minificado de produção da Mobalytics e o HTML
completo do U.GG, e uma busca ao vivo nos três sites (u.gg, blitz.gg,
mobalytics.gg) para entender estrutura de navegação e posicionamento de
produto. Reformulação aplicada em: `tailwind.config.js`, `styles/globals.css`,
`pages/login.tsx`, `pages/index.tsx` (topbar + título da tela de setup).
