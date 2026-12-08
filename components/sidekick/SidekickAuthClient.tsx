'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { getSidekickAuth, getSidekickDb, SIDEKICK_FIREBASE_PROJECT_ID } from '@/lib/firebase/sidekick';
import {
  buildSidekickUserDoc,
  notifySidekickExtension,
  parseMarketingOptIn,
  splitDisplayName,
  type SidekickGoogleUser,
} from '@/lib/sidekick/oauth';
import { site } from '@/lib/site';

type Status = 'ready' | 'signing-in' | 'saving' | 'notifying' | 'done' | 'error';

type SidekickAuthClientProps = {
  extId: string;
  project: string;
  marketingOptIn: string;
};

function providerProfile(user: User) {
  const google = user.providerData.find((entry) => entry.providerId === 'google.com');
  const fromDisplay = splitDisplayName(user.displayName || google?.displayName || '');
  return {
    email: String(user.email || google?.email || '')
      .trim()
      .toLowerCase(),
    firstName: fromDisplay.firstName,
    lastName: fromDisplay.lastName,
    displayName: String(user.displayName || google?.displayName || '').trim(),
    picture: String(user.photoURL || google?.photoURL || '').trim(),
  };
}

export function SidekickAuthClient({ extId, project, marketingOptIn: marketingRaw }: SidekickAuthClientProps) {
  const marketingOptIn = useMemo(() => parseMarketingOptIn(marketingRaw), [marketingRaw]);
  const projectOk = !project || project === SIDEKICK_FIREBASE_PROJECT_ID;
  const [status, setStatus] = useState<Status>(extId && projectOk ? 'ready' : 'error');
  const [error, setError] = useState(
    !projectOk
      ? 'This sign-in link points at an unexpected Firebase project.'
      : !extId
        ? 'Open this page from the Sidekick extension so it can finish sign-in.'
        : '',
  );
  const [signedEmail, setSignedEmail] = useState('');
  const startedRef = useRef(false);

  async function completeSignIn() {
    if (!extId || !projectOk) return;

    setStatus('signing-in');
    setError('');

    try {
      const auth = getSidekickAuth();
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      provider.addScope('email');
      provider.addScope('profile');

      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      const profile = providerProfile(user);

      if (!profile.email) {
        throw new Error('Google did not return an email address for this account.');
      }

      setSignedEmail(profile.email);
      setStatus('saving');

      const db = getSidekickDb();
      const userRef = doc(db, 'users', user.uid);
      const existingSnap = await getDoc(userRef);
      const existing = existingSnap.exists() ? existingSnap.data() : null;

      const existingFirst =
        typeof existing?.firstName === 'string' ? existing.firstName : '';
      const existingLast = typeof existing?.lastName === 'string' ? existing.lastName : '';

      const userDoc = buildSidekickUserDoc({
        uid: user.uid,
        email: profile.email,
        firstName: profile.firstName || existingFirst,
        lastName: profile.lastName || existingLast,
        marketingOptIn,
        existing,
      });

      // Avoid rewriting createdAt when CareerHub already stores a Timestamp.
      const payload = { ...userDoc };
      if (existingSnap.exists() && existing && 'createdAt' in existing) {
        delete payload.createdAt;
      }

      await setDoc(userRef, payload, { merge: true });

      const firebaseIdToken = await user.getIdToken();
      const googleUser: SidekickGoogleUser = {
        email: profile.email,
        email_verified: Boolean(user.emailVerified),
        name: profile.displayName || `${userDoc.firstName} ${userDoc.lastName}`.trim(),
        given_name: userDoc.firstName,
        family_name: userDoc.lastName,
        picture: profile.picture,
        locale: typeof navigator !== 'undefined' ? navigator.language || 'en' : 'en',
        sub: user.uid,
        firebaseUid: user.uid,
      };

      setStatus('notifying');
      await notifySidekickExtension(extId, {
        type: 'FTH_OAUTH_CALLBACK',
        googleUser,
        firebaseIdToken,
        marketingOtherProducts: marketingOptIn,
      });

      setStatus('done');
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Google sign-in failed. Close this tab and try again from Sidekick.';
      setError(message);
      setStatus('error');
    }
  }

  useEffect(() => {
    if (!extId || !projectOk || startedRef.current) return;
    startedRef.current = true;
    void completeSignIn();
    // Intentionally run once when the extension opens this bridge page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extId, projectOk]);

  const title =
    status === 'done'
      ? 'You are signed in'
      : status === 'error'
        ? 'Sign-in needs attention'
        : 'Sign in to Sidekick';

  const body =
    status === 'done'
      ? `Signed in as ${signedEmail || 'your Google account'}. Close this tab and return to the Sidekick extension. Your Side Panel and Settings should now show you as signed in.`
      : status === 'signing-in'
        ? 'Choose your Google account to continue.'
        : status === 'saving'
          ? 'Saving your Sidekick account and consent preferences…'
          : status === 'notifying'
            ? 'Handing sign-in back to the Sidekick extension…'
            : status === 'error'
              ? error
              : 'Sidekick opens this page so you can sign in with Google. Consent choices you already ticked in the extension are applied automatically.';

  return (
    <main className="sidekick-page">
      <div className="sidekick-shell">
        <a className="sidekick-brand" href="/">
          <img className="sidekick-fth-mark" src="/brand-mark.png" alt="" width={22} height={22} draggable={false} />
          <span>{site.name}</span>
        </a>

        <div className="sidekick-hero">
          <img
            className="sidekick-logo"
            src="/sidekick-logo.png"
            alt="Sidekick"
            width={96}
            height={96}
            draggable={false}
          />
          <div>
            <p className="sidekick-eyebrow">Chrome extension</p>
            <h1>{title}</h1>
          </div>
        </div>

        <p className="sidekick-copy">{body}</p>

        {status === 'ready' || status === 'error' || (!extId && status !== 'done') ? (
          <ol className="sidekick-steps">
            <li>In Sidekick, tick the consent boxes and choose Sign in with Google.</li>
            <li>This page opens so you can pick your Google account.</li>
            <li>When you see you are signed in, close the tab and return to Sidekick.</li>
          </ol>
        ) : null}

        {status !== 'done' ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void completeSignIn()}
            disabled={status === 'signing-in' || status === 'saving' || status === 'notifying' || !extId || !projectOk}
          >
            {status === 'ready' || status === 'error' ? 'Sign in with Google' : 'Working…'}
            <span className="btn-chip" aria-hidden>
              →
            </span>
          </button>
        ) : null}

        {status === 'done' ? (
          <a className="btn btn-primary" href="/">
            Back to {site.shortName}
            <span className="btn-chip" aria-hidden>
              →
            </span>
          </a>
        ) : null}

        <p className="sidekick-note">
          Personal account details stay in the Frontier Tech / OCB account project. Sidekick only syncs
          non-PII hashes to its public database.
        </p>
      </div>
    </main>
  );
}
