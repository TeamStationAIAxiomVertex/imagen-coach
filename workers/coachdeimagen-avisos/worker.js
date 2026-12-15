import { WorkerEntrypoint } from "cloudflare:workers";
// Sends diagnostic-request emails for coachdeimagen.com (MCP tool solicitar_diagnostico).
// Recipient and sender are fixed here; callers set only subject, text and replyTo.
// Deployed 2026-12-15 as Worker "coachdeimagen-avisos" (workers.dev off) with bindings:
//   EMAIL  send_email, allowed_destination_addresses [sonia@coachdeimagen.com],
//          allowed_sender_addresses [solicitudes@avisos.coachdeimagen.com]
//   INBOX  "sonia@coachdeimagen.com" (Email Routing forwards it to Sonia's inbox)
//   FROM   "solicitudes@avisos.coachdeimagen.com" (Email Sending is on for avisos.coachdeimagen.com only)
export class Avisos extends WorkerEntrypoint {
  async send(msg) {
    const subject = String((msg && msg.subject) || "").replace(/[\r\n]+/g, " ").slice(0, 200);
    const text = String((msg && msg.text) || "").slice(0, 5000);
    if (!subject || !text) throw new Error("subject and text are required");
    const replyTo = typeof (msg && msg.replyTo) === "string" && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(msg.replyTo) ? msg.replyTo : undefined;
    const r = await this.env.EMAIL.send({ to: this.env.INBOX, from: { email: this.env.FROM, name: "Coach de Imagen · Solicitudes" }, subject, text, ...(replyTo ? { replyTo } : {}) });
    return { messageId: r && r.messageId };
  }
}
export default { async fetch() { return new Response("Not found", { status: 404 }); } };
