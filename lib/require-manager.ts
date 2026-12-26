import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "./supabase-admin";

export type ManagerInfo = { email: string; nom: string };

type ManagerCheck =
  | { manager: ManagerInfo; denied: null }
  | { manager: null; denied: NextResponse };

// Vérifie côté serveur que la personne connectée est un manager actif.
// Le rôle est lu dans la table Profiles, jamais depuis une valeur envoyée par le navigateur.
export async function requireManager(req: NextRequest): Promise<ManagerCheck> {
  const refuse = (): ManagerCheck => ({
    manager: null,
    denied: NextResponse.json({ error: "Accès refusé" }, { status: 403 }),
  });

  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return refuse();

  const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(token);
  const email = userData?.user?.email;
  if (userError || !email) return refuse();

  const { data: profile } = await supabaseAdmin
    .from("Profiles")
    .select("role, nom, actif")
    .eq("email", email)
    .maybeSingle();

  if (!profile || profile.role !== "manager" || profile.actif === false) return refuse();

  return { manager: { email, nom: profile.nom || email }, denied: null };
}