import { Globe, MessageCircle, Radar, Users } from 'lucide-react';
import type { ReactNode } from 'react';

const FEATURES = [
  { icon: Users, text: 'Find attendees who share your expertise' },
  { icon: MessageCircle, text: 'Message anyone privately in real time' },
  { icon: Globe, text: 'Join the conversation in the general chat' },
  { icon: Radar, text: 'Plan evening meetups and discuss sessions' },
];

export default function AuthShell({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <div className="relative hidden w-[44%] flex-col justify-between overflow-hidden bg-brand-700 p-12 text-white lg:flex">
        <div className="absolute -top-24 -right-24 h-80 w-80 rounded-full bg-brand-500/40 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-indigo-400/30 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <img src="/favicon.svg" alt="" className="h-10 w-10 rounded-xl ring-2 ring-white/30" />
          <span className="text-lg font-bold">ConfNet</span>
        </div>
        <div className="relative">
          <h2 className="text-3xl leading-tight font-bold">
            The conference doesn&apos;t end
            <br />
            when the session does.
          </h2>
          <ul className="mt-8 space-y-4">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-brand-50">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10">
                  <Icon className="h-5 w-5" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-brand-200">Built for attendees, speakers and organizers.</p>
      </div>

      <div className="flex flex-1 items-start justify-center overflow-y-auto px-4 py-10 sm:items-center">
        <div className="w-full max-w-lg">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <img src="/favicon.svg" alt="" className="h-9 w-9" />
            <span className="text-lg font-bold">ConfNet</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  );
}
