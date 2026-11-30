// End-to-end check of the slice (stack running via docker compose, RIT_MODE=real):
//   upload sample -> poll until awaiting_validation -> assert normalized fields are present and the
//   original is listed in DM. Negative check: .txt upload -> 400.
export {};
