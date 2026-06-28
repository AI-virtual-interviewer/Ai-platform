export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-cream px-4 py-12">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="font-editorial text-2xl font-bold text-charcoal italic">InterviewAI</h1>
        </div>
        <div className="border-editorial bg-white p-8 rounded-2xl">
          {children}
        </div>
      </div>
    </div>
  );
}
