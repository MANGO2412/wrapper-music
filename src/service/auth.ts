import { createClient, isAuthError, type SupabaseClientOptions } from "@supabase/supabase-js";

class AuthInputError extends Error {}

function createAuthClient(auth: SupabaseClientOptions<"public">["auth"]) {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key?.startsWith("sb_publishable_")) return null;

  try {
    return createClient(url, key, { auth });
  } catch {
    return null;
  }
}

export const supabaseAuth = createAuthClient({ flowType: "pkce", persistSession: true, autoRefreshToken: true })?.auth ?? null;

function requireAuthClient() {
  if (!supabaseAuth) throw new AuthInputError("La autenticación no está configurada en este entorno.");
  return supabaseAuth;
}

export function parseFavoriteSongVideoId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const videoId = value.trim();
  return /^[A-Za-z0-9_-]+$/.test(videoId) ? videoId : null;
}

interface Credentials {
  email: string;
  password: string;
}

interface Registration extends Credentials {
  confirmation: string;
  username: string;
  avatarUrl: string;
  age: number;
}

export const authService = {
  async signIn({ email, password }: Credentials) {
    const auth = requireAuthClient();
    const { data, error } = await auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
    if (!data.user.email_confirmed_at) {
      await auth.signOut({ scope: "local" });
      throw new AuthInputError("Confirma tu correo antes de iniciar sesión.");
    }
  },

  async register({ email, password, confirmation, username, avatarUrl, age }: Registration) {
    if (password !== confirmation) throw new AuthInputError("Las contraseñas no coinciden.");

    const name = username.trim();
    if (!name || !Number.isSafeInteger(age) || age < 1) {
      throw new AuthInputError("Ingresa un nombre de usuario y una edad en años enteros.");
    }

    const auth = requireAuthClient();
    const { data, error } = await auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { username: name, age, avatar_url: avatarUrl },
        emailRedirectTo: new URL("/login", window.location.origin).href,
      },
    });
    if (error) throw error;
    if (data.session) {
      await auth.signOut({ scope: "local" });
      throw new AuthInputError("El servicio no solicitó confirmar el correo. Inténtalo más tarde.");
    }
  },

  async signOut() {
    const { error } = await requireAuthClient().signOut({ scope: "local" });
    if (error) throw error;
  },

  async updateUsername(username: string) {
    const name = username.trim();
    if (!name) throw new AuthInputError("Ingresa un nombre de usuario.");

    const { error } = await requireAuthClient().updateUser({ data: { username: name } });
    if (error) throw error;
  },

  async updateFavoriteSong(videoId: string) {
    const favoriteSongVideoId = parseFavoriteSongVideoId(videoId);
    if (!favoriteSongVideoId) throw new AuthInputError("La canción no tiene un identificador válido.");

    const { error } = await requireAuthClient().updateUser({
      data: { favorite_song_videoid: favoriteSongVideoId },
    });
    if (error) throw error;
  },

  async updatePassword({ currentPassword, password, confirmation, nonce }: {
    currentPassword: string;
    password: string;
    confirmation: string;
    nonce?: string;
  }) {
    if (!currentPassword || !password) throw new AuthInputError("Ingresa la contraseña actual y la nueva.");
    if (password !== confirmation) throw new AuthInputError("Las contraseñas no coinciden.");

    const { error } = await requireAuthClient().updateUser({
      current_password: currentPassword,
      password,
      nonce,
    });
    if (error?.code === "reauthentication_needed") return "code-required";
    if (error) throw error;
    return "updated";
  },

  async requestPasswordChangeCode() {
    const { error } = await requireAuthClient().reauthenticate();
    if (error) throw error;
  },
};

let recoveryClientCount = 0;

export function createPasswordRecovery(email: string) {
  const auth = createAuthClient({
    flowType: "pkce",
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
    storageKey: `wrapper-music-password-recovery-${++recoveryClientCount}`,
  })?.auth;
  if (!auth) throw new AuthInputError("La autenticación no está configurada en este entorno.");

  const address = email.trim();
  let verified = false;

  return {
    async requestCode() {
      const { error } = await auth.resetPasswordForEmail(address);
      if (error && error.code !== "user_not_found") throw error;
    },

    async verifyCode(token: string) {
      const { data, error } = await auth.verifyOtp({ email: address, token, type: "recovery" });
      if (error?.code === "otp_expired" || error?.code === "invalid_otp") {
        throw new AuthInputError("El código es incorrecto, venció o ya fue usado.");
      }
      if (error) throw error;
      if (!data.session) throw new AuthInputError("No se pudo verificar el código. Solicita otro e inténtalo de nuevo.");
      verified = true;
    },

    async updatePassword(password: string, confirmation: string) {
      if (!verified) throw new AuthInputError("Solicita y verifica un código nuevo para cambiar tu contraseña.");
      if (password !== confirmation) throw new AuthInputError("Las contraseñas no coinciden.");
      const { error } = await auth.updateUser({ password });
      if (error) throw error;
    },

    async close() {
      verified = false;
      try {
        await auth.signOut({ scope: "local" });
      } finally {
        await auth.dispose();
      }
    },
  };
}

const authErrors: Record<string, string> = {
  current_password_required: "Ingresa tu contraseña actual.",
  current_password_mismatch: "La contraseña actual es incorrecta.",
  current_password_invalid: "La contraseña actual es incorrecta.",
  reauthentication_not_valid: "El código es incorrecto o venció. Compruébalo o solicita otro.",
  invalid_credentials: "El correo o la contraseña no son correctos.",
  email_not_confirmed: "Confirma tu correo antes de iniciar sesión.",
  weak_password: "Elige una contraseña que cumpla los requisitos de seguridad.",
  same_password: "Elige una contraseña distinta de la anterior.",
  session_not_found: "La sesión de recuperación dejó de estar disponible. Solicita otro código.",
  otp_expired: "El enlace de confirmación venció o ya fue usado.",
  over_email_send_rate_limit: "Se alcanzó el límite de envíos de correo. Inténtalo más tarde.",
  over_request_rate_limit: "Hubo demasiados intentos. Espera un momento y vuelve a intentarlo.",
};

export function getAuthErrorMessage(error: unknown, fallback: string) {
  if (error instanceof AuthInputError) return error.message;
  if (isAuthError(error)) {
    if (error.code && Object.hasOwn(authErrors, error.code)) return authErrors[error.code];
    if (error.name === "AuthRetryableFetchError") return "No pudimos conectar con el servicio. Comprueba tu conexión e inténtalo de nuevo.";
    if (error.status === 429) return authErrors.over_request_rate_limit;
  }
  return fallback;
}
