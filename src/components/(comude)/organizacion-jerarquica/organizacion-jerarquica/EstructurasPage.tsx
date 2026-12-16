"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Building2, Map } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUserContext } from "@/components/(base)/providers/UserProvider";
import { isSuperOrAdminRole } from "@/components/(base)/dashboard/modules";
import { OrganizacionJerarquica } from "./OrganizacionJerarquica";
import { OrganizacionTerritorial } from "../organizacion-territorial/OrganizacionTerritorial";
import { usePrefetchEstructuraTerritorial } from "../organizacion-territorial/lib/hooks";
import {
  usePrefetchEstructuraOrganizacional,
  usePrefetchPersonasParaAsignar,
} from "./lib/hooks";

type TipoEstructura = "organizacional" | "territorial";

const TAB_STORAGE_KEY = "sote_estructuras_activa";
const TAB_CHANGE_EVENT = "sote-estructuras-tab-change";

function parseTipoEstructura(value: string | null): TipoEstructura | null {
  return value === "organizacional" || value === "territorial" ? value : null;
}

function subscribeStoredTab(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(TAB_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(TAB_CHANGE_EVENT, callback);
  };
}

function getStoredTabSnapshot(): TipoEstructura | null {
  try {
    return parseTipoEstructura(window.localStorage.getItem(TAB_STORAGE_KEY));
  } catch {
    return null;
  }
}

function getServerTabSnapshot(): TipoEstructura | null {
  return null;
}

const OPCIONES: {
  id: TipoEstructura;
  label: string;
  desc: string;
  icon: typeof Building2;
  color: string;
  colorActive: string;
  dotColor: string;
}[] = [
  {
    id: "organizacional",
    label: "Organizacional",
    desc: "Organigrama institucional · Departamentos y puestos",
    icon: Building2,
    color:
      "border-celeste-trifinio/30 text-celeste-trifinio hover:bg-celeste-trifinio/5",
    colorActive:
      "border-celeste-trifinio bg-celeste-trifinio/10 text-celeste-trifinio dark:bg-celeste-trifinio/20",
    dotColor: "bg-celeste-trifinio",
  },
  {
    id: "territorial",
    label: "COCODEs y Territorio",
    desc: "Mapa geográfico · Microrregiones, Aldeas y Caseríos",
    icon: Map,
    color:
      "border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/5 dark:text-emerald-400",
    colorActive:
      "border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400",
    dotColor: "bg-emerald-500",
  },
];

export function EstructurasPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { effectiveRole } = useUserContext();
  const isAllowed = isSuperOrAdminRole(effectiveRole);
  const prefetchTerritorial = usePrefetchEstructuraTerritorial();
  const prefetchOrganizacional = usePrefetchEstructuraOrganizacional();
  const prefetchPersonas = usePrefetchPersonasParaAsignar();

  const tabParam = parseTipoEstructura(searchParams.get("tab"));
  const storedTab = useSyncExternalStore(
    subscribeStoredTab,
    getStoredTabSnapshot,
    getServerTabSnapshot,
  );
  const activa: TipoEstructura = tabParam ?? storedTab ?? "organizacional";

  const handleSelectTab = useCallback(
    (tab: TipoEstructura) => {
      try {
        window.localStorage.setItem(TAB_STORAGE_KEY, tab);
      } catch {
        // Ignorar errores de almacenamiento privado
      }
      window.dispatchEvent(new Event(TAB_CHANGE_EVENT));

      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", tab);
      window.history.replaceState(null, "", `${pathname}?${params.toString()}`);
    },
    [pathname, searchParams],
  );

  useEffect(() => {
    if (!isAllowed) {
      router.replace("/comude");
      return;
    }

    // Sincronizar URL y almacenamiento local para recordar la pestaña al recargar
    try {
      if (tabParam && window.localStorage.getItem(TAB_STORAGE_KEY) !== tabParam) {
        window.localStorage.setItem(TAB_STORAGE_KEY, tabParam);
      }
    } catch {
      // Ignorar errores de almacenamiento privado
    }

    if (!tabParam && storedTab) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", storedTab);
      window.history.replaceState(null, "", `${pathname}?${params.toString()}`);
    }

    // Dar prioridad a la pestaña activa y precargar en segundo plano el resto
    const timer = window.setTimeout(() => {
      if (activa === "organizacional") {
        prefetchTerritorial();
      } else {
        prefetchOrganizacional();
      }
      prefetchPersonas();
    }, 600);

    return () => window.clearTimeout(timer);
  }, [
    isAllowed,
    router,
    activa,
    tabParam,
    storedTab,
    pathname,
    searchParams,
    prefetchTerritorial,
    prefetchOrganizacional,
    prefetchPersonas,
  ]);

  if (!isAllowed) return null;

  return (
    <div className="relative w-full min-h-0 px-0 pt-2 pb-12 md:min-h-[calc(100vh-4rem)] md:px-8 md:pt-6 md:pb-16 lg:px-12">
      {/* Fondo punteado decorativo */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(#d1d5db_1px,transparent_1px)] bg-size-[24px_24px] opacity-50 dark:bg-[radial-gradient(oklch(36%_0_0)_1px,transparent_1px)] dark:opacity-40" />

      <div className="relative z-10 mx-auto w-full max-w-[min(100%,1600px)] space-y-4 md:space-y-6">
        {/* Header con selector */}
        <div className="flex flex-col gap-4 px-4 md:px-0">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              SOTE-COMUDE
            </p>
            <h1 className="text-2xl font-black tracking-tight text-foreground md:text-4xl">
              Estructuras
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Selecciona el tipo de estructura que deseas gestionar.
            </p>
          </div>

          {/* Selector de tipo */}
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-stretch">
            {OPCIONES.map((op) => {
              const Icon = op.icon;
              const isActive = activa === op.id;
              return (
                <button
                  key={op.id}
                  type="button"
                  id={`selector-estructura-${op.id}`}
                  onClick={() => handleSelectTab(op.id)}
                  onMouseEnter={
                    op.id === "territorial"
                      ? prefetchTerritorial
                      : prefetchOrganizacional
                  }
                  onFocus={
                    op.id === "territorial"
                      ? prefetchTerritorial
                      : prefetchOrganizacional
                  }
                  className={cn(
                    "relative flex flex-1 cursor-pointer items-center gap-3 rounded-2xl border-2 px-5 py-3.5 text-left transition-all duration-200",
                    isActive ? op.colorActive : op.color,
                  )}
                >
                  {/* Indicador activo */}
                  {isActive && (
                    <span
                      className={cn(
                        "absolute top-3 bottom-3 w-1",
                        op.id === "organizacional"
                          ? "right-0 rounded-l-full"
                          : "left-0 rounded-r-full",
                        op.dotColor,
                      )}
                    />
                  )}

                  <div
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors",
                      isActive
                        ? op.id === "organizacional"
                          ? "bg-celeste-trifinio/20 dark:bg-celeste-trifinio/30"
                          : "bg-emerald-500/20 dark:bg-emerald-500/30"
                        : "bg-zinc-100 dark:bg-zinc-800",
                    )}
                  >
                    <Icon className="size-4" strokeWidth={2.25} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-black uppercase tracking-wider">
                      {op.label}
                    </p>
                    <p className="mt-0.5 text-[10px] font-medium leading-snug text-muted-foreground">
                      {op.desc}
                    </p>
                  </div>

                  {isActive && (
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-white",
                        op.dotColor,
                      )}
                    >
                      Activa
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Separador visual */}
        <div className="h-px w-full bg-border/50 px-4 md:px-0" />

        {/* Contenido de la estructura activa */}
        {activa === "organizacional" ? (
          <OrganizacionJerarquica />
        ) : (
          <OrganizacionTerritorial />
        )}
      </div>
    </div>
  );
}
