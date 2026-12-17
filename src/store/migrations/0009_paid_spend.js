// 0009_paid_spend -- the daily paid-reserve cap, per UTC day.
//
// A row per day and scope holds money that is reserved (holds in flight) and
// money actually spent. The cap is enforced by a conditional UPDATE inside an
// atomic batch, never by reading this table and deciding in JavaScript:
// concurrent paid attempts would all read the same spare capacity.
export const id = '0009_paid_spend';
export const sql = `
CREATE TABLE IF NOT EXISTS paid_spend_daily (
  day_utc     TEXT NOT NULL,
  scope       TEXT NOT NULL DEFAULT 'global',
  reserved_usd REAL NOT NULL DEFAULT 0,
  spent_usd   REAL NOT NULL DEFAULT 0,
  updated_at  TEXT NOT NULL,
  PRIMARY KEY (day_utc, scope)
);
`;
