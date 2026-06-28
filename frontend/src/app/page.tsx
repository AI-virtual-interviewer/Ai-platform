import Link from "next/link";
import { ArrowRight, CheckCircle } from "lucide-react";

export default function Home() {
  return (
    <div>
      {/* Hero */}
      <section className="border-b-editorial">
        <div className="max-w-editorial mx-auto px-4 sm:px-16 py-section">
          <div className="grid md:grid-cols-2 gap-16 items-center">
            <div>
              <p className="label-uppercase text-lavender mb-6">AI-Powered Interview Practice</p>
              <h1 className="font-editorial text-5xl md:text-7xl font-bold leading-[1.1] tracking-tight mb-6">
                Ace Your Next{" "}
                <span className="italic text-lavender">Interview.</span>
              </h1>
              <p className="text-lg text-on-surface-variant leading-relaxed max-w-lg mb-10">
                Practice with a real-time AI interviewer that listens, responds naturally,
                and gives you detailed feedback to improve. Just like the real thing.
              </p>
              <div className="flex gap-4 flex-wrap">
                <Link href="/practice" className="btn-primary flex items-center gap-2">
                  Start Practicing <ArrowRight className="w-4 h-4" />
                </Link>
                <Link href="/register" className="btn-secondary flex items-center gap-2">
                  For Employers
                </Link>
              </div>
            </div>
            <div className="border-editorial bg-surface-container-high aspect-[4/3] flex items-center justify-center rounded-2xl">
              <div className="text-center text-outline p-8">
                <div className="w-16 h-16 border-editorial mx-auto mb-4 flex items-center justify-center bg-lavender-light rounded-xl">
                  <svg className="w-8 h-8 text-lavender" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
                  </svg>
                </div>
                <p className="font-editorial text-lg text-charcoal">AI Interview Room</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonial */}
      <section className="border-b-editorial py-20 px-4">
        <div className="max-w-3xl mx-auto text-center">
          <blockquote className="font-editorial text-2xl md:text-3xl italic leading-relaxed text-charcoal mb-6">
            &ldquo;InterviewAI has transformed our hiring from a logistical burden into a source of competitive advantage. It&apos;s the first tool that actually values the human element.&rdquo;
          </blockquote>
          <div>
            <p className="font-semibold text-charcoal">Marcus Thorne</p>
            <p className="text-sm text-outline">Head of Design, Orbit Systems</p>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="border-b-editorial">
        <div className="max-w-editorial mx-auto px-4 sm:px-16 py-section">
          <p className="label-uppercase text-lavender mb-3">Capabilities</p>
          <h2 className="font-editorial text-3xl md:text-4xl font-semibold mb-16 border-l-4 border-lavender pl-6">
            Built for Intentional Practice
          </h2>
          <div className="grid md:grid-cols-3 gap-0">
            {[
              {
                icon: (
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
                  </svg>
                ),
                title: "AI Interviewer",
                desc: "Real-time voice conversation with an AI that asks questions, listens, and responds naturally — just like a real interviewer.",
              },
              {
                icon: (
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
                  </svg>
                ),
                title: "Instant Feedback",
                desc: "Get scored on technical skills, communication, confidence, and problem-solving with detailed per-question analysis.",
              },
              {
                icon: (
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="m15.75 10.5 4.72-4.72a.75.75 0 0 1 1.28.53v11.38a.75.75 0 0 1-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 0 0 2.25-2.25v-9a2.25 2.25 0 0 0-2.25-2.25h-9A2.25 2.25 0 0 0 2.25 7.5v9a2.25 2.25 0 0 0 2.25 2.25Z" />
                  </svg>
                ),
                title: "Record & Review",
                desc: "Every interview is recorded. Review your performance, read the transcript, and track improvement over time.",
              },
            ].map((f, i) => (
              <div
                key={i}
                className={`card-editorial ${i < 2 ? "border-r-0" : ""} hover:-translate-y-1 hover:bg-lavender-pale transition-all duration-200`}
              >
                <div className="w-12 h-12 border-editorial flex items-center justify-center mb-5 bg-lavender-light text-lavender rounded-xl">
                  {f.icon}
                </div>
                <h3 className="font-editorial text-xl font-semibold mb-3">{f.title}</h3>
                <p className="text-on-surface-variant leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="border-b-editorial">
        <div className="max-w-editorial mx-auto px-4 sm:px-16 py-section">
          <h2 className="font-editorial text-3xl md:text-4xl font-semibold text-center mb-16">How it works</h2>
          <div className="grid md:grid-cols-3 gap-12">
            {[
              { step: "01", title: "Choose a Template", desc: "Pick from Frontend, Backend, Behavioral, PM, and more. Select your difficulty level." },
              { step: "02", title: "Take the Interview", desc: "Join a video call with the AI interviewer. It asks questions and responds to your answers in real-time." },
              { step: "03", title: "Get Your Results", desc: "View detailed scores, read the transcript, watch the recording, and see what to improve." },
            ].map((s, i) => (
              <div key={i} className="text-center">
                <div className="w-14 h-14 border-editorial bg-lavender-light text-lavender flex items-center justify-center text-xl font-bold mx-auto mb-4 font-editorial rounded-full">
                  {s.step}
                </div>
                <h3 className="font-editorial text-lg font-semibold mb-2">{s.title}</h3>
                <p className="text-on-surface-variant">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="border-b-editorial py-section px-4 text-center">
        <h2 className="font-editorial text-3xl md:text-5xl font-bold mb-4">
          Ready to ace your next interview?
        </h2>
        <p className="text-on-surface-variant mb-8">Start practicing for free. No credit card required.</p>
        <Link href="/register" className="btn-primary inline-flex items-center gap-2">
          Get Started Free <ArrowRight className="w-4 h-4" />
        </Link>
      </section>

      {/* Footer */}
      <footer className="border-t-editorial py-12 bg-charcoal text-white">
        <div className="max-w-editorial mx-auto px-4 sm:px-16">
          <div className="grid md:grid-cols-4 gap-8">
            <div>
              <p className="font-editorial text-lg font-bold italic mb-2">InterviewAI</p>
              <p className="text-sm text-gray-400">Elevating the interview experience through clarity and high-fidelity AI.</p>
            </div>
            <div>
              <p className="label-uppercase text-gray-400 mb-3">Platform</p>
              <div className="space-y-2">
                <Link href="/practice" className="block text-sm text-gray-300 hover:text-white transition">Practice</Link>
                <Link href="/dashboard" className="block text-sm text-gray-300 hover:text-white transition">Dashboard</Link>
              </div>
            </div>
            <div>
              <p className="label-uppercase text-gray-400 mb-3">Company</p>
              <div className="space-y-2">
                <span className="block text-sm text-gray-300">Careers</span>
                <span className="block text-sm text-gray-300">Privacy</span>
              </div>
            </div>
            <div>
              <p className="label-uppercase text-gray-400 mb-3">Connect</p>
              <div className="space-y-2">
                <span className="block text-sm text-gray-300">Twitter</span>
                <span className="block text-sm text-gray-300">LinkedIn</span>
              </div>
            </div>
          </div>
          <div className="border-t border-gray-700 mt-8 pt-6 text-center text-sm text-gray-500">
            &copy; 2024 InterviewAI. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
