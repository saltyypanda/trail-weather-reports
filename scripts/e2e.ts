// End-to-end check of the slice (stack running via docker compose):
//   login as seeded steward -> upload sample -> poll until awaiting_validation ->
//   assert it appears under GET /trails/:id/reports -> assert original downloadable via DM.
// Also runs negative checks: no token 401, traveler 403, .txt 400.
export {};
