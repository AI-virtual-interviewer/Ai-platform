"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getJobs, getTemplates, createJob } from "@/lib/api";
import { Loader2, Plus, Briefcase } from "lucide-react";
import Card from "@/components/ui/card";
import Badge from "@/components/ui/badge";
import Button from "@/components/ui/button";
import Label from "@/components/ui/label";
import Input from "@/components/ui/input";

function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${base || "job"}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function JobsPage() {
  const [jobs, setJobs] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    Promise.all([getJobs(), getTemplates()])
      .then(([jobsData, templatesData]) => {
        setJobs(jobsData.jobs);
        setTemplates(templatesData.templates);
        if (templatesData.templates.length > 0) {
          setTemplateId(templatesData.templates[0].id);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setCreating(true);
    try {
      const data = await createJob(title, templateId, slugify(title));
      setJobs((prev) => [data.job, ...prev]);
      setTitle("");
      setShowForm(false);
    } catch (err: any) {
      setError(err.message || "Failed to create job");
    } finally {
      setCreating(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const templateTitle = (id: string) => templates.find((t) => t.id === id)?.title || "—";

  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-heading text-4xl font-semibold tracking-tight text-primary">
            Job Postings
          </h1>
          <p className="text-ink-secondary mt-1">Create openings and invite candidates for AI screening.</p>
        </div>
        <Button size="sm" className="py-2.5" onClick={() => setShowForm((v) => !v)}>
          <Plus className="w-4 h-4" /> New Opening
        </Button>
      </div>

      {error && (
        <div className="bg-danger-light text-danger text-sm p-3 rounded-lg mb-4">{error}</div>
      )}

      {showForm && (
        <Card className="mb-8">
          <form onSubmit={handleCreate} className="grid md:grid-cols-[1fr_1fr_auto] gap-4 items-end">
            <div>
              <Label className="mb-2">Job Title</Label>
              <Input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="Senior Backend Engineer"
              />
            </div>
            <div>
              <Label className="mb-2">Interview Template</Label>
              <select
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value)}
                required
                className="w-full px-3 py-4 bg-white border-0 border-b border-ink-faint rounded-t text-base text-ink focus:border-primary focus:outline-none"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.durationMinutes} min)
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" disabled={creating || !templateId} className="py-3.5">
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {creating ? "Creating..." : "Create"}
            </Button>
          </form>
        </Card>
      )}

      {jobs.length === 0 ? (
        <Card className="p-12 text-center">
          <Briefcase className="w-10 h-10 text-ink-faint mx-auto mb-4" />
          <p className="text-ink-muted mb-1">No job postings yet.</p>
          <p className="text-sm text-ink-faint">Create your first opening to start inviting candidates.</p>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {jobs.map((job) => (
            <Link key={job.id} href={`/dashboard/jobs/${job.id}`}>
              <Card className="hover:border-line-brand transition h-full">
                <div className="flex justify-between items-start mb-3">
                  <h3 className="font-heading font-semibold text-ink">{job.title}</h3>
                  <Badge tone={job.isActive ? "success" : "neutral"}>
                    {job.isActive ? "Active" : "Paused"}
                  </Badge>
                </div>
                <p className="text-sm text-ink-secondary mb-4">{templateTitle(job.templateId)}</p>
                <p className="text-xs text-ink-faint">
                  Created {new Date(job.createdAt).toLocaleDateString()}
                </p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
