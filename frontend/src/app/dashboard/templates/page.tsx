"use client";

import { useEffect, useState } from "react";
import { getTemplates } from "@/lib/api";
import { Loader2, Plus, Edit2, Clock, BarChart3 } from "lucide-react";
import Card from "@/components/ui/card";
import Badge from "@/components/ui/badge";
import Button from "@/components/ui/button";

export default function TemplatesPage() {
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getTemplates()
      .then((d) => setTemplates(d.templates))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-heading text-4xl font-semibold tracking-tight text-primary">
            Interview Templates
          </h1>
          <p className="text-ink-secondary mt-1">Manage your interview question sets</p>
        </div>
        <Button size="sm" className="py-2.5">
          <Plus className="w-4 h-4" /> Create Template
        </Button>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {templates.map((t) => (
          <Card key={t.id} className="hover:border-line-brand transition">
            <div className="flex justify-between items-start mb-3">
              <h3 className="font-heading font-semibold text-ink">{t.title}</h3>
              <button className="text-ink-faint hover:text-primary">
                <Edit2 className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-ink-secondary mb-4">{t.roleType} - {t.difficulty}</p>
            <div className="flex items-center gap-4 text-xs text-ink-muted">
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" /> {t.durationMinutes} min
              </span>
              <span className="flex items-center gap-1">
                <BarChart3 className="w-3.5 h-3.5" /> {(t.questions as any[])?.length || 0} questions
              </span>
              <Badge tone={t.isPublic ? "success" : "neutral"}>
                {t.isPublic ? "Public" : "Private"}
              </Badge>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
