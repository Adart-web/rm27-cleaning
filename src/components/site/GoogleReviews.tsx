// Avaliações do Google no site. Roda no servidor e guarda o resultado por 24h,
// então a API do Google é chamada no máximo uma vez por dia.
// Precisa de GOOGLE_PLACES_API_KEY e GOOGLE_PLACE_ID na Vercel. Sem elas (ou se der erro),
// mostra só o convite para avaliar, sem quebrar o site.

const LINK_AVALIAR = "https://g.page/r/Cbfcj0XutDKBEAI/review";

// Avaliações reais copiadas do Google, sem alterar o texto. Usadas enquanto a integração
// automática (GOOGLE_PLACES_API_KEY + GOOGLE_PLACE_ID) não estiver ligada.
// Para incluir uma nova: copie do Google, com nome, estrelas e texto exatamente como estão.
const AVALIACOES_MANUAIS: { nome: string; nota: number; texto: string }[] = [
  {
    nome: "Fábio Geromel",
    nota: 5,
    texto:
      "Mariana has been helping us for over a year. She is extremely reliable, honest, and professional. She is always punctual, and does a good job!\n\nWe feel completely comfortable having her in our home. I highly recommend her to anyone looking for someone dependable, honest, and professional!",
  },
  {
    nome: "Michelle",
    nota: 5,
    texto:
      "I highly recommend Mariana from RM27 Cleaning! She does an absolutely wonderful job and takes great pride in her work. She is extremely thorough, detail-oriented, reliable, and trustworthy. You can truly see the care and dedication she puts into everything she does. My home always looks and feels amazing after her cleaning. It is such a blessing to have someone I can completely trust in my home. I am very happy with her services and would recommend her without hesitation to anyone looking for exceptional cleaning services. Thank you, Mariana, for your hard work and dedication!",
  },
  {
    nome: "Roberta Zandonadi Machado Melo",
    nota: 5,
    texto:
      "Mary is a great and trustworthy professional!\nHer cleaning services are very good and I really like the results of every visit!\nShe is kind, polite, trustful, punctual, respectful and so much more. Just good things to say about her and her work! Recommend!!\nThank you, Mary!",
  },
  {
    nome: "Propad Comunicação",
    nota: 5,
    texto:
      "Amazing cleaning service! She is professional, reliable, thorough, and pays great attention to detail. Highly recommend her to anyone looking for a trustworthy, high-quality house cleaning service!",
  },
];

type Avaliacao = {
  rating?: number;
  relativePublishTimeDescription?: string;
  text?: { text?: string };
  originalText?: { text?: string };
  authorAttribution?: { displayName?: string; uri?: string };
};

type Lugar = {
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  reviews?: Avaliacao[];
};

async function buscarLugar(): Promise<Lugar | null> {
  const chave = process.env.GOOGLE_PLACES_API_KEY;
  const placeId = process.env.GOOGLE_PLACE_ID;
  if (!chave || !placeId) return null;
  try {
    const res = await fetch(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=en`,
      {
        headers: {
          "X-Goog-Api-Key": chave,
          "X-Goog-FieldMask": "rating,userRatingCount,googleMapsUri,reviews",
        },
        next: { revalidate: 86400 },
      }
    );
    if (!res.ok) {
      console.error("Google Places respondeu", res.status);
      return null;
    }
    return (await res.json()) as Lugar;
  } catch (e) {
    console.error("Não consegui buscar as avaliações do Google", e);
    return null;
  }
}

function Estrelas({ nota, tamanho = 18 }: { nota: number; tamanho?: number }) {
  return (
    <div className="flex gap-0.5" role="img" aria-label={`${nota} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg
          key={i}
          width={tamanho}
          height={tamanho}
          viewBox="0 0 24 24"
          fill="currentColor"
          className={i <= Math.round(nota) ? "text-[#F5B83D]" : "text-[#E6EAF2]"}
          aria-hidden="true"
        >
          <path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.8 5.8 21.1 7 14.2 2 9.3l6.9-1L12 2z" />
        </svg>
      ))}
    </div>
  );
}

export default async function GoogleReviews() {
  const doGoogle = await buscarLugar();
  const apiTemDados =
    (doGoogle?.reviews ?? []).some((r) => (r.text?.text || r.originalText?.text)?.trim()) ||
    ((doGoogle?.userRatingCount ?? 0) > 0 && typeof doGoogle?.rating === "number");

  // sem a integração (ou sem dados dela), usa as avaliações copiadas à mão
  const lugar: Lugar | null = apiTemDados
    ? doGoogle
    : AVALIACOES_MANUAIS.length > 0
      ? {
          rating: AVALIACOES_MANUAIS.reduce((t, a) => t + a.nota, 0) / AVALIACOES_MANUAIS.length,
          userRatingCount: AVALIACOES_MANUAIS.length,
          reviews: AVALIACOES_MANUAIS.map((a) => ({
            rating: a.nota,
            text: { text: a.texto },
            authorAttribution: { displayName: a.nome },
          })),
        }
      : null;
  const avaliacoes = (lugar?.reviews ?? []).filter((r) => (r.text?.text || r.originalText?.text)?.trim());
  const temNota = typeof lugar?.rating === "number" && (lugar?.userRatingCount ?? 0) > 0;

  const botaoAvaliar = (
    <a
      href={LINK_AVALIAR}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center justify-center rounded-full bg-[#8C6EE8] text-white px-7 py-3 text-sm font-semibold"
    >
      Write a review on Google
    </a>
  );

  // ainda sem avaliações: convite simples
  if (!temNota && avaliacoes.length === 0) {
    return (
      <>
        <h2 className="font-[family-name:var(--font-fraunces)] font-medium text-3xl md:text-4xl text-[#233041]">Client reviews</h2>
        <div className="flex gap-1" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <svg key={i} width="28" height="28" viewBox="0 0 24 24" fill="currentColor" className="text-[#F39BC5]" opacity="0.35">
              <path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.8 5.8 21.1 7 14.2 2 9.3l6.9-1L12 2z" />
            </svg>
          ))}
        </div>
        <p className="text-base text-[#6B7480] max-w-md">
          We&apos;re just getting started. Had a great clean? We&apos;d love to hear from you.
        </p>
        {botaoAvaliar}
      </>
    );
  }

  return (
    <>
      <h2 className="font-[family-name:var(--font-fraunces)] font-medium text-3xl md:text-4xl text-[#233041]">Client reviews</h2>
      {temNota && (
        <div className="flex flex-col items-center gap-1">
          <div className="flex items-center gap-3">
            <span className="font-[family-name:var(--font-fraunces)] text-4xl text-[#233041]">{lugar!.rating!.toFixed(1)}</span>
            <Estrelas nota={lugar!.rating!} tamanho={26} />
          </div>
          <span className="text-sm text-[#6B7480]">
            {lugar!.userRatingCount} Google {lugar!.userRatingCount === 1 ? "review" : "reviews"}
          </span>
        </div>
      )}

      {avaliacoes.length > 0 && (
        <div className="w-full max-w-5xl grid gap-4 md:grid-cols-2 lg:grid-cols-3 text-left">
          {avaliacoes.slice(0, 5).map((r, i) => {
            const nome = r.authorAttribution?.displayName || "Google user";
            const texto = (r.text?.text || r.originalText?.text || "").trim();
            return (
              <figure key={i} className="bg-white border border-[#E6EAF2] rounded-2xl p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <Estrelas nota={r.rating ?? 5} />
                  <span className="text-xs text-[#6B7480]">{r.relativePublishTimeDescription}</span>
                </div>
                <blockquote className="text-sm text-[#233041] leading-relaxed whitespace-pre-line">{texto}</blockquote>
                <figcaption className="text-xs text-[#6B7480]">
                  {r.authorAttribution?.uri ? (
                    <a href={r.authorAttribution.uri} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#233041]">
                      {nome}
                    </a>
                  ) : (
                    <span className="font-semibold text-[#233041]">{nome}</span>
                  )}{" "}
                  · Google
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3">
        {botaoAvaliar}
        {lugar?.googleMapsUri && (
          <a
            href={lugar.googleMapsUri}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center rounded-full border border-[#8C6EE8] text-[#8C6EE8] px-7 py-3 text-sm font-semibold"
          >
            See all on Google
          </a>
        )}
      </div>
    </>
  );
}