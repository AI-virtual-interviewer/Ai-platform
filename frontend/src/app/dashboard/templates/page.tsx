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
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold">Interview Templates</h1>
          <p className="text-gray-500 mt-1">Manage your interview question sets</p>
        </div>
        <button className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-lg hover:bg-primary-dark transition text-sm">
          <Plus className="w-4 h-4" /> Create Template
        </button>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {templates.map((t) => (
          <div key={t.id} className="bg-white border border-gray-200 rounded-xl p-6 hover:shadow-md transition">
            <div className="flex justify-between items-start mb-3">
              <h3 className="font-semibold">{t.title}</h3>
              <button className="text-gray-400 hover:text-primary">
                <Edit2 className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-gray-500 mb-4">{t.roleType} - {t.difficulty}</p>
            <div className="flex items-center gap-4 text-xs text-gray-400">
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" /> {t.durationMinutes} min
              </span>
              <span className="flex items-center gap-1">
                <BarChart3 className="w-3.5 h-3.5" /> {(t.questions as any[])?.length || 0} questions
              </span>
              <span className={`px-2 py-0.5 rounded-full ${t.isPublic ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"}`}>
                {t.isPublic ? "Public" : "Private"}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
