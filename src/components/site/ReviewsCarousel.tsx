"use client";

// Carrossel das avaliações: rolagem horizontal com "snap" (no celular é só deslizar),
// setas para voltar/avançar e "Read more" nos textos grandes.

import { useRef, useState } from "react";

export type ItemAvaliacao = {
  nome: string;
  nota: number;
  texto: string; // pode vir vazio (avaliação só com estrelas)
  uri?: string;
  quando?: string;
};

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

function Cartao({ item }: { item: ItemAvaliacao }) {
  const [aberto, setAberto] = useState(false);
  const longo = item.texto.length > 230;

  return (
    <figure className="shrink-0 snap-start basis-full md:basis-[calc(50%-8px)] lg:basis-[calc(33.333%-11px)] bg-white border border-[#E6EAF2] rounded-2xl p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <Estrelas nota={item.nota} />
        {item.quando && <span className="text-xs text-[#6B7480]">{item.quando}</span>}
      </div>

      {item.texto ? (
        <div className="flex flex-col items-start gap-1">
          <blockquote
            className={`text-sm text-[#233041] leading-relaxed whitespace-pre-line ${
              longo && !aberto ? "line-clamp-6" : ""
            }`}
          >
            {item.texto}
          </blockquote>
          {longo && (
            <button
              type="button"
              onClick={() => setAberto((v) => !v)}
              className="text-xs font-semibold text-[#8C6EE8]"
            >
              {aberto ? "Show less" : "Read more"}
            </button>
          )}
        </div>
      ) : (
        <p className="text-sm text-[#6B7480] italic">Rated {item.nota} out of 5 on Google</p>
      )}

      <figcaption className="mt-auto text-xs text-[#6B7480]">
        {item.uri ? (
          <a href={item.uri} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#233041]">
            {item.nome}
          </a>
        ) : (
          <span className="font-semibold text-[#233041]">{item.nome}</span>
        )}{" "}
        · Google
      </figcaption>
    </figure>
  );
}

function Seta({ direcao, onClick }: { direcao: "prev" | "next"; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={direcao === "prev" ? "Previous reviews" : "Next reviews"}
      className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E6EAF2] bg-white text-[#233041] hover:border-[#8C6EE8] hover:text-[#8C6EE8] transition-colors"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={direcao === "prev" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
      </svg>
    </button>
  );
}

export default function ReviewsCarousel({ itens }: { itens: ItemAvaliacao[] }) {
  const trilho = useRef<HTMLDivElement>(null);

  function mover(sentido: 1 | -1) {
    const el = trilho.current;
    if (!el) return;
    const passo = el.clientWidth + 16; // uma "página" (o gap é 16px)
    const fim = el.scrollWidth - el.clientWidth;
    if (sentido === 1 && el.scrollLeft >= fim - 4) el.scrollTo({ left: 0, behavior: "smooth" });
    else if (sentido === -1 && el.scrollLeft <= 4) el.scrollTo({ left: fim, behavior: "smooth" });
    else el.scrollBy({ left: sentido * passo, behavior: "smooth" });
  }

  return (
    <div className="w-full max-w-5xl flex flex-col items-center gap-5">
      <div
        ref={trilho}
        className="w-full flex gap-4 overflow-x-auto snap-x snap-mandatory text-left pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        tabIndex={0}
        aria-label="Client reviews"
      >
        {itens.map((item, i) => (
          <Cartao key={i} item={item} />
        ))}
      </div>
      {itens.length > 1 && (
        <div className="flex items-center gap-3">
          <Seta direcao="prev" onClick={() => mover(-1)} />
          <Seta direcao="next" onClick={() => mover(1)} />
        </div>
      )}
    </div>
  );
}