"use client";

import Card from "@/components/ui/card";

export default function JobsPage() {
  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      <h1 className="font-heading text-4xl font-semibold tracking-tight text-primary mb-2">
        Job Postings
      </h1>
      <p className="text-ink-secondary mb-8">Create job postings and invite candidates for AI screening.</p>

      <Card className="p-12 text-center">
        <p className="text-ink-muted mb-4">Job posting management coming in Phase 2.</p>
        <p className="text-sm text-ink-faint">
          Create custom job postings linked to interview templates, share public links with candidates.
        </p>
      </Card>
    </div>
  );
}
