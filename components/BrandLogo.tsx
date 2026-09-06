/**
 * Logo oficial do site — substitui o antigo ícone de texto ".logo-hex"
 * ("LC") em todas as páginas. Duas imagens diferentes (não a mesma
 * redimensionada): `logo-desktop.png` tem o brasão à esquerda e o texto
 * "LOL COACH" à direita (fica bem em telas largas); `logo-mobile.png` tem
 * o brasão em cima e o texto embaixo (mais estreito, cabe melhor em telas
 * pequenas). A troca entre as duas é feita só por CSS (`hidden`/`lg:hidden`),
 * sem JavaScript — evita qualquer flash da versão errada durante o
 * carregamento.
 *
 * As duas imagens já vêm com fundo transparente de verdade e recoloridas
 * pra paleta da marca (teal `#2fd9c7` + gold `#f2bf43`) — ver
 * DESIGN_SYSTEM.md e PROJECT_LOG.md ("LOGO E FAVICON DA MARCA").
 */
interface Props {
  /** Altura em pixels da versão desktop (a mobile é escalada proporcionalmente
   * a partir da própria imagem, então costuma parecer maior por ser mais
   * vertical — ajuste fino de layout deve vir do componente que usa esta logo). */
  height?: number;
  className?: string;
}

export default function BrandLogo({ height = 40, className = "" }: Props) {
  return (
    <>
      <img
        src="/logo-desktop.png"
        alt="LoL Coach"
        className={`hidden lg:block ${className}`}
        style={{ height, width: "auto" }}
      />
      <img
        src="/logo-mobile.png"
        alt="LoL Coach"
        className={`block lg:hidden ${className}`}
        style={{ height: height * 1.3, width: "auto" }}
      />
    </>
  );
}
