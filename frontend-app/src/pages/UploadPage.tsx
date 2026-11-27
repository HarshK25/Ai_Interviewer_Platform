import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, FileText, Plus, Trash2, UploadCloud } from 'lucide-react';
import { api, ResumeSummary } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { Badge, Button, Card, PageMotion } from '@/components/ui/Primitives';

const PARSE_STAGES = [
  'Uploading file',
  'Extracting resume text',
  'Parsing skills and roles',
  'Indexing chunks in ChromaDB',
];

export function UploadPage() {
  const { notify } = useToast();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [selected, setSelected] = useState<ResumeSummary | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [stageIdx, setStageIdx] = useState(-1);
  const [customSkill, setCustomSkill] = useState('');

  const loadResumes = async (preferId?: string) => {
    try {
      const list = await api.listResumes();
      setResumes(list);
      if (list.length === 0) {
        setSelected(null);
        return;
      }
      if (preferId) {
        const match = list.find((r) => r.id === preferId);
        if (match) {
          setSelected(match);
          return;
        }
      }
      setSelected((prev) => (prev ? list.find((r) => r.id === prev.id) || list[0] : list[0]));
    } catch {
      // ignore initial empty state
    }
  };

  useEffect(() => {
    loadResumes();
  }, []);

  const handleFile = async (file?: File) => {
    if (!file) return;
    if (!/\.(pdf|docx)$/i.test(file.name)) {
      notify('Upload a PDF or DOCX resume.', 'error');
      return;
    }
    setUploading(true);
    setStageIdx(0);
    const timers = [
      window.setTimeout(() => setStageIdx(1), 500),
      window.setTimeout(() => setStageIdx(2), 1100),
      window.setTimeout(() => setStageIdx(3), 1800),
    ];

    try {
      const uploaded = await api.uploadResume(file);
      timers.forEach(clearTimeout);
      setStageIdx(4);
      setSelected(uploaded);
      await loadResumes(uploaded.id);
      notify(`Indexed ${uploaded.filename} in ChromaDB.`, 'success');
    } catch (err) {
      timers.forEach(clearTimeout);
      setStageIdx(-1);
      notify(err instanceof Error ? err.message : 'Resume upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, r: ResumeSummary) => {
    e.stopPropagation();
    try {
      await api.deleteResume(r.id);
      notify(`Removed ${r.filename}.`, 'info');
      const nextList = resumes.filter((item) => item.id !== r.id);
      setResumes(nextList);
      if (selected?.id === r.id) setSelected(nextList[0] || null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not delete resume.', 'error');
    }
  };

  const addCustomSkill = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customSkill.trim();
    if (!cleaned || !selected) return;
    if (selected.skills.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
      setCustomSkill('');
      return;
    }
    const updated = { ...selected, skills: [...selected.skills, cleaned] };
    setSelected(updated);
    setResumes((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setCustomSkill('');
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer.files?.[0]);
  };

  return (
    <PageMotion className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="t-h2">Resume</h1>
          <p className="mt-1.5 text-[16px] text-[var(--p-muted)]">
            Upload a PDF or DOCX resume to index your skills and projects for question grounding.
          </p>
        </div>
        {selected && (
          <Button onClick={() => navigate('/setup')} arrow>
            Start interview with this resume
          </Button>
        )}
      </div>

      {/* Dropzone */}
      <Card
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => !uploading && fileRef.current?.click()}
        className={`cursor-pointer border-dashed p-10 sm:p-12 text-center transition-colors ${
          dragging ? 'border-[var(--p-accent)] bg-[var(--p-hover-fill)]' : 'border-[var(--p-line-strong)]'
        }`}
      >
        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.docx"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <div className="mx-auto h-12 w-12 rounded-full border border-[var(--p-line-strong)] bg-[var(--p-bg)] grid place-items-center text-[var(--p-accent)]">
          <UploadCloud className="h-5 w-5" />
        </div>
        <h2 className="t-card-title mt-4">
          {uploading ? 'Indexing your resume…' : 'Drop a PDF or DOCX resume here'}
        </h2>
        <p className="mt-1.5 text-[15px] text-[var(--p-muted)]">
          Or click to browse from your computer. Maximum size 10 MB.
        </p>

        {stageIdx >= 0 && (
          <div className="mt-8 max-w-2xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
            {PARSE_STAGES.map((label, idx) => {
              const done = stageIdx > idx;
              const active = stageIdx === idx;
              return (
                <div
                  key={label}
                  className={`rounded-[10px] border p-3 text-[13px] ${
                    done
                      ? 'border-[color-mix(in_oklab,var(--p-ok)_35%,transparent)] text-[var(--p-ink)]'
                      : active
                        ? 'border-[var(--p-accent)] text-[var(--p-ink)]'
                        : 'border-[var(--p-line)] text-[var(--p-muted)]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1 font-mono text-[12px]">
                    <span>0{idx + 1}</span>
                    {done && <Check className="h-3.5 w-3.5 text-[var(--p-ok)]" />}
                  </div>
                  <div className="font-medium leading-snug">{label}</div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Saved resumes + parsed profile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-4">
          <h2 className="t-card-title mb-4">Saved resumes</h2>
          {resumes.length === 0 ? (
            <p className="text-[15px] text-[var(--p-muted)]">No resumes uploaded yet.</p>
          ) : (
            <div className="ts-rows">
              {resumes.map((r) => {
                const isSel = selected?.id === r.id;
                return (
                  <div
                    key={r.id}
                    onClick={() => setSelected(r)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setSelected(r);
                    }}
                    className={`w-full py-3.5 px-2.5 -mx-2.5 rounded-[10px] text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isSel ? 'bg-[var(--p-hover-fill)] text-[var(--p-ink)]' : 'hover:bg-[var(--p-hover-fill)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText
                        className={`h-4 w-4 shrink-0 ${
                          isSel ? 'text-[var(--p-accent)]' : 'text-[var(--p-muted)]'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-[15px] font-medium truncate">{r.filename}</div>
                        <div className="text-[13px] font-mono text-[var(--p-muted)]">
                          {(r.skills || []).length} skills
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isSel && <Badge variant="accent">Active</Badge>}
                      <button
                        type="button"
                        onClick={(e) => handleDelete(e, r)}
                        aria-label={`Delete ${r.filename}`}
                        className="h-7 w-7 rounded-full grid place-items-center text-[var(--p-muted)] hover:text-[var(--p-bad)] hover:bg-[var(--p-hover-fill)] transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-8 space-y-6">
          {selected ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--p-line)] pb-4">
                <div>
                  <h2 className="t-card-title">{selected.filename}</h2>
                  <p className="text-[14px] text-[var(--p-muted)] mt-0.5">
                    Indexed skills and experience ready for ChromaDB retrieval
                  </p>
                </div>
                <Badge variant="ok">Indexed</Badge>
              </div>

              <div>
                <div className="flex items-center justify-between gap-3 mb-3">
                  <h3 className="text-[14px] font-medium text-[var(--p-muted)]">
                    Detected skills ({(selected.skills || []).length})
                  </h3>
                </div>

                {(selected.skills || []).length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {selected.skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full border border-[var(--p-line-strong)] bg-[var(--p-bg)] px-3 py-1 text-[14px] text-[var(--p-ink)]"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[14px] text-[var(--p-muted)]">
                    The server parser returned raw text chunks in ChromaDB without structured skill tags. Re-uploading or adding skills below works immediately.
                  </p>
                )}

                <form onSubmit={addCustomSkill} className="mt-4 flex items-center gap-2 max-w-sm">
                  <input
                    type="text"
                    value={customSkill}
                    onChange={(e) => setCustomSkill(e.target.value)}
                    placeholder="Add a skill (e.g. FastAPI)"
                    className="ts-input h-9 text-[14px]"
                  />
                  <Button type="submit" size="sm" variant="secondary">
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </Button>
                </form>
              </div>

              {selected.summary && (
                <div className="pt-2 border-t border-[var(--p-line)]">
                  <h3 className="text-[14px] font-medium text-[var(--p-muted)] mb-2">
                    Extracted summary
                  </h3>
                  <p className="text-[15px] leading-[1.6] text-[var(--p-ink-84)] whitespace-pre-line">
                    {selected.summary}
                  </p>
                </div>
              )}

              {selected.experience && selected.experience.length > 0 && (
                <div className="pt-2 border-t border-[var(--p-line)]">
                  <h3 className="text-[14px] font-medium text-[var(--p-muted)] mb-3">Experience</h3>
                  <div className="ts-rows">
                    {selected.experience.map((exp, i) => (
                      <div key={i} className="py-3 text-[15px] text-[var(--p-ink-84)]">
                        {typeof exp === 'string'
                          ? exp
                          : `${exp.role || exp.title || 'Role'}${exp.company ? ` — ${exp.company}` : ''}`}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selected.education && selected.education.length > 0 && (
                <div className="pt-2 border-t border-[var(--p-line)]">
                  <h3 className="text-[14px] font-medium text-[var(--p-muted)] mb-3">Education</h3>
                  <div className="ts-rows">
                    {selected.education.map((edu, i) => (
                      <div key={i} className="py-3 text-[15px] text-[var(--p-ink-84)]">
                        {typeof edu === 'string'
                          ? edu
                          : `${edu.degree || 'Degree'}${edu.institution ? ` — ${edu.institution}` : ''}`}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="py-12 text-center text-[15px] text-[var(--p-muted)]">
              Upload or choose a resume to inspect its extracted skills and experience.
            </div>
          )}
        </Card>
      </div>
    </PageMotion>
  );
}
