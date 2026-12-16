// 0004_request_log_usage -- tokens and cost per request.
//
// The API-key counters already summed tokens per credential, but a request
// row carried none, so the Activity tab could not say what a turn cost and
// the Overview could not show spend or savings. prompt/completion come from
// the provider's own `usage` object (never from content); cost_usd is what
// that usage cost at the catalog's list price for the pair that served it,
// and list_usd is the same number whether or not the pair was free -- the
// difference between the two is what the free tier saved. Both NULL until a
// provider reports usage. Streams report theirs at the end, so a streaming
// row is written when the stream closes, not when it opens.
export const id = "0004_request_log_usage";
export const sql = `
ALTER TABLE request_log ADD COLUMN prompt_tokens INTEGER;
ALTER TABLE request_log ADD COLUMN completion_tokens INTEGER;
ALTER TABLE request_log ADD COLUMN cost_usd REAL;
ALTER TABLE request_log ADD COLUMN list_usd REAL;
`;
