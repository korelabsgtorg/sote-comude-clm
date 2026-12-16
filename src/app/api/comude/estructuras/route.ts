import { NextResponse } from "next/server";
import {
  getEstructuraOrganizacional,
  getPersonasParaAsignar,
} from "@/components/(comude)/organizacion-jerarquica/organizacion-jerarquica/lib/actions";
import {
  getEstructuraTerritorial,
  getHistorialResolucionesComunidad,
  getResolucionVigenteComunidad,
} from "@/components/(comude)/organizacion-jerarquica/organizacion-territorial/lib/actions";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store",
};

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const tipo = searchParams.get("tipo");

  if (tipo === "organizacional") {
    const result = await getEstructuraOrganizacional();
    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  }

  if (tipo === "territorial") {
    const result = await getEstructuraTerritorial();
    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  }

  if (tipo === "personas") {
    const result = await getPersonasParaAsignar();
    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  }

  if (tipo === "resolucion-vigente") {
    const comunidadId = searchParams.get("comunidadId");
    if (!comunidadId) {
      return NextResponse.json(
        { data: null, error: "MISSING_COMUNIDAD_ID" },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    const result = await getResolucionVigenteComunidad(comunidadId);
    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  }

  if (tipo === "resolucion-historial") {
    const comunidadId = searchParams.get("comunidadId");
    if (!comunidadId) {
      return NextResponse.json(
        { data: [], error: "MISSING_COMUNIDAD_ID" },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    const result = await getHistorialResolucionesComunidad(comunidadId);
    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  }

  return NextResponse.json(
    { error: "INVALID_TYPE" },
    { status: 400, headers: NO_STORE_HEADERS },
  );
}
