import { NextRequest, NextResponse } from "next/server";
import { exigirAdmin } from "@/lib/authAdmin";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { createCalendarEvent, deleteCalendarEvent, getBusyIntervals } from "@/lib/googleCalendar";
import { orlandoToDate } from "@/lib/time";
import { diaSemana } from "@/lib/clientes";

// Visita extra de um cliente fixo numa data específica (além das datas do cadastro).
// Não mexe no cadastro do cliente: só cria esta visita avulsa no calendário.
export async function POST(request: NextRequest) {
  if (!(await exigirAdmin(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const b = (await request.json()) as {
      clienteId?: string;
      data?: string;
      hora?: string;
      duracaoMin?: number;
      forcar?: boolean;
    };

    const data = b.data ?? "";
    const hora = b.hora ?? "";
    if (!b.clienteId) return NextResponse.json({ error: "Escolha o cliente" }, { status: 400 });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !/^\d{2}:\d{2}$/.test(hora)) {
      return NextResponse.json({ error: "Informe a data e o horário" }, { status: 400 });
    }
    if (diaSemana(data) === 0) {
      return NextResponse.json({ error: "Não trabalhamos aos domingos" }, { status: 400 });
    }
    const inicio = orlandoToDate(data, hora);
    if (inicio <= new Date()) {
      return NextResponse.json({ error: "Esse horário já passou" }, { status: 400 });
    }

    const { data: c } = await supabaseAdmin
      .from("clientes_fixos")
      .select("id, nome, endereco, telefone, valor, observacoes, duracao_min, equipe, status")
      .eq("id", b.clienteId)
      .maybeSingle();
    if (!c) return NextResponse.json({ error: "Cliente não encontrado" }, { status: 404 });

    const duracao =
      b.duracaoMin && b.duracaoMin >= 60 && b.duracaoMin <= 480
        ? Math.round(b.duracaoMin)
        : c.duracao_min ?? 120;
    const fim = new Date(inicio.getTime() + duracao * 60000);

    // já existe visita desse cliente exatamente nesse horário?
    const { data: igual } = await supabaseAdmin
      .from("agendamentos")
      .select("id")
      .eq("cliente_fixo_id", c.id)
      .eq("status", "confirmado")
      .eq("data_hora", inicio.toISOString())
      .maybeSingle();
    if (igual) {
      return NextResponse.json({ error: "Esse cliente já tem visita nesse horário." }, { status: 400 });
    }

    if (!b.forcar) {
      const busy = await getBusyIntervals(
        new Date(inicio.getTime() - 3600000).toISOString(),
        new Date(fim.getTime() + 3600000).toISOString()
      );
      if (busy.some((x) => inicio < x.end && fim > x.start)) {
        return NextResponse.json(
          { conflito: true, error: "Já tem compromisso ou bloqueio nesse horário." },
          { status: 409 }
        );
      }
    }

    const descricao = [
      c.endereco ? `Endereço: ${c.endereco}` : null,
      c.telefone ? `Tel: ${c.telefone}` : null,
      c.valor != null ? `Valor: $${c.valor}` : null,
      c.observacoes ? `Obs: ${c.observacoes}` : null,
      "Visita extra (fora do cadastro)",
    ]
      .filter(Boolean)
      .join("\n");

    const eventId = await createCalendarEvent({
      summary: `RM27 — ${c.nome} (fixo, extra)`,
      description: descricao,
      startISO: inicio.toISOString(),
      endISO: fim.toISOString(),
    });
    if (!eventId) throw new Error("o Google não devolveu o ID do evento");

    const { error: insErr } = await supabaseAdmin.from("agendamentos").insert({
      cliente_fixo_id: c.id,
      tipo: "fixo",
      data_hora: inicio.toISOString(),
      duracao_min: duracao,
      google_event_id: eventId,
      status: "confirmado",
      confirmacao: "confirmada", // combinado direto com o cliente
      equipe: c.equipe,
    });
    if (insErr) {
      await deleteCalendarEvent(eventId);
      throw new Error(insErr.message);
    }

    return NextResponse.json({ success: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Unknown error" }, { status: 500 });
  }
}