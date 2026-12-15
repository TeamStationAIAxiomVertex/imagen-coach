-- Diagnostic requests sent from the MCP tool solicitar_diagnostico (lib/sonia-plugin.mjs).
-- Retention: 12 months (privacy page). Delete older rows with:
--   DELETE FROM solicitudes WHERE creado < datetime('now','-12 months');
CREATE TABLE IF NOT EXISTS solicitudes (
  folio TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  contacto TEXT NOT NULL,
  ciudad TEXT,
  formato TEXT,
  necesidad TEXT NOT NULL,
  horario_preferido TEXT,
  servicio TEXT,
  prueba INTEGER NOT NULL DEFAULT 0,
  enviado INTEGER NOT NULL DEFAULT 0,
  creado TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS solicitudes_contacto_creado ON solicitudes (contacto, creado);
