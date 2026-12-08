export type SidekickGoogleUser = {
  email: string;
  email_verified: boolean;
  name: string;
  given_name: string;
  family_name: string;
  picture: string;
  locale: string;
  sub: string;
  firebaseUid: string;
};

export type SidekickUserDoc = {
  id: string;
  firebaseUid: string;
  email: string;
  firstName: string;
  lastName: string;
  over18: boolean;
  over18ConfirmedAt: string;
  gdpr_consent_contact: string;
  sidekickMarketingConsent: boolean;
  sidekickLastLoginAt: string;
  profileUpdatedAt: string;
  createdAt?: string;
};

export type FthOauthCallbackMessage = {
  type: 'FTH_OAUTH_CALLBACK';
  googleUser: SidekickGoogleUser;
  firebaseIdToken: string;
  marketingOtherProducts: boolean;
};

type ChromeRuntime = {
  sendMessage: (
    extensionId: string,
    message: FthOauthCallbackMessage,
    responseCallback?: (response: unknown) => void,
  ) => void;
  lastError?: { message?: string };
};

function getChromeRuntime(): ChromeRuntime | null {
  if (typeof window === 'undefined') return null;
  const runtime = (window as Window & { chrome?: { runtime?: ChromeRuntime } }).chrome?.runtime;
  return runtime ?? null;
}

export function parseMarketingOptIn(value: string | null | undefined) {
  if (!value) return false;
  const normalized = value.trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes';
}

export function splitDisplayName(displayName: string) {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] ?? '',
    lastName: parts.slice(1).join(' '),
  };
}

export function mergeGdprConsentContact(existing: unknown, marketingOptIn: boolean) {
  const raw = typeof existing === 'string' ? existing : Array.isArray(existing) ? existing.join(', ') : '';
  const channels = raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  if (marketingOptIn) {
    if (!channels.some((channel) => channel.toLowerCase() === 'email')) {
      channels.push('Email');
    }
    return channels.join(', ');
  }

  // Opt-out of Sidekick marketing must not erase existing CareerHub contact channels.
  return channels.join(', ');
}

export function buildSidekickUserDoc(params: {
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  marketingOptIn: boolean;
  existing?: Partial<SidekickUserDoc> | Record<string, unknown> | null;
}): SidekickUserDoc {
  const nowIso = new Date().toISOString();
  const existing = params.existing ?? {};
  const existingOver18At =
    typeof existing.over18ConfirmedAt === 'string' && existing.over18ConfirmedAt
      ? existing.over18ConfirmedAt
      : nowIso;
  const existingCreatedAt =
    typeof existing.createdAt === 'string' && existing.createdAt ? existing.createdAt : nowIso;

  return {
    id: params.uid,
    firebaseUid: params.uid,
    email: params.email,
    firstName: params.firstName || (typeof existing.firstName === 'string' ? existing.firstName : ''),
    lastName: params.lastName || (typeof existing.lastName === 'string' ? existing.lastName : ''),
    over18: true,
    over18ConfirmedAt: existingOver18At,
    gdpr_consent_contact: mergeGdprConsentContact(existing.gdpr_consent_contact, params.marketingOptIn),
    sidekickMarketingConsent: params.marketingOptIn,
    sidekickLastLoginAt: nowIso,
    profileUpdatedAt: nowIso,
    createdAt: existingCreatedAt,
  };
}

export function notifySidekickExtension(extId: string, message: FthOauthCallbackMessage) {
  const runtime = getChromeRuntime();
  if (!runtime?.sendMessage) {
    return Promise.reject(new Error('Chrome extension messaging is not available in this browser.'));
  }

  return new Promise<unknown>((resolve, reject) => {
    try {
      runtime.sendMessage(extId, message, (response) => {
        const err = runtime.lastError;
        if (err?.message) {
          reject(new Error(err.message));
          return;
        }
        resolve(response);
      });
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}
