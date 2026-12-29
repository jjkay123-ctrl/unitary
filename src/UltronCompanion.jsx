import { ArrowLeft, Bot, ExternalLink, Smartphone, Monitor, Github, ShieldCheck } from 'lucide-react';

const links = {
  repo: 'https://github.com/jjkay123-ctrl/OpenUltron',
  android: 'https://github.com/codeWithNitish01/OpenUltron/releases/tag/android-v1.0.11-test',
  pc: 'https://github.com/jjkay123-ctrl/OpenUltron/blob/main/docs/getting-started/voice-assistant.md',
  phone: 'https://github.com/jjkay123-ctrl/OpenUltron/blob/main/docs/getting-started/android.md',
};

function LinkCard({ icon: Icon, title, description, href }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition hover:border-purple-300/30 hover:bg-white/[0.07]">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-400/15 text-purple-100"><Icon size={21}/></span>
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-white">{title}</span><span className="mt-1 block text-xs leading-5 text-purple-100/60">{description}</span></span>
      <ExternalLink size={16} className="shrink-0 text-purple-200/70"/>
    </a>
  );
}

export default function UltronCompanion({ onBack }) {
  return (
    <section className="space-y-5">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-sm text-purple-100/70 hover:text-white"><ArrowLeft size={17}/> Back to profile</button>
      <div className="rounded-3xl border border-purple-300/20 bg-[#10091f]/80 p-6 shadow-xl backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-red-300/20 bg-red-500/10 text-red-200"><Bot size={29}/></span>
          <div><p className="text-xs font-semibold tracking-[0.2em] text-purple-200/70">UNITARY COMPANION</p><h1 className="mt-1 text-2xl font-bold text-white">Open Ultron</h1></div>
        </div>
        <p className="mt-5 text-sm leading-6 text-purple-100/75">Open Ultron is now linked from Unitary as an optional companion assistant. It runs separately on Android or a desktop and can provide voice chat and device assistance.</p>
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200/15 bg-amber-300/5 p-3 text-xs leading-5 text-amber-100/80"><ShieldCheck size={16} className="mt-0.5 shrink-0"/> This companion page does not connect to your Unitary account or read Unitary messages. Keep your AI keys inside Ultron; never paste them into Unitary or GitHub.</div>
      </div>
      <div className="space-y-3">
        <LinkCard icon={Smartphone} title="Install on Android" description="Open the official releases and choose the latest Android APK." href={links.android}/>
        <LinkCard icon={Monitor} title="Set up on Windows / desktop" description="Follow the official PC installation and voice assistant guide." href={links.pc}/>
        <LinkCard icon={Smartphone} title="Android setup guide" description="Installation, privacy, permissions and phone setup." href={links.phone}/>
        <LinkCard icon={Github} title="Your OpenUltron source repository" description="View and maintain your fork in your GitHub account." href={links.repo}/>
      </div>
      <p className="text-xs leading-5 text-purple-100/45">A live in-page AI connection is not enabled: Open Ultron's local server is designed to run on your own device, while Unitary is hosted remotely. This keeps the existing Unitary authentication, database and messaging systems unchanged.</p>
    </section>
  );
}
