"use client";

import { useEffect, useState } from "react";
import { getTemplates } from "@/lib/api";
import { Loader2, Plus, Edit2, Clock, BarChart3 } from "lucide-react";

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
        <Loader2 className="w-8 h-8 animate-spin text-lavender" />
      </div>
    );
  }

  return (
    <div className="max-w-editorial mx-auto px-4 sm:px-16 py-16">
      <div className="flex items-center justify-between mb-8">
        <div>
          <p className="label-uppercase text-lavender mb-2">Management</p>
          <h1 className="font-editorial text-3xl font-bold">Interview Templates</h1>
          <p className="text-on-surface-variant mt-1">Manage your interview question sets</p>
        </div>
        <button className="btn-primary flex items-center gap-2 text-sm">
          <Plus className="w-4 h-4" /> Create Template
        </button>
      </div>

      <div className="grid md:grid-cols-2 gap-0">
        {templates.map((t, i) => (
          <div
            key={t.id}
            className={`card-editorial hover:bg-lavender-pale transition ${
              i % 2 === 0 ? "border-r-0" : ""
            } ${i < templates.length - 2 ? "border-b-0" : ""}`}
          >
            <div className="flex justify-between items-start mb-3">
              <h3 className="font-editorial font-semibold">{t.title}</h3>
              <button className="text-outline hover:text-lavender">
                <Edit2 className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-on-surface-variant mb-4">{t.roleType} - {t.difficulty}</p>
            <div className="flex items-center gap-4 text-xs text-outline">
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" /> {t.durationMinutes} min
              </span>
              <span className="flex items-center gap-1">
                <BarChart3 className="w-3.5 h-3.5" /> {(t.questions as any[])?.length || 0} questions
              </span>
              <span className={`label-uppercase text-[11px] px-2 py-0.5 rounded-full ${t.isPublic ? "bg-lavender-pale text-lavender-dark" : "bg-surface-container text-outline"}`}>
                {t.isPublic ? "Public" : "Private"}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
