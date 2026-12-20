import { Link } from 'react-router-dom';
import {
  ArrowRight, Bot, BrainCircuit, ChartNoAxesCombined, Lock, MessageCircle,
  QrCode, Rocket, ShieldCheck, Users, Workflow, Zap,
} from 'lucide-react';
import { APP_NAME } from '../config';

const FEATURES = [
  { icon: <QrCode className="h-5 w-5" />, title: 'QR + Pairing Connect', desc: 'Link unlimited WhatsApp accounts with live QR codes or 8-digit pairing codes. Sessions persist across restarts.' },
  { icon: <Bot className="h-5 w-5" />, title: 'Smart Auto-Replies', desc: 'Keyword triggers, welcome messages, away replies and human-like delays — fully configurable per account.' },
  { icon: <BrainCircuit className="h-5 w-5" />, title: 'AI Chatbot Engine', desc: 'Gemini, OpenAI and DeepSeek powered replies with custom system prompts and conversation memory.' },
  { icon: <Users className="h-5 w-5" />, title: 'Lead Generation + CRM', desc: 'Automatic phone & email extraction from chats, pipeline stages, tags, notes and follow-up reminders.' },
  { icon: <Workflow className="h-5 w-5" />, title: 'Workflow Builder', desc: 'Chain triggers and actions: send messages, tag leads, create follow-ups — all automated.' },
  { icon: <ChartNoAxesCombined className="h-5 w-5" />, title: 'Realtime Analytics', desc: 'Live dashboards with message volumes, automation performance and usage statistics.' },
];

const STEPS = [
  { n: '01', title: 'Create your account', desc: 'Register in seconds — instant access, no credit card.' },
  { n: '02', title: 'Connect WhatsApp', desc: 'Scan a QR code or enter a pairing code from your phone.' },
  { n: '03', title: 'Automate & grow', desc: 'Turn on AI replies, capture leads and watch your business run itself.' },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-black hero-glow">
      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-line/60 bg-black/70 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-emerald flex items-center justify-center shadow-glow">
              <MessageCircle className="h-5 w-5 text-black" />
            </div>
            <div>
              <p className="font-display font-extrabold text-sm leading-none">{APP_NAME}</p>
              <p className="text-[10px] text-emerald-bright font-semibold tracking-widest">AUTOMATION PLATFORM</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/login" className="btn-ghost !py-2 !px-4 text-sm">Log in</Link>
            <Link to="/register" className="btn-primary !py-2 !px-4 text-sm">Get started</Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-4 pt-14 pb-16 sm:pt-20 sm:pb-24 text-center">
        <div className="inline-flex items-center gap-2 chip bg-emerald/10 border border-emerald/25 text-emerald-bright mb-6">
          <Zap className="h-3.5 w-3.5" /> Production-grade WhatsApp automation
        </div>
        <h1 className="font-display font-extrabold text-4xl sm:text-6xl leading-[1.05] tracking-tight">
          WhatsApp on <span className="emerald-text">full autopilot</span>
          <br className="hidden sm:block" /> for your business
        </h1>
        <p className="mt-6 text-ink-muted text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
          Multi-account sessions, AI replies, keyword automations, lead extraction and a complete CRM —
          everything you need to turn conversations into customers.
        </p>
        <div className="mt-9 flex flex-col sm:flex-row gap-3 justify-center">
          <Link to="/register" className="btn-primary text-base px-8 py-4">
            Start automating free <ArrowRight className="h-5 w-5" />
          </Link>
          <Link to="/login" className="btn-ghost text-base px-8 py-4">
            Sign in to dashboard
          </Link>
        </div>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-ink-faint">
          <span className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-emerald" /> Secure Supabase backend</span>
          <span className="flex items-center gap-1.5"><Lock className="h-4 w-4 text-emerald" /> Persistent encrypted sessions</span>
          <span className="flex items-center gap-1.5"><Rocket className="h-4 w-4 text-emerald" /> Live in minutes</span>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-6xl mx-auto px-4 pb-20">
        <h2 className="font-display font-bold text-2xl sm:text-3xl text-center">
          Everything automated. <span className="text-ink-muted">Nothing manual.</span>
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-10">
          {FEATURES.map((f) => (
            <div key={f.title} className="card card-hover p-6">
              <div className="h-11 w-11 rounded-xl bg-emerald/12 border border-emerald/25 text-emerald-bright flex items-center justify-center">
                {f.icon}
              </div>
              <h3 className="font-display font-bold mt-4">{f.title}</h3>
              <p className="text-sm text-ink-muted mt-2 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Steps */}
      <section className="max-w-6xl mx-auto px-4 pb-20">
        <div className="card p-8 sm:p-10">
          <h2 className="font-display font-bold text-2xl text-center">Live in three steps</h2>
          <div className="grid sm:grid-cols-3 gap-6 mt-8">
            {STEPS.map((s) => (
              <div key={s.n} className="text-center sm:text-left">
                <p className="font-display font-extrabold text-3xl emerald-text">{s.n}</p>
                <h3 className="font-semibold mt-2">{s.title}</h3>
                <p className="text-sm text-ink-muted mt-1.5">{s.desc}</p>
              </div>
            ))}
          </div>
          <div className="flex justify-center mt-10">
            <Link to="/register" className="btn-primary px-8 py-4 text-base">
              Create your free account <ArrowRight className="h-5 w-5" />
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-line/60 py-8">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-ink-faint">
          <p>© {new Date().getFullYear()} {APP_NAME}. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <Link to="/login" className="hover:text-ink transition-colors">User login</Link>
            <Link to="/admin" className="hover:text-ink transition-colors">Admin panel</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
