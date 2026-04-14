// 在 genval-tooling-api 裡面
// src/sessions/README.sessions-api.md
/**
 * Sessions API (External IUT-friendly)
 *
 * POST /sessions
 *  body:
 *   {
 *     "algorithm": "ML-KEM",
 *     "mode": "keyGen",
 *     "revision": "FIPS203",
 *     "parameterSets": ["ML-KEM-512","ML-KEM-768"],
 *     "sessionId": "optional"
 *   }
 *  returns:
 *   { sessionId, status, links }
 *
 * GET /sessions/:sessionId/artifacts/prompt
 *
 * POST /sessions/:sessionId/answers
 *  multipart/form-data:
 *   submittedAnswers: file (JSON)
 *  returns:
 *   { verdict, disposition, counts, failedTcIds, links }
 *
 * GET /sessions/:sessionId/status
 *
 * Note:
 * This is ACVP-style offline Gen/Val validation for interoperability testing.
 * It is NOT an official NIST ACVTS certification endpoint.
 */
export {};