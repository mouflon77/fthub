import type { Metadata } from 'next';
import { SidekickAuthClient } from '@/components/sidekick/SidekickAuthClient';
import { site } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Sidekick sign-in',
  description: 'Sign in with Google to connect the Sidekick browser extension.',
  robots: { index: false, follow: false },
  alternates: { canonical: `${site.url}/sidekick` },
};

type SidekickPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

export default async function SidekickPage({ searchParams }: SidekickPageProps) {
  const params = await searchParams;

  return (
    <SidekickAuthClient
      extId={firstParam(params.extId).trim()}
      project={firstParam(params.project).trim()}
      marketingOptIn={firstParam(params.marketingOptIn).trim()}
    />
  );
}
