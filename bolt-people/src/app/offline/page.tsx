import { BoltLogo } from "@/components/bolt-logo";

export const metadata = { title: "Offline · Bolt People" };

export default function Offline() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-night p-6 text-center text-white">
      <BoltLogo className="bolt-float w-64" title="Bolt Academy" />
      <h1 className="mt-6 font-display text-2xl font-bold">You&apos;re offline</h1>
      <p className="mt-2 max-w-sm text-white/70">Bolt People needs a connection to check you in and load your data. Reconnect and try again.</p>
      <a href="/home" className="mt-6 rounded-xl bg-brand-500 px-5 py-3 font-semibold text-onbrand">Try again</a>
    </main>
  );
}
