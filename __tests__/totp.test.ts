import {
  base32Encode,
  base32Decode,
  generateTotpSecret,
  getTotpUri,
  generateTotpCode,
  verifyTotpCode,
  generateRecoveryCodes,
} from "../lib/totp";

describe("base32Encode / base32Decode — round-trip", () => {
  it("codifica e decodifica de volta ao valor original", () => {
    const original = Buffer.from("um segredo qualquer de teste", "utf8");
    const encoded = base32Encode(original);
    const decoded = base32Decode(encoded);
    expect(decoded.toString("utf8")).toBe(original.toString("utf8"));
  });

  it("só usa caracteres do alfabeto base32 (A-Z, 2-7)", () => {
    const encoded = base32Encode(Buffer.from([0, 1, 2, 3, 4, 5, 6, 7, 255, 254]));
    expect(/^[A-Z2-7]+$/.test(encoded)).toBe(true);
  });

  it("segredo gerado (20 bytes aleatórios) sobrevive ao round-trip", () => {
    const secret = generateTotpSecret();
    const decoded = base32Decode(secret);
    const reencoded = base32Encode(decoded);
    expect(reencoded).toBe(secret);
  });
});

describe("generateTotpSecret", () => {
  it("gera segredos diferentes a cada chamada", () => {
    expect(generateTotpSecret()).not.toEqual(generateTotpSecret());
  });

  it("segredo de 20 bytes em base32 tem 32 caracteres", () => {
    expect(generateTotpSecret()).toHaveLength(32);
  });
});

describe("getTotpUri", () => {
  it("monta uma URI otpauth:// válida com os parâmetros certos", () => {
    const uri = getTotpUri("JBSWY3DPEHPK3PXP", "lucas@mkt4edu.com", "LoLCoach");
    expect(uri.startsWith("otpauth://totp/")).toBe(true);
    expect(uri).toContain("secret=JBSWY3DPEHPK3PXP");
    expect(uri).toContain("issuer=LoLCoach");
    expect(uri).toContain("algorithm=SHA1");
    expect(uri).toContain("digits=6");
  });
});

describe("generateTotpCode / verifyTotpCode — comportamento geral", () => {
  it("o código gerado para um instante verifica como válido para o mesmo instante", () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    const code = generateTotpCode(secret, now);
    expect(verifyTotpCode(secret, code, now)).toBe(true);
  });

  it("código sempre tem 6 dígitos numéricos", () => {
    const secret = generateTotpSecret();
    const code = generateTotpCode(secret);
    expect(/^\d{6}$/.test(code)).toBe(true);
  });

  it("rejeita código de 6 dígitos errado", () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    const wrong = generateTotpCode(secret, now) === "000000" ? "111111" : "000000";
    expect(verifyTotpCode(secret, wrong, now)).toBe(false);
  });

  it("rejeita entrada que não é 6 dígitos (letras, espaços, tamanho errado)", () => {
    const secret = generateTotpSecret();
    expect(verifyTotpCode(secret, "abcdef")).toBe(false);
    expect(verifyTotpCode(secret, "12345")).toBe(false);
    expect(verifyTotpCode(secret, "1234567")).toBe(false);
    expect(verifyTotpCode(secret, "")).toBe(false);
  });

  it("aceita o código dentro da janela de tolerância de relógio (passo anterior/seguinte)", () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    const codeAgora = generateTotpCode(secret, now);
    const code30sAtras = generateTotpCode(secret, now - 30_000);
    // Aceita o código do passo anterior (relógio do celular um pouco atrasado)
    expect(verifyTotpCode(secret, code30sAtras, now)).toBe(true);
    // mas não aceita um código muito antigo (3 passos atrás, fora da janela)
    const code90sAtras = generateTotpCode(secret, now - 90_000);
    if (code90sAtras !== codeAgora) {
      expect(verifyTotpCode(secret, code90sAtras, now)).toBe(false);
    }
  });

  it("segredos diferentes produzem códigos diferentes no mesmo instante (com altíssima probabilidade)", () => {
    const now = Date.now();
    const codeA = generateTotpCode(generateTotpSecret(), now);
    const codeB = generateTotpCode(generateTotpSecret(), now);
    // Uma colisão é matematicamente possível (1 em 1.000.000) mas
    // extremamente improvável — se este teste falhar por acaso, rodar de
    // novo deve passar.
    expect(codeA).not.toBe(codeB);
  });
});

describe("generateTotpCode — vetor de teste OFICIAL da RFC 6238 (Apêndice B)", () => {
  // A RFC 6238 usa o segredo ASCII "12345678901234567890" (20 bytes) e
  // publica os valores corretos de TOTP de 8 dígitos para vários instantes
  // de tempo. Como (X mod 10^8) mod 10^6 == X mod 10^6, os últimos 6
  // dígitos do valor oficial de 8 dígitos são o valor de 6 dígitos
  // correto — o mesmo formato usado por Google Authenticator e por este
  // projeto. Isso confirma a matemática do HMAC+truncamento contra uma
  // fonte externa, não só contra o próprio código.
  const rfcSecret = base32Encode(Buffer.from("12345678901234567890", "ascii"));

  it("T=59s → RFC publica 94287082 (8 dígitos) → esperamos 287082 (6 dígitos)", () => {
    expect(generateTotpCode(rfcSecret, 59 * 1000)).toBe("287082");
  });

  it("T=1111111109s → RFC publica 07081804 → esperamos 081804", () => {
    expect(generateTotpCode(rfcSecret, 1111111109 * 1000)).toBe("081804");
  });

  it("T=1111111111s → RFC publica 14050471 → esperamos 050471", () => {
    expect(generateTotpCode(rfcSecret, 1111111111 * 1000)).toBe("050471");
  });

  it("o código do vetor oficial também é aceito por verifyTotpCode", () => {
    expect(verifyTotpCode(rfcSecret, "287082", 59 * 1000)).toBe(true);
  });
});

describe("generateRecoveryCodes", () => {
  it("gera a quantidade pedida de códigos", () => {
    expect(generateRecoveryCodes(10)).toHaveLength(10);
    expect(generateRecoveryCodes(5)).toHaveLength(5);
  });

  it("cada código segue o formato XXXX-XXXX", () => {
    const codes = generateRecoveryCodes(10);
    codes.forEach((c) => expect(/^[0-9A-F]{4}-[0-9A-F]{4}$/.test(c)).toBe(true));
  });

  it("não gera códigos repetidos dentro do mesmo lote (com altíssima probabilidade)", () => {
    const codes = generateRecoveryCodes(10);
    const unique = new Set(codes);
    expect(unique.size).toBe(codes.length);
  });
});
