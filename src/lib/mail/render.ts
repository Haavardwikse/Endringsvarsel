import "server-only";
import { render, toPlainText } from "@react-email/components";
import type { ReactElement } from "react";

/** Lager både HTML og ren tekst av en React Email-mal. */
export async function renderMail(el: ReactElement) {
  const html = await render(el);
  return { html, text: toPlainText(html) };
}
