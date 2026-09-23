import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { EditCardForm } from "@/components/edit-card-form";

export const dynamic = "force-dynamic";

export default async function EditCardPage({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; const supabase = await createClient(); const { data: card } = await supabase.from("cards").select("id,target,translation,definition,example,example_translation").eq("id", id).maybeSingle(); if (!card) notFound(); return <div className="mx-auto max-w-xl space-y-5"><Link href={`/cards/${id}`} className="inline-flex items-center gap-1 text-sm text-muted"><ChevronLeft size={18} /> Geri</Link><header><p className="text-sm text-muted">Kart düzenle</p><h1 className="mt-1 text-3xl font-bold">{card.target}</h1></header><EditCardForm card={card} /></div>; }
