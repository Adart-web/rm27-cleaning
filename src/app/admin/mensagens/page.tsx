"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  DIA_CURTO,
  addDias,
  diaSemana,
  formatarDataCurta,
  formatarTelefoneUS,
  hojeOrlando,
  semanaDe,
} from "@/lib/clientes";
import { orlandoToDate } from "@/lib/time";
import { hhmmParaMin, minParaHora12, partesOrlando } from "@/lib/agenda";
import { avisarAtualizacao, useAtualizacaoAuto } from "@/lib/useAtualizacao";
import { TIPO_LABEL, linkSms, linkWhatsApp, telParaSms, type TipoMensagem } from "@/lib/mensagensTextos";

type Mensagem = {
  id: string;
  tipo: TipoMensagem;
  nome: string | null;
  telefone: string;
  texto: string;
  status: "pendente" | "enviada" | "descartada";
  created_at: string;
  enviada_em: string | null;
};

type Aba = "pendentes" | "enviadas" | "confirmacoes";

const TIPO_COR: Record<TipoMensagem, string> = {
  sinal: "bg-[#E8F1FE] text-[#1F4F95]",
  pagamento: "bg-[#E6F8F6] text-[#17695F]",
  lembrete: "bg-[#FFF4DC] text-[#5C3B00]",
  confirmacao_sabado: "bg-[#F5EFFF] text-[#4B34A8]",
  confirmacao_mensal: "bg-[#EDE7FB] text-[#4B34A8]",
  remarcacao: "bg-[#E8F1FE] text-[#1F4F95]",
  cancelamento: "bg-[#FDE8E8] text-[#8A1F1F]",
};

function formatarQuando(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/New_York", // horário de Orlando
  });
}

// "Hoje", "Ontem" ou "Qui 19/11" (dia no horário de Orlando)
function rotuloDia(iso: string): string {
  const dia = partesOrlando(iso).data;
  const hoje = hojeOrlando();
  if (dia === hoje) return "Hoje";
  if (dia === addDias(hoje, -1)) return "Ontem";
  return `${DIA_CURTO[diaSemana(dia)]} ${formatarDataCurta(dia)}`;
}

function horaCurta(iso: string): string {
  return minParaHora12(partesOrlando(iso).min);
}

function telBonito(t: string): string {
  const s = telParaSms(t);
  return s.startsWith("+1") && s.length === 12 ? formatarTelefoneUS(s.slice(2)) : s;
}

export default function MensagensPage() {
  const [msgs, setMsgs] = useState<Mensagem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [aba, setAba] = useState<Aba>("pendentes");
  const [android, setAndroid] = useState(false);

  useEffect(() => {
    setAndroid(/android/i.test(navigator.userAgent));
  }, []);

  // Tocou em "Enviar por SMS/WhatsApp": a mensagem já vai para "Enviadas" (um instante depois,
  // para não atrapalhar a abertura do app). Se desistir, "Voltar para a fila" na aba Enviadas.
  function enviarEMarcar(id: string) {
    setTimeout(() => mudarStatus(id, "enviada"), 1500);
  }

  const [copiado, setCopiado] = useState<string | null>(null);
  // lista de Enviadas: compacta, mostra os últimos dias e abre o texto só ao tocar
  const [diasEnviadas, setDiasEnviadas] = useState(7);
  const [expandida, setExpandida] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase
      .from("mensagens")
      .select("id, tipo, nome, telefone, texto, status, created_at, enviada_em")
      .neq("status", "descartada")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) {
      setErro(error.message);
    } else {
      setErro("");
      setMsgs((data ?? []) as Mensagem[]);
    }
    setCarregando(false);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  // atualiza sozinho (e ao voltar do app Mensagens para o painel)
  useAtualizacaoAuto(carregar, 15000);

  async function mudarStatus(id: string, status: Mensagem["status"]) {
    const { error } = await supabase
      .from("mensagens")
      .update({ status, enviada_em: status === "enviada" ? new Date().toISOString() : null })
      .eq("id", id);
    if (error) {
      setErro(error.message);
      return;
    }
    carregar();
    avisarAtualizacao();
  }

  async function descartar(m: Mensagem) {
    if (!window.confirm(`Descartar a mensagem para ${m.nome || "o cliente"}? Ela sai da fila sem ser enviada.`)) {
      return;
    }
    await mudarStatus(m.id, "descartada");
  }

  async function copiar(m: Mensagem) {
    try {
      await navigator.clipboard.writeText(m.texto);
      setCopiado(m.id);
      setTimeout(() => setCopiado(null), 2000);
    } catch {
      setCopiado(null);
    }
  }

  const pendentes = msgs.filter((m) => m.status === "pendente");
  const enviadas = msgs.filter((m) => m.status === "enviada");
  const visiveis = aba === "pendentes" ? pendentes : enviadas;

  const limiteEnviadas = addDias(hojeOrlando(), -diasEnviadas);
  const quandoEnviou = (m: Mensagem) => m.enviada_em ?? m.created_at;
  const enviadasRecentes = enviadas.filter((m) => partesOrlando(quandoEnviou(m)).data >= limiteEnviadas);
  const maisAntigas = enviadas.length - enviadasRecentes.length;
  const gruposEnviadas: { dia: string; itens: Mensagem[] }[] = [];
  for (const m of enviadasRecentes) {
    const dia = rotuloDia(quandoEnviou(m));
    const ultimo = gruposEnviadas[gruposEnviadas.length - 1];
    if (ultimo && ultimo.dia === dia) ultimo.itens.push(m);
    else gruposEnviadas.push({ dia, itens: [m] });
  }

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="font-[family-name:var(--font-fraunces)] text-3xl md:text-4xl">Mensagens</h1>
        <p className="text-[#5B6573]">
          Toque em &quot;Abrir no Mensagens&quot;, confira o texto e envie pelo iPhone.
        </p>
      </div>

      <div className="flex gap-2">
        {(
          [
            { key: "pendentes", label: "Para enviar", n: pendentes.length },
            { key: "enviadas", label: "Enviadas", n: enviadas.length },
            { key: "confirmacoes", label: "Confirmações", n: -1 },
          ] as { key: Aba; label: string; n: number }[]
        ).map((a) => (
          <button
            key={a.key}
            onClick={() => {
              setAba(a.key);
              carregar();
            }}
            className={`min-h-[44px] px-4 rounded-full border text-sm font-semibold ${
              aba === a.key
                ? "bg-[#6B4FD1] text-white border-[#6B4FD1]"
                : "bg-white text-[#233041] border-[#E6EAF2]"
            }`}
          >
            {a.label}{a.n >= 0 ? ` (${a.n})` : ""}
          </button>
        ))}
      </div>

      {aba === "confirmacoes" && (
        <ConfirmacoesSemana
          onMudou={() => {
            carregar();
            avisarAtualizacao();
          }}
        />
      )}

      {aba !== "confirmacoes" && erro && (
        <p className="text-sm rounded-xl bg-[#FDE8E8] text-[#8A1F1F] px-4 py-3">
          {erro}
          {erro.includes("mensagens") && " — falta rodar o SQL da tabela mensagens no Supabase."}
        </p>
      )}
      {aba !== "confirmacoes" && carregando && <p className="text-[#5B6573]">Carregando...</p>}
      {aba !== "confirmacoes" && !carregando && !erro && visiveis.length === 0 && (
        <p className="text-[#5B6573]">
          {aba === "pendentes" ? "Nenhuma mensagem para enviar. Tudo em dia." : "Nada enviado ainda."}
        </p>
      )}

      <div className="flex flex-col gap-3">
        {aba === "enviadas" && (
          <>
            {gruposEnviadas.map((g) => (
              <div key={g.dia} className="flex flex-col gap-2">
                <h2 className="text-sm font-semibold text-[#5B6573] mt-2">{g.dia}</h2>
                {g.itens.map((m) => {
                  const aberta = expandida === m.id;
                  return (
                    <div key={m.id} className="bg-white border border-[#E6EAF2] rounded-2xl overflow-hidden">
                      <button
                        onClick={() => setExpandida(aberta ? null : m.id)}
                        aria-expanded={aberta}
                        className="w-full min-h-[52px] px-4 py-2 flex items-center justify-between gap-3 text-left"
                      >
                        <span className="flex flex-col min-w-0">
                          <span className="font-semibold truncate">{m.nome || "Cliente"}</span>
                          <span className="text-xs text-[#5B6573]">{horaCurta(quandoEnviou(m))}</span>
                        </span>
                        <span className={`shrink-0 text-xs font-semibold px-3 py-1 rounded-full ${TIPO_COR[m.tipo]}`}>
                          {TIPO_LABEL[m.tipo]}
                        </span>
                      </button>
                      {aberta && (
                        <div className="px-4 pb-4 flex flex-col gap-3 border-t border-[#EEF1F7] pt-3">
                          <span className="text-sm text-[#5B6573]">{telBonito(m.telefone)}</span>
                          <p className="whitespace-pre-wrap text-sm bg-[#FBFCFF] border border-[#E6EAF2] rounded-xl px-4 py-3">
                            {m.texto}
                          </p>
                          <button
                            onClick={() => mudarStatus(m.id, "pendente")}
                            className="self-start min-h-[44px] px-4 rounded-full border border-[#E6EAF2] bg-white text-sm font-semibold"
                          >
                            Voltar para a fila
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
            {maisAntigas > 0 && (
              <button
                onClick={() => setDiasEnviadas((d) => d + 14)}
                className="min-h-[48px] rounded-full border border-[#E6EAF2] bg-white text-sm font-semibold text-[#4B34A8]"
              >
                Mostrar mais antigas ({maisAntigas})
              </button>
            )}
          </>
        )}

        {(aba === "pendentes" ? pendentes : []).map((m) => (
          <div
            key={m.id}
            className="bg-white border border-[#E6EAF2] rounded-2xl p-4 flex flex-col gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col">
                <span className="font-semibold text-lg">{m.nome || "Cliente"}</span>
                <span className="text-sm text-[#5B6573]">{telBonito(m.telefone)}</span>
              </div>
              <div className="flex flex-col items-end gap-1">
                <span className={`text-xs font-semibold px-3 py-1 rounded-full ${TIPO_COR[m.tipo]}`}>
                  {TIPO_LABEL[m.tipo]}
                </span>
                <span className="text-xs text-[#5B6573]">
                  {m.status === "enviada" && m.enviada_em
                    ? `enviada ${formatarQuando(m.enviada_em)}`
                    : formatarQuando(m.created_at)}
                </span>
              </div>
            </div>

            <p className="whitespace-pre-wrap text-sm bg-[#FBFCFF] border border-[#E6EAF2] rounded-xl px-4 py-3">
              {m.texto}
            </p>

            {m.status === "pendente" ? (
              <div className="flex flex-col sm:flex-row gap-2">
                <a
                  href={linkSms(m.telefone, m.texto, android)}
                  onClick={() => enviarEMarcar(m.id)}
                  className="flex-1 min-h-[48px] inline-flex items-center justify-center rounded-full bg-[#6B4FD1] text-white text-sm font-semibold"
                >
                  Enviar por SMS
                </a>
                <a
                  href={linkWhatsApp(m.telefone, m.texto)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => enviarEMarcar(m.id)}
                  className="flex-1 min-h-[48px] inline-flex items-center justify-center rounded-full bg-[#1FA855] text-white text-sm font-semibold"
                >
                  Enviar por WhatsApp
                </a>
                <button
                  onClick={() => copiar(m)}
                  className="min-h-[48px] px-5 rounded-full border border-[#E6EAF2] bg-white text-sm font-semibold"
                >
                  {copiado === m.id ? "Copiado" : "Copiar texto"}
                </button>
                <button
                  onClick={() => descartar(m)}
                  className="min-h-[48px] px-4 text-sm font-semibold text-[#9B1C1C]"
                >
                  Descartar
                </button>
              </div>
            ) : (
              <button
                onClick={() => mudarStatus(m.id, "pendente")}
                className="self-start min-h-[44px] px-4 rounded-full border border-[#E6EAF2] bg-white text-sm font-semibold"
              >
                Voltar para a fila
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- confirmações da semana que vem ----------

type VisitaFixa = {
  id: string;
  data_hora: string;
  cliente_fixo_id: string | null;
  confirmacao: "pendente" | "confirmada" | "cancelada" | "remarcar" | null;
  status: string;
  pedido_data: string | null;
  pedido_hora: string | null;
  pedido_nota: string | null;
};

function ConfirmacoesSemana({ onMudou }: { onMudou: () => void }) {
  const inicio = useMemo(() => addDias(semanaDe(hojeOrlando()).inicio, 7), []);
  const fim = addDias(inicio, 5);
  // prazo: domingo anterior, 20h no horário de Orlando
  const prazo = orlandoToDate(addDias(inicio, -1), "20:00");

  const [visitas, setVisitas] = useState<VisitaFixa[]>([]);
  const [nomes, setNomes] = useState<Record<string, string>>({});
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [gerando, setGerando] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [remarcando, setRemarcando] = useState<string | null>(null);
  const [novaData, setNovaData] = useState("");
  const [novaHora, setNovaHora] = useState("08:00");

  const carregar = useCallback(async () => {
    const { data, error } = await supabase
      .from("agendamentos")
      .select("id, data_hora, cliente_fixo_id, confirmacao, status, pedido_data, pedido_hora, pedido_nota")
      .eq("tipo", "fixo")
      .in("status", ["confirmado", "cancelado"])
      .gte("data_hora", orlandoToDate(inicio, "00:00").toISOString())
      .lt("data_hora", orlandoToDate(addDias(fim, 1), "00:00").toISOString())
      .order("data_hora");
    if (error) {
      setErro(error.message);
      setCarregando(false);
      return;
    }
    const lista = (data ?? []) as VisitaFixa[];
    const ids = [...new Set(lista.map((v) => v.cliente_fixo_id).filter((x): x is string => Boolean(x)))];
    if (ids.length > 0) {
      const { data: cls } = await supabase.from("clientes_fixos").select("id, nome").in("id", ids);
      setNomes(Object.fromEntries((cls ?? []).map((c) => [c.id as string, c.nome as string])));
    }
    setErro("");
    setVisitas(lista);
    setCarregando(false);
  }, [inicio, fim]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useAtualizacaoAuto(carregar, 15000);

  async function chamar(url: string, corpo?: object): Promise<{ ok: boolean; json: Record<string, unknown> }> {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session?.access_token ?? ""}`,
      },
      body: JSON.stringify(corpo ?? {}),
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, json };
  }

  async function gerar(mensal = false) {
    setGerando(true);
    setErro("");
    setAviso("");
    const { ok, json } = await chamar("/api/confirmacoes/gerar", mensal ? { mensal: true } : undefined);
    setGerando(false);
    if (!ok) {
      setErro((json.error as string) || "Não consegui gerar as mensagens.");
      return;
    }
    const r = json.resumo as { mensagens: number };
    setAviso(
      r.mensagens > 0
        ? `${r.mensagens} ${r.mensagens === 1 ? "mensagem colocada" : "mensagens colocadas"} na fila (aba Para enviar).`
        : mensal
          ? "Nenhuma mensagem nova: ou já estão na fila, ou não há visitas fixas no mês que vem."
          : "Nenhuma mensagem nova: ou já estão na fila, ou não há visitas fixas nessa semana."
    );
    carregar();
    onMudou();
  }

  async function acao(v: VisitaFixa, a: "confirmou" | "liberar") {
    if (
      a === "liberar" &&
      !window.confirm(
        `${nomes[v.cliente_fixo_id ?? ""] || "O cliente"} cancelou essa semana? A visita sai da agenda e do Google Calendar, e o horário fica livre para um avulso. Nas próximas semanas ela continua normal.`
      )
    ) {
      return;
    }
    setOcupado(v.id);
    setErro("");
    const { ok, json } = await chamar("/api/agendamentos/acao", { id: v.id, acao: a });
    setOcupado(null);
    if (!ok) {
      setErro((json.error as string) || "Não consegui salvar.");
      return;
    }
    carregar();
  }

  function abrirRemarcar(v: VisitaFixa) {
    const p = partesOrlando(v.data_hora);
    setRemarcando(v.id);
    // se o cliente pediu outro horário pelo link, já vem preenchido
    setNovaData(v.pedido_data || p.data);
    setNovaHora(v.pedido_hora || `${String(Math.floor(p.min / 60)).padStart(2, "0")}:${String(p.min % 60).padStart(2, "0")}`);
    setErro("");
  }

  // aceita o pedido do cliente (dia e hora que ele escolheu no link) com um toque
  async function aceitarPedido(v: VisitaFixa, forcar = false) {
    if (!v.pedido_data || !v.pedido_hora) return;
    setOcupado(v.id);
    setErro("");
    const { ok, json } = await chamar("/api/agendamentos/acao", {
      id: v.id,
      acao: "remarcar",
      data: v.pedido_data,
      hora: v.pedido_hora,
      forcar,
    });
    setOcupado(null);
    if (!ok) {
      if (json.conflito && !forcar) {
        if (window.confirm(`${json.error as string} Remarcar mesmo assim?`)) aceitarPedido(v, true);
        return;
      }
      setErro((json.error as string) || "Não consegui remarcar.");
      return;
    }
    setAviso("Visita remarcada. Uma mensagem avisando o cliente foi para a fila.");
    carregar();
    onMudou();
  }

  async function remarcar(v: VisitaFixa, forcar = false) {
    if (!novaData || !novaHora) {
      setErro("Escolha a nova data e o novo horário.");
      return;
    }
    setOcupado(v.id);
    setErro("");
    const { ok, json } = await chamar("/api/agendamentos/acao", {
      id: v.id,
      acao: "remarcar",
      data: novaData,
      hora: novaHora,
      forcar,
    });
    setOcupado(null);
    if (!ok) {
      if (json.conflito && !forcar) {
        if (window.confirm(`${json.error as string} Remarcar mesmo assim?`)) remarcar(v, true);
        return;
      }
      setErro((json.error as string) || "Não consegui remarcar.");
      return;
    }
    setRemarcando(null);
    setAviso("Visita remarcada. A agenda e o Google Calendar já foram atualizados.");
    carregar();
  }

  const ativas = visitas.filter((v) => v.status === "confirmado");
  const confirmadas = ativas.filter((v) => v.confirmacao === "confirmada").length;
  const prazoPassou = new Date() > prazo;

  function situacao(v: VisitaFixa): { texto: string; cor: string } {
    if (v.status === "cancelado") return { texto: "Cancelou · horário liberado", cor: "bg-[#EEF0F4] text-[#5B6573]" };
    if (v.confirmacao === "confirmada") return { texto: "Confirmou", cor: "bg-[#DFF5E8] text-[#1B6B3A]" };
    if (v.confirmacao === "cancelada") return { texto: "Cancelou", cor: "bg-[#FDE8E8] text-[#8A1F1F]" };
    if (v.confirmacao === "remarcar") return { texto: "Pediu outro horário", cor: "bg-[#EDE7FB] text-[#4B34A8]" };
    if (v.confirmacao === "pendente") {
      return prazoPassou
        ? { texto: "Sem resposta", cor: "bg-[#FDE8E8] text-[#8A1F1F]" }
        : { texto: "Aguardando resposta", cor: "bg-[#FFF4DC] text-[#5C3B00]" };
    }
    return { texto: "Mensagem não gerada", cor: "bg-[#EEF0F4] text-[#5B6573]" };
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-white border border-[#E6EAF2] rounded-2xl p-4 flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="font-semibold">
            Semana {formatarDataCurta(inicio)} – {formatarDataCurta(fim)}
          </span>
          <span className="text-sm text-[#5B6573]">
            Prazo para os clientes responderem: domingo às 20:00 (horário de Orlando).
            {ativas.length > 0 && ` ${confirmadas} de ${ativas.length} confirmadas.`}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => gerar()}
            disabled={gerando}
            className="min-h-[44px] px-5 rounded-full border border-[#6B4FD1] bg-white text-[#4B34A8] text-sm font-semibold disabled:opacity-50"
          >
            {gerando ? "Gerando..." : "Gerar confirmação da semana"}
          </button>
          <button
            onClick={() => gerar(true)}
            disabled={gerando}
            className="min-h-[44px] px-5 rounded-full border border-[#E6EAF2] bg-white text-[#233041] text-sm font-semibold disabled:opacity-50"
          >
            Gerar confirmação do mês que vem
          </button>
        </div>
        <span className="text-xs text-[#5B6573]">
          A da semana é gerada sozinha toda quarta (e sábado, se faltar alguma). A do mês seguinte é gerada sozinha no dia 30
          (em fevereiro, no último dia). Use os botões para adiantar ou se alguma visita for criada depois.
        </span>
      </div>

      {aviso && <p className="text-sm rounded-xl bg-[#E6F8F6] text-[#17695F] px-4 py-3">{aviso}</p>}
      {erro && <p className="text-sm rounded-xl bg-[#FDE8E8] text-[#8A1F1F] px-4 py-3">{erro}</p>}
      {carregando && <p className="text-[#5B6573]">Carregando...</p>}
      {!carregando && visitas.length === 0 && (
        <p className="text-[#5B6573]">Nenhuma visita de cliente fixo nessa semana.</p>
      )}

      <div className="flex flex-col gap-3">
        {visitas.map((v) => {
          const p = partesOrlando(v.data_hora);
          const sit = situacao(v);
          const nome = nomes[v.cliente_fixo_id ?? ""] || "Cliente fixo";
          const ativa = v.status === "confirmado";
          return (
            <div key={v.id} className="bg-white border border-[#E6EAF2] rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col">
                  <span className="font-semibold text-lg">{nome}</span>
                  <span className="text-sm text-[#5B6573]">
                    {DIA_CURTO[diaSemana(p.data)]} {formatarDataCurta(p.data)} · {minParaHora12(p.min)}
                  </span>
                </div>
                <span className={`text-xs font-semibold px-3 py-1 rounded-full ${sit.cor}`}>{sit.texto}</span>
              </div>

              {ativa && v.confirmacao === "remarcar" && v.pedido_data && (
                <p className="text-sm text-[#4B34A8] bg-[#F4F1FD] rounded-xl px-3 py-2">
                  Quer: {DIA_CURTO[diaSemana(v.pedido_data)]} {formatarDataCurta(v.pedido_data)}
                  {v.pedido_hora ? ` · ${minParaHora12(hhmmParaMin(v.pedido_hora))}` : ""}
                  {v.pedido_nota ? ` — “${v.pedido_nota}”` : ""}
                </p>
              )}

              {ativa && (
                <div className="flex flex-wrap gap-2">
                  {v.confirmacao === "remarcar" && v.pedido_data && v.pedido_hora && (
                    <button
                      onClick={() => aceitarPedido(v)}
                      disabled={ocupado === v.id}
                      className="min-h-[44px] px-4 rounded-full bg-[#6B4FD1] text-white text-sm font-semibold disabled:opacity-50"
                    >
                      Aceitar: {DIA_CURTO[diaSemana(v.pedido_data)]} {formatarDataCurta(v.pedido_data)} ·{" "}
                      {minParaHora12(hhmmParaMin(v.pedido_hora))}
                    </button>
                  )}
                  {v.confirmacao !== "confirmada" && (
                    <button
                      onClick={() => acao(v, "confirmou")}
                      disabled={ocupado === v.id}
                      className="min-h-[44px] px-4 rounded-full bg-[#17695F] text-white text-sm font-semibold disabled:opacity-50"
                    >
                      {v.confirmacao === "remarcar" ? "Manter horário atual" : "Confirmou"}
                    </button>
                  )}
                  <button
                    onClick={() => acao(v, "liberar")}
                    disabled={ocupado === v.id}
                    className="min-h-[44px] px-4 rounded-full border border-[#E5B4B4] bg-white text-[#9B1C1C] text-sm font-semibold disabled:opacity-50"
                  >
                    Cancelou
                  </button>
                  <button
                    onClick={() => (remarcando === v.id ? setRemarcando(null) : abrirRemarcar(v))}
                    disabled={ocupado === v.id}
                    className="min-h-[44px] px-4 rounded-full border border-[#6B4FD1] bg-white text-[#4B34A8] text-sm font-semibold disabled:opacity-50"
                  >
                    Remarcar
                  </button>
                </div>
              )}

              {ativa && remarcando === v.id && (
                <div className="flex flex-col gap-3 rounded-xl bg-[#F4F1FD] p-3">
                  <span className="text-sm text-[#4B34A8] font-semibold">Remarcar só esta semana</span>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="date"
                      value={novaData}
                      onChange={(e) => setNovaData(e.target.value)}
                      className="min-h-[44px] rounded-xl border border-[#E6EAF2] bg-white px-3 text-base"
                    />
                    <input
                      type="time"
                      step={1800}
                      value={novaHora}
                      onChange={(e) => setNovaHora(e.target.value)}
                      className="min-h-[44px] rounded-xl border border-[#E6EAF2] bg-white px-3 text-base"
                    />
                  </div>
                  <button
                    onClick={() => remarcar(v)}
                    disabled={ocupado === v.id}
                    className="self-start min-h-[44px] px-5 rounded-full bg-[#6B4FD1] text-white text-sm font-semibold disabled:opacity-50"
                  >
                    {ocupado === v.id ? "Remarcando..." : "Salvar novo horário"}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}