"use client";

import { useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  asignarPersonaAPuesto,
  createDepartamento,
  createPuesto,
  deleteDepartamento,
  deletePuesto,
  getDepartamentos,
  getPuestos,
  updateDepartamento,
  updatePuesto,
  reubicarPuesto,
  moverDepartamento,
  agregarAcreditacionPuesto,
  eliminarAcreditacionPuesto,
} from "./actions";
import {
  ESTRUCTURA_VACIA,
  type AsignarPersonaValues,
  type DepartamentoFormValues,
  type DepartamentoRecord,
  type NodoOrganizacion,
  type ProfileOpcion,
  type PuestoFormValues,
  type PuestoRecord,
  type ReubicarPuestoValues,
} from "./zod";
import type { NodoTerritorial } from "../../organizacion-territorial/lib/zod";

async function fetchEstructuraApi<T>(tipo: "organizacional" | "personas"): Promise<T> {
  const res = await fetch(`/api/comude/estructuras?tipo=${tipo}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`HTTP_${res.status}`);
  }
  return res.json() as Promise<T>;
}

const ESTRUCTURA_KEY = ["estructura-organizacional"];
const DEPARTAMENTOS_KEY = ["departamentos-flat"];
const PUESTOS_KEY = ["puestos-flat"];
const PERSONAS_ASIGNAR_KEY = "personas-para-asignar";

async function fetchAndSeedOrganizacional(
  queryClient: ReturnType<typeof useQueryClient>,
) {
  const result = await fetchEstructuraApi<{
    data: NodoOrganizacion | null;
    puestos?: PuestoRecord[];
    departamentos?: DepartamentoRecord[];
    error: string | null;
  }>("organizacional");
  if (result.error === "UNAUTHORIZED" || result.error === "FORBIDDEN") {
    throw new Error(result.error);
  }
  if (result.puestos) {
    queryClient.setQueryData(PUESTOS_KEY, result.puestos);
  }
  if (result.departamentos) {
    queryClient.setQueryData(DEPARTAMENTOS_KEY, result.departamentos);
  }
  return result.data ?? ESTRUCTURA_VACIA;
}

export function useEstructuraOrganizacional(options?: { enabled?: boolean }) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ESTRUCTURA_KEY,
    queryFn: () => fetchAndSeedOrganizacional(queryClient),
    staleTime: 1000 * 60 * 5, // 5 minutos de cache fresco para navegación instantánea
    gcTime: 1000 * 60 * 30, // Conserva en memoria por 30 minutos
    enabled: options?.enabled ?? true,
  });
}

export function usePrefetchEstructuraOrganizacional() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.prefetchQuery({
      queryKey: ESTRUCTURA_KEY,
      queryFn: () => fetchAndSeedOrganizacional(queryClient),
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 30,
    });
  }, [queryClient]);
}

export function useDepartamentos() {
  return useQuery({
    queryKey: DEPARTAMENTOS_KEY,
    queryFn: getDepartamentos,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
  });
}

export function usePuestos(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: PUESTOS_KEY,
    queryFn: getPuestos,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    enabled: options?.enabled ?? true,
  });
}

function useInvalidateEstructura() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ESTRUCTURA_KEY });
    queryClient.invalidateQueries({ queryKey: DEPARTAMENTOS_KEY });
    queryClient.invalidateQueries({ queryKey: PUESTOS_KEY });
  };
}

export function useCrearDepartamento() {
  const invalidate = useInvalidateEstructura();
  return useMutation({
    mutationFn: (values: DepartamentoFormValues) => createDepartamento(values),
    onSuccess: invalidate,
  });
}

export function useEditarDepartamento() {
  const invalidate = useInvalidateEstructura();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: DepartamentoFormValues }) =>
      updateDepartamento(id, values),
    onSuccess: invalidate,
  });
}

export function useEliminarDepartamento() {
  const invalidate = useInvalidateEstructura();
  return useMutation({
    mutationFn: (id: string) => deleteDepartamento(id),
    onSuccess: invalidate,
  });
}

export function useCrearPuesto() {
  const invalidate = useInvalidateEstructura();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: PuestoFormValues) => createPuesto(values),
    onSuccess: () => {
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["estructura-territorial"] });
    },
  });
}

export function useEditarPuesto() {
  const invalidate = useInvalidateEstructura();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: PuestoFormValues }) =>
      updatePuesto(id, values),
    onSuccess: () => {
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["estructura-territorial"] });
    },
  });
}

export function useEliminarPuesto() {
  const invalidate = useInvalidateEstructura();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deletePuesto(id),
    onSuccess: () => {
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["estructura-territorial"] });
    },
  });
}

export function useReubicarPuesto() {
  const invalidate = useInvalidateEstructura();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: ReubicarPuestoValues) => reubicarPuesto(values),
    onSuccess: () => {
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["estructura-territorial"] });
    },
  });
}

type PersonasParaAsignarCache = {
  personas: ProfileOpcion[];
  titularActualId: string | null;
  error: string | null;
};

type EstructuraTerritorialCache = {
  data: NodoTerritorial[];
  municipioId: number | null;
  error: string | null;
};

function buscarNombrePuestoTerritorial(
  nodos: NodoTerritorial[],
  puestoId: string,
): string | null {
  for (const n of nodos) {
    const found = n.puestos?.find((p) => p.id === puestoId);
    if (found) return found.nombre;
    if (n.hijos?.length) {
      const childFound = buscarNombrePuestoTerritorial(n.hijos, puestoId);
      if (childFound) return childFound;
    }
  }
  return null;
}

function actualizarTitularTerritorial(
  nodos: NodoTerritorial[],
  puestoId: string,
  titularNombre: string | null,
): NodoTerritorial[] {
  return nodos.map((n) => ({
    ...n,
    puestos: n.puestos?.map((p) =>
      p.id === puestoId ? { ...p, titular: titularNombre } : p,
    ),
    hijos: n.hijos?.length
      ? actualizarTitularTerritorial(n.hijos, puestoId, titularNombre)
      : n.hijos,
  }));
}

export function usePersonasParaAsignar(puestoId: string | null, enabled: boolean) {
  const query = useQuery({
    queryKey: [PERSONAS_ASIGNAR_KEY],
    queryFn: () => fetchEstructuraApi<PersonasParaAsignarCache>("personas"),
    enabled: enabled && Boolean(puestoId),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
  });

  const data = useMemo(() => {
    if (!query.data) return undefined;
    const titularActualId = puestoId
      ? (query.data.personas.find((p) => p.puesto_id === puestoId)?.id ?? null)
      : null;
    return {
      ...query.data,
      titularActualId,
    };
  }, [query.data, puestoId]);

  return {
    ...query,
    data,
  };
}

export function usePrefetchPersonasParaAsignar() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.prefetchQuery({
      queryKey: [PERSONAS_ASIGNAR_KEY],
      queryFn: () => fetchEstructuraApi<PersonasParaAsignarCache>("personas"),
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 30,
    });
  }, [queryClient]);
}

export function useAsignarPersonaAPuesto() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateEstructura();
  return useMutation({
    mutationFn: (values: AsignarPersonaValues) => asignarPersonaAPuesto(values),
    onSuccess: (result, values) => {
      if (result.success) {
        const territorialCache =
          queryClient.getQueryData<EstructuraTerritorialCache>([
            "estructura-territorial",
          ]);
        const puestosFlat = queryClient.getQueryData<
          Array<{ id: string; nombre: string }>
        >(PUESTOS_KEY);
        const puestoNombre =
          puestosFlat?.find((p) => p.id === values.puesto_id)?.nombre ??
          (territorialCache?.data
            ? buscarNombrePuestoTerritorial(
                territorialCache.data,
                values.puesto_id,
              )
            : null);

        const prevPersonas = queryClient.getQueryData<PersonasParaAsignarCache>([
          PERSONAS_ASIGNAR_KEY,
        ]);
        const nuevoTitularNombre = values.profile_id
          ? (prevPersonas?.personas.find((p) => p.id === values.profile_id)?.nombre ?? null)
          : null;

        queryClient.setQueryData<PersonasParaAsignarCache>(
          [PERSONAS_ASIGNAR_KEY],
          (prev) => {
            if (!prev) return prev;
            const personas = prev.personas.map((p) => {
              if (p.id === values.profile_id) {
                return {
                  ...p,
                  puesto_id: values.puesto_id,
                  puesto_nombre: puestoNombre ?? p.puesto_nombre,
                };
              }
              if (p.puesto_id === values.puesto_id) {
                return {
                  ...p,
                  puesto_id: null,
                  puesto_nombre: null,
                };
              }
              return p;
            });
            return { ...prev, personas };
          },
        );

        if (values.profile_id === null || nuevoTitularNombre !== null) {
          queryClient.setQueryData<EstructuraTerritorialCache>(
            ["estructura-territorial"],
            (prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                data: actualizarTitularTerritorial(
                  prev.data,
                  values.puesto_id,
                  values.profile_id ? nuevoTitularNombre : null,
                ),
              };
            },
          );
        }

        invalidate();
        queryClient.invalidateQueries({ queryKey: [PERSONAS_ASIGNAR_KEY] });
        queryClient.invalidateQueries({ queryKey: ["estructura-territorial"] });
      }
    },
  });
}

export function useMoverDepartamento() {
  const invalidate = useInvalidateEstructura();
  return useMutation({
    mutationFn: ({
      id,
      direccion,
    }: {
      id: string;
      direccion: "arriba" | "abajo" | "inicio" | "fin";
    }) => moverDepartamento(id, direccion),
    onSuccess: invalidate,
  });
}

export function useAgregarAcreditacionPuesto() {
  const invalidate = useInvalidateEstructura();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: { puestoId: string; nombre: string; filePath: string }) =>
      agregarAcreditacionPuesto(values),
    onSuccess: () => {
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["estructura-territorial"] });
    },
  });
}

export function useEliminarAcreditacionPuesto() {
  const invalidate = useInvalidateEstructura();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: { puestoId: string; archivoId: string }) =>
      eliminarAcreditacionPuesto(values),
    onSuccess: () => {
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["estructura-territorial"] });
    },
  });
}
