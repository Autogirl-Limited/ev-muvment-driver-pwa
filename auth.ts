import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { TWO_FACTOR_REQUIRED, type ApiEnvelope, type DriverProfile, type LoginData, type TwoFactorMethod } from "./app/lib/types";
import { clearLoginChallenge, readLoginChallenge, saveLoginChallenge } from "./app/lib/login-challenge";
import { BACKEND_URL } from "./app/lib/server";

declare module "next-auth" {
  interface Session {
    hasChangedTemporaryPassword: boolean;
    profile: DriverProfile;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    accessToken?: string;
    refreshToken?: string;
    hasChangedTemporaryPassword?: boolean;
    profile?: DriverProfile;
  }
}

/** Carries the backend's message to the client as the sign-in error `code`. */
class LoginError extends CredentialsSignin {
  constructor(message: string) {
    super(message);
    this.code = message;
  }
}

type LoginResponse =
  | LoginData
  | {
      status: "two_factor_required";
      two_factor_method: TwoFactorMethod;
      available_two_factor_methods: TwoFactorMethod[] | null;
      challenge_token: string;
    };

async function callBackend(path: string, body: unknown): Promise<LoginResponse> {
  let response: Response;
  try {
    response = await fetch(`${BACKEND_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new LoginError("Unable to reach the server. Please try again.");
  }
  const payload = (await response.json().catch(() => null)) as ApiEnvelope<LoginResponse> | null;
  if (!response.ok || !payload || payload.status === "error" || !payload.data) {
    throw new LoginError(payload?.message || "Unable to sign in");
  }
  return payload.data;
}

/** Step 1: password. A second factor parks the challenge in a cookie and asks the page for a code. */
async function passwordSignIn(identifier: unknown, password: unknown) {
  const data = await callBackend("/auth/login", { identifier, password });
  if (data.status === "two_factor_required") {
    await saveLoginChallenge({
      token: data.challenge_token,
      method: data.two_factor_method,
      available_methods: data.available_two_factor_methods ?? [data.two_factor_method],
    });
    throw new LoginError(TWO_FACTOR_REQUIRED);
  }
  await clearLoginChallenge();
  return data;
}

/** Step 2: the code, checked against whichever method the challenge is currently on. */
async function twoFactorSignIn(code: unknown) {
  const challenge = await readLoginChallenge();
  if (!challenge) throw new LoginError("Your verification expired. Please sign in again.");
  const path = challenge.method === "TOTP" ? "/auth/login/verify-totp" : "/auth/login/verify-email-otp";
  const data = await callBackend(path, { challenge_token: challenge.token, code });
  if (data.status !== "success") throw new LoginError("Unable to sign in");
  await clearLoginChallenge();
  return data;
}

/** Fingerprint / face: the device already proved who it is, so no password or code follows. */
async function passkeySignIn(raw: unknown) {
  let answer: { challenge_id?: unknown; credential?: unknown };
  try {
    answer = JSON.parse(String(raw));
  } catch {
    throw new LoginError("Unable to sign in");
  }
  const data = await callBackend("/auth/login/passkey", { challenge_id: answer.challenge_id, credential: answer.credential });
  if (data.status !== "success") throw new LoginError("Unable to sign in");
  await clearLoginChallenge();
  return data;
}

/** Seconds since epoch when a backend JWT stops being accepted, or 0 if it can't be read. */
function tokenExpiry(jwt: string | undefined): number {
  try {
    const payload = JSON.parse(Buffer.from(jwt!.split(".")[1], "base64url").toString("utf8")) as { exp?: number };
    return typeof payload.exp === "number" ? payload.exp : 0;
  } catch {
    return 0;
  }
}

/** Renew this far ahead of expiry, so a token never runs out mid-shift. */
const RENEW_BEFORE_SECONDS = 60 * 60 * 24;

/** Swaps the refresh token for a new pair. Refresh tokens are single-use: the old one is revoked. */
async function renewTokens(refreshToken: string): Promise<LoginData | null> {
  try {
    const response = await fetch(`${BACKEND_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
    });
    const payload = (await response.json().catch(() => null)) as ApiEnvelope<LoginData> | null;
    return response.ok && payload?.data?.access_token ? payload.data : null;
  } catch {
    return null;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: { identifier: {}, password: {}, code: {}, passkey: {} },
      async authorize(credentials) {
        const data = credentials?.passkey
          ? await passkeySignIn(credentials.passkey)
          : credentials?.code
            ? await twoFactorSignIn(credentials.code)
            : await passwordSignIn(credentials?.identifier, credentials?.password);
        return {
          id: data.user.id,
          name: `${data.user.first_name} ${data.user.last_name}`,
          email: data.user.email,
          // Extra fields are read by the jwt callback below.
          loginData: data,
        } as never;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        const data = (user as unknown as { loginData: LoginData }).loginData;
        token.accessToken = data.access_token;
        token.refreshToken = data.refresh_token;
        token.hasChangedTemporaryPassword = data.has_changed_temporary_password;
        token.profile = {
          has_changed_temporary_password: data.has_changed_temporary_password,
          dva_stats_date: data.dva_stats_date,
          dva_total_amount_received: data.dva_total_amount_received,
          dva_transaction_count: data.dva_transaction_count,
          user: data.user,
          virtual_account: data.virtual_account,
          virtual_accounts: data.virtual_accounts ?? [],
          vehicle: data.vehicle,
        };
      }
      // The backend access token expires on its own clock: renew it before it lapses, or end the session if we
      // can't. Otherwise the session cookie outlives it and every API call and the live socket get rejected.
      if (!user && token.accessToken) {
        const now = Math.floor(Date.now() / 1000);
        const expiresAt = tokenExpiry(token.accessToken);
        if (expiresAt - now < RENEW_BEFORE_SECONDS) {
          const renewed = token.refreshToken ? await renewTokens(token.refreshToken) : null;
          if (renewed) {
            token.accessToken = renewed.access_token;
            token.refreshToken = renewed.refresh_token;
          } else if (expiresAt <= now) {
            return null; // nothing left the backend will accept: this clears the session
          }
          // Renewal failed but the access token still works: keep it and try again next time.
        }
      }
      // The client may only ever flip this flag to true (after a successful password change).
      if (trigger === "update" && session?.hasChangedTemporaryPassword === true) {
        token.hasChangedTemporaryPassword = true;
      }
      // The client can ask for a fresh profile (shift, wallet balance, vehicle) but never supplies the data itself.
      if (trigger === "update" && session?.refreshProfile === true && token.accessToken && token.profile) {
        try {
          const response = await fetch(`${BACKEND_URL}/users/me`, {
            headers: { Authorization: `Bearer ${token.accessToken}` },
            cache: "no-store",
          });
          const payload = (await response.json()) as ApiEnvelope<LoginData["user"]>;
          if (response.ok && payload.data) {
            const fresh = payload.data;
            token.profile = {
              ...token.profile,
              user: { ...token.profile.user, ...fresh },
              vehicle: fresh.vehicle ?? null,
              virtual_account: fresh.virtual_account ?? token.profile.virtual_account,
              virtual_accounts: fresh.virtual_accounts ?? token.profile.virtual_accounts,
            };
          }
        } catch {
          /* keep the profile we have; the next refresh will try again */
        }
      }
      return token;
    },
    session({ session, token }) {
      session.hasChangedTemporaryPassword = Boolean(token.hasChangedTemporaryPassword);
      session.profile = token.profile as DriverProfile;
      return session;
    },
  },
});
