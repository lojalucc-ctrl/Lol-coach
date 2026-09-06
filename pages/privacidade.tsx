import { useRouter } from "next/router";
import { motion } from "framer-motion";
import BrandLogo from "../components/BrandLogo";

/**
 * Política de Privacidade — escrita seguindo a estrutura da LGPD (Lei
 * 13.709/2018), especialmente os direitos do titular do Art. 18.
 *
 * ⚠️ AVISO IMPORTANTE, não é conselho jurídico: este texto é um PONTO DE
 * PARTIDA sólido, não um documento pronto para produção. Os campos
 * marcados com [PREENCHER: ...] precisam ser completados com dados reais
 * da empresa/responsável antes de publicar. Recomendamos fortemente que
 * um advogado revise este documento antes do lançamento real — LGPD tem
 * penalidades sérias para descumprimento, e as necessidades exatas variam
 * conforme como o produto evolui (ex.: se vocês contratarem um gateway de
 * pagamento de verdade, isso precisa entrar aqui também).
 */
export default function PrivacyPolicyPage() {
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
            <h1>Política de Privacidade</h1>
            <div className="sub">LoL Coach — conforme a LGPD (Lei 13.709/2018)</div>
          </div>
          <button className="reset-link" style={{ marginLeft: "auto" }} onClick={() => router.back()}>
            Voltar
          </button>
        </div>

        <div className="card privacy-content">
          <p className="text-dim-small mb-5">
            Última atualização: <b>[PREENCHER: data de publicação]</b>
          </p>

          <h2>1. Quem somos</h2>
          <p>
            O LoL Coach ("nós", "o produto") é uma plataforma de coaching de performance para
            jogadores de League of Legends, mantida por <b>[PREENCHER: razão social ou nome do
            responsável]</b>, <b>[PREENCHER: CNPJ/CPF, se aplicável]</b>. Para qualquer assunto
            relacionado a esta política ou aos seus dados pessoais, entre em contato pelo e-mail{" "}
            <b>[PREENCHER: e-mail de contato/DPO]</b>.
          </p>

          <h2>2. Quais dados coletamos</h2>
          <ul>
            <li><b>Dados de cadastro:</b> nome de exibição e e-mail. A senha nunca é armazenada em
              texto puro — só um hash criptográfico (scrypt), impossível de reverter.</li>
            <li><b>Riot ID e região:</b> informados por você para buscarmos seus dados de partida
              na Riot Games API.</li>
            <li><b>Dados de partidas de League of Legends:</b> estatísticas como CS/min, pontuação
              de visão, KDA, campeão jogado e resultado, obtidas através da API oficial da Riot
              Games e salvas para gerar sua Trilha de Elo e seu histórico de progresso.</li>
            <li><b>Dados técnicos de segurança:</b> endereço IP, informações do navegador
              (user-agent) e horário de acesso, usados apenas para prevenir abuso (ver seção 7) —
              nunca para fins de marketing ou publicidade.</li>
            <li><b>Cookies essenciais:</b> um cookie de sessão (para você continuar logado) e um
              cookie de proteção contra CSRF (ver seção 8). Não usamos cookies de rastreamento ou
              publicidade.</li>
          </ul>

          <h2>3. Para que usamos esses dados</h2>
          <ul>
            <li>Criar e manter sua conta, e permitir que você entre nela com segurança;</li>
            <li>Calcular sua Trilha de Elo, diagnóstico automático e plano de treino semanal — a
              própria função central do produto;</li>
            <li>Guardar seu histórico de partidas para mostrar sua evolução ao longo do tempo;</li>
            <li>Enviar e-mails estritamente operacionais: confirmação de cadastro e recuperação de
              senha (nunca marketing sem seu consentimento explícito à parte);</li>
            <li>Detectar e prevenir abuso (tentativas de invasão, criação em massa de contas,
              ataques automatizados) através dos logs de segurança.</li>
          </ul>

          <h2>4. Base legal (LGPD, Art. 7º)</h2>
          <p>
            Tratamos seus dados com base em mais de uma hipótese legal, dependendo do dado: (a) seu{" "}
            <b>consentimento</b>, dado ao criar a conta e aceitar esta política; (b) a{" "}
            <b>execução do contrato</b> firmado com você ao usar o produto (não dá para calcular
            sua Trilha de Elo sem seus dados de partida); e (c) nosso{" "}
            <b>legítimo interesse</b> em manter a plataforma segura (logs de segurança, prevenção
            de fraude).
          </p>

          <h2>5. Com quem compartilhamos seus dados</h2>
          <ul>
            <li><b>Supabase</b> — hospeda nosso banco de dados e cuida da autenticação. É quem
              efetivamente guarda seus dados nos servidores deles.</li>
            <li><b>Riot Games</b> — consultamos a API oficial deles para buscar seus dados de
              partida; seu Riot ID é enviado a eles para essa consulta.</li>
            <li><b>Cloudflare</b> — processa a verificação de CAPTCHA (Turnstile) no cadastro,
              sem usar cookies de rastreamento de publicidade.</li>
          </ul>
          <p><b>Nunca vendemos seus dados</b> a terceiros, e não compartilhamos para fins de
            publicidade.</p>

          <h2>6. Por quanto tempo guardamos seus dados</h2>
          <p>
            Enquanto sua conta existir. Se você solicitar a exclusão da sua conta (ver seção 9),
            apagamos seus dados pessoais e de partidas, exceto quando formos legalmente obrigados a
            reter algo por mais tempo (ex.: registros exigidos por lei).
          </p>

          <h2>7. Como protegemos seus dados</h2>
          <ul>
            <li>Senhas nunca ficam em texto puro — só hash criptográfico com salt único (scrypt);</li>
            <li>Toda comunicação é criptografada (HTTPS);</li>
            <li>Controle de acesso a nível de linha no banco de dados (Row Level Security) — nem
              nós conseguimos ler os dados de um usuário através da aplicação comum sem passar
              pelos mesmos controles;</li>
            <li>Registro de eventos de segurança (tentativas de login, bloqueios por excesso de
              tentativas) para investigar incidentes;</li>
            <li>Proteção contra ataques automatizados (CAPTCHA) e contra falsificação de
              requisições entre sites (CSRF).</li>
          </ul>

          <h2>8. Cookies que usamos</h2>
          <table className="privacy-table">
            <thead><tr><th>Cookie</th><th>Finalidade</th><th>Duração</th></tr></thead>
            <tbody>
              <tr><td className="mono">lolcoach_session</td><td>Manter você logado</td><td>12 horas</td></tr>
              <tr><td className="mono">lolcoach_csrf</td><td>Proteção contra falsificação de requisições</td><td>12 horas</td></tr>
            </tbody>
          </table>
          <p className="text-dim-small">Nenhum desses cookies é usado para rastreamento ou
            publicidade — são estritamente necessários para o produto funcionar com segurança.</p>

          <h2>9. Seus direitos (LGPD, Art. 18)</h2>
          <p>A qualquer momento, você pode solicitar:</p>
          <ul>
            <li>Confirmação de que tratamos seus dados, e acesso a eles;</li>
            <li>Correção de dados incompletos, inexatos ou desatualizados;</li>
            <li>Anonimização, bloqueio ou eliminação de dados desnecessários ou tratados fora do
              que esta política descreve;</li>
            <li>Portabilidade dos seus dados a outro fornecedor de serviço;</li>
            <li>Eliminação dos dados pessoais tratados com base no seu consentimento;</li>
            <li>Informação sobre com quem compartilhamos seus dados;</li>
            <li>Revogação do seu consentimento, a qualquer momento.</li>
          </ul>
          <p>
            Para exercer qualquer um desses direitos, entre em contato pelo e-mail{" "}
            <b>[PREENCHER: e-mail de contato/DPO]</b>. Responderemos dentro do prazo previsto em lei.
          </p>

          <h2>10. Menores de idade</h2>
          <p>
            Este produto não é destinado a menores de 18 anos. Não coletamos intencionalmente
            dados de menores; se você acredita que uma criança ou adolescente nos forneceu dados
            pessoais, entre em contato para que possamos removê-los.
          </p>

          <h2>11. Alterações nesta política</h2>
          <p>
            Podemos atualizar esta política eventualmente. Mudanças relevantes serão comunicadas
            por e-mail ou por um aviso no próprio produto, com antecedência razoável.
          </p>

          <h2>12. Contato</h2>
          <p>
            Dúvidas sobre esta política ou sobre como tratamos seus dados: <b>[PREENCHER: e-mail
            de contato/DPO]</b>.
          </p>
        </div>
      </motion.div>
    </div>
  );
}
