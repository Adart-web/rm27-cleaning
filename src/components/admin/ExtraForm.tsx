"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { HORAS_INICIO } from "@/lib/clientes";
import { formatHora12 } from "@/lib/time";

type ClienteOpcao = { id: string; nome: string; hora_inicio: string; duracao_min: number };

// Adiciona uma visita extra para um cliente fixo numa data específica,
// sem mexer no cadastro dele.
export default function ExtraForm({
  dataInicial,
  onFechar,
  onConcluido,
}: {
  dataInicial: string;
  onFechar: () => void;
  onConcluido: () => void;
}) {
  const [clientes, setClientes] = useState<ClienteOpcao[]>([]);
  const [clienteId, setClienteId] = useState("");
  const [data, setData] = useState(dataInicial);
  const [hora, setHora] = useState("09:00");
  const [duracaoH, setDuracaoH] = useState("2");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [conflito, setConflito] = useState(false);

  useEffect(() => {
    supabase
      .from("clientes_fixos")
      .select("id, nome, hora_inicio, duracao_min")
      .eq("status", "ativo")
      .order("nome")
      .then(({ data: lista }) => setClientes((lista ?? []) as ClienteOpcao[]));
  }, []);

  function escolher(id: string) {
    setClienteId(id);
    const c = clientes.find((x) => x.id === id);
    if (c) {
      const h = c.hora_inicio.slice(0, 5);
      if (HORAS_INICIO.includes(h)) setHora(h);
      setDuracaoH(String(Math.round((c.duracao_min / 60) * 2) / 2));
    }
  }

  async function salvar(forcar = false) {
    setErro(null);
    if (!clienteId) {
      setErro("Escolha o cliente.");
      return;
    }
    setEnviando(true);
    const { data: sess } = await supabase.auth.getSession();
    const res = await fetch("/api/agendamentos/extra", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sess.session?.access_token ?? ""}`,
      },
      body: JSON.stringify({
        clienteId,
        data,
        hora,
        duracaoMin: Math.round(Number(duracaoH.replace(",", ".")) * 60),
        forcar,
      }),
    });
    const j = await res.json().catch(() => ({}));
    setEnviando(false);
    if (!res.ok) {
      setConflito(Boolean(j.conflito));
      setErro(j.error || "Não consegui adicionar a visita.");
      return;
    }
    onConcluido();
    onFechar();
  }

  const campo = "h-11 rounded-xl border border-[#E6EAF2] px-3 bg-white w-full";

  return (
    <div className="fixed inset-0 z-[60] bg-black/40 flex items-end md:items-center justify-center p-0 md:p-4">
      <div className="bg-white w-full md:max-w-md rounded-t-2xl md:rounded-2xl p-5 flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-lg">Data extra · cliente fixo</h2>
          <button onClick={onFechar} className="h-9 px-3 rounded-lg border border-[#E6EAF2] text-sm">
            Fechar
          </button>
        </div>

        <label className="flex flex-col gap-1 text-sm">
          Cliente
          <select value={clienteId} onChange={(e) => escolher(e.target.value)} className={campo}>
            <option value="">Escolha…</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Data
            <input type="date" value={data} onChange={(e) => setData(e.target.value)} className={campo} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Horário
            <select value={hora} onChange={(e) => setHora(e.target.value)} className={campo}>
              {HORAS_INICIO.map((h) => (
                <option key={h} value={h}>
                  {formatHora12(h)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="flex flex-col gap-1 text-sm">
          Duração (horas)
          <input
            inputMode="decimal"
            value={duracaoH}
            onChange={(e) => setDuracaoH(e.target.value)}
            className={campo}
          />
        </label>

        {erro && <p className="text-sm text-[#A32F2F]">{erro}</p>}

        {conflito ? (
          <button
            onClick={() => salvar(true)}
            disabled={enviando}
            className="h-11 rounded-xl bg-[#9B1C1C] text-white font-semibold disabled:opacity-60"
          >
            {enviando ? "Adicionando…" : "Adicionar mesmo assim"}
          </button>
        ) : (
          <button
            onClick={() => salvar()}
            disabled={enviando}
            className="h-11 rounded-xl bg-[#6B4FD1] text-white font-semibold disabled:opacity-60"
          >
            {enviando ? "Adicionando…" : "Adicionar visita"}
          </button>
        )}
        <p className="text-xs text-[#5B6573]">
          Vale só para esta data. O cadastro do cliente não muda e o valor é o da visita dele.
        </p>
      </div>
    </div>
  );
}