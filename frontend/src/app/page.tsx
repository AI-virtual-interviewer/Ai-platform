import Link from "next/link";
import { Mic, BarChart3, Video, ArrowRight } from "lucide-react";

export default function Home() {
  return (
    <div>
      {/* Hero */}
      <section className="gradient-primary min-h-[80vh] flex flex-col items-center justify-center text-center text-white px-4">
        <div className="inline-block px-4 py-1.5 bg-white/10 rounded-full text-[11px] font-bold uppercase tracking-label mb-6 backdrop-blur-sm border border-white/20">
          AI-Powered Interview Practice
        </div>
        <h1 className="font-heading text-5xl md:text-7xl font-semibold tracking-tight mb-6 leading-tight">
          Ace Your Next
          <br />
          <span className="font-brand italic font-medium gradient-text">Interview</span>
        </h1>
        <p className="text-lg md:text-xl text-white/80 max-w-2xl mb-10 leading-relaxed">
          Practice with a real-time AI interviewer that listens, responds naturally,
          and gives you detailed feedback to improve. Just like the real thing.
        </p>
        <div className="flex gap-4 flex-wrap justify-center">
          <Link
            href="/practice"
            className="bg-cream text-primary font-semibold px-8 py-3.5 rounded-lg shadow-btn hover:bg-white transition flex items-center gap-2 text-lg"
          >
            Start Practicing <ArrowRight className="w-5 h-5" />
          </Link>
          <Link
            href="/register"
            className="border border-white/30 text-white font-semibold px-8 py-3.5 rounded-lg hover:bg-white/10 transition text-lg"
          >
            For Employers
          </Link>
        </div>
      </section>

      {/* Features */}
      <section className="py-24 px-4 max-w-6xl mx-auto">
        <h2 className="font-heading text-3xl font-semibold text-primary text-center mb-4">
          Everything you need to prepare
        </h2>
        <p className="text-ink-secondary text-center mb-16 max-w-xl mx-auto">
          Our AI interviewer simulates real interviews so you can practice anytime, anywhere.
        </p>
        <div className="grid md:grid-cols-3 gap-8">
          {[
            {
              icon: <Mic className="w-7 h-7 text-primary" />,
              title: "AI Interviewer",
              desc: "Real-time voice conversation with an AI that asks questions, listens, and responds naturally — just like a real interviewer.",
            },
            {
              icon: <BarChart3 className="w-7 h-7 text-primary" />,
              title: "Instant Feedback",
              desc: "Get scored on technical skills, communication, confidence, and problem-solving with detailed per-question analysis.",
            },
            {
              icon: <Video className="w-7 h-7 text-primary" />,
              title: "Record & Review",
              desc: "Every interview is recorded. Review your performance, read the transcript, and track improvement over time.",
            },
          ].map((f, i) => (
            <div
              key={i}
              className="bg-white border border-line rounded-card p-8 shadow-card hover:border-line-brand transition"
            >
              <div className="w-14 h-14 bg-surface-alt rounded-xl flex items-center justify-center mb-5">
                {f.icon}
              </div>
              <h3 className="font-heading text-xl font-semibold text-ink mb-3">{f.title}</h3>
              <p className="text-ink-secondary leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="py-24 px-4 bg-surface-alt/60 border-y border-line">
        <div className="max-w-4xl mx-auto">
          <h2 className="font-heading text-3xl font-semibold text-primary text-center mb-16">
            How it works
          </h2>
          <div className="grid md:grid-cols-3 gap-12">
            {[
              { step: "1", title: "Choose a Template", desc: "Pick from Frontend, Backend, Behavioral, PM, and more. Select your difficulty level." },
              { step: "2", title: "Take the Interview", desc: "Join a video call with the AI interviewer. It asks questions and responds to your answers in real-time." },
              { step: "3", title: "Get Your Results", desc: "View detailed scores, read the transcript, watch the recording, and see what to improve." },
            ].map((s, i) => (
              <div key={i} className="text-center">
                <div className="w-12 h-12 bg-primary text-white rounded-full flex items-center justify-center font-heading text-xl font-bold mx-auto mb-4">
                  {s.step}
                </div>
                <h3 className="font-heading text-lg font-semibold text-ink mb-2">{s.title}</h3>
                <p className="text-ink-secondary">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 px-4 text-center">
        <h2 className="font-heading text-3xl font-semibold text-primary mb-4">
          Ready to ace your next interview?
        </h2>
        <p className="text-ink-secondary mb-8">Start practicing for free. No credit card required.</p>
        <Link
          href="/register"
          className="inline-flex items-center gap-2 bg-primary text-white font-semibold px-8 py-3.5 rounded-lg shadow-btn hover:bg-primary-dark transition text-lg"
        >
          Get Started Free <ArrowRight className="w-5 h-5" />
        </Link>
      </section>

      {/* Footer */}
      <footer className="border-t border-line py-8 text-center text-[11px] font-medium uppercase tracking-label text-ink-faint">
        InterviewAI — AI Interview Screening Platform
      </footer>
    </div>
  );
}
