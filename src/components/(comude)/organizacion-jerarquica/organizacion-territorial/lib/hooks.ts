"use client";

import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createComunidad,
  updateComunidad,
  deleteComunidad,
  getPersonasParaAsignarTerritorio,
  asignarPersonaATerritorio,
  renovarResolucionCOCODE,
  editarResolucionCOCODE,
} from "./actions";
import type {
  ComunidadFormValues,
  AsignarPersonaComunidadValues,
  NodoTerritorial,
  CocodePeriodo,
  PeriodoConHistorico,
} from "./zod";

type EstructuraTerritorialCache = {
  data: NodoTerritorial[];
  municipioId: number | null;
  error: string | null;
};

async function fetchEstructuraApi<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`HTTP_${res.status}`);
  }
  return res.json() as Promise<T>;
}

function fetchTerritorialApi() {
  return fetchEstructuraApi<EstructuraTerritorialCache>(
    "/api/comude/estructuras?tipo=territorial",
  );
}

function actualizarResolucionEnNodos(
  nodos: NodoTerritorial[],
  comunidadId: string,
  periodo: CocodePeriodo,
  limpiarPuestos?: boolean,
): NodoTerritorial[] {
  return nodos.map((n) => {
    const isTarget = n.id === comunidadId;
    const puestos =
      isTarget && limpiarPuestos && n.puestos
        ? n.puestos.map((p) => ({ ...p, titular: null }))
        : n.puestos;
    return {
      ...n,
      resolucion_vigente: isTarget ? periodo : n.resolucion_vigente,
      puestos,
      hijos: n.hijos?.length
        ? actualizarResolucionEnNodos(n.hijos, comunidadId, periodo, limpiarPuestos)
        : n.hijos,
    };
  });
}

const TERRITORIAL_KEY = ["estructura-territorial"];
const PERSONAS_TERRITORIO_KEY = ["personas-territorio"];

export function useEstructuraTerritorial() {
  return useQuery({
    queryKey: TERRITORIAL_KEY,
    queryFn: fetchTerritorialApi,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
  });
}

export function usePrefetchEstructuraTerritorial() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.prefetchQuery({
      queryKey: TERRITORIAL_KEY,
      queryFn: fetchTerritorialApi,
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 30,
    });
  }, [queryClient]);
}

function useInvalidateTerritorial() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: TERRITORIAL_KEY });
    queryClient.invalidateQueries({ queryKey: PERSONAS_TERRITORIO_KEY });
  };
}

export function useCrearComunidad() {
  const invalidate = useInvalidateTerritorial();
  return useMutation({
    mutationFn: (values: ComunidadFormValues) => createComunidad(values),
    onSuccess: invalidate,
  });
}

export function useEditarComunidad() {
  const invalidate = useInvalidateTerritorial();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: ComunidadFormValues }) =>
      updateComunidad(id, values),
    onSuccess: invalidate,
  });
}

export function useEliminarComunidad() {
  const invalidate = useInvalidateTerritorial();
  return useMutation({
    mutationFn: (id: string) => deleteComunidad(id),
    onSuccess: invalidate,
  });
}

export function usePersonasParaAsignarTerritorio(comunidadId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: [...PERSONAS_TERRITORIO_KEY, comunidadId],
    queryFn: () => getPersonasParaAsignarTerritorio(comunidadId!),
    enabled: enabled && Boolean(comunidadId),
  });
}

export function useAsignarPersonaATerritorio() {
  const invalidate = useInvalidateTerritorial();
  return useMutation({
    mutationFn: (values: AsignarPersonaComunidadValues) => asignarPersonaATerritorio(values),
    onSuccess: invalidate,
  });
}

// ─── Resoluciones COCODE Hooks ──────────────────────────────────────────────

const RESOLUCION_KEY = ["resolucion-cocode"];

export function useResolucionVigente(comunidadId: string | null) {
  return useQuery({
    queryKey: [...RESOLUCION_KEY, "vigente", comunidadId],
    queryFn: () =>
      fetchEstructuraApi<{ data: CocodePeriodo | null; error: string | null }>(
        `/api/comude/estructuras?tipo=resolucion-vigente&comunidadId=${encodeURIComponent(comunidadId!)}`,
      ),
    enabled: Boolean(comunidadId),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    retry: 2,
  });
}

export function useHistorialResoluciones(comunidadId: string | null) {
  return useQuery({
    queryKey: [...RESOLUCION_KEY, "historial", comunidadId],
    queryFn: () =>
      fetchEstructuraApi<{ data: PeriodoConHistorico[]; error: string | null }>(
        `/api/comude/estructuras?tipo=resolucion-historial&comunidadId=${encodeURIComponent(comunidadId!)}`,
      ),
    enabled: Boolean(comunidadId),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    retry: 2,
  });
}

export function useRenovarResolucion() {
  const queryClient = useQueryClient();
  const invalidateTerritorial = useInvalidateTerritorial();
  return useMutation({
    mutationFn: renovarResolucionCOCODE,
    onSuccess: (res, variables) => {
      if (res.success && res.data) {
        queryClient.setQueryData(
          [...RESOLUCION_KEY, "vigente", variables.comunidadId],
          { data: res.data, error: null },
        );
        queryClient.setQueryData<EstructuraTerritorialCache>(
          TERRITORIAL_KEY,
          (prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              data: actualizarResolucionEnNodos(
                prev.data,
                variables.comunidadId,
                res.data!,
                variables.limpiarPuestosActuales,
              ),
            };
          },
        );
      }
      queryClient.invalidateQueries({ queryKey: RESOLUCION_KEY });
      invalidateTerritorial();
    },
  });
}

export function useEditarResolucion() {
  const queryClient = useQueryClient();
  const invalidateTerritorial = useInvalidateTerritorial();
  return useMutation({
    mutationFn: editarResolucionCOCODE,
    onSuccess: (res) => {
      if (res.success && res.data) {
        queryClient.setQueryData(
          [...RESOLUCION_KEY, "vigente", res.data.comunidad_id],
          { data: res.data, error: null },
        );
        queryClient.setQueryData<EstructuraTerritorialCache>(
          TERRITORIAL_KEY,
          (prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              data: actualizarResolucionEnNodos(
                prev.data,
                res.data!.comunidad_id,
                res.data!,
              ),
            };
          },
        );
      }
      queryClient.invalidateQueries({ queryKey: RESOLUCION_KEY });
      invalidateTerritorial();
    },
  });
}


