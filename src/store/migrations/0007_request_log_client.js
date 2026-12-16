// 0007_request_log_client -- who sent the request.
//
// The Activity tab could say a credential was refused but not which client
// sent it, which left the operator watching a stream of 401s from nowhere.
// The address, the path and the user agent are the three facts that identify
// a caller; none of them is the prompt, the key or the answer. NULL on rows
// written before this migration, and on a runtime that supplies no headers.
export const id = "0007_request_log_client";
export const sql = `
ALTER TABLE request_log ADD COLUMN client TEXT;
`;
