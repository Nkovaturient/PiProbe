export default function PrivacyPage() {
  return (
    <article className="viewport-page mx-auto max-w-2xl space-y-4 text-sm leading-6">
      <h1 className="text-3xl">Privacy</h1>
      <p>PiProbe is operated by Neha Kumari, Pioneer @nkqwerty711.</p>
      <p>
        We store the Pi uid and username returned by Pi Platform /me, and the wallet address only after you grant the
        wallet_address scope. The access token is checked at sign-in and is not stored. We never ask for your Pi
        password, recovery passphrase, or wallet seed.
      </p>
      <p>
        We also store the apps and quests you create, submission text and ratings, reputation, level, streak, payment
        ids, transaction ids, and ledger rows. Quest Pi sits in the PiProbe app wallet until a tester is paid or the
        unused balance is returned to the developer.
      </p>
      <p>
        A closed quest may send truncated submission text to OpenRouter so a report can be written. That request does
        not include Pi usernames. The public scorecard shows the health score and themes only.
      </p>
      <p>
        Account and payment records are kept while the app operates, so payouts can be reconciled. You can ask for a
        review of your record by contacting @nkqwerty711 on Pi.
      </p>
      <p>
        Server keys stay on the server. Your session is an httpOnly cookie. Pi Network processes sign-in and payments
        under its own terms at https://socialchain.app/privacy.
      </p>
    </article>
  );
}
