// 0002_routing_state -- one JSON row for the in-memory routing state.
//
// The 0001 `state` table was shaped per provider/key pair before pair-level
// health, quota windows and observed latency existed. Rather than grow it a
// column per new signal (and a migration per column), the flush writes the
// whole in-memory structure as one JSON document: it is a few kilobytes, it is
// written on a timer rather than per request, and every field the router
// learns from is carried automatically. The old table is left in place
// (migrations are additive) and simply unused.
export const id = "0002_routing_state";
export const sql = `
CREATE TABLE IF NOT EXISTS routing_state (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  state      TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);
`;
