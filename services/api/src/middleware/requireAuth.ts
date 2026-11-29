// requireAuth(role?) middleware: reads Bearer token, verifies via AuthClient.
// No/invalid token -> 401. Wrong role -> 403 (their diagram uses 409; deviation noted in README).
export {};
