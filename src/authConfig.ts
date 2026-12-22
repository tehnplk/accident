import NextAuth, { customFetch, type NextAuthConfig } from "next-auth";
import { loadSsoUser, recordSsoLogin, type SsoClaims, type SsoUserStatus } from "@/lib/sso-users";

declare module "next-auth" {
  interface User {
    sub?: string;
    status?: SsoUserStatus;
    isSuper?: boolean;
    /** JSON in the shape the patient pages read. Only set for approved users. */
    profile?: string | null;
  }
}

// The SSO has no back-channel logout, so this is how long a user suspended there can stay signed in here.
// A super user can block someone immediately on /users.
const SESSION_SECONDS = 60 * 60 * 8;

// Registered at the SSO; src/app/auth/callback/route.ts hands it to Auth.js.
const redirectUri = process.env.SSO_REDIRECT_URI ?? "";

const authOptions: NextAuthConfig = {
  trustHost: true,
  session: { strategy: "jwt", maxAge: SESSION_SECONDS },
  pages: { signIn: "/login", error: "/login" },
  providers: [
    {
      id: "plkhealth",
      name: "PLKHealth SSO",
      type: "oidc",
      issuer: process.env.SSO_ISSUER ?? "https://sso.plkhealth.go.th",
      clientId: process.env.SSO_CLIENT_ID,
      clientSecret: process.env.SSO_CLIENT_SECRET,
      checks: ["pkce", "state", "nonce"],
      authorization: { params: { scope: "openid profile organization", redirect_uri: redirectUri } },
      // Read userinfo: the SSO re-checks there that the account may still use this app.
      idToken: false,
      profile: (claims) => ({ id: claims.sub }),
      // The token request must repeat the registered redirect_uri, not the Auth.js default path.
      [customFetch]: (input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.body instanceof URLSearchParams && init.body.has("redirect_uri")) {
          init.body.set("redirect_uri", redirectUri);
        }
        return fetch(input, init);
      },
    },
  ],
  callbacks: {
    async jwt({ token, account, profile }) {
      if (account && profile) {
        return { sub: await recordSsoLogin(profile as SsoClaims), loginAt: Date.now() };
      }
      // Ends sessions at a fixed age, and any cookie issued before the SSO was in use.
      const loginAt = Number(token.loginAt);
      return Date.now() - loginAt < SESSION_SECONDS * 1000 ? token : null;
    },
    // Read on every request, so approving or blocking takes effect immediately.
    async session({ session, token }) {
      const user = token.sub ? await loadSsoUser(token.sub) : null;
      const approved = user?.status === "approved";
      return {
        expires: session.expires,
        user: {
          sub: user?.sub,
          name: user?.full_name,
          status: user?.status,
          isSuper: approved && user.is_super,
          profile: approved
            ? JSON.stringify({
                account_id: user.sub,
                name_th: user.full_name,
                hcode: user.org_code,
                organization: [{ hcode: user.org_code, hname_th: user.org_name, position: user.job_position }],
              })
            : null,
        },
      };
    },
  },
};

export const { handlers, auth, signIn, signOut } = NextAuth(authOptions);
