// 0006_request_log_throughput -- generation speed per request.
//
// latency_ms is time to first byte, which is what a caller waiting on a stream
// feels but not how fast the answer arrives. A model that starts in 200 ms and
// then crawls at 3 tok/s feels slower than one that starts in 2 s and streams
// at 80 tok/s. gen_ms is the generation time after the first byte (total time
// less latency_ms for a stream, whole call for a non-stream), and tok_per_sec
// is completion_tokens over it. Both NULL until a provider reports usage --
// without a token count there is nothing honest to divide by.
export const id = "0006_request_log_throughput";
export const sql = `
ALTER TABLE request_log ADD COLUMN gen_ms INTEGER;
ALTER TABLE request_log ADD COLUMN tok_per_sec REAL;
`;
