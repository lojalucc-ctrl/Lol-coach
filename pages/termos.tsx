import { useRouter } from "next/router";
import { motion } from "framer-motion";
import BrandLogo from "../components/BrandLogo";

/**
 * Termos de Uso — cobre regras de uso, responsabilidade e a exigência
 * contratual da Riot Games para produtos de terceiros construídos sobre a
 * Riot API (seção 6 da "Legal Jibber Jabber" — o texto do aviso na seção 8
 * abaixo é literal, exigido por eles, não é redação nossa).
 *
 * ⚠️ Mesmo aviso da Política de Privacidade: isto não é aconselhamento
 * jurídico. É um ponto de partida sólido, não um documento pronto para
 * produção — os campos [PREENCHER: ...] precisam de dados reais, e vale
 * um advogado revisar antes de qualquer usuário real usar o produto,
 * especialmente a seção de planos pagos (ainda mock) quando virar cobrança
 * de verdade.
 */
export default function TermsOfServicePage() {
  const router = useRouter();

  return (
    <div className="container-app">
      <motion.div
        className="max-w-3xl mx-auto"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div className="topbar">
          <BrandLogo height={40} />
          <div>
            <h1>Termos de Uso</h1>
            <div className="sub">LoL Coach</div>
          </div>
          <button className="reset-link" style={{ marginLeft: "auto" }} onClick={() => router.back()}>
            Voltar
          </button>
        </div>

        <div className="card privacy-content">
          <p className="text-dim-small mb-5">
            Última atualização: <b>[PREENCHER: data de publicação]</b>
          </p>

          <h2>1. Aceitação dos termos</h2>
          <p>
            Ao criar uma conta ou usar o LoL Coach, você concorda com estes Termos de Uso e com
            nossa <a href="/privacidade" style={{ textDecoration: "underline" }}>Política de
            Privacidade</a>. Se não concordar, não use o produto.
          </p>

          <h2>2. O que é o LoL Coach</h2>
          <p>
            O LoL Coach é uma ferramenta de apoio ao treino de jogadores de League of Legends: ele
            busca suas partidas através da API pública da Riot Games, compara suas métricas com o
            padrão do próximo elo, e sugere um plano de treino semanal. <b>É uma ferramenta de
            apoio</b> — não garantimos que usar o produto vá te fazer subir de elo; isso depende
            do seu próprio jogo.
          </p>

          <h2>3. Elegibilidade e sua conta</h2>
          <ul>
            <li>Você precisa ter pelo menos 18 anos (ou a maioridade legal na sua jurisdição) para
              criar uma conta.</li>
            <li>Você é responsável por manter sua senha em sigilo e por tudo que acontecer na sua
              conta. Avise-nos imediatamente se suspeitar de acesso não autorizado.</li>
            <li>As informações que você fornece no cadastro (nome, e-mail) devem ser verdadeiras.</li>
          </ul>

          <h2>4. Uso aceitável</h2>
          <p>Ao usar o LoL Coach, você concorda em NÃO:</p>
          <ul>
            <li>Tentar acessar contas de outras pessoas, ou dados de partidas que não sejam seus;</li>
            <li>Automatizar chamadas ao produto de forma que sobrecarregue nossos sistemas ou os
              da Riot Games (rate limits existem por um motivo);</li>
            <li>Tentar contornar as proteções de segurança do produto (CAPTCHA, limites de
              tentativas de login, etc.);</li>
            <li>Usar o produto para qualquer finalidade ilegal.</li>
          </ul>

          <h2>5. Planos e cobrança</h2>
          <p>
            O LoL Coach tem um plano gratuito e um plano pago com funcionalidades adicionais.{" "}
            <b>[PREENCHER quando o pagamento real for integrado: forma de cobrança, política de
            reembolso, como cancelar]</b>. Reservamo-nos o direito de mudar os preços com aviso
            prévio razoável.
          </p>

          <h2>6. Propriedade intelectual e dados da Riot Games</h2>
          <p>
            O código, design e conteúdo próprio do LoL Coach nos pertencem. Dados de partidas,
            nomes de campeões, e demais informações do jogo pertencem à Riot Games — usamos esses
            dados através da API pública deles, sob as regras que eles definem.
          </p>

          <h2>7. Isenção de responsabilidade</h2>
          <p>
            O LoL Coach é fornecido "como está". Não garantimos que o produto estará disponível o
            tempo todo, livre de erros, ou que os dados obtidos da Riot API estarão sempre
            atualizados (a Riot Games pode ter instabilidades fora do nosso controle). Na máxima
            extensão permitida por lei, não somos responsáveis por danos indiretos decorrentes do
            uso do produto.
          </p>

          <h2>8. Aviso obrigatório da Riot Games</h2>
          <p>
            Este é o texto exigido literalmente pela Seção 6 da política "Legal Jibber Jabber" da
            Riot Games para qualquer produto de terceiro construído sobre a API deles:
          </p>
          <div className="status-box mt-2 mb-2" style={{ fontStyle: "italic" }}>
            LoL Coach was created under Riot Games' "Legal Jibber Jabber" policy using assets
            owned by Riot Games. Riot Games does not endorse or sponsor this project.
          </div>
          <p className="text-dim-small">
            Em português: o LoL Coach foi criado sob a política "Legal Jibber Jabber" da Riot
            Games, usando materiais de propriedade da Riot Games. A Riot Games não endossa nem
            patrocina este projeto.
          </p>

          <h2>9. Cancelamento e exclusão de conta</h2>
          <p>
            Você pode excluir sua conta a qualquer momento, na tela de{" "}
            <a href="/settings" style={{ textDecoration: "underline" }}>Configurações de Segurança</a>{" "}
            — isso apaga permanentemente seu perfil e dados de partidas salvos. Podemos suspender
            ou encerrar contas que violem estes termos.
          </p>

          <h2>10. Alterações nestes termos</h2>
          <p>
            Podemos atualizar estes termos eventualmente. Mudanças relevantes serão comunicadas
            por e-mail ou aviso no produto, com antecedência razoável.
          </p>

          <h2>11. Lei aplicável</h2>
          <p>
            Estes termos são regidos pelas leis do Brasil. <b>[PREENCHER: foro/comarca para
            eventuais disputas]</b>.
          </p>

          <h2>12. Contato</h2>
          <p>
            Dúvidas sobre estes termos: <b>[PREENCHER: e-mail de contato]</b>.
          </p>
        </div>
      </motion.div>
    </div>
  );
}
