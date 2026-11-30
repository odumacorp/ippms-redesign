// Where "Continue with eCitizen" sends people.
//
// Default: eCitizen's public sign-in page. A real OAuth sign-in needs THIS app to be registered with eCitizen
// (its own client_id + redirect_uri), and each attempt must generate a fresh `state` and PKCE code_challenge in
// the browser and verify the returned code on a server. Do not paste another system's authorize URL here — those
// values are tied to that system's session and redirect back to it.
//
// To try a different URL locally, copy .env.example to .env.local and set VITE_ECITIZEN_URL.
export const ECITIZEN_URL: string =
  (import.meta.env.VITE_ECITIZEN_URL as string | undefined)?.trim() || "https://accounts.ecitizen.go.ke/en/login";
