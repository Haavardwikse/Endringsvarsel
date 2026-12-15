"use client";

import { shrinkImage } from "@/lib/images";
import { createClient } from "@/lib/supabase/client";

/** Laster opp ett bilde til et utkast. Returnerer bildets id og en lokal forhåndsvisning. */
export async function uploadPhoto(projectId: string, changeId: string, file: File) {
  if (file.size > 25 * 1024 * 1024) throw new Error(`${file.name} er større enn 25 MB.`);
  const supabase = createClient();
  const blob = await shrinkImage(file);
  const ext = blob.type === "image/jpeg" ? "jpg" : (file.name.split(".").pop() ?? "bin").toLowerCase();
  const path = `${projectId}/bilder/${changeId}/${crypto.randomUUID()}.${ext}`;
  const up = await supabase.storage.from("prosjekter").upload(path, blob, { contentType: blob.type || file.type });
  if (up.error) throw up.error;
  const { data, error } = await supabase
    .from("change_photos")
    .insert({ change_id: changeId, storage_path: path, taken_at: new Date(file.lastModified).toISOString() })
    .select("id")
    .single();
  if (error || !data) throw error ?? new Error("Kunne ikke lagre bildet");
  return { id: data.id, url: URL.createObjectURL(blob) };
}

/** Laster opp et lydopptak til bøtta «lyd». Serveren sletter det når det er gjort om til tekst. */
export async function uploadAudio(projectId: string, changeId: string, audio: Blob) {
  const type = (audio.type || "audio/webm").split(";")[0];
  const ext = type === "audio/mp4" ? "mp4" : type === "audio/ogg" ? "ogg" : type === "audio/wav" ? "wav" : type === "audio/aac" ? "aac" : "webm";
  const path = `${projectId}/${changeId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await createClient().storage.from("lyd").upload(path, audio, { contentType: type });
  if (error) throw error;
  return path;
}
