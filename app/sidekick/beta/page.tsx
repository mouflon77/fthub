import type { Metadata } from 'next';
import { site } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Sidekick beta',
  description: 'Install Sidekick and enter your beta access code in the extension.',
  alternates: { canonical: `${site.url}/sidekick/beta` },
};

export default function SidekickBetaPage() {
  return (
    <main className="sidekick-page">
      <div className="sidekick-shell sidekick-shell-wide">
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
            <p className="sidekick-eyebrow">Private beta</p>
            <h1>Get into Sidekick</h1>
          </div>
        </div>

        <p className="sidekick-copy">
          Sidekick is invite-only for now. Install the extension, sign in with Google through Frontier Tech Hub, then
          enter your access code inside Sidekick.
        </p>

        <ol className="sidekick-steps">
          <li>Install the Sidekick Chrome extension from the zip or store link you were given.</li>
          <li>
            Open Sidekick Settings and choose <strong>Sign in with Google</strong>. That opens{' '}
            <a href="/sidekick">frontiertechhub.com/sidekick</a>.
          </li>
          <li>After Google sign-in, return to the extension and enter your access code (format like SK-XXXX-XXXX-XXXX).</li>
          <li>Your beta access lasts for the number of days baked into that code.</li>
        </ol>

        <p className="sidekick-note">
          Need a code? Ask the Frontier Tech Hub team. Codes are single-use or limited-use and can expire.
        </p>
      </div>
    </main>
  );
}
