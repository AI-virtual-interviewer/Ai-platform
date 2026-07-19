"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getTemplates, createSession } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";
import { Clock, BarChart3, Play, Loader2 } from "lucide-react";
import Card from "@/components/ui/card";
import Badge from "@/components/ui/badge";
import Button from "@/components/ui/button";

const difficultyTones: Record<string, "success" | "warning" | "danger"> = {
  easy: "success",
  medium: "warning",
  hard: "danger",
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
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const selectClass =
    "px-4 py-2 bg-white border border-line rounded-lg text-sm text-ink focus:border-primary focus:outline-none";

  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      <h1 className="font-heading text-4xl font-semibold tracking-tight text-primary mb-2">
        Practice Interviews
      </h1>
      <p className="text-ink-secondary mb-8">Choose an interview template and start practicing with AI.</p>

      {/* Filters */}
      <div className="flex gap-4 mb-8 flex-wrap">
        <select
          value={filter.difficulty}
          onChange={(e) => setFilter({ ...filter, difficulty: e.target.value })}
          className={selectClass}
        >
          <option value="all">All Difficulties</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
        <select
          value={filter.roleType}
          onChange={(e) => setFilter({ ...filter, roleType: e.target.value })}
          className={selectClass}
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
          className={selectClass}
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
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((template) => (
          <Card key={template.id} className="hover:border-line-brand transition">
            <div className="flex items-start justify-between mb-4">
              <h3 className="font-heading text-lg font-semibold text-ink">{template.title}</h3>
              <Badge tone={difficultyTones[template.difficulty] || "neutral"}>
                {template.difficulty}
              </Badge>
            </div>
            <p className="text-sm text-ink-secondary mb-4">{template.roleType}</p>
            <div className="flex items-center gap-4 text-sm text-ink-muted mb-6">
              <span className="flex items-center gap-1">
                <Clock className="w-4 h-4" />
                {template.durationMinutes} min
              </span>
              <span className="flex items-center gap-1">
                <BarChart3 className="w-4 h-4" />
                {(template.questions as any[])?.length || 0} questions
              </span>
            </div>
            <Button
              onClick={() => startInterview(template.id)}
              disabled={starting === template.id}
              className="w-full py-2.5"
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
            </Button>
          </Card>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-16 text-ink-faint">
          No templates found. Try adjusting your filters.
        </div>
      )}
    </div>
  );
}
