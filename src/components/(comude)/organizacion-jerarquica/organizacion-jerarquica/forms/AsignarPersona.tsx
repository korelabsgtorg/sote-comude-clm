"use client";

import { useMemo, useState } from "react";
import { Briefcase, Check, Loader2, Search, X } from "lucide-react";
import { toast } from "react-toastify";
import { cn } from "@/lib/utils";
import {
  useAsignarPersonaAPuesto,
  usePersonasParaAsignar,
} from "../lib/hooks";
import { asignarPersonaSchema, type ProfileOpcion } from "../lib/zod";
import {
  EstructuraFormShell,
  FormFooter,
  FormInput,
  FormSubmitButton,
  modalActionMessage,
} from "./EstructuraFormShell";

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

function PersonaSearchField({
  personas,
  puestoId,
  profileId,
  onSelect,
  onClear,
}: {
  personas: ProfileOpcion[];
  puestoId: string;
  profileId: string | null;
  onSelect: (persona: ProfileOpcion) => void;
  onClear: () => void;
}) {
  const [query, setQuery] = useState("");

  const selected = useMemo(
    () => personas.find((p) => p.id === profileId) ?? null,
    [personas, profileId],
  );

  const filtered = useMemo(() => {
    const term = normalizeSearchText(query.trim());
    if (term.length < 1) return personas;
    return personas.filter(
      (p) =>
        normalizeSearchText(p.nombre).includes(term) ||
        (p.email ? normalizeSearchText(p.email).includes(term) : false),
    );
  }, [personas, query]);

  return (
    <div className="space-y-2">
      {/* Barra de búsqueda siempre activa */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <FormInput
          id="persona-puesto"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nombre o correo..."
          autoComplete="off"
          autoFocus
          className="h-9 pl-9 pr-9"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Limpiar búsqueda"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {/* Barra compacta de conteo y limpieza de selección (sin duplicar el nombre) */}
      <div className="flex h-6 items-center justify-between px-1 text-xs">
        <span className="text-muted-foreground">
          {filtered.length}{" "}
          {filtered.length === 1 ? "persona" : "personas"}
        </span>
        {selected && (
          <button
            type="button"
            onClick={onClear}
            className="cursor-pointer font-semibold text-celeste-trifinio transition-colors hover:text-destructive"
          >
            Quitar selección
          </button>
        )}
      </div>

      {/* Lista con altura fija para que el modal no cambie de tamaño al filtrar */}
      <div className="h-64 overflow-y-auto rounded-xl border border-border/60 bg-zinc-50/70 dark:bg-zinc-900/50">
        {filtered.length === 0 ? (
          <div className="flex h-full items-center justify-center px-3 text-center text-xs text-muted-foreground">
            Sin coincidencias para &ldquo;{query.trim()}&rdquo;
          </div>
        ) : (
          <ul className="divide-y divide-border/40">
            {filtered.map((persona) => {
              const isSelected = profileId === persona.id;
              const ocupadoEnOtro =
                persona.puesto_id &&
                persona.puesto_id !== puestoId &&
                persona.puesto_nombre;

              return (
                <li key={persona.id}>
                  <button
                    type="button"
                    onClick={() => (isSelected ? onClear() : onSelect(persona))}
                    className={cn(
                      "flex w-full cursor-pointer items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-celeste-trifinio/10",
                      isSelected && "bg-celeste-trifinio/12",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {persona.nombre}
                      </p>
                      {(persona.email || ocupadoEnOtro) && (
                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                          {[
                            persona.email,
                            ocupadoEnOtro ? persona.puesto_nombre : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {ocupadoEnOtro && !isSelected && (
                        <span className="hidden max-w-28 truncate rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground sm:inline-block">
                          En otro puesto
                        </span>
                      )}
                      <span
                        className={cn(
                          "flex size-5 items-center justify-center rounded-full border transition-colors",
                          isSelected
                            ? "border-celeste-trifinio bg-celeste-trifinio text-white"
                            : "border-border/70 bg-background/60 text-transparent",
                        )}
                      >
                        <Check className="size-3" strokeWidth={3} />
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function AsignarPersonaBody({
  puestoId,
  puestoNombre,
  onClose,
}: {
  puestoId: string;
  puestoNombre: string;
  onClose: () => void;
}) {
  const { data, isLoading, isError } = usePersonasParaAsignar(puestoId, true);
  const asignar = useAsignarPersonaAPuesto();
  const [selectedOverride, setSelectedOverride] = useState<
    string | null | undefined
  >(undefined);

  const profileId =
    selectedOverride !== undefined
      ? selectedOverride
      : (data?.titularActualId ?? null);

  const guardando = asignar.isPending;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const values = asignarPersonaSchema.safeParse({
      puesto_id: puestoId,
      profile_id: profileId,
    });

    if (!values.success) {
      toast.warn("Seleccione una persona válida.");
      return;
    }

    const res = await asignar.mutateAsync(values.data);
    if (res.success) {
      toast.success(
        values.data.profile_id
          ? "Persona asignada al puesto."
          : "Se quitó la persona del puesto.",
      );
      onClose();
      return;
    }

    toast.error(
      modalActionMessage(res.error ?? undefined, "No se pudo asignar."),
    );
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col space-y-2">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Briefcase className="size-3.5 shrink-0 text-celeste-trifinio" />
        <span>Puesto:</span>
        <span className="truncate font-semibold text-foreground">
          {puestoNombre}
        </span>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin text-celeste-trifinio" />
          Cargando usuarios...
        </div>
      )}

      {!isLoading && isError && (
        <p className="py-4 text-sm font-semibold text-destructive">
          No se pudieron cargar los usuarios.
        </p>
      )}

      {!isLoading && !isError && data && (
        <PersonaSearchField
          personas={data.personas}
          puestoId={puestoId}
          profileId={profileId}
          onSelect={(persona) => setSelectedOverride(persona.id)}
          onClear={() => setSelectedOverride(null)}
        />
      )}

      <FormFooter className="mt-1">
        <FormSubmitButton disabled={guardando || isLoading}>
          {guardando ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Guardando...
            </>
          ) : (
            "Guardar"
          )}
        </FormSubmitButton>
      </FormFooter>
    </form>
  );
}

export function AsignarPersonaPuesto({
  open,
  onOpenChange,
  puestoId,
  puestoNombre,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  puestoId: string | null;
  puestoNombre: string;
}) {
  const onClose = () => onOpenChange(false);

  return (
    <EstructuraFormShell
      open={open}
      onClose={onClose}
      title="Asignar persona"
      subtitle="Puesto"
      className="p-0 sm:p-0"
      contentClassName="px-3.5 pt-2 pb-3"
    >
      {open && puestoId ? (
        <AsignarPersonaBody
          key={puestoId}
          puestoId={puestoId}
          puestoNombre={puestoNombre}
          onClose={onClose}
        />
      ) : null}
    </EstructuraFormShell>
  );
}
