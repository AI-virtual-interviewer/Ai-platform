"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getTemplates, createSession } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";
import { Clock, BarChart3, Play, Loader2 } from "lucide-react";

const difficultyColors: Record<string, string> = {
  easy: "bg-lavender-pale text-lavender-dark rounded-full",
  medium: "bg-yellow-50 text-yellow-700 border-editorial border-yellow-700 rounded-full",
  hard: "bg-red-50 text-[#ba1a1a] border-editorial border-[#ba1a1a] rounded-full",
};

const SUPPORTED_LANGUAGES = [
  { group: "Default", languages: [{ code: "en", name: "English" }] },
  {
    group: "Indian Languages",
    languages: [
      { code: "hi", name: "Hindi" },
      { code: "ta", name: "Tamil" },
      { code: "te", name: "Telugu" },
      { code: "kn", name: "Kannada" },
      { code: "bn", name: "Bengali" },
      { code: "mr", name: "Marathi" },
    ],
  },
  {
    group: "Global Languages",
    languages: [
      { code: "es", name: "Spanish" },
      { code: "fr", name: "French" },
      { code: "de", name: "German" },
      { code: "ja", name: "Japanese" },
      { code: "zh", name: "Mandarin Chinese" },
      { code: "ar", name: "Arabic" },
    ],
  },
];

export default function PracticePage() {
  const router = useRouter();
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState<string | null>(null);
  const [filter, setFilter] = useState({ difficulty: "all", roleType: "all" });
  const [language, setLanguage] = useState("en");

  useEffect(() => {
    if (!isAuthenticated()) {
      router.push("/login");
      return;
    }
    getTemplates()
      .then((data) => setTemplates(data.templates))
      .finally(() => setLoading(false));
  }, [router]);

  const selectedLanguageName = SUPPORTED_LANGUAGES
    .flatMap((g) => g.languages)
    .find((l) => l.code === language)?.name || "English";

  async function startInterview(templateId: string) {
    setStarting(templateId);
    try {
      const data = await createSession(templateId, language);
      router.push(`/interview/${data.session.id}`);
    } catch (err) {
      alert("Failed to start interview");
      setStarting(null);
    }
  }

  const roleTypes = ["all", ...Array.from(new Set(templates.map((t) => t.roleType)))];
  const filtered = templates.filter((t) => {
    if (filter.difficulty !== "all" && t.difficulty !== filter.difficulty) return false;
    if (filter.roleType !== "all" && t.roleType !== filter.roleType) return false;
    return true;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-lavender" />
      </div>
    );
  }

  return (
    <div className="max-w-editorial mx-auto px-4 sm:px-16 py-16">
      <p className="label-uppercase text-lavender mb-2">Practice</p>
      <h1 className="font-editorial text-3xl font-bold mb-2">Practice Interviews</h1>
      <p className="text-on-surface-variant mb-8">Choose an interview template and start practicing with AI.</p>

      {/* Filters */}
      <div className="flex gap-4 mb-8 flex-wrap border-b-editorial pb-6">
        <select
          value={filter.difficulty}
          onChange={(e) => setFilter({ ...filter, difficulty: e.target.value })}
          className="px-4 py-2.5 border-editorial bg-cream text-sm label-uppercase rounded-xl"
        >
          <option value="all">All Difficulties</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
        <select
          value={filter.roleType}
          onChange={(e) => setFilter({ ...filter, roleType: e.target.value })}
          className="px-4 py-2.5 border-editorial bg-cream text-sm label-uppercase rounded-xl"
        >
          {roleTypes.map((r) => (
            <option key={r} value={r}>
              {r === "all" ? "All Roles" : r}
            </option>
          ))}
        </select>
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          className="px-4 py-2.5 border-editorial bg-cream text-sm label-uppercase rounded-xl"
        >
          {SUPPORTED_LANGUAGES.map((group) => (
            <optgroup key={group.group} label={group.group}>
              {group.languages.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      {/* Template Cards */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-0">
        {filtered.map((template, i) => (
          <div
            key={template.id}
            className={`card-editorial hover:-translate-y-1 hover:bg-lavender-pale transition-all duration-200 ${
              i % 3 !== 2 ? "border-r-0" : ""
            } ${i < filtered.length - 3 ? "border-b-0" : ""}`}
          >
            <div className="flex items-start justify-between mb-4">
              <h3 className="font-editorial text-lg font-semibold text-charcoal">{template.title}</h3>
              <span
                className={`label-uppercase text-[11px] px-2.5 py-1 ${difficultyColors[template.difficulty] || "bg-surface-container text-outline"}`}
              >
                {template.difficulty}
              </span>
            </div>
            <p className="text-sm text-on-surface-variant mb-4">{template.roleType}</p>
            <div className="flex items-center gap-4 text-sm text-outline mb-6">
              <span className="flex items-center gap-1">
                <Clock className="w-4 h-4" />
                {template.durationMinutes} min
              </span>
              <span className="flex items-center gap-1">
                <BarChart3 className="w-4 h-4" />
                {(template.questions as any[])?.length || 0} questions
              </span>
            </div>
            <button
              onClick={() => startInterview(template.id)}
              disabled={starting === template.id}
              className="w-full btn-primary flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {starting === template.id ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4" />
              )}
              {starting === template.id
                ? "Starting..."
                : language === "en"
                  ? "Start Interview"
                  : `Start in ${selectedLanguageName}`}
            </button>
          </div>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-16 text-outline border-editorial">
          No templates found. Try adjusting your filters.
        </div>
      )}
    </div>
  );
}
