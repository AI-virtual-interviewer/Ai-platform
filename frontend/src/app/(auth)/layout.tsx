import { Mic } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-cream px-4 py-12">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mx-auto mb-3">
            <Mic className="w-7 h-7 text-white" />
          </div>
          <h1 className="font-heading text-2xl font-semibold text-ink">
            Interview<span className="font-brand italic font-medium text-primary">AI</span>
          </h1>
        </div>
        <div className="bg-white rounded-card shadow-card border border-line-brand p-8 sm:p-10">
          {children}
        </div>
      </div>
    </div>
  );
}
