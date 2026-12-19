export const metadata = { title: "Offline · Zeralytics People" };

export default function Offline() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-night p-6 text-center text-white">
      <img src="/zera.webp" alt="Zera, the Zeralytics mascot" className="zera-float h-48" />
      <h1 className="mt-6 font-display text-2xl font-bold">You&apos;re offline</h1>
      <p className="mt-2 max-w-sm text-white/70">Zeralytics People needs a connection to check you in and load your data. Reconnect and try again.</p>
      <a href="/home" className="mt-6 rounded-xl bg-brand-500 px-5 py-3 font-semibold">Try again</a>
    </main>
  );
}
