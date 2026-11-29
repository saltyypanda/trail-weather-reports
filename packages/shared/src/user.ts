// Users and roles carried in the JWT. Only the roles this slice needs are modeled.
import { z } from "zod";

export const Role = z.enum(["steward", "traveler", "processor"]);
export type Role = z.infer<typeof Role>;

export const JwtClaims = z.object({
  sub: z.string(),   // user id
  name: z.string(),
  role: Role,
});
export type JwtClaims = z.infer<typeof JwtClaims>;
