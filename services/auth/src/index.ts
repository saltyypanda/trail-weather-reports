// Auth service (port 3001). Stand-in for the other team's external Auth Server; RIT provides none.
// Routes:
//   POST /token   { username, password } -> { token }   (steward/staff login, their auth(u,p))
//   POST /verify  { token } -> JwtClaims | 401          (used by the API on every write)
// Keep behind the API's AuthClient interface so a real OAuth/SSO provider can replace it.
export {};
