"use client";

import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Shift = "morning" | "afternoon";

type NonWorkingDay = {
  id: string;
  date: string;
  description: string | null;
};

const monthNames = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

function oppositeShift(shift: Shift): Shift {
  return shift === "morning"
    ? "afternoon"
    : "morning";
}

function shiftLabel(shift: Shift) {
  return shift === "morning"
    ? "Mañana"
    : "Tarde";
}

function formatSpanishDate(value: string) {
  const [year, month, day] = value.split("-");

  return `${day}/${month}/${year}`;
}

export default function CalendarioPage() {
  const currentYear = new Date().getFullYear();

  const [year, setYear] =
    useState(currentYear);

  const [januaryShift, setJanuaryShift] =
    useState<Shift>("morning");

  const [yearConfigured, setYearConfigured] =
    useState(false);

  const [nonWorkingDays, setNonWorkingDays] =
    useState<NonWorkingDay[]>([]);

  const [newDate, setNewDate] =
    useState("");

  const [description, setDescription] =
    useState("");

  const [message, setMessage] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  async function loadCalendar() {
    setLoading(true);
    setMessage("");

    const yearResult = await supabase
      .from("year_shift_settings")
      .select("group_a_january_shift")
      .eq("year", year)
      .maybeSingle();

    if (yearResult.error) {
      setMessage(
        "ERROR cargando configuración: " +
          yearResult.error.message
      );

      setLoading(false);
      return;
    }

    if (yearResult.data) {
      setJanuaryShift(
        yearResult.data
          .group_a_january_shift as Shift
      );

      setYearConfigured(true);
    } else {
      setJanuaryShift("morning");
      setYearConfigured(false);
    }

    const daysResult = await supabase
      .from("non_working_days")
      .select("*")
      .gte("date", `${year}-01-01`)
      .lte("date", `${year}-12-31`)
      .order("date");

    if (daysResult.error) {
      setMessage(
        "ERROR cargando días no laborables: " +
          daysResult.error.message
      );

      setLoading(false);
      return;
    }

    setNonWorkingDays(
      (daysResult.data ?? []) as NonWorkingDay[]
    );

    setLoading(false);
  }

  useEffect(() => {
    loadCalendar();
  }, [year]);

  async function saveYearSettings() {
    setMessage("");

    const { error } = await supabase
      .from("year_shift_settings")
      .upsert(
        {
          year,
          group_a_january_shift:
            januaryShift,
        },
        {
          onConflict: "year",
        }
      );

    if (error) {
      setMessage(
        "ERROR: " + error.message
      );

      return;
    }

    setYearConfigured(true);

    setMessage(
      `Calendario ${year} guardado correctamente.`
    );
  }

  async function addNonWorkingDay(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setMessage("");

    if (!newDate) {
      setMessage(
        "Debes indicar una fecha."
      );

      return;
    }

    const { error } = await supabase
      .from("non_working_days")
      .insert({
        date: newDate,
        description:
          description.trim() || null,
      });

    if (error) {
      if (error.code === "23505") {
        setMessage(
          "Esa fecha ya está registrada."
        );
      } else {
        setMessage(
          "ERROR: " + error.message
        );
      }

      return;
    }

    setNewDate("");
    setDescription("");

    setMessage(
      "Día no laborable añadido."
    );

    await loadCalendar();
  }

  async function deleteNonWorkingDay(
    id: string
  ) {
    const confirmed = window.confirm(
      "¿Eliminar este día no laborable?"
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from("non_working_days")
      .delete()
      .eq("id", id);

    if (error) {
      setMessage(
        "ERROR: " + error.message
      );

      return;
    }

    setMessage(
      "Día eliminado."
    );

    await loadCalendar();
  }

  function getMonthShift(
    monthIndex: number
  ): Shift {
    if (monthIndex % 2 === 0) {
      return januaryShift;
    }

    return oppositeShift(
      januaryShift
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 p-8">
      <div className="mx-auto max-w-7xl">

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">
              Calendario laboral
            </h1>

            <p className="mt-2 text-slate-600">
              Turnos anuales, festivos y días no laborables.
            </p>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Año
            </label>

            <input
              type="number"
              min="2020"
              max="2100"
              value={year}
              onChange={(event) =>
                setYear(
                  Number(
                    event.target.value
                  )
                )
              }
              className="w-32 rounded-lg border border-slate-300 bg-white px-4 py-2"
            />
          </div>
        </div>

        {message && (
          <div className="mt-6 rounded-lg bg-white p-4 text-sm shadow-sm">
            {message}
          </div>
        )}

        {loading ? (
          <p className="mt-8">
            Cargando calendario...
          </p>
        ) : (
          <>
            <LaborOverview key={year} year={year} holidays={nonWorkingDays} />

            {/* CONFIGURACIÓN ANUAL */}

            <section className="mt-8 rounded-xl bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold">
                    Rotación {year}
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    Define únicamente cómo empieza enero.
                  </p>
                </div>

                <span
                  className={
                    yearConfigured
                      ? "rounded-full bg-green-100 px-3 py-1 text-sm font-medium text-green-700"
                      : "rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-700"
                  }
                >
                  {yearConfigured
                    ? "Configurado"
                    : "Pendiente"}
                </span>
              </div>

              <div className="mt-6 grid gap-5 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Grupo A empieza enero de
                  </label>

                  <select
                    value={januaryShift}
                    onChange={(event) =>
                      setJanuaryShift(
                        event.target
                          .value as Shift
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    <option value="morning">
                      Mañana
                    </option>

                    <option value="afternoon">
                      Tarde
                    </option>
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Grupo B empieza enero de
                  </label>

                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                    {shiftLabel(
                      oppositeShift(
                        januaryShift
                      )
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={saveYearSettings}
                className="mt-6 rounded-lg bg-slate-900 px-5 py-2 font-medium text-white"
              >
                Guardar configuración anual
              </button>
            </section>

            {/* RESUMEN DE TURNOS */}

            <section className="mt-8 rounded-xl bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold">
                Resumen de turnos
              </h2>

              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-4 py-3">
                        Mes
                      </th>

                      <th className="px-4 py-3">
                        Grupo A
                      </th>

                      <th className="px-4 py-3">
                        Grupo B
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {monthNames.map(
                      (month, index) => {
                        const groupA =
                          getMonthShift(
                            index
                          );

                        const groupB =
                          oppositeShift(
                            groupA
                          );

                        return (
                          <tr key={month}>
                            <td className="px-4 py-3 font-medium">
                              {month}
                            </td>

                            {index === 7 ? (
                              <>
                                <td className="px-4 py-3 font-semibold">
                                  Rotación semanal
                                </td>

                                <td className="px-4 py-3 font-semibold">
                                  Rotación semanal
                                </td>
                              </>
                            ) : (
                              <>
                                <td className="px-4 py-3">
                                  {shiftLabel(
                                    groupA
                                  )}
                                </td>

                                <td className="px-4 py-3">
                                  {shiftLabel(
                                    groupB
                                  )}
                                </td>
                              </>
                            )}
                          </tr>
                        );
                      }
                    )}
                  </tbody>
                </table>
              </div>

              <p className="mt-4 text-sm text-slate-500">
                Los cambios de mes se calculan por semanas
                de lunes a viernes. La semana pertenece al
                mes que tenga al menos 3 de los 5 días.
              </p>

              <p className="mt-1 text-sm text-slate-500">
                En agosto el cambio de mañana/tarde se realiza
                semanalmente.
              </p>
            </section>

            {/* DÍAS NO LABORABLES */}

            <section className="mt-8 rounded-xl bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold">
                Festivos y días no laborables
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Estos días no hacen avanzar la rueda de puestos.
              </p>

              <form
                onSubmit={addNonWorkingDay}
                className="mt-6 grid gap-4 md:grid-cols-[200px_1fr_auto]"
              >
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Fecha
                  </label>

                  <input
                    type="date"
                    value={newDate}
                    onChange={(event) =>
                      setNewDate(
                        event.target.value
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Descripción
                  </label>

                  <input
                    value={description}
                    onChange={(event) =>
                      setDescription(
                        event.target.value
                      )
                    }
                    placeholder="Ej. Festivo local"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-5 py-2 font-medium text-white"
                  >
                    Añadir
                  </button>
                </div>
              </form>

              <div className="mt-6 overflow-hidden rounded-lg border border-slate-200">
                {nonWorkingDays.length ===
                0 ? (
                  <p className="p-6 text-slate-500">
                    No hay días no laborables registrados para {year}.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {nonWorkingDays.map(
                      (day) => (
                        <div
                          key={day.id}
                          className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                        >
                          <div>
                            <p className="font-medium">
                              {formatSpanishDate(
                                day.date
                              )}
                            </p>

                            <p className="mt-1 text-sm text-slate-500">
                              {day.description ??
                                "Día no laborable"}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              deleteNonWorkingDay(
                                day.id
                              )
                            }
                            className="rounded-lg border border-red-300 px-3 py-2 text-sm text-red-700"
                          >
                            Eliminar
                          </button>
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}

type LaborSettings = { vacation_days: number; personal_leave_minutes: number; normal_day_minutes: number; august_day_minutes: number; special_day_minutes: number };
type SpecialDay = { date: string; description: string; day_type: string };
type Balance = { employee_id: string; employee_name: string; active: boolean; vacation_entitlement_days: number; vacation_taken_days: number; vacation_planned_days: number; vacation_unallocated_days: number; personal_entitlement_minutes: number; personal_taken_minutes: number; personal_planned_minutes: number; personal_unallocated_minutes: number; personal_conflict_entries: number };
type PersonalLeave = { id: string; employee_id: string; leave_date: string; minutes: number; notes: string | null };
type EmployeeShift = { id: string; shift_mode: string; rotation_group: string | null };
function laborDate(year: number, month: number, day: number) {
  return [String(year), String(month + 1).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
}
function laborHours(minutes: number) {
  const sign = minutes < 0 ? "-" : "";
  const value = Math.abs(minutes);
  return sign + Math.floor(value / 60) + " h" + (value % 60 ? " " + value % 60 + " min" : "");
}
function LaborOverview({ year, holidays }: { year: number; holidays: NonWorkingDay[] }) {
  const [settings, setSettings] = useState<LaborSettings | null>(null);
  const [special, setSpecial] = useState<SpecialDay[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [entries, setEntries] = useState<PersonalLeave[]>([]);
  const [shifts, setShifts] = useState<EmployeeShift[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [onlyPending, setOnlyPending] = useState(false);
  const [employee, setEmployee] = useState("");
  const [date, setDate] = useState("");
  const [hours, setHours] = useState("0");
  const [minutes, setMinutes] = useState("0");
  const [notes, setNotes] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setStatus("loading");
      setError("");
      const results = await Promise.all([
        supabase.from("warehouse_annual_labor_settings").select("vacation_days,personal_leave_minutes,normal_day_minutes,august_day_minutes,special_day_minutes").eq("year", year).maybeSingle(),
        supabase.from("warehouse_special_workdays").select("date,description,day_type").gte("date", year + "-01-01").lte("date", year + "-12-31"),
        supabase.rpc("warehouse_leave_balances", { target_year: year }),
        supabase.from("warehouse_personal_leave").select("id,employee_id,leave_date,minutes,notes").gte("leave_date", year + "-01-01").lte("leave_date", year + "-12-31").order("leave_date"),
        supabase.from("employees").select("id,shift_mode,rotation_group"),
      ]);
      if (cancelled) return;
      const failure = results.find(r => r.error)?.error;
      if (failure) { setError(failure.message); setStatus("error"); return; }
      setSettings(results[0].data as LaborSettings | null);
      setSpecial((results[1].data ?? []) as SpecialDay[]);
      setBalances((results[2].data ?? []) as Balance[]);
      setEntries((results[3].data ?? []) as PersonalLeave[]);
      setShifts((results[4].data ?? []) as EmployeeShift[]);
      setStatus("ready");
    }
    void load().catch(() => { if (!cancelled) { setError("No se pudo cargar el calendario."); setStatus("error"); } });
    return () => { cancelled = true; };
  }, [year, revision, holidays]);
  const closed = new Map(holidays.map(d => [d.date, d.description ?? "Festivo"]));
  const specialMap = new Map(special.map(d => [d.date, d]));
  const months = monthNames.map((name, month) => {
    const first = (new Date(year, month, 1).getDay() + 6) % 7;
    const count = new Date(year, month + 1, 0).getDate();
    let workdays = 0, total = 0;
    for (let d = 1; d <= count; d++) {
      const key = laborDate(year, month, d);
      if ((first + d - 1) % 7 >= 5 || closed.has(key)) continue;
      workdays++;
      if (settings) total += specialMap.has(key) ? settings.special_day_minutes : month === 7 ? settings.august_day_minutes : settings.normal_day_minutes;
    }
    return { name, month, first, count, workdays, total };
  });
  const annualDays = months.reduce((sum, m) => sum + m.workdays, 0);
  const annualMinutes = months.reduce((sum, m) => sum + m.total, 0);
  const visible = balances.filter(b => {
    const shift = shifts.find(s => s.id === b.employee_id);
    const groupKey = shift?.rotation_group || shift?.shift_mode || "";
    return (showInactive || b.active) && b.employee_name.toLowerCase().includes(search.toLowerCase()) && (!group || groupKey === group) && (!onlyPending || b.vacation_unallocated_days > 0 || b.personal_unallocated_minutes > 0);
  });
  const groups = Array.from(new Set(shifts.map(s => s.rotation_group || s.shift_mode))).sort();
  function clearForm() { setEditing(null); setEmployee(""); setDate(""); setHours("0"); setMinutes("0"); setNotes(""); }
  async function saveLeave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !settings || status !== "ready") return;
    const amount = Number(hours) * 60 + Number(minutes);
    const dateValid = /^\d{4}-\d{2}-\d{2}$/.test(date) && date.startsWith(year + "-");
    if (!employee || !dateValid || !Number.isInteger(amount) || amount <= 0 || Number(minutes) < 0 || Number(minutes) > 59 || Number(hours) < 0 || !Number.isInteger(Number(hours))) { setNotice("Selecciona trabajador, fecha del año y duración válida."); return; }
    setSaving(true); setNotice("");
    const payload = { employee_id: employee, leave_date: date, minutes: amount, notes: notes.trim() || null };
    try {
      const result = editing ? await supabase.from("warehouse_personal_leave").update(payload).eq("id", editing).select("id").single() : await supabase.from("warehouse_personal_leave").insert(payload).select("id").single();
      if (result.error) { setNotice("No se ha guardado: " + result.error.message); return; }
      clearForm(); setNotice("Registro guardado."); setRevision(r => r + 1);
    } catch { setNotice("No se ha podido guardar el registro."); } finally { setSaving(false); }
  }
  async function deleteLeave(id: string) {
    if (saving || !window.confirm("¿Eliminar este registro de libre disposición?")) return;
    setSaving(true); setNotice("");
    try {
      const result = await supabase.from("warehouse_personal_leave").delete().eq("id", id).select("id").single();
      if (result.error) { setNotice("No se ha eliminado: " + result.error.message); return; }
      if (editing === id) clearForm();
      setNotice("Registro eliminado."); setRevision(r => r + 1);
    } catch { setNotice("No se ha podido eliminar el registro."); } finally { setSaving(false); }
  }
  const inputClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
  return (
    <section className="mt-8 space-y-6">
      <div className="rounded-xl bg-white p-5 shadow-sm">
        <h2 className="text-xl font-semibold text-slate-900">Calendario anual {year}</h2>
        <p className="mt-1 text-sm text-slate-600">Los días azules son laborables. Los festivos no consumen vacaciones.</p>
        {status === "loading" && <p className="mt-3 text-sm">Cargando condiciones laborales…</p>}
        {status === "error" && <p role="alert" className="mt-3 rounded bg-red-50 p-3 text-sm text-red-800">No se han cargado los saldos y horarios: {error} <button type="button" className="underline" onClick={() => setRevision(r => r + 1)}>Reintentar</button></p>}
        {status === "ready" && !settings && <p className="mt-3 text-sm text-amber-800">No hay condiciones laborales configuradas para este año.</p>}
        {settings && status === "ready" && <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[["Días laborables", String(annualDays)], ["Horas antes de permisos", laborHours(annualMinutes)], ["Vacaciones por trabajador", settings.vacation_days + " días"], ["Libre disposición", laborHours(settings.personal_leave_minutes)]].map(([label, value]) => <div key={label} className="rounded-lg border border-slate-200 bg-slate-50 p-3"><p className="text-xs text-slate-600">{label}</p><p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{value}</p></div>)}
        </div>}
        <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-700">
          <span><span className="mr-1 inline-block h-3 w-3 rounded border border-slate-300 bg-white"/>Laborable</span>
          <span><span className="mr-1 inline-block h-3 w-3 rounded bg-sky-200"/>Horario especial (laborable)</span>
          <span><span className="mr-1 inline-block h-3 w-3 rounded bg-red-200"/>Festivo</span>
          <span><span className="mr-1 inline-block h-3 w-3 rounded bg-slate-200"/>Fin de semana</span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {months.map(m => <div key={m.name} className="rounded-lg border border-slate-200 p-3">
            <div className="mb-2 flex items-center justify-between gap-1"><h3 className="font-semibold">{m.name}</h3><span className="text-xs text-slate-600">{m.workdays} d{settings && status === "ready" ? " · " + laborHours(m.total) : ""}</span></div>
            <div className="grid grid-cols-7 gap-1 text-center text-xs">
              {["L","M","X","J","V","S","D"].map(d => <span key={d} className="py-1 font-medium text-slate-500">{d}</span>)}
              {Array.from({ length: m.first }, (_, i) => <span key={"empty"+i}/>)}
              {Array.from({ length: m.count }, (_, i) => {
                const d = i + 1, key = laborDate(year, m.month, d), holiday = closed.get(key), specialDay = specialMap.get(key), weekend = (m.first + i) % 7 >= 5;
                const label = holiday ?? (weekend ? "Fin de semana" : specialDay?.description ?? "Laborable");
                return <span key={key} title={formatSpanishDate(key) + ": " + label} aria-label={formatSpanishDate(key) + ": " + label} className={"rounded py-1.5 font-medium " + (holiday ? "bg-red-100 text-red-800" : weekend ? "bg-slate-100 text-slate-500" : specialDay ? "bg-sky-200 text-sky-900" : "border border-slate-100 text-slate-800")}>{d}</span>;
              })}
            </div>
          </div>)}
        </div>
      </div>
      {status === "ready" && settings && <>
        <div className="rounded-xl bg-white p-5 shadow-sm">
          <h2 className="text-xl font-semibold">Vacaciones y libre disposición</h2>
          <p className="mt-1 text-sm text-slate-600">Los saldos se calculan sobre las ausencias registradas y la fecha actual, no sobre fichajes. Pendiente = asignado menos consumido y planificado. Los valores negativos indican exceso.</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <input aria-label="Buscar trabajador" placeholder="Buscar trabajador" value={search} onChange={e => setSearch(e.target.value)} className="rounded-lg border px-3 py-2 text-sm"/>
            <select aria-label="Grupo o modalidad de turno" value={group} onChange={e => setGroup(e.target.value)} className="rounded-lg border px-3 py-2 text-sm"><option value="">Todos los grupos y modalidades</option>{groups.map(g => <option key={g} value={g}>{g}</option>)}</select>
            <label className="text-sm"><input type="checkbox" checked={showInactive} onChange={e => setShowInactive(e.target.checked)} className="mr-2"/>Incluir inactivos</label>
            <label className="text-sm"><input type="checkbox" checked={onlyPending} onChange={e => setOnlyPending(e.target.checked)} className="mr-2"/>Solo con saldo pendiente</label>
            <a href="/ausencias" className="ml-auto rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">Gestionar vacaciones</a>
          </div>
          <div className="mt-4 overflow-x-auto"><table className="w-full whitespace-nowrap text-left text-sm">
            <thead className="bg-slate-50"><tr><th className="p-3" rowSpan={2}>Trabajador</th><th className="p-3 text-center" colSpan={4}>Vacaciones (días)</th><th className="p-3 text-center" colSpan={4}>Libre disposición</th></tr><tr>{["Asignados","Disfrutados","Planificados","Pendientes","Asignadas","Consumidas","Planificadas","Pendientes"].map((label,i) => <th key={i} className="p-2 text-right">{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{visible.map(b => <tr key={b.employee_id}>
              <th className="p-3 font-medium">{b.employee_name}{!b.active && <span className="ml-1 text-xs text-slate-500">(inactivo)</span>}{b.personal_conflict_entries > 0 && <span className="block text-xs text-red-700">{b.personal_conflict_entries} conflicto(s) de libre disposición</span>}</th>
              {[b.vacation_entitlement_days,b.vacation_taken_days,b.vacation_planned_days,b.vacation_unallocated_days].map((n,i) => <td key={i} className={"p-2 text-right tabular-nums " + (n<0 ? "font-bold text-red-700" : i===3 ? "font-semibold text-emerald-700" : "")}>{n}</td>)}
              {[b.personal_entitlement_minutes,b.personal_taken_minutes,b.personal_planned_minutes,b.personal_unallocated_minutes].map((n,i) => <td key={i} className={"p-2 text-right tabular-nums " + (n<0 ? "font-bold text-red-700" : i===3 ? "font-semibold text-emerald-700" : "")}>{laborHours(n)}</td>)}
            </tr>)}</tbody>
          </table>{visible.length === 0 && <p className="p-4 text-sm text-slate-600">No hay trabajadores que coincidan con los filtros.</p>}</div>
        </div>
        <div className="rounded-xl bg-white p-5 shadow-sm">
          <h2 className="text-xl font-semibold">Registro de libre disposición</h2>
          <p className="mt-1 text-sm text-slate-600">Un registro por trabajador y fecha. Para sumar o corregir horas de ese día, utiliza Editar.</p>
          {notice && <p role="status" className="mt-3 rounded bg-slate-100 p-3 text-sm">{notice}</p>}
          <form onSubmit={saveLeave} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-sm">Trabajador<select required value={employee} onChange={e=>setEmployee(e.target.value)} className={inputClass}><option value="">Seleccionar</option>{balances.filter(b => b.active || b.employee_id===employee).map(b=><option key={b.employee_id} value={b.employee_id}>{b.employee_name}</option>)}</select></label>
            <label className="text-sm">Fecha<input required type="date" min={year+"-01-01"} max={year+"-12-31"} value={date} onChange={e=>setDate(e.target.value)} className={inputClass}/></label>
            <label className="text-sm">Horas<input required type="number" min="0" max="24" step="1" value={hours} onChange={e=>setHours(e.target.value)} className={inputClass}/></label>
            <label className="text-sm">Minutos<input required type="number" min="0" max="59" step="1" value={minutes} onChange={e=>setMinutes(e.target.value)} className={inputClass}/></label>
            <label className="text-sm">Observaciones<input value={notes} onChange={e=>setNotes(e.target.value)} className={inputClass}/></label>
            <div className="flex gap-2 sm:col-span-2"><button disabled={saving} type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{editing ? "Guardar cambios" : "Registrar horas"}</button>{editing && <button type="button" onClick={clearForm} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button>}</div>
          </form>
          <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50"><tr>{["Fecha","Trabajador","Duración","Observaciones","Acciones"].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody className="divide-y">{entries.map(e=><tr key={e.id}><td className="p-3">{formatSpanishDate(e.leave_date)}</td><td className="p-3">{balances.find(b=>b.employee_id===e.employee_id)?.employee_name ?? "Trabajador"}</td><td className="p-3">{laborHours(e.minutes)}</td><td className="p-3">{e.notes || "—"}</td><td className="p-3 whitespace-nowrap"><button disabled={saving} type="button" className="mr-3 underline" onClick={()=>{setEditing(e.id);setEmployee(e.employee_id);setDate(e.leave_date);setHours(String(Math.floor(e.minutes/60)));setMinutes(String(e.minutes%60));setNotes(e.notes??"");setNotice("Editando registro del "+formatSpanishDate(e.leave_date));}}>Editar</button><button disabled={saving} type="button" className="text-red-700 underline" onClick={()=>void deleteLeave(e.id)}>Eliminar</button></td></tr>)}</tbody></table>{entries.length===0 && <p className="p-3 text-sm text-slate-600">No hay registros para este año.</p>}</div>
        </div>
      </>}
    </section>
  );
}
