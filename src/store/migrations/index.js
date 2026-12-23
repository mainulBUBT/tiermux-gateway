// Ordered migration list. Append new entries; never reorder or edit a shipped
// one -- installs that already ran it will not run it again.
import * as m0001 from './0001_init.js';
import * as m0002 from './0002_routing_state.js';
import * as m0003 from './0003_request_log_profile.js';
import * as m0004 from './0004_request_log_usage.js';
import * as m0005 from './0005_accounts.js';
import * as m0006 from './0006_request_log_throughput.js';
import * as m0007 from './0007_request_log_client.js';
import * as m0008 from './0008_quota_learned.js';
import * as m0009 from './0009_paid_spend.js';
import * as m0010 from './0010_credits.js';
import * as m0011 from './0011_key_pool.js';

export const MIGRATIONS = [m0001, m0002, m0003, m0004, m0005, m0006, m0007, m0008, m0009, m0010, m0011];
