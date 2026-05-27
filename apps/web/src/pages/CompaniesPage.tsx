import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Pencil, Trash2 } from "lucide-react";
import type { Company } from "@ai-stock-analyst/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";

export function CompaniesPage() {
  const queryClient = useQueryClient();
  const companies = useQuery({ queryKey: ["companies"], queryFn: api.companies });
  const [editing, setEditing] = React.useState<Company | null>(null);
  const [form, setForm] = React.useState({ ticker: "", name: "", industry: "" });
  const [error, setError] = React.useState<string | null>(null);

  const save = useMutation({
    mutationFn: async () => {
      if (editing) return api.updateCompany(editing.id, form);
      return api.createCompany(form);
    },
    onSuccess: async () => {
      setForm({ ticker: "", name: "", industry: "" });
      setEditing(null);
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["companies"] });
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not save company")
  });

  const remove = useMutation({
    mutationFn: api.deleteCompany,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["companies"] })
  });

  function edit(company: Company) {
    setEditing(company);
    setForm({ ticker: company.ticker, name: company.name, industry: company.industry });
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold">Companies</h1>
            <p className="mt-2 text-sm text-muted-foreground">Track source material and AI memos by ticker.</p>
          </div>
        </div>

        <div className="mt-6 overflow-hidden rounded-md border border-border">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead className="bg-muted text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Ticker</th>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Industry</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-white">
              {companies.data?.map((company) => (
                <tr key={company.id}>
                  <td className="px-4 py-3 font-semibold">
                    <Link className="text-primary hover:underline" to={`/companies/${company.id}`}>
                      {company.ticker}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{company.name}</td>
                  <td className="px-4 py-3">{company.industry}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => edit(company)}>
                        <Pencil className="mr-1 h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => remove.mutate(company.id)}>
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {companies.data?.length === 0 ? (
                <tr>
                  <td className="px-4 py-8 text-center text-muted-foreground" colSpan={4}>
                    Add the first company to begin.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-md border border-border bg-white p-5">
        <h2 className="text-lg font-semibold">{editing ? "Edit company" : "Create company"}</h2>
        <form
          className="mt-4 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="ticker">Ticker</Label>
            <Input id="ticker" value={form.ticker} onChange={(event) => setForm({ ...form, ticker: event.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input id="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="industry">Industry</Label>
            <Input
              id="industry"
              value={form.industry}
              onChange={(event) => setForm({ ...form, industry: event.target.value })}
            />
          </div>
          {error ? <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p> : null}
          <div className="flex gap-2">
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving..." : "Save"}
            </Button>
            {editing ? (
              <Button
                variant="outline"
                type="button"
                onClick={() => {
                  setEditing(null);
                  setForm({ ticker: "", name: "", industry: "" });
                }}
              >
                Cancel
              </Button>
            ) : null}
          </div>
        </form>
      </section>
    </div>
  );
}
