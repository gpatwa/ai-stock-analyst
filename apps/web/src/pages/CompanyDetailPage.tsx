import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { Download, FileText, Play } from "lucide-react";
import { documentTypes, type DocumentType, type Memo } from "@ai-stock-analyst/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

type Tab = "documents" | "run" | "outputs";

export function CompanyDetailPage() {
  const { companyId = "" } = useParams();
  const [tab, setTab] = React.useState<Tab>("documents");
  const company = useQuery({ queryKey: ["company", companyId], queryFn: () => api.company(companyId), enabled: Boolean(companyId) });

  return (
    <div>
      <Link className="text-sm text-primary hover:underline" to="/companies">
        Back to companies
      </Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">
            {company.data?.ticker ?? "Company"} <span className="text-muted-foreground">{company.data?.name}</span>
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">{company.data?.industry}</p>
        </div>
        <div className="flex rounded-md border border-border bg-white p-1">
          {(["documents", "run", "outputs"] as const).map((item) => (
            <button
              key={item}
              className={cn(
                "h-9 rounded px-3 text-sm font-medium capitalize",
                tab === item ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
              )}
              onClick={() => setTab(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8">
        {tab === "documents" ? <DocumentsTab companyId={companyId} /> : null}
        {tab === "run" ? <RunTab companyId={companyId} /> : null}
        {tab === "outputs" ? <OutputsTab companyId={companyId} /> : null}
      </div>
    </div>
  );
}

function DocumentsTab({ companyId }: { companyId: string }) {
  const queryClient = useQueryClient();
  const documents = useQuery({ queryKey: ["documents", companyId], queryFn: () => api.documents(companyId) });
  const indexing = documents.data?.some((document) => document.indexStatus === "indexing");
  React.useEffect(() => {
    if (!indexing) return;
    const timer = window.setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: ["documents", companyId] });
    }, 2000);
    return () => window.clearInterval(timer);
  }, [companyId, indexing, queryClient]);
  const [type, setType] = React.useState<DocumentType>("10-K");
  const [file, setFile] = React.useState<File | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const upload = useMutation({
    mutationFn: () => {
      if (!file) throw new Error("Choose a file first");
      return api.uploadDocument(companyId, { file, type });
    },
    onSuccess: async () => {
      setFile(null);
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["documents", companyId] });
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Upload failed")
  });

  const index = useMutation({
    mutationFn: api.indexDocument,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["documents", companyId] });
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Indexing failed")
  });

  return (
    <div className="grid gap-8 lg:grid-cols-[360px_minmax(0,1fr)]">
      <section className="rounded-md border border-border bg-white p-5">
        <h2 className="text-lg font-semibold">Upload document</h2>
        <form
          className="mt-4 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            upload.mutate();
          }}
        >
          <div className="space-y-2">
            <Label>Type</Label>
            <Select value={type} onChange={(event) => setType(event.target.value as DocumentType)}>
              {documentTypes.map((documentType) => (
                <option key={documentType} value={documentType}>
                  {documentType}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="document">PDF or transcript</Label>
            <Input id="document" type="file" accept=".pdf,.txt,.md" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          </div>
          {error ? <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p> : null}
          <Button type="submit" disabled={upload.isPending}>
            {upload.isPending ? "Uploading..." : "Upload"}
          </Button>
        </form>
      </section>

      <section>
        <h2 className="text-lg font-semibold">Documents</h2>
        <div className="mt-4 overflow-hidden rounded-md border border-border">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="bg-muted text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">File</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Chunks</th>
                <th className="px-4 py-3 font-medium">Uploaded</th>
                <th className="px-4 py-3 text-right font-medium">Index</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-white">
              {documents.data?.map((document) => (
                <tr key={document.id}>
                  <td className="px-4 py-3 font-medium">{document.filename}</td>
                  <td className="px-4 py-3">{document.type}</td>
                  <td className="px-4 py-3">{document.chunkCount ?? 0}</td>
                  <td className="px-4 py-3">{new Date(document.uploadedAt).toLocaleDateString()}</td>
                <td className="px-4 py-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => index.mutate(document.id)}
                      disabled={index.isPending || document.indexStatus === "indexing"}
                    >
                      {document.indexStatus === "indexing" ? "Indexing..." : document.indexStatus === "indexed" ? "Re-index" : "Index"}
                    </Button>
                    {document.indexStatus === "failed" ? <p className="mt-1 max-w-48 text-xs text-destructive">{document.indexError}</p> : null}
                  </td>
                </tr>
              ))}
              {documents.data?.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    Upload a filing, slide deck, press release, or transcript.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function RunTab({ companyId }: { companyId: string }) {
  const queryClient = useQueryClient();
  const documents = useQuery({ queryKey: ["documents", companyId], queryFn: () => api.documents(companyId) });
  const [quarter, setQuarter] = React.useState(currentQuarter());
  const [documentId, setDocumentId] = React.useState("");
  const [message, setMessage] = React.useState<string | null>(null);

  const run = useMutation({
    mutationFn: async (type: "bull" | "bear" | "quarterly") => {
      if (type === "bull") return api.runBull(companyId);
      if (type === "bear") return api.runBear(companyId);
      return api.runQuarterly({ companyId, quarter, documentId: documentId || undefined });
    },
    onSuccess: async (memo) => {
      setMessage(`Saved ${memo.type} memo.`);
      await queryClient.invalidateQueries({ queryKey: ["memos", companyId] });
    },
    onError: (err) => setMessage(err instanceof Error ? err.message : "Run failed")
  });

  return (
    <section className="max-w-3xl">
      <h2 className="text-xl font-semibold">Run analysis</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Runs use indexed chunks only and fail when claims are not backed by quote, document, and page.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <ActionPanel
          title="Bull case"
          text="Find durable upside evidence, key operating signals, and the risks that could break the case."
          action="Run bull"
          onRun={() => run.mutate("bull")}
          pending={run.isPending}
        />
        <ActionPanel
          title="Bear case"
          text="Find downside evidence, weak signals, and the strongest offsets from the source material."
          action="Run bear"
          onRun={() => run.mutate("bear")}
          pending={run.isPending}
        />
      </div>

      <div className="mt-4 rounded-md border border-border bg-white p-5">
        <h3 className="font-semibold">Quarterly memo</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="quarter">Quarter</Label>
            <Input id="quarter" value={quarter} onChange={(event) => setQuarter(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Focused earnings doc</Label>
            <Select value={documentId} onChange={(event) => setDocumentId(event.target.value)}>
              <option value="">Newest indexed earnings doc</option>
              {documents.data?.map((document) => (
                <option key={document.id} value={document.id}>
                  {document.filename}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <Button className="mt-4" onClick={() => run.mutate("quarterly")} disabled={run.isPending}>
          <Play className="mr-2 h-4 w-4" />
          {run.isPending ? "Running..." : "Run quarterly"}
        </Button>
      </div>

      {message ? <p className="mt-4 rounded-md bg-muted p-3 text-sm">{message}</p> : null}
    </section>
  );
}

function ActionPanel(props: { title: string; text: string; action: string; pending: boolean; onRun: () => void }) {
  return (
    <div className="rounded-md border border-border bg-white p-5">
      <h3 className="font-semibold">{props.title}</h3>
      <p className="mt-2 min-h-16 text-sm text-muted-foreground">{props.text}</p>
      <Button className="mt-4" onClick={props.onRun} disabled={props.pending}>
        <Play className="mr-2 h-4 w-4" />
        {props.pending ? "Running..." : props.action}
      </Button>
    </div>
  );
}

function OutputsTab({ companyId }: { companyId: string }) {
  const memos = useQuery({ queryKey: ["memos", companyId], queryFn: () => api.memos(companyId) });
  const [selectedMemoId, setSelectedMemoId] = React.useState<string | null>(null);
  const selectedMemo = memos.data?.find((memo) => memo.id === selectedMemoId) ?? memos.data?.[0];

  React.useEffect(() => {
    if (!selectedMemoId && memos.data?.[0]) setSelectedMemoId(memos.data[0].id);
  }, [memos.data, selectedMemoId]);

  return (
    <div className="grid gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
      <section>
        <h2 className="text-lg font-semibold">Memos</h2>
        <div className="mt-4 space-y-2">
          {memos.data?.map((memo) => (
            <button
              key={memo.id}
              className={cn(
                "flex w-full items-start gap-3 rounded-md border p-3 text-left text-sm",
                selectedMemo?.id === memo.id ? "border-primary bg-accent" : "border-border bg-white hover:bg-muted"
              )}
              onClick={() => setSelectedMemoId(memo.id)}
            >
              <FileText className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <span className="block font-medium capitalize">{memo.type}</span>
                <span className="block text-muted-foreground">{new Date(memo.createdAt).toLocaleString()}</span>
              </span>
            </button>
          ))}
          {memos.data?.length === 0 ? <p className="text-sm text-muted-foreground">Run an analysis to create a memo.</p> : null}
        </div>
      </section>

      {selectedMemo ? <MemoView memo={selectedMemo} /> : null}
    </div>
  );
}

function MemoView({ memo }: { memo: Memo }) {
  return (
    <article className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium uppercase text-primary">{memo.type}</p>
          <h2 className="mt-1 text-2xl font-semibold">{memo.title ?? "Memo"}</h2>
          <p className="mt-2 text-sm text-muted-foreground">Prompt {memo.promptVersion}</p>
        </div>
        <Button
          variant="outline"
          onClick={async () => {
            const markdown = await api.memoMarkdown(memo.id);
            api.downloadMarkdown(`${memo.type}-${memo.id}.md`, markdown);
          }}
        >
          <Download className="mr-2 h-4 w-4" />
          Export markdown
        </Button>
      </div>

      {memo.decision ? (
        <section className="rounded-md border border-primary/30 bg-accent p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">Decision frame</h3>
            <span className="rounded-full bg-primary px-3 py-1 text-xs font-semibold uppercase text-primary-foreground">
              {memo.decision.action.replaceAll("_", " ")}
            </span>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Metric label="Horizon" value={memo.decision.horizon} />
            <Metric label="Confidence" value={`${memo.decision.confidence}/100`} />
            <Metric label="Evidence" value={`${memo.claims.length} cited claims`} />
          </div>
          <p className="mt-4 text-sm leading-6">{memo.decision.thesis}</p>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <DecisionList title="Catalysts" items={memo.decision.catalysts.map((item) => `${item.text} (${item.timing})`)} />
            <DecisionList title="Falsifiers" items={memo.decision.falsifiers.map((item) => `${item.text} (${item.trigger})`)} />
          </div>
        </section>
      ) : null}

      <section className="rounded-md border border-border bg-white p-5">
        <h3 className="font-semibold">Summary</h3>
        <div className="mt-3 whitespace-pre-wrap text-sm leading-6">{memo.contentMarkdown.replace(/^# .+\n\n/, "")}</div>
      </section>

      <section>
        <h3 className="font-semibold">Claims</h3>
        <div className="mt-3 space-y-3">
          {memo.claims.map((claim) => (
            <div key={claim.id ?? claim.claim} className="rounded-md border border-border bg-white p-4">
              <p className="font-medium">{claim.claim}</p>
              <blockquote className="mt-3 border-l-4 border-primary pl-3 text-sm text-muted-foreground">
                "{claim.quote}" — {claim.docName}, p. {claim.page}
              </blockquote>
              <p className="mt-3 text-sm">{claim.interpretation}</p>
            </div>
          ))}
        </div>
      </section>

      <DataTable
        title="KPIs"
        headers={["Quarter", "Name", "Value", "Source"]}
        rows={memo.kpis.map((kpi) => [kpi.quarter, kpi.name, `${kpi.value} ${kpi.unit}`, `${kpi.sourceQuote} (p. ${kpi.page})`])}
      />

      <DataTable
        title="Guidance"
        headers={["Quarter", "Guided", "Actual", "Delta", "Assessment"]}
        rows={memo.guidance.map((item) => [item.quarter, item.guidedQuote, item.actualQuote, item.delta, item.assessment])}
      />
    </article>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold capitalize">{value}</p>
    </div>
  );
}

function DecisionList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h4 className="text-sm font-semibold">{title}</h4>
      {items.length ? <ul className="mt-2 space-y-2 text-sm text-muted-foreground">{items.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">None supported by the source set.</p>}
    </div>
  );
}

function DataTable({ title, headers, rows }: { title: string; headers: string[]; rows: string[][] }) {
  return (
    <section>
      <h3 className="font-semibold">{title}</h3>
      <div className="mt-3 overflow-hidden rounded-md border border-border">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="bg-muted text-muted-foreground">
            <tr>
              {headers.map((header) => (
                <th key={header} className="px-4 py-3 font-medium">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-white">
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} className="px-4 py-3 align-top">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td className="px-4 py-8 text-center text-muted-foreground" colSpan={headers.length}>
                  No supported entries in this memo.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function currentQuarter() {
  const now = new Date();
  return `${now.getFullYear()}Q${Math.floor(now.getMonth() / 3) + 1}`;
}
