// 0003_request_log_profile -- which auto profile ranked a request.
//
// `auto` infers its profile from the request (tools -> coding, an explicit
// reasoning request -> reasoning, else balanced). The Activity tab should be
// able to answer "why did auto pick that" without the admin reproducing the
// request, so the profile is logged next to the route. NULL for a named model.
export const id = "0003_request_log_profile";
export const sql = `
ALTER TABLE request_log ADD COLUMN profile TEXT;
`;
